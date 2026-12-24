package com.myrealtyavatar.app

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PersonAdd
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameMillis
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.net.HttpURLConnection
import java.net.URL
import java.time.Duration
import java.time.Instant

private fun ago(created: String) = runCatching {
    val minutes = Duration.between(Instant.parse(created), Instant.now()).toMinutes()
    when { minutes < 1 -> "just now"; minutes < 60 -> "$minutes min ago"; minutes < 1440 -> "${minutes / 60} h ago"; else -> "${minutes / 1440} d ago" }
}.getOrDefault("")

@Composable
fun TeamScreen(desk: Desk) {
    val team = desk.team
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val owner = LocalLifecycleOwner.current
    var problem by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var asking by remember { mutableStateOf("") }
    fun work(run: suspend () -> Unit) { if (!busy) scope.launch { busy = true; problem = ""; try { run() } catch (stop: CancellationException) { throw stop } catch (trouble: Trouble) { problem = trouble.message!! } catch (_: Exception) { problem = "That didn’t work. Try once more." }; busy = false } }
    // Looks for news while the screen is open, more slowly when the website can't be reached.
    LaunchedEffect(team.key) {
        if (team.key.isNotEmpty()) owner.repeatOnLifecycle(Lifecycle.State.STARTED) {
            var wait = 6000L
            while (true) { try { team.load(); wait = 6000; problem = "" } catch (trouble: Trouble) { if (!busy) problem = trouble.message!!; wait = minOf(wait * 2, 60_000) }; delay(wait) }
        }
    }
    LaunchedEffect(Unit) { while (true) withFrameMillis { desk.player.tick() } }

    val shared = team.shared
    Column((if (team.key.isEmpty()) Modifier else Modifier.statusBarsPadding()).fillMaxSize().verticalScroll(rememberScrollState())) {
        if (team.key.isEmpty()) {
            Box(Modifier.fillMaxWidth().height(330.dp)) {
                rememberPicture("asset:house/patio-wide.webp", 1400)?.let { Image(it, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop) }
                Box(Modifier.fillMaxSize().background(Brush.verticalGradient(0.3f to Color.Transparent, 1f to Ink.night.copy(0.92f))))
                Text("Decide together", Modifier.align(Alignment.BottomStart).padding(22.dp), color = Color.White, style = type.headlineLarge)
            }
            Column(Modifier.padding(22.dp), Arrangement.spacedBy(14.dp)) {
                Text("Open a shared home and send the link to your partner, your agent, or your mother. They see what you share in any browser, and can add their own notes and photos.")
                Text("It lasts 14 days. The address, price and mortgage payoff go along with it. Everything else stays on this phone until you share it. You’ll see two sample teammates, Emma and Daniel, so you can try it alone.", color = Ink.soft, style = type.bodyMedium)
                Press(if (busy) "Opening…" else "Open a shared home", Modifier.fillMaxWidth(), Icons.Rounded.PersonAdd, hot = true, enabled = !busy) { work { team.open() } }
                Press("I have an invitation", Modifier.fillMaxWidth(), enabled = !busy) { asking = "join" }
                if (problem.isNotEmpty()) Text(problem, color = Ink.bad)
            }
        } else Column(Modifier.padding(20.dp), Arrangement.spacedBy(16.dp)) {
            Text(shared?.address ?: "Your team", style = type.headlineLarge)
            if (problem.isNotEmpty()) Text(problem, color = Ink.bad)
            if (shared == null) { if (problem.isEmpty()) Text("Looking for news…", color = Ink.soft) } else {
                Row(Modifier.horizontalScroll(rememberScrollState()), Arrangement.spacedBy(16.dp)) {
                    for (one in shared.members) Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Box {
                            Box(Modifier.size(58.dp).clip(CircleShape).background(Ink.deep), Alignment.Center) { Text(one.name.take(1).uppercase(), color = Color.White, style = type.headlineMedium) }
                            if (one.online) Box(Modifier.align(Alignment.BottomEnd).size(16.dp).clip(CircleShape).background(Ink.mist).padding(3.dp).clip(CircleShape).background(Ink.good))
                        }
                        Text(if (one.me) "You" else one.name, style = type.labelMedium)
                        Text(if (one.sample) "Sample" else one.role, color = Ink.soft, style = type.labelSmall)
                    }
                }
                Press("Invite someone", Modifier.fillMaxWidth(), Icons.Rounded.PersonAdd, hot = true) { shareText(context, "Look at this home with me: ${shared.invite}") }
                if (shared.photos.isNotEmpty()) {
                    Text("Photos", style = type.titleLarge)
                    Row(Modifier.horizontalScroll(rememberScrollState()), Arrangement.spacedBy(10.dp)) { for (photo in shared.photos.asReversed().take(20)) Column { WebPicture(team, photo.url, "${photo.room}, by ${photo.author}"); Text(photo.room.ifEmpty { "Photo" }, style = type.labelMedium); Text(if (photo.mine) "You" else photo.author, color = Ink.soft, style = type.labelSmall) } }
                }
                if (shared.notes.isNotEmpty()) Text("Notes", style = type.titleLarge)
                for (note in shared.notes) Panel {
                    Row2 {
                        if (note.audio.isNotEmpty()) {
                            val url = team.address(note.audio)
                            val on = desk.player.source == url && desk.player.playing
                            Round(if (on) Icons.Rounded.Pause else Icons.Rounded.PlayArrow, if (on) "Pause" else "Play ${note.title}") { if (on) desk.player.pause() else if (desk.player.source == url) desk.player.play() else desk.player.open(url, if (note.audio.startsWith("/")) team.headers else emptyMap(), true) { problem = "This recording can’t be played right now." } }
                        }
                        Column(Modifier.weight(1f)) { Text(note.title, style = type.titleMedium); Text("${if (note.mine) "You" else note.author}, ${ago(note.created)}" + if (note.audio.isNotEmpty()) ", ${clock(note.seconds.toFloat())}" else "", color = Ink.soft, style = type.bodyMedium) }
                    }
                    if (note.body.isNotEmpty() && note.body != note.title) Text(note.body, style = type.bodyMedium)
                }
                Text("What happened", style = type.titleLarge)
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) { for (event in shared.events.take(12)) Text("${if (event.mine) "You" else event.author}: ${event.text}, ${ago(event.created)}", style = type.bodyMedium) }
                val owner1 = shared.members.any { it.me && it.role != "Teammate" }
                TextButton({ asking = "leave" }) { Text(if (owner1) "Close this shared home" else "Leave this team", color = Ink.bad) }
            }
        }
    }
    when (asking) {
        "join" -> {
            var link by remember { mutableStateOf("") }
            var name by remember { mutableStateOf("") }
            AlertDialog({ asking = "" }, { TextButton({ if (link.isNotBlank() && name.isNotBlank()) { asking = ""; work { team.join(link, name.trim()) } } }) { Text("Join") } }, dismissButton = { TextButton({ asking = "" }) { Text("Cancel") } }, title = { Text("Join a team") },
                text = { Column(verticalArrangement = Arrangement.spacedBy(8.dp)) { OutlinedTextField(link, { link = it.take(300) }, label = { Text("Invitation link") }, singleLine = true); OutlinedTextField(name, { name = it.take(40) }, label = { Text("Your name") }, singleLine = true) } })
        }
        "leave" -> AlertDialog({ asking = "" }, { TextButton({ asking = ""; desk.player.close(); work { team.leave() } }) { Text("Yes, leave", color = Ink.bad) } }, dismissButton = { TextButton({ asking = "" }) { Text("Stay") } }, title = { Text("Leave this shared home?") }, text = { Text("If you opened it, it’s deleted on the website for everyone. What’s on this phone stays.") })
    }
}

/** A photo from the shared home. It is never saved on this phone. */
@Composable
private fun WebPicture(team: Team, url: String, label: String) {
    val shown by produceState<ImageBitmap?>(null, url) {
        value = withContext(Dispatchers.IO) {
            runCatching {
                val line = URL(team.address(url)).openConnection() as HttpURLConnection
                line.connectTimeout = 10_000; line.readTimeout = 20_000; line.instanceFollowRedirects = false
                if (url.startsWith("/")) line.setRequestProperty("Cookie", team.headers["Cookie"])
                try { upright(line.inputStream.use { it.readBytes() }, 600) } finally { line.disconnect() }
            }.getOrNull()?.asImageBitmap()
        }
    }
    Box(Modifier.size(150.dp, 112.dp).clip(RoundedCornerShape(14.dp)).background(Ink.line)) { shown?.let { Image(it, label, Modifier.fillMaxSize(), contentScale = ContentScale.Crop) } }
}
