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
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.view.LifecycleCameraController
import androidx.camera.view.PreviewView
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.Canvas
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
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.MicOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.util.concurrent.Executors
import kotlin.math.abs
import kotlin.math.atan2

fun android.content.Context.allowed(what: String) = ContextCompat.checkSelfPermission(this, what) == PackageManager.PERMISSION_GRANTED

/** A tour: the voice runs while photos are taken, and each photo remembers its second. Without the camera it's a voice note. */
@Composable
fun CaptureScreen(desk: Desk, voiceOnly: Boolean, back: () -> Unit, done: (String) -> Unit) {
    val context = LocalContext.current
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    val needed = if (voiceOnly) arrayOf(Manifest.permission.RECORD_AUDIO) else arrayOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO)
    var camera by remember { mutableStateOf(context.allowed(Manifest.permission.CAMERA)) }
    var voice by remember { mutableStateOf(context.allowed(Manifest.permission.RECORD_AUDIO)) }
    var answered by remember { mutableStateOf(needed.all { context.allowed(it) }) }
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { camera = context.allowed(Manifest.permission.CAMERA); voice = context.allowed(Manifest.permission.RECORD_AUDIO); answered = true }
    LaunchedEffect(Unit) { if (!answered) permission.launch(needed) }

    var recorder by remember { mutableStateOf<Recorder?>(null) }
    var seconds by remember { mutableFloatStateOf(0f) }
    val shots = remember { mutableStateListOf<Shot>() }
    var room by remember { mutableStateOf(rooms[0]) }
    var problem by remember { mutableStateOf("") }
    var leaving by remember { mutableStateOf(false) }
    var saving by remember { mutableStateOf(false) }
    val flash = remember { Animatable(0f) }
    val view = LocalView.current
    DisposableEffect(recorder != null) { view.keepScreenOn = recorder != null; onDispose { view.keepScreenOn = false } }

    fun start() {
        problem = ""
        val made = Recorder(context, desk.moments.file("m4a"))
        try { made.start(); recorder = made; haptic.performHapticFeedback(HapticFeedbackType.LongPress) } catch (_: Exception) { 
            // A tour goes on without the voice, so nobody stands in a house with a camera that won't shoot.
            if (!voiceOnly) voice = false
            problem = "The microphone didn’t start. Another app may be using it." + if (voiceOnly) " Close it and try again." else " You can still take photos."
        }
    }
    fun drop() { recorder?.let { it.stop(); it.file.delete() }; recorder = null; shots.forEach { File(it.file).delete() }; shots.clear() }
    fun finish() {
        val made = recorder
        val length = made?.stop()
        recorder = null
        if (length == null && shots.isEmpty()) { problem = "That was too short to keep. Tap to record again."; seconds = 0f; return }
        val id = newId()
        val title = when { voiceOnly -> "Voice note, ${room.takeIf { it != "Other" } ?: "general"}"; else -> "Tour of ${desk.home.address}" }
        desk.moments.add(Moment(id, title, System.currentTimeMillis(), length ?: 0f, if (length == null) "" else made.file.path, made?.let { bars(it.levels.toList()) }.orEmpty(), shots.toList(), place = desk.home.address))
        haptic.performHapticFeedback(HapticFeedbackType.LongPress)
        done(id)
    }
    // Leaving the app ends the recording and keeps it: Android silences a microphone in the background anyway.
    val owner = LocalLifecycleOwner.current
    DisposableEffect(owner) {
        val watch = LifecycleEventObserver { _, event -> if (event == Lifecycle.Event.ON_STOP && recorder != null) finish() }
        owner.lifecycle.addObserver(watch)
        onDispose { owner.lifecycle.removeObserver(watch); recorder?.let { it.stop(); it.file.delete() } }
    }
    LaunchedEffect(recorder) { while (recorder != null) { recorder?.listen(); seconds = recorder?.seconds ?: 0f; if (seconds > 360) finish(); delay(90) } }
    fun leave() { if (recorder != null || shots.isNotEmpty()) leaving = true else back() }
    BackHandler { leave() }

    Box(Modifier.fillMaxSize().background(Ink.night)) {
        val controller = remember { LifecycleCameraController(context).apply { cameraSelector = CameraSelector.DEFAULT_BACK_CAMERA; imageCaptureMode = ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY } }
        var light by remember { mutableFloatStateOf(0.5f) }
        if (!voiceOnly && camera) {
            CameraPicture(controller) { light += (it - light) * 0.15f }
            LevelLine()
        }
        Box(Modifier.fillMaxSize().background(Brush.verticalGradient(0f to Ink.night.copy(0.75f), 0.22f to Color.Transparent, 0.55f to Color.Transparent, 0.8f to Ink.night.copy(0.85f), 1f to Ink.night)))
        if (flash.value > 0) Box(Modifier.fillMaxSize().graphicsLayer { alpha = flash.value }.background(Color.White))

        Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().padding(vertical = 10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                Round(Icons.Rounded.Close, "Close", dark = true) { leave() }
                Row(Modifier.clip(CircleShape).background(Ink.night.copy(0.6f)).padding(horizontal = 16.dp, vertical = 9.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                    if (recorder != null) Box(Modifier.size(10.dp).clip(CircleShape).background(Color(0xFFFF5147)))
                    Text(if (recorder != null) clock(seconds) else if (voiceOnly) "Voice note" else "Tour", color = Color.White, style = type.labelLarge)
                }
                Box(Modifier.size(48.dp)) { shots.lastOrNull()?.let { last -> rememberPicture(last.file, 300)?.let { Image(it, "Last photo", Modifier.fillMaxSize().clip(CircleShape).border(2.dp, Color.White, CircleShape), contentScale = ContentScale.Crop) } } }
            }
            val advice = when {
                problem.isNotEmpty() -> problem
                voiceOnly || !camera -> ""
                light < 0.2f -> "It’s dark in here. Open the curtains or switch on a lamp."
                light > 0.85f -> "Very bright. Turn a little away from the window."
                recorder == null && shots.isEmpty() && voice -> "Tap the round button, start talking, and shoot as you walk."
                else -> ""
            }
            if (advice.isNotEmpty()) Text(advice, Modifier.padding(16.dp).clip(RoundedCornerShape(16.dp)).background(Ink.night.copy(0.6f)).padding(horizontal = 16.dp, vertical = 10.dp), color = Color.White, style = type.bodyMedium, textAlign = TextAlign.Center)

            if (voiceOnly || (answered && !camera)) Column(Modifier.weight(1f).padding(horizontal = 28.dp), Arrangement.Center, Alignment.CenterHorizontally) {
                val blocked = if (voiceOnly) !voice else !camera
                if (answered && blocked) {
                    Text(if (voiceOnly) "The microphone is off for this app." else "The camera is off for this app.", color = Color.White, style = type.headlineMedium, textAlign = TextAlign.Center)
                    Text("Allow it in the phone’s settings, then come back here.", Modifier.padding(vertical = 12.dp), color = Color.White.copy(0.8f), textAlign = TextAlign.Center)
                    Press("Open settings", dark = true) { openSettings(context) }
                } else {
                    val live = recorder?.levels
                    if (live == null) Text("What do you want to remember?", color = Color.White, style = type.headlineLarge, textAlign = TextAlign.Center)
                    else Wave(live.takeLast(46).let { List(46 - it.size) { 0.04f } + it }, 1f, Modifier.fillMaxWidth().height(170.dp), dark = true)
                }
            } else Box(Modifier.weight(1f))

            Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp), Arrangement.spacedBy(8.dp)) { for (name in rooms) Chip(name, name == room, dark = true) { room = name } }
            if (recorder != null && !voiceOnly) Wave(recorder!!.levels.takeLast(60).let { List(60 - it.size) { 0.04f } + it }, 1f, Modifier.fillMaxWidth().height(44.dp).padding(horizontal = 20.dp, vertical = 4.dp), dark = true)
            else Box(Modifier.height(if (voiceOnly) 18.dp else 44.dp))

            Row(Modifier.fillMaxWidth().padding(horizontal = 26.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                Box(Modifier.size(width = 92.dp, height = 50.dp), Alignment.CenterStart) { if (shots.isNotEmpty()) Text("${shots.size} photo${if (shots.size == 1) "" else "s"}", color = Color.White, style = type.labelLarge) else if (answered && !voice) Icon(Icons.Rounded.MicOff, "The microphone is off, so this tour has no voice", tint = Color.White) }
                Shutter(recording = recorder != null, voiceOnly = voiceOnly) {
                    when {
                        voiceOnly -> if (recorder != null) finish() else if (voice) start()
                        !camera -> {}
                        recorder == null && voice && shots.isEmpty() -> start()
                        !saving -> {
                            saving = true
                            haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                            scope.launch { flash.snapTo(0.7f); flash.animateTo(0f) }
                            val at = recorder?.seconds ?: 0f
                            val place = room
                            val raw = File(context.cacheDir, "${newId()}.jpg")
                            fun failed() { saving = false; problem = "That photo didn’t work. Try once more." }
                            controller.takePicture(ImageCapture.OutputFileOptions.Builder(raw).build(), ContextCompat.getMainExecutor(context), object : ImageCapture.OnImageSavedCallback {
                                override fun onImageSaved(output: ImageCapture.OutputFileResults) {
                                    scope.launch {
                                        // Written again, turned upright: the camera's own details, such as place and time, are left out.
                                        val file = desk.moments.file("jpg")
                                        val kept = withContext(Dispatchers.IO) { runCatching { file.writeBytes(jpeg(upright(raw.readBytes(), 2400)!!, 90)) }.isSuccess.also { raw.delete() } }
                                        if (kept) { shots += Shot(newId(), file.path, at, place); saving = false; problem = "" } else failed()
                                    }
                                }
                                override fun onError(exception: ImageCaptureException) = failed()
                            })
                        }
                    }
                }
                Box(Modifier.size(width = 92.dp, height = 50.dp), Alignment.CenterEnd) { if (!voiceOnly && (recorder != null || shots.isNotEmpty())) Press("Done", hot = true, enabled = !saving) { finish() } }
            }
        }
    }
    if (leaving) AlertDialog({ leaving = false }, { TextButton({ leaving = false; finish() }) { Text("Keep it") } }, dismissButton = { TextButton({ leaving = false; drop(); back() }) { Text("Delete", color = Ink.bad) } }, title = { Text("Keep this recording?") }, text = { Text("You can still finish it, or delete it for good.") })
}

