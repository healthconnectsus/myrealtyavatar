package com.myrealtyavatar.app

import android.Manifest
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Keyboard
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.PhotoCamera
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.coroutines.flow.first
import androidx.compose.runtime.snapshotFlow

/** How far the phone leans from where it was held, −1 to 1 each way. The room behind the advisor moves with it, like a view through a window. */
@Composable
private fun rememberLean(): Offset {
    val context = LocalContext.current
    var lean by remember { mutableStateOf(Offset.Zero) }
    DisposableEffect(Unit) {
        val sensors = context.getSystemService(SensorManager::class.java)
        var rest: Offset? = null
        val listener = object : SensorEventListener {
            override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
            override fun onSensorChanged(event: SensorEvent) {
                val now = Offset(event.values[0], event.values[1]) / 9.81f
                val base = rest?.let { it + (now - it) * 0.01f } ?: now // the resting place slowly follows the hand
                rest = base
                val to = (now - base) * 2.2f
                lean += (Offset(to.x.coerceIn(-1f, 1f), to.y.coerceIn(-1f, 1f)) - lean) * 0.18f
            }
        }
        sensors.getDefaultSensor(Sensor.TYPE_GRAVITY)?.let { sensors.registerListener(listener, it, SensorManager.SENSOR_DELAY_GAME) }
        onDispose { sensors.unregisterListener(listener) }
    }
    return lean
}

