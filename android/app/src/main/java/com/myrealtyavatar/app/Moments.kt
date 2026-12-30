package com.myrealtyavatar.app

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.net.Uri
import android.os.Build
import android.util.LruCache
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.core.util.AtomicFile
import androidx.exifinterface.media.ExifInterface
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.util.UUID
import kotlin.math.max
import kotlin.math.sqrt

/** A photo, and the second of the recording at which it was taken. [file] is a path, or "asset:…" for the sample. */
data class Shot(val id: String, val file: String, val at: Float, val room: String, val feeling: String = "", val remote: String = "") : Plain()

/** One thing somebody kept: a tour (voice and photos together), a voice note, or photos alone. */
data class Moment(
    val id: String, val title: String, val created: Long, val seconds: Float = 0f, val audio: String = "",
    val levels: List<Float> = emptyList(), val shots: List<Shot> = emptyList(), val remote: String = "", val sample: Boolean = false,
    /** The address of the home it was made in. */
    val place: String = "",
) : Plain() {
    val shared get() = remote.isNotEmpty() || (audio.isEmpty() && shots.isNotEmpty() && shots.all { it.remote.isNotEmpty() })
    val kind get() = when { audio.isEmpty() -> "Photos"; shots.isEmpty() -> "Voice note"; else -> "Tour" }
}

/** Everything is kept on the phone, in the app's own folder. Nothing leaves it until somebody shares. */
class Moments(private val context: Context) {
    val all = mutableStateListOf<Moment>()
    private val folder = File(context.filesDir, "moments").apply { mkdirs() }
    private val index = AtomicFile(File(folder, "index.json"))

    init {
        val saved = runCatching { JSONArray(index.readFully().decodeToString()) }.getOrNull()
        if (saved == null) all += sample() else for (i in 0 until saved.length()) runCatching { all += read(saved.getJSONObject(i)) }
    }

    fun file(extension: String) = File(folder, "${UUID.randomUUID()}.$extension")
    fun add(moment: Moment) { all.add(0, moment); save() }
    fun find(id: String) = all.find { it.id == id }
    fun change(id: String, edit: (Moment) -> Moment) {
        val at = all.indexOfFirst { it.id == id }
        if (at >= 0) { all[at] = edit(all[at]); save() }
    }
    /** A home got another address: what was made there goes along. The sample stays with the sample home. */
    fun moved(from: String, to: String) {
        for (i in all.indices) if (all[i].place == from && !all[i].sample) all[i] = all[i].copy(place = to)
        save()
    }
    fun remove(id: String) {
        val moment = find(id) ?: return
        all.remove(moment)
        save()
        (moment.shots.map { it.file } + moment.audio).filter { it.startsWith("/") }.forEach { File(it).delete() }
    }

    private fun save() {
        val text = JSONArray(all.map { write(it) }).toString()
        val out = index.startWrite()
        try { out.write(text.toByteArray()); index.finishWrite(out) } catch (problem: Exception) { index.failWrite(out); throw problem }
    }

    private fun write(m: Moment) = JSONObject().put("id", m.id).put("title", m.title).put("created", m.created).put("seconds", m.seconds.toDouble()).put("audio", m.audio)
        .put("levels", JSONArray(m.levels.map { (it * 100).toInt() })).put("remote", m.remote).put("sample", m.sample).put("place", m.place)
        .put("shots", JSONArray(m.shots.map { JSONObject().put("id", it.id).put("file", it.file).put("at", it.at.toDouble()).put("room", it.room).put("feeling", it.feeling).put("remote", it.remote) }))

    private fun read(o: JSONObject): Moment {
        val levels = o.getJSONArray("levels")
        val shots = o.getJSONArray("shots")
        return Moment(o.getString("id"), o.getString("title"), o.getLong("created"), o.getDouble("seconds").toFloat(), o.getString("audio"),
            List(levels.length()) { levels.getInt(it) / 100f },
            List(shots.length()) { i -> shots.getJSONObject(i).run { Shot(getString("id"), getString("file"), getDouble("at").toFloat(), getString("room"), getString("feeling"), getString("remote")) } },
            o.getString("remote"), o.getBoolean("sample"), o.optString("place").ifEmpty { if (o.getBoolean("sample")) Home().address else "" })
    }

    /** Something to play with on the first day. It is labelled as a sample. */
    private fun sample(): Moment {
        val rooms = listOf("Front" to "front", "Living room" to "living-wide", "Kitchen" to "kitchen-wide", "Primary bedroom" to "bedroom-wide", "Patio" to "patio-wide")
        val at = listOf(0f, 4.98f, 8.84f, 14.44f, 18.69f)
        val levels = List(80) { i -> 0.25f + 0.55f * ((i * 7919 + 13) % 100) / 100f * (if (i % 17 > 13) 0.2f else 1f) }
        return Moment("sample", "Willow Creek Lane", System.currentTimeMillis(), 23.4f, "asset:sample-tour.m4a", levels, rooms.mapIndexed { i, (room, file) -> Shot("s$i", "asset:house/$file.webp", at[i], room) }, sample = true, place = Home().address)
    }

    /** Copies a picture from the gallery, turned the right way and without its place and camera details. */
    fun import(uri: Uri): File? = runCatching {
        val bytes = context.contentResolver.openInputStream(uri)!!.use { it.readBytes() }
        file("jpg").also { it.writeBytes(jpeg(upright(bytes, 2400)!!, 90)) }
    }.getOrNull()
}

fun newId() = UUID.randomUUID().toString()