@Composable
private fun Shutter(recording: Boolean, voiceOnly: Boolean, press: () -> Unit) {
    val inner by animateFloatAsState(if (recording && voiceOnly) 0.42f else if (recording) 0.86f else 0.78f, label = "shutter")
    val label = when { voiceOnly && recording -> "Stop and keep"; voiceOnly -> "Record"; recording -> "Take a photo"; else -> "Start, or take a photo" }
    Box(Modifier.size(84.dp).clip(CircleShape).border(4.dp, Color.White, CircleShape).clickable(role = Role.Button, onClick = press).semantics { contentDescription = label }, Alignment.Center) {
        Box(Modifier.fillMaxSize(inner).clip(if (recording && voiceOnly) RoundedCornerShape(8.dp) else CircleShape).background(if (recording && !voiceOnly) Brush.linearGradient(listOf(Color.White, Color.White)) else Ink.brand))
    }
}

/** The live camera. [light] gets the average brightness, 0 to 1. */
@Composable
fun CameraPicture(controller: LifecycleCameraController, light: ((Float) -> Unit)? = null) {
    val owner = LocalLifecycleOwner.current
    val main = ContextCompat.getMainExecutor(LocalContext.current)
    val work = remember { Executors.newSingleThreadExecutor() }
    DisposableEffect(controller) {
        if (light != null) controller.setImageAnalysisAnalyzer(work, ImageAnalysis.Analyzer { image ->
            image.use {
                val plane = it.planes[0]
                val data = plane.buffer
                var sum = 0L
                var n = 0
                var i = 0
                while (i < data.limit()) { sum += data.get(i).toInt() and 0xff; n++; i += 997 }
                if (n > 0) { val value = sum / n / 255f; main.execute { light(value) } }
            }
        })
        controller.bindToLifecycle(owner)
        onDispose { controller.clearImageAnalysisAnalyzer(); controller.unbind(); work.shutdown() }
    }
    AndroidView({ PreviewView(it).apply { scaleType = PreviewView.ScaleType.FILL_CENTER; implementationMode = PreviewView.ImplementationMode.COMPATIBLE; this.controller = controller } }, Modifier.fillMaxSize())
}