@Composable
fun AskScreen(desk: Desk, begin: String?, open: (Screen) -> Unit) {
    val context = LocalContext.current
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    val stage = remember { Stage() }
    val ears = remember { Ears(context) }
    val who = desk.lines.advisor(desk.advisor)
    var card by remember { mutableStateOf(Card.none) }
    var asked by remember { mutableStateOf("") }
    var reply by remember { mutableStateOf("") }
    var thinking by remember { mutableStateOf(false) }
    var typing by remember { mutableStateOf(false) }
    var hint by remember { mutableStateOf("") }
    val turns = remember { mutableStateListOf<Pair<String, String>>() }
    DisposableEffect(Unit) { onDispose { ears.stop() } }

    suspend fun say(key: String): Boolean {
        desk.voices.prepare(who.id, key)
        return stage.say(who.id, key, desk.lines.text(who.id, key))
    }
    var job by remember { mutableStateOf<Job?>(null) }
    fun hush() { job?.cancel(); thinking = false; ears.stop(); stage.hearing(false); stage.mood(""); stage.hush() }

    fun ask(question: String) {
        val text = question.trim().take(400)
        if (text.isEmpty() || thinking) return
        hush()
        asked = text; reply = ""; hint = ""; typing = false; card = Card.none
        job = scope.launch {
            val order = command(text)
            if (order?.go != null) {
                open(when (order.go) { Go.tour -> Screen.Capture(false); Go.note -> Screen.Capture(true); Go.sun -> Screen.SunFinder; Go.weigh -> Screen.Weigh; Go.quiet -> Screen.Quiet; Go.compare -> Screen.Compare })
                return@launch
            }
            val ready = answer(text, desk.home.mode)
            if (ready != null) {
                stage.mood("thinking")
                withTimeoutOrNull(3000) { desk.voices.prepare(who.id, ready.line) } ?: Unit
                delay(350); stage.mood("")
                card = ready.card
                reply = desk.lines.text(who.id, ready.line)
                turns += "user" to text; turns += "persona" to reply
                if (ready.card != Card.none) stage.look("down")
                say(ready.line)
                return@launch
            }
            thinking = true
            val h = desk.home
            val about = "(I’m ${if (h.mode == Mode.buyer) "looking to buy" else "selling"} a home in ${areaFor(h.city).name}, about ${short(h.price)}.)"
            val said = stage.ask(turns.takeLast(6) + ("user" to "$text\n$about"))
            thinking = false
            when {
                said.status == -1 -> {}
                said.text.isNotEmpty() -> { reply = said.text; turns += "user" to text; turns += "persona" to said.text }
                said.status == 429 -> { reply = "That was a lot of questions. Please come back a little later."; stage.show("concerned") }
                else -> { reply = desk.lines.text(who.id, "fallback"); say("fallback") }
            }
        }
    }
    fun listen() {
        hush()
        card = Card.none; asked = ""; reply = ""; hint = ""
        if (!ears.able) { typing = true; hint = "This phone has no speech service, so type your question."; return }
        haptic.performHapticFeedback(HapticFeedbackType.LongPress)
        stage.mood("listening")
        ears.listen({ stage.mood(""); ask(it) }, { stage.mood(""); hint = it })
    }
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { if (it) listen() else hint = "To talk, allow the microphone in the phone’s settings. You can always type." }
    fun mic() { if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) listen() else permission.launch(Manifest.permission.RECORD_AUDIO) }
    fun switch(step: Int) {
        val all = desk.lines.advisors
        hush()
        card = Card.none; asked = ""; reply = ""
        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
        desk.choose(all[(all.indexOf(who) + step).mod(all.size)].id)
    }

    // A greeting each time an advisor appears. The first time ever, it asks what brings the person here.
    LaunchedEffect(who.id) {
        withTimeoutOrNull(9000) { snapshotFlow { stage.ready }.first { it == who.id } }
        if (begin != null && asked.isEmpty()) return@LaunchedEffect ask(begin)
        if (asked.isNotEmpty() || ears.on || typing) return@LaunchedEffect
        val first = !desk.met
        desk.met = true
        delay(250)
        say(if (first) "welcome" else if (greeted == who.id) return@LaunchedEffect else if (greeted == null) "g_back" else "hello")
        greeted = who.id
    }
    LaunchedEffect(card != Card.none) { stage.small(card != Card.none) }
    LaunchedEffect(ears.level > 0.25f) { stage.hearing(ears.on && ears.level > 0.25f) }
    BackHandler(typing || card != Card.none || reply.isNotEmpty()) { if (typing) typing = false else { hush(); card = Card.none; reply = ""; asked = "" } }

    val lean = rememberLean()
    val lift by animateFloatAsState(if (card != Card.none) 1f else 0f, spring(0.85f, 180f), label = "lift")
    Box(Modifier.fillMaxSize().background(Ink.night)) {
        rememberPicture("asset:house/living-soft.jpg", 1100)?.let {
            Image(it, null, Modifier.fillMaxSize().graphicsLayer { scaleX = 1.16f; scaleY = 1.16f; translationX = lean.x * size.width * 0.07f; translationY = -lean.y * size.height * 0.03f }, contentScale = ContentScale.Crop)
        }
        Box(Modifier.fillMaxSize().pointerInput(who.id) {
            var way = 0f
            detectHorizontalDragGestures(onDragStart = { way = 0f }, onDragEnd = { if (way < -60.dp.toPx()) switch(1) else if (way > 60.dp.toPx()) switch(-1) }) { _, by -> way += by }
        }) {
            StageView(stage, who.id, who.name, Modifier.fillMaxSize().padding(top = 96.dp, bottom = 40.dp).graphicsLayer {
                translationX = -lean.x * size.width * 0.02f
                // With a card open the whole face still fits above it.
                transformOrigin = TransformOrigin(0.5f, 0f)
                translationY = -lift * size.height * 0.058f
                val scale = 1f - lift * 0.42f; scaleX = scale; scaleY = scale
            })
            // The page would take the touches, so a clear sheet lies over it.
            Box(Modifier.fillMaxSize())
        }
        Box(Modifier.fillMaxSize().background(Brush.verticalGradient(0f to Ink.night.copy(0.72f), 0.2f to Color.Transparent, 0.52f to Color.Transparent, 0.86f to Ink.night.copy(0.94f), 1f to Ink.night)))

        Row(Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 18.dp, vertical = 10.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
            Column {
                Text(who.name, color = Color.White, style = type.headlineMedium)
                Text("AI advisor. ${who.focus}", color = Color.White.copy(0.82f), style = type.bodyMedium)
            }
            Row(horizontalArrangement = Arrangement.spacedBy((-8).dp)) {
                for (one in desk.lines.advisors) {
                    val mine = one.id == who.id
                    rememberPicture("asset:avatar/${one.id}.jpg", 320)?.let {
                        Image(it, one.name, Modifier.size(if (mine) 46.dp else 38.dp).clip(CircleShape).background(if (mine) Ink.lamp else Ink.night).padding(2.dp).clip(CircleShape).clickable { if (!mine) { hush(); card = Card.none; asked = ""; reply = ""; desk.choose(one.id) } }, contentScale = ContentScale.Crop, alignment = Alignment.TopCenter)
                    }
                }
            }
        }

        Column(Modifier.align(Alignment.BottomCenter).fillMaxWidth().imePadding().padding(bottom = 12.dp), Arrangement.spacedBy(12.dp)) {
            val words = when { ears.on -> ears.heard.ifEmpty { "I’m listening…" }; thinking -> "Let me think…"; hint.isNotEmpty() -> hint; else -> stage.words.ifEmpty { if (card == Card.none) reply else "" } }
            if (asked.isNotEmpty() && !ears.on && card == Card.none) Text(asked, Modifier.padding(horizontal = 20.dp).clip(RoundedCornerShape(18.dp, 18.dp, 4.dp, 18.dp)).background(Color.White.copy(0.16f)).padding(horizontal = 14.dp, vertical = 8.dp).align(Alignment.End), color = Color.White, style = type.bodyMedium)
            if (words.isNotEmpty()) Text(words, Modifier.fillMaxWidth().padding(horizontal = 24.dp).heightIn(max = 210.dp).verticalScroll(rememberScrollState()).semantics { liveRegion = LiveRegionMode.Polite }, color = Color.White, style = type.titleLarge, textAlign = TextAlign.Center)
            AnimatedVisibility(card != Card.none, enter = slideInVertically(spring(0.8f, 260f)) { it / 2 } + fadeIn(), exit = slideOutVertically { it / 2 } + fadeOut()) {
                // The last card stays on while it slides away.
                val shown = remember { mutableStateOf(card) }.apply { if (card != Card.none) value = card }.value
                Box(Modifier.padding(horizontal = 14.dp)) {
                    Panel(Modifier.heightIn(max = 330.dp).verticalScroll(rememberScrollState())) { FigureCard(shown, desk, open) }
                    Round(Icons.Rounded.Close, "Close", Modifier.align(Alignment.TopEnd).offset(y = (-54).dp), 46.dp, dark = true) { hush(); card = Card.none; reply = ""; asked = "" }
                }
            }
            if (typing) TypeBar({ typing = false }, { ask(it) })
            else {
                if (!ears.on && !thinking && card == Card.none) Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 18.dp), Arrangement.spacedBy(8.dp)) {
                    for (text in suggestions.getValue(desk.home.mode)) Chip(text, dark = true) { ask(text) }
                }
                Row(Modifier.fillMaxWidth().padding(horizontal = 34.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                    Round(Icons.Rounded.Keyboard, "Type a question", size = 54.dp, dark = true) { hush(); hint = ""; typing = true }
                    val swell by animateFloatAsState(if (ears.on) 1.15f + ears.level * 0.6f else 1f, spring(0.6f, 500f), label = "mic")
                    val busy = ears.on || stage.words.isNotEmpty() || thinking
                    Round(if (busy) Icons.Rounded.Stop else Icons.Rounded.Mic, if (ears.on) "Done talking" else if (busy) "Stop" else "Talk to ${who.name}", Modifier.drawBehind { if (ears.on) { drawCircle(Ink.lamp.copy(0.3f), size.minDimension / 2 * swell * 1.25f); drawCircle(Ink.lamp.copy(0.55f), size.minDimension / 2 * swell) } }, 80.dp, hot = true) {
                        if (ears.on) ears.finish() else if (busy) { hush(); thinking = false } else mic()
                    }
                    Round(Icons.Rounded.PhotoCamera, "Start a tour", size = 54.dp, dark = true) { hush(); open(Screen.Capture(false)) }
                }
            }
        }
    }
}
/** Who has said hello since the app was opened. */
private var greeted: String? = null

