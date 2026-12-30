package com.myrealtyavatar.app

import androidx.activity.compose.BackHandler
import androidx.annotation.OptIn
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Build
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.Group
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameMillis
import androidx.compose.ui.Alignment
import androidx.compose.ui.BiasAlignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.media3.common.util.UnstableApi
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** Plays a tour back: each photo appears at the moment it was taken, while the voice goes on. */
@OptIn(UnstableApi::class)
@Composable
fun StoryScreen(desk: Desk, id: String, back: () -> Unit) {
    val moment = desk.moments.find(id) ?: return LaunchedEffect(Unit) { back() }
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val player = desk.player
    val voiced = moment.audio.isNotEmpty()
    var picked by remember { mutableIntStateOf(0) }
    var busy by remember { mutableStateOf("") }
    var part by remember { mutableFloatStateOf(0f) }
    var job by remember { mutableStateOf<Job?>(null) }
    var problem by remember { mutableStateOf("") }
    var asking by remember { mutableStateOf("") }

    LaunchedEffect(id) { if (voiced) player.open(moment.audio, begin = true) { problem = "This recording can’t be played." } }
    LaunchedEffect(Unit) { while (true) withFrameMillis { player.tick() } }
    val timed = remember(moment.shots, moment.seconds) { scenes(moment.shots, moment.seconds) }
    val now = if (voiced) timed.indexOfLast { it.second <= player.at }.coerceAtLeast(0) else picked.coerceAtMost(maxOf(0, moment.shots.lastIndex))
    BackHandler(busy.isNotEmpty()) { job?.cancel(); busy = "" }

    fun work(name: String, run: suspend () -> Unit) {
        player.pause()
        problem = ""; part = 0f; busy = name
        job = scope.launch {
            try { run() } catch (stop: CancellationException) { throw stop } catch (trouble: Trouble) { problem = trouble.message!! } catch (other: Exception) { android.util.Log.w("Story", other); problem = "That didn’t work. Try once more." }
            busy = ""
        }
    }
    val words = if (moment.sample) "A sample tour, made with MyRealtyAvatar" else "${moment.title}, made with MyRealtyAvatar"
    fun send() {
        when {
            moment.shots.isEmpty() -> work("Getting the recording ready") { val file = withContext(Dispatchers.IO) { outbox(context, "voice-note.m4a").apply { writeBytes(bytesOf(context, moment.audio)) } }; shareFiles(context, listOf(file), "audio/mp4", words) }
            !voiced -> work("Getting the photos ready") { val files = withContext(Dispatchers.IO) { moment.shots.mapIndexed { i, shot -> outbox(context, "photo-${i + 1}.jpg").apply { writeBytes(bytesOf(context, shot.file)) } } }; shareFiles(context, files, "image/jpeg", words) }
            else -> work("Making your film") { val file = film(context, moment, if (moment.sample) "Sample home" else desk.home.address) { part = it }; shareFiles(context, listOf(file), "video/mp4", words) }
        }
    }

    Box(Modifier.fillMaxSize().background(Ink.night)) {
        if (moment.shots.isNotEmpty()) AnimatedContent(now, transitionSpec = { fadeIn(tween(600)) togetherWith fadeOut(tween(600)) }, label = "photo") { i ->
            moment.shots.getOrNull(i)?.let { shot ->
                val (_, from, to) = timed[i]
                val along = if (voiced) ((player.at - from) / (to - from)).coerceIn(0f, 1f) else 0.5f
                // A wide photo is walked across; a tall one comes slowly closer.
                rememberPicture(shot.file, 1700)?.let { Image(it, shot.room, Modifier.fillMaxSize().graphicsLayer { val s = 1.03f + 0.09f * along; scaleX = s; scaleY = s }, contentScale = ContentScale.Crop, alignment = BiasAlignment((along - 0.5f) * (if (i % 2 == 0) 1.1f else -1.1f), 0f)) }
            }
        } else Column(Modifier.fillMaxSize().padding(horizontal = 30.dp), Arrangement.Center) {
            Wave(moment.levels, if (moment.seconds > 0) player.at / moment.seconds else 0f, Modifier.fillMaxWidth().height(190.dp), dark = true) { player.seek(it * moment.seconds) }
        }
        Box(Modifier.fillMaxSize().background(Brush.verticalGradient(0f to Ink.night.copy(0.7f), 0.2f to Color.Transparent, 0.45f to Color.Transparent, 0.75f to Ink.night.copy(0.86f), 1f to Ink.night)))

        Row(Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 16.dp, vertical = 10.dp), Arrangement.SpaceBetween) {
            Round(Icons.AutoMirrored.Rounded.ArrowBack, "Back", dark = true, onClick = back)
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Round(Icons.Rounded.Edit, "Rename", dark = true) { player.pause(); asking = "name" }
                Round(Icons.Rounded.Delete, "Delete", dark = true) { player.pause(); asking = "delete" }
            }
        }

        Column(Modifier.align(Alignment.BottomCenter).fillMaxWidth().navigationBarsPadding().padding(bottom = 14.dp), Arrangement.spacedBy(14.dp)) {
            val shot = moment.shots.getOrNull(now)
            Column(Modifier.padding(horizontal = 22.dp)) {
                Text(shot?.room?.takeIf { it != "Other" } ?: moment.title, color = Color.White, style = type.headlineLarge)
                Text(listOfNotNull(moment.title.takeIf { shot != null && shot.room != "Other" }, if (moment.sample) "Sample" else whenIt(moment.created)).joinToString(". "), color = Color.White.copy(0.8f), style = type.bodyMedium)
            }
            if (shot != null) Row(Modifier.padding(horizontal = 18.dp), Arrangement.spacedBy(8.dp)) {
                fun mark(what: String) = desk.moments.change(id) { old -> old.copy(shots = old.shots.map { if (it.id == shot.id) it.copy(feeling = if (it.feeling == what) "" else what) else it }) }
                Chip(if (desk.home.mode == Mode.buyer) "Love it" else "Ready", shot.feeling == "love", true, Icons.Rounded.Favorite) { mark("love") }
                Chip(if (desk.home.mode == Mode.buyer) "I’d change it" else "Fix first", shot.feeling == "change", true, Icons.Rounded.Build) { mark("change") }
            }
            if (moment.shots.size > 1) Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 18.dp), Arrangement.spacedBy(8.dp)) {
                moment.shots.forEachIndexed { i, one ->
                    rememberPicture(one.file, 300)?.let { Image(it, "Photo ${i + 1}, ${one.room}", Modifier.size(54.dp).clip(RoundedCornerShape(12.dp)).border(if (i == now) 3.dp else 0.dp, if (i == now) Ink.lamp else Color.Transparent, RoundedCornerShape(12.dp)).clickable { if (voiced) player.seek(timed[i].second + 0.01f) else picked = i }, contentScale = ContentScale.Crop) }
                }
            }
            if (voiced) Row(Modifier.padding(horizontal = 18.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
                Round(if (player.playing) Icons.Rounded.Pause else Icons.Rounded.PlayArrow, if (player.playing) "Pause" else "Play", size = 58.dp) { if (player.playing) player.pause() else if (player.source.isEmpty()) player.open(moment.audio, begin = true) else player.play() }
                if (moment.shots.isNotEmpty()) Wave(moment.levels, player.at / moment.seconds, Modifier.weight(1f).height(54.dp), timed.map { it.second / moment.seconds }, true) { player.seek(it * moment.seconds) } else Box(Modifier.weight(1f))
                Text(clock(if (player.at > 0) player.at else moment.seconds), color = Color.White, style = type.labelMedium)
            }
            if (problem.isNotEmpty()) Text(problem, Modifier.padding(horizontal = 22.dp), color = Ink.lamp, style = type.bodyMedium)
            Row(Modifier.padding(horizontal = 18.dp), Arrangement.spacedBy(10.dp)) {
                Press(if (voiced && moment.shots.isNotEmpty()) "Send the film" else "Send", Modifier.weight(1f), Icons.Rounded.Share, hot = true, enabled = busy.isEmpty(), onClick = { send() })
                if (!moment.sample) Press(if (moment.shared) "With team" else "To my team", Modifier.weight(1f), if (moment.shared) Icons.Rounded.Check else Icons.Rounded.Group, dark = true, enabled = busy.isEmpty() && !moment.shared) { if (desk.team.key.isEmpty()) asking = "team" else work("Sharing with your team") { desk.team.share(id) { part = it } } }
            }
        }

        if (busy.isNotEmpty()) Column(Modifier.fillMaxSize().background(Ink.night.copy(0.9f)).clickable(enabled = false) {}, Arrangement.spacedBy(16.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
            if (part > 0) CircularProgressIndicator({ part }, Modifier.size(72.dp), Ink.lamp, 6.dp, Color.White.copy(0.2f)) else CircularProgressIndicator(Modifier.size(72.dp), Ink.lamp, 6.dp, Color.White.copy(0.2f))
            Text(busy, color = Color.White, style = type.headlineMedium, textAlign = TextAlign.Center)
            Press("Cancel", dark = true) { job?.cancel(); busy = "" }
        }
    }
    when (asking) {
        "delete" -> AlertDialog({ asking = "" }, { TextButton({ asking = ""; player.close(); back(); desk.moments.remove(id) }) { Text("Delete", color = Ink.bad) } }, dismissButton = { TextButton({ asking = "" }) { Text("Keep") } },
            title = { Text("Delete “${moment.title}”?") }, text = { Text(if (moment.shared) "It goes from this phone. Your team keeps the copy you shared." else "It goes from this phone for good.") })
        "team" -> AlertDialog({ asking = "" }, { TextButton({ asking = ""; work("Sharing with your team") { desk.team.share(id) { part = it } } }) { Text("Open and share") } }, dismissButton = { TextButton({ asking = "" }) { Text("Not now") } },
            title = { Text("Open a shared home?") }, text = { Text("This puts the home’s address, price and mortgage payoff, and what you share, on the MyRealtyAvatar website for 14 days. Only people with your invitation link can see it.") })
        "name" -> {
            var name by remember { mutableStateOf(moment.title) }
            AlertDialog({ asking = "" }, { TextButton({ if (name.isNotBlank()) desk.moments.change(id) { it.copy(title = name.trim()) }; asking = "" }) { Text("Save") } }, dismissButton = { TextButton({ asking = "" }) { Text("Cancel") } },
                title = { Text("Name") }, text = { OutlinedTextField(name, { name = it.take(90) }, singleLine = true) })
        }
    }
}