fun jpeg(bitmap: Bitmap, quality: Int) = java.io.ByteArrayOutputStream().also { bitmap.compress(Bitmap.CompressFormat.JPEG, quality, it) }.toByteArray()

/** Reads a picture no larger than needed, and turns it as the camera meant it. */
fun upright(bytes: ByteArray, longest: Int): Bitmap? {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
    val size = max(bounds.outWidth, bounds.outHeight)
    if (size <= 0) return null
    var sample = 1
    while (size / (sample * 2) >= longest) sample *= 2
    val raw = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = sample }) ?: return null
    val turn = runCatching { ExifInterface(ByteArrayInputStream(bytes)).rotationDegrees }.getOrDefault(0)
    val scale = minOf(1f, longest.toFloat() / max(raw.width, raw.height))
    if (turn == 0 && scale == 1f) return raw
    return Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, Matrix().apply { postScale(scale, scale); postRotate(turn.toFloat()) }, true)
}

fun bytesOf(context: Context, file: String) = if (file.startsWith("asset:")) context.assets.open(file.removePrefix("asset:")).use { it.readBytes() } else File(file).readBytes()

private val pictures = object : LruCache<String, Bitmap>(48_000) { override fun sizeOf(key: String, value: Bitmap) = value.byteCount / 1024 }
fun picture(context: Context, file: String, longest: Int): Bitmap? {
    val key = "$longest $file"
    return pictures.get(key) ?: runCatching { upright(bytesOf(context, file), longest) }.getOrNull()?.also { pictures.put(key, it) }
}

@Composable
fun rememberPicture(file: String, longest: Int = 1200): ImageBitmap? {
    val context = LocalContext.current
    val shown by produceState<ImageBitmap?>(pictures.get("$longest $file")?.asImageBitmap(), file, longest) {
        value = withContext(Dispatchers.IO) { picture(context, file, longest) }?.asImageBitmap()
    }
    return shown
}

/** Records the voice, and keeps how loud it was so the wave can be drawn later. */
class Recorder(private val context: Context, val file: File) {
    private var recorder: MediaRecorder? = null
    private var began = 0L
    val levels = mutableStateListOf<Float>()
    val seconds get() = if (recorder == null) 0f else (android.os.SystemClock.elapsedRealtime() - began) / 1000f

    fun start() {
        @Suppress("DEPRECATION")
        val made = if (Build.VERSION.SDK_INT >= 31) MediaRecorder(context) else MediaRecorder()
        try {
            made.setAudioSource(MediaRecorder.AudioSource.MIC)
            made.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            made.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            made.setAudioChannels(1)
            made.setAudioSamplingRate(44100)
            made.setAudioEncodingBitRate(64_000)
            made.setOutputFile(file.path)
            made.prepare()
            made.start()
        } catch (problem: Exception) {
            made.release()
            throw problem
        }
        began = android.os.SystemClock.elapsedRealtime()
        recorder = made
    }

    fun listen() { recorder?.let { levels += sqrt(it.maxAmplitude / 32767f).coerceIn(0.04f, 1f) } }

    /** The length in seconds, or null when nothing usable was recorded. */
    fun stop(): Float? {
        val made = recorder ?: return null
        val length = seconds
        recorder = null
        val kept = runCatching { made.stop() }.isSuccess && length > 0.7f
        made.release()
        if (!kept) file.delete()
        return length.takeIf { kept }
    }
}

/** The wave has a fixed number of bars, however long the recording is. */
fun bars(levels: List<Float>, count: Int = 80): List<Float> {
    if (levels.size <= count) return levels
    return List(count) { i -> levels.subList(i * levels.size / count, max(i * levels.size / count + 1, (i + 1) * levels.size / count)).max() }
}

/** Plays one sound at a time. The screen reads [at] on every frame. */
class Player(private val context: Context) {
    private var media: MediaPlayer? = null
    var source by mutableStateOf("")
        private set
    var playing by mutableStateOf(false)
        private set
    var at by mutableFloatStateOf(0f)
        private set

    fun open(file: String, headers: Map<String, String> = emptyMap(), begin: Boolean = false, failed: () -> Unit = {}) {
        close()
        source = file
        val made = MediaPlayer()
        media = made
        try {
            when {
                file.startsWith("asset:") -> context.assets.openFd(file.removePrefix("asset:")).use { made.setDataSource(it.fileDescriptor, it.startOffset, it.length) }
                file.startsWith("http") -> made.setDataSource(context, Uri.parse(file), headers)
                else -> made.setDataSource(file)
            }
            made.setOnCompletionListener { playing = false; at = 0f; runCatching { it.seekTo(0) } }
            made.setOnErrorListener { _, _, _ -> if (media === made) { close(); failed() }; true }
            made.setOnPreparedListener { if (media === made) { ready = true; if (at > 0) it.seekTo((at * 1000).toInt()); if (begin) play() } }
            made.prepareAsync()
        } catch (_: Exception) { close(); failed() }
    }
    private var ready = false

    fun play() { if (ready) { media?.start(); playing = true } }
    fun pause() { if (ready && playing) media?.pause(); playing = false }
    fun seek(seconds: Float) { at = seconds.coerceAtLeast(0f); if (ready) media?.seekTo((at * 1000).toLong(), MediaPlayer.SEEK_CLOSEST) }
    fun tick() { if (ready && playing) at = (media?.currentPosition ?: 0) / 1000f }
    fun close() { media?.release(); media = null; ready = false; playing = false; at = 0f; source = "" }
}