@Composable
private fun TypeBar(close: () -> Unit, ask: (String) -> Unit) {
    var text by remember { mutableStateOf("") }
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { focus.requestFocus() }
    Column(Modifier.padding(horizontal = 14.dp), Arrangement.spacedBy(8.dp)) {
        Row(Modifier.clip(CircleShape).background(Color.White).padding(6.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
            Round(Icons.Rounded.Close, "Close the keyboard", size = 44.dp, onClick = close)
            BasicTextField(text, { text = it.take(400) }, Modifier.weight(1f).focusRequester(focus).semantics { contentDescription = "Your question" }, textStyle = type.bodyLarge.copy(color = Ink.ink), cursorBrush = SolidColor(Ink.pink), maxLines = 3,
                keyboardOptions = KeyboardOptions(KeyboardCapitalization.Sentences, imeAction = ImeAction.Send), keyboardActions = KeyboardActions(onSend = { ask(text) }),
                decorationBox = { field -> if (text.isEmpty()) Text("Ask about the home, the price, the market", color = Ink.soft, maxLines = 1); field() })
            Round(Icons.AutoMirrored.Rounded.Send, "Ask", size = 44.dp, hot = true) { ask(text) }
        }
        Text("An AI answers, and it can make mistakes. New questions go to My Avatar and Me, so leave out private details.", Modifier.padding(horizontal = 10.dp), color = Color.White.copy(0.8f), style = type.labelSmall)
    }
}