/** A line that turns gold and ticks when the phone is level: crooked walls are the first thing people see in a listing photo. */
@Composable
private fun LevelLine() {
    val context = LocalContext.current
    val haptic = LocalHapticFeedback.current
    var roll by remember { mutableFloatStateOf(0f) }
    var shown by remember { mutableStateOf(false) }
    DisposableEffect(Unit) {
        val sensors = context.getSystemService(SensorManager::class.java)
        val listener = object : SensorEventListener {
            override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
            override fun onSensorChanged(event: SensorEvent) {
                val (x, y, z) = event.values
                shown = abs(z) < 7 // not when the phone looks at the floor
                val now = Math.toDegrees(atan2(x.toDouble(), y.toDouble())).toFloat()
                roll += ((if (abs(now) > 45) 0f else now) - roll) * 0.25f
            }
        }
        sensors.getDefaultSensor(Sensor.TYPE_GRAVITY)?.let { sensors.registerListener(listener, it, SensorManager.SENSOR_DELAY_UI) }
        onDispose { sensors.unregisterListener(listener) }
    }
    val level = abs(roll) < 1f
    LaunchedEffect(level) { if (level && shown) haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove) }
    if (shown) Canvas(Modifier.fillMaxSize()) {
        val middle = Offset(size.width / 2, size.height * 0.45f)
        val half = size.width * 0.17f
        val gap = size.width * 0.21f
        val color = if (level) Ink.lamp else Color.White
        val wide = (if (level) 3.dp else 2.dp).toPx()
        for (side in listOf(-1f, 1f)) drawLine(Color.White.copy(0.45f), middle + Offset(side * gap, 0f), middle + Offset(side * (gap + half * 0.6f), 0f), 1.5.dp.toPx(), StrokeCap.Round)
        val turn = Math.toRadians(roll.toDouble())
        val arm = Offset(kotlin.math.cos(turn).toFloat(), kotlin.math.sin(turn).toFloat()) * half
        drawLine(color, middle - arm, middle + arm, wide, StrokeCap.Round)
    }
}
