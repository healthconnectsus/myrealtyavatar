package com.myrealtyavatar.app

import android.Manifest
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.GraphicEq
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

/** Stand still for fifteen seconds and the phone says how loud the room is. A listing never mentions the road behind the fence. */
@Composable
fun QuietScreen(desk: Desk, back: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val slices = remember { mutableStateListOf<Double>() }
    var job by remember { mutableStateOf<Job?>(null) }
    var listening by remember { mutableStateOf(false) }
    var heard by remember { mutableStateOf<Heard?>(null) }
    var problem by remember { mutableStateOf("") }
    val before = desk.quiet(desk.home.address)

    fun start() {
        problem = ""; heard = null; slices.clear(); listening = true
        job = scope.launch {
            try {
                Sound.listen(context).collect { slices += it }
                val result = Sound.summary(slices)
                heard = result
                desk.keep(Reading(desk.home.address, result.level, result.peak, result.bursts, System.currentTimeMillis()))
            } catch (stop: CancellationException) { throw stop } catch (other: Exception) {
                problem = "The microphone didn’t start. Another app may be using it. Close it and try again."
            } finally { listening = false }
        }
    }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { if (it) start() else problem = "Allow the microphone to measure the room. Nothing is recorded." }
    DisposableEffect(Unit) { onDispose { job?.cancel() } }

    val now = if (listening) slices.takeLast(5).let { if (it.isEmpty()) null else it.average().roundToInt() } else heard?.level
    val size by animateFloatAsState(((slices.lastOrNull()?.takeIf { listening } ?: now?.toDouble() ?: 30.0).toFloat() - 20f).coerceIn(0f, 70f) / 70f, spring(0.7f, 120f), label = "level")
    val left = Sound.SECONDS - slices.size / Sound.SLICES_A_SECOND

    Column(Modifier.fillMaxSize().background(Ink.night).statusBarsPadding().navigationBarsPadding().padding(horizontal = 22.dp, vertical = 12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Row(Modifier.fillMaxWidth()) { Round(Icons.AutoMirrored.Rounded.ArrowBack, "Back", dark = true, onClick = back) }
        Box(Modifier.weight(1f).fillMaxWidth(), Alignment.Center) {
            Canvas(Modifier.size(300.dp).clearAndSetSemantics {}) {
                val middle = Offset(this.size.width / 2, this.size.height / 2)
                val most = this.size.width / 2
                for (ring in 1..4) drawCircle(Color.White.copy(0.07f), most * ring / 4, middle, style = Stroke(1.dp.toPx()))
                drawCircle(Ink.lamp.copy(0.16f), most * (0.34f + 0.66f * size), middle)
                drawCircle(Ink.lamp.copy(0.28f), most * (0.3f + 0.45f * size), middle)
                drawCircle(Ink.deep, most * 0.3f, middle)
            }
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text((now ?: before?.level)?.toString() ?: "?", color = Color.White.copy(if (now == null) 0.6f else 1f), style = type.displayLarge)
                Text("decibels", color = Color.White.copy(0.75f), style = type.labelMedium)
            }
        }
        Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp), Alignment.CenterHorizontally) {
            val result = heard
            Text(when { listening -> "Listening. Stand still."; result != null -> "${Sound.name(result.level)}, ${Sound.like(result.level)}"; else -> "How loud is it here?" }, color = Color.White, style = type.headlineMedium, textAlign = TextAlign.Center)
            Text(when {
                listening -> "$left second${if (left == 1) "" else "s"} to go"
                result != null -> "Loudest moment ${result.peak} decibels." + when (result.bursts) { 0 -> " Nothing stood out."; 1 -> " One sound stood out."; else -> " ${result.bursts} sounds stood out." }
                before != null -> "Last time here: ${before.level} decibels, ${Sound.name(before.level).lowercase()}. ${whenIt(before.at)}."
                else -> "A listing never mentions the road behind the fence. Listen in the bedroom, then again with a window open."
            }, color = Color.White.copy(0.82f), style = type.bodyLarge, textAlign = TextAlign.Center)
            Canvas(Modifier.fillMaxWidth().height(56.dp).clearAndSetSemantics {}) {
                val count = Sound.SECONDS * Sound.SLICES_A_SECOND
                val step = this.size.width / count
                for (i in 0 until count) {
                    val level = slices.getOrNull(i)
                    val tall = if (level == null) 3.dp.toPx() else (3.dp.toPx() + (this.size.height - 3.dp.toPx()) * ((level - 20) / 70).coerceIn(0.0, 1.0).toFloat())
                    drawRoundRect(if (level == null) Color.White.copy(0.2f) else Ink.lamp, Offset(i * step + step * 0.2f, (this.size.height - tall) / 2), Size(step * 0.6f, tall), CornerRadius(step))
                }
            }
            if (problem.isNotEmpty()) Text(problem, color = Ink.lamp, style = type.bodyMedium, textAlign = TextAlign.Center)
            Press(if (listening) "Stop" else if (result != null) "Listen again" else "Listen for ${Sound.SECONDS} seconds", icon = Icons.Rounded.GraphicEq, hot = !listening, dark = listening) {
                if (listening) { job?.cancel(); slices.clear() } else if (context.allowed(Manifest.permission.RECORD_AUDIO)) start() else ask.launch(Manifest.permission.RECORD_AUDIO)
            }
            Text("Nothing is recorded. The phone only measures how loud it is, and keeps the number for ${desk.home.address}. Phones differ by a few decibels, so use it to compare rooms and homes.", color = Color.White.copy(0.7f), style = type.labelSmall, textAlign = TextAlign.Center)
        }
    }
}
