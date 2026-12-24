package com.myrealtyavatar.app

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Shader
import android.net.Uri
import androidx.core.content.res.ResourcesCompat
import androidx.media3.common.Effect
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BitmapOverlay
import androidx.media3.effect.MatrixTransformation
import androidx.media3.effect.OverlayEffect
import androidx.media3.effect.Presentation
import androidx.media3.transformer.Composition
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import java.io.File
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

/** When each photo is on screen, in seconds. The first one covers the start, and none is gone before it can be seen. */
fun scenes(shots: List<Shot>, seconds: Float): List<Triple<Shot, Float, Float>> {
    if (shots.isEmpty()) return emptyList()
    val total = maxOf(seconds, 1.2f)
    val least = minOf(1.2f, total / shots.size)
    val starts = FloatArray(shots.size)
    for (i in 1 until shots.size) starts[i] = maxOf(shots[i].at, starts[i - 1] + least)
    for (i in shots.indices.reversed()) starts[i] = minOf(starts[i], total - least * (shots.size - i))
    return shots.mapIndexed { i, shot -> Triple(shot, starts[i], if (i == shots.lastIndex) total else starts[i + 1]) }
}

/** Makes one video of a tour: every photo moves slowly while the voice talks about it. All of it happens on the phone. */
@UnstableApi
suspend fun film(context: Context, moment: Moment, place: String, progress: (Float) -> Unit): File = coroutineScope {
    val out = outbox(context, "tour-${moment.id.take(8)}.mp4")
    val work = File(context.cacheDir, "film").apply { deleteRecursively(); mkdirs() }
    val length = if (moment.audio.isEmpty()) moment.shots.size * 3f else moment.seconds
    val (audio, pictures) = withContext(Dispatchers.IO) {
        val sound = moment.audio.takeIf { it.isNotEmpty() }?.let { File(work, "voice.m4a").apply { writeBytes(bytesOf(context, it)) } }
        sound to moment.shots.map { shot -> upright(bytesOf(context, shot.file), 1920)!!.let { bitmap -> File(work, "${shot.id}.jpg").apply { writeBytes(jpeg(bitmap, 92)) } to (bitmap.width > bitmap.height) } }
    }
    val wide = pictures.count { it.second } * 2 > pictures.size
    val (w, h) = if (wide) 1280 to 720 else 720 to 1280
    val timed = if (moment.audio.isEmpty()) moment.shots.mapIndexed { i, shot -> Triple(shot, i * 3f, i * 3f + 3f) } else scenes(moment.shots, length)
    val items = timed.mapIndexed { i, (shot, from, to) ->
        val effects = listOf<Effect>(
            Presentation.createForWidthAndHeight(w, h, Presentation.LAYOUT_SCALE_TO_FIT_WITH_CROP),
            Drift(((to - from) * 1e6).toLong(), i % 2 == 0),
            OverlayEffect(listOf(BitmapOverlay.createStaticBitmapOverlay(caption(context, w, h, shot.room, place)))),
        )
        EditedMediaItem.Builder(MediaItem.Builder().setUri(Uri.fromFile(pictures[i].first)).setImageDurationMs(((to - from) * 1000).toLong()).build()).setFrameRate(30).setEffects(Effects(emptyList(), effects)).build()
    }
    val sequences = listOfNotNull(EditedMediaItemSequence.withVideoFrom(items), audio?.let { EditedMediaItemSequence.withAudioFrom(listOf(EditedMediaItem.Builder(MediaItem.fromUri(Uri.fromFile(it))).build())) })
    var maker: Transformer? = null
    val watch = launch {
        val holder = ProgressHolder()
        while (true) { delay(300); maker?.let { if (it.getProgress(holder) == Transformer.PROGRESS_STATE_AVAILABLE) progress(holder.progress / 100f) } }
    }
    try {
        suspendCancellableCoroutine<Unit> { wait ->
            val made = Transformer.Builder(context).setVideoMimeType(MimeTypes.VIDEO_H264) // plays wherever it is sent
                .setMaxDelayBetweenMuxerSamplesMs(120_000) // an old phone is slow, not stuck
                .addListener(object : Transformer.Listener {
                override fun onCompleted(composition: Composition, result: ExportResult) { if (wait.isActive) wait.resume(Unit) }
                override fun onError(composition: Composition, result: ExportResult, problem: ExportException) { if (wait.isActive) wait.resumeWithException(problem) }
            }).build()
            maker = made
            wait.invokeOnCancellation { made.cancel() }
            made.start(Composition.Builder(sequences).build(), out.path)
        }
    } catch (problem: CancellationException) { out.delete(); throw problem } finally {
        watch.cancel()
        work.deleteRecursively()
    }
    out
}

/** A slow move into or out of the picture. */
@UnstableApi
private class Drift(private val length: Long, private val into: Boolean) : MatrixTransformation {
    private var first = -1L
    override fun getMatrix(presentationTimeUs: Long): Matrix {
        if (first < 0) first = presentationTimeUs
        val part = ((presentationTimeUs - first).toFloat() / length).coerceIn(0f, 1f)
        val scale = 1f + 0.12f * (if (into) part else 1 - part)
        val slide = (part - 0.5f) * 0.05f * (if (into) 1 else -1)
        return Matrix().apply { postScale(scale + 0.05f, scale + 0.05f); postTranslate(slide, 0f) }
    }
}

private fun caption(context: Context, w: Int, h: Int, room: String, place: String): Bitmap {
    val bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    val shade = Paint().apply { shader = LinearGradient(0f, h * 0.72f, 0f, h.toFloat(), 0x000B1A2A, 0xD90B1A2A.toInt(), Shader.TileMode.CLAMP) }
    canvas.drawRect(0f, h * 0.72f, w.toFloat(), h.toFloat(), shade)
    val text = Paint(Paint.ANTI_ALIAS_FLAG).apply { typeface = ResourcesCompat.getFont(context, R.font.schibsted); color = 0xFFFFFFFF.toInt() }
    val edge = w * 0.055f
    val named = room != "Other"
    if (named) { text.textSize = 52f; text.fontVariationSettings = "'wght' 750"; text.letterSpacing = -0.03f; canvas.drawText(room, edge, h - edge - 44f, text) }
    text.textSize = 27f; text.fontVariationSettings = "'wght' 500"; text.letterSpacing = 0f
    canvas.drawText(place, edge, h - edge, text)
    return bitmap
}
