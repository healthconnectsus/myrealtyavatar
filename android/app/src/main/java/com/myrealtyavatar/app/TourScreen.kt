package com.myrealtyavatar.app

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AddPhotoAlternate
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Videocam
import androidx.compose.material.icons.rounded.WbSunny
import androidx.compose.material.icons.rounded.GraphicEq
import androidx.compose.material.icons.rounded.ViewColumn
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

fun whenIt(created: Long): String {
    val time = Instant.ofEpochMilli(created).atZone(ZoneId.systemDefault())
    val today = LocalDate.now()
    val clock = time.format(DateTimeFormatter.ofPattern("h:mm a", Locale.US))
    return when (time.toLocalDate()) { today -> "Today, $clock"; today.minusDays(1) -> "Yesterday, $clock"; else -> time.format(DateTimeFormatter.ofPattern("MMMM d", Locale.US)) }
}

@Composable
fun TourScreen(desk: Desk, open: (Screen) -> Unit) {
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    val gallery = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(12)) { picked: List<Uri> ->
        if (picked.isNotEmpty()) scope.launch {
            busy = true
            val shots = withContext(Dispatchers.IO) { picked.mapNotNull { desk.moments.import(it) }.map { Shot(newId(), it.path, 0f, "Other") } }
            busy = false
            if (shots.isNotEmpty()) { val id = newId(); desk.moments.add(Moment(id, "Photos of ${desk.home.address}", System.currentTimeMillis(), shots = shots, place = desk.home.address)); open(Screen.Story(id)) }
        }
    }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 28.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        item {
            Box(Modifier.fillMaxWidth().height(390.dp)) {
                rememberPicture("asset:house/front.webp", 1400)?.let { Image(it, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop) }
                Box(Modifier.fillMaxSize().background(Brush.verticalGradient(0f to Ink.night.copy(0.35f), 0.35f to Color.Transparent, 1f to Ink.night.copy(0.92f))))
                Column(Modifier.align(Alignment.BottomStart).padding(22.dp), Arrangement.spacedBy(12.dp)) {
                    Text("Walk, talk, shoot", color = Color.White, style = type.headlineLarge)
                    Text("Say what you see and take photos as you go. You get one film of the tour, in your own voice.", color = Color.White.copy(0.9f), style = type.bodyLarge)
                    Press("Start a tour", icon = Icons.Rounded.Videocam, hot = true) { open(Screen.Capture(false)) }
                }
            }
        }
        item {
            Row(Modifier.padding(horizontal = 18.dp), Arrangement.spacedBy(10.dp)) {
                Tool(Icons.Rounded.Mic, "Voice note", Modifier.weight(1f)) { open(Screen.Capture(true)) }
                Tool(Icons.Rounded.AddPhotoAlternate, if (busy) "Adding…" else "Add photos", Modifier.weight(1f)) { if (!busy) gallery.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }
            }
        }
        item {
            Row(Modifier.padding(horizontal = 18.dp), Arrangement.spacedBy(10.dp)) {
                Tool(Icons.Rounded.WbSunny, "Sun finder", Modifier.weight(1f)) { open(Screen.SunFinder) }
                Tool(Icons.Rounded.GraphicEq, desk.quiet(desk.home.address)?.let { "Loudness, ${it.level} dB" } ?: "Loudness", Modifier.weight(1f)) { open(Screen.Quiet) }
                Tool(Icons.Rounded.ViewColumn, "Side by side", Modifier.weight(1f)) { open(Screen.Compare) }
            }
        }
        item { Text("Kept on this phone", Modifier.padding(start = 22.dp, top = 10.dp), style = type.titleLarge) }
        if (desk.moments.all.isEmpty()) item { Text("Nothing yet. Your tours, notes and photos will be here, and nobody else sees them until you share.", Modifier.padding(horizontal = 22.dp), color = Ink.soft) }
        items(desk.moments.all, key = { it.id }) { moment -> MomentRow(moment, Modifier.animateItem().padding(horizontal = 18.dp)) { open(Screen.Story(moment.id)) } }
    }
}

@Composable
private fun Tool(icon: ImageVector, label: String, modifier: Modifier, onClick: () -> Unit) {
    Column(modifier.clip(RoundedCornerShape(18.dp)).background(Color.White).clickable(role = Role.Button, onClick = onClick).padding(vertical = 16.dp), Arrangement.spacedBy(8.dp), Alignment.CenterHorizontally) {
        Icon(icon, null, Modifier.size(28.dp), tint = Ink.sea)
        Text(label, style = type.labelMedium)
    }
}

@Composable
private fun MomentRow(moment: Moment, modifier: Modifier, onClick: () -> Unit) {
    Row(modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(Color.White).clickable(onClick = onClick).padding(10.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
        Box(Modifier.size(92.dp).clip(RoundedCornerShape(13.dp)).background(Ink.deep), Alignment.Center) {
            val cover = moment.shots.firstOrNull()
            if (cover != null) rememberPicture(cover.file, 400)?.let { Image(it, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop) }
            else Wave(bars(moment.levels, 14), 1f, Modifier.fillMaxWidth().height(44.dp).padding(horizontal = 12.dp), dark = true)
            if (cover != null && moment.audio.isNotEmpty()) Box(Modifier.size(34.dp).clip(CircleShape).background(Ink.night.copy(0.6f)), Alignment.Center) { Icon(Icons.Rounded.PlayArrow, null, tint = Color.White) }
        }
        Column(Modifier.weight(1f), Arrangement.spacedBy(3.dp)) {
            Text(moment.title, style = type.titleMedium, maxLines = 2)
            val facts = listOfNotNull(moment.kind.takeIf { moment.shots.isEmpty() || moment.audio.isNotEmpty() }, clock(moment.seconds).takeIf { moment.audio.isNotEmpty() }, moment.shots.size.takeIf { it > 0 }?.let { "$it photo${if (it == 1) "" else "s"}" })
            Text(facts.joinToString(", "), color = Ink.soft, style = type.bodyMedium)
            Text(if (moment.sample) "Sample, made by us" else if (moment.shared) "Shared with your team" else whenIt(moment.created), color = if (moment.shared) Ink.good else Ink.soft, style = type.bodyMedium)
        }
        if (moment.shared) Icon(Icons.Rounded.CheckCircle, null, tint = Ink.good)
    }
}
