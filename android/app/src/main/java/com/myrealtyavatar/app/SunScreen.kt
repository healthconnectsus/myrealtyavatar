package com.myrealtyavatar.app

import android.Manifest
import android.content.Context
import android.hardware.GeomagneticField
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.location.LocationManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.view.LifecycleCameraController
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.MyLocation
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.roundToInt
import kotlin.math.sin

/** Which way the back of the phone looks: three directions in the world (east, north, up). */
private class View(val right: FloatArray, val up: FloatArray, val ahead: FloatArray) {
    val heading get() = Math.toDegrees(atan2(ahead[0], ahead[1]).toDouble()).mod(360.0)
    companion object {
        fun of(heading: Double, tilt: Double): View {
            val h = heading * PI / 180; val t = tilt * PI / 180
            return View(floatArrayOf(cos(h).toFloat(), -sin(h).toFloat(), 0f), floatArrayOf((-sin(t) * sin(h)).toFloat(), (-sin(t) * cos(h)).toFloat(), cos(t).toFloat()), floatArrayOf((cos(t) * sin(h)).toFloat(), (cos(t) * cos(h)).toFloat(), sin(t).toFloat()))
        }
    }
}

/** Where a point in the sky lands on the screen, or null when it's behind. [focal] is the focal length in screen pixels. */
private fun View.place(azimuth: Double, altitude: Double, focal: Float, size: Size): Offset? {
    val a = azimuth * PI / 180; val h = altitude * PI / 180
    val v = floatArrayOf((cos(h) * sin(a)).toFloat(), (cos(h) * cos(a)).toFloat(), sin(h).toFloat())
    fun dot(w: FloatArray) = v[0] * w[0] + v[1] * w[1] + v[2] * w[2]
    val depth = dot(ahead)
    if (depth < 0.12f) return null
    return Offset(size.width / 2 + focal * dot(right) / depth, size.height / 2 - focal * dot(up) / depth)
}

/** The lens: focal length over the short and long side of the sensor. */
private fun lens(context: Context): Pair<Float, Float> = runCatching {
    val cameras = context.getSystemService(CameraManager::class.java)
    val id = cameras.cameraIdList.first { cameras.getCameraCharacteristics(it).get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_BACK }
    val facts = cameras.getCameraCharacteristics(id)
    val focal = facts.get(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS)!!.first()
    val plate = facts.get(CameraCharacteristics.SENSOR_INFO_PHYSICAL_SIZE)!!
    focal / minOf(plate.width, plate.height) to focal / max(plate.width, plate.height)
}.getOrNull()?.takeIf { it.first in 0.3f..4f } ?: (1.0f to 0.75f)

/** The sun's path over the live camera, for today and for the longest and shortest day. Point the phone at a window and read how long the sun comes in. */
@Composable
fun SunScreen(desk: Desk, back: () -> Unit) {
    val context = LocalContext.current
    val area = areaFor(desk.home.city)
    var here by remember { mutableStateOf<Pair<Double, Double>?>(null) }
    val lat = here?.first ?: area.lat
    val lon = here?.second ?: area.lon
    val zone = if (here != null) ZoneId.systemDefault() else ZoneId.of(area.zone)

    var camera by remember { mutableStateOf(context.allowed(Manifest.permission.CAMERA)) }
    val askCamera = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { camera = it }
    LaunchedEffect(Unit) { if (!camera) askCamera.launch(Manifest.permission.CAMERA) }
    fun locate() {
        val places = context.getSystemService(LocationManager::class.java)
        try {
            here = places.getProviders(true).mapNotNull { places.getLastKnownLocation(it) }.maxByOrNull { it.time }?.let { it.latitude to it.longitude }
            if (here == null && places.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) LocationManagerCompat.getCurrentLocation(places, LocationManager.NETWORK_PROVIDER, null as android.os.CancellationSignal?, ContextCompat.getMainExecutor(context)) { found -> if (found != null) here = found.latitude to found.longitude }
        } catch (_: SecurityException) {}
    }
    val askPlace = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { if (it) locate() }
    LaunchedEffect(Unit) { if (context.allowed(Manifest.permission.ACCESS_COARSE_LOCATION)) locate() }

    // The compass points to magnetic north; the map to the true one.
    val offset = remember(lat, lon) { GeomagneticField(lat.toFloat(), lon.toFloat(), 0f, System.currentTimeMillis()).declination }
    var sensed by remember { mutableStateOf<View?>(null) }
    var steady by remember { mutableStateOf(true) }
    var turned by remember { mutableStateOf(Offset(180f, 28f)) }
    DisposableEffect(offset) {
        val sensors = context.getSystemService(SensorManager::class.java)
        val sensor = sensors.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)
        val listener = object : SensorEventListener {
            val matrix = FloatArray(9)
            override fun onAccuracyChanged(which: Sensor?, accuracy: Int) { steady = accuracy >= SensorManager.SENSOR_STATUS_ACCURACY_MEDIUM }
            override fun onSensorChanged(event: SensorEvent) {
                SensorManager.getRotationMatrixFromVector(matrix, event.values.copyOf(minOf(4, event.values.size)))
                val turn = Math.toRadians(offset.toDouble()); val c = cos(turn).toFloat(); val s = sin(turn).toFloat()
                fun axis(i: Int, sign: Float): FloatArray { val e = matrix[i]; val n = matrix[i + 3]; return floatArrayOf(sign * (e * c + n * s), sign * (n * c - e * s), sign * matrix[i + 6]) }
                sensed = View(axis(0, 1f), axis(1, 1f), axis(2, -1f))
            }
        }
        if (sensor != null) sensors.registerListener(listener, sensor, SensorManager.SENSOR_DELAY_UI)
        onDispose { sensors.unregisterListener(listener) }
    }
    // Only the drawing follows every movement; the words below change with the heading, in steps of two degrees.
    fun view() = sensed ?: View.of(turned.x.toDouble(), turned.y.toDouble())
    val facing by remember { derivedStateOf { ((sensed ?: View.of(turned.x.toDouble(), turned.y.toDouble())).heading / 2).roundToInt() * 2.0 } }
    val compass by remember { derivedStateOf { sensed != null } }

    val date = remember(zone) { LocalDate.now(zone) }
    val (longest, shortest) = remember(date, lat) { Sun.solstices(date.year, lat) }
    val today = remember(date, lat, lon, zone) { Sun.day(date, lat, lon, zone, 5) }
    val june = remember(date, lat, lon, zone) { Sun.day(longest, lat, lon, zone, 10) }
    val december = remember(date, lat, lon, zone) { Sun.day(shortest, lat, lon, zone, 10) }
    var minute by remember(zone) { mutableFloatStateOf(LocalTime.now(zone).let { it.hour * 60 + it.minute }.toFloat()) }
    val lens = remember { lens(context) }
    val writer = rememberTextMeasurer()
    val small = type.labelSmall
    val label = type.labelMedium

    Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color(0xFF17456B), Color(0xFF6FA6C4), Color(0xFFE9C9A0), Color(0xFF3A4A3D))))
        .pointerInput(Unit) { detectDragGestures { change, by -> change.consume(); turned = Offset((turned.x - by.x / size.width * 60).mod(360f), (turned.y + by.y / size.height * 80).coerceIn(-40f, 75f)) } }) {
        if (camera) { val controller = remember { LifecycleCameraController(context).apply { cameraSelector = CameraSelector.DEFAULT_BACK_CAMERA } }; CameraPicture(controller) }
        Box(Modifier.fillMaxSize().background(Ink.night.copy(0.18f)))
        Canvas(Modifier.fillMaxSize()) {
            // The preview fills the screen, so the side that is cut decides the scale.
            val view = view()
            val focal = max(size.width * lens.first, size.height * lens.second)
            fun line(points: List<Offset?>, color: Color, width: Float, dash: Boolean = false) {
                val path = Path()
                var pen = false
                for (p in points) { if (p == null || hypot(p.x - size.width / 2, p.y - size.height / 2) > size.height * 3) { pen = false; continue }; if (pen) path.lineTo(p.x, p.y) else path.moveTo(p.x, p.y); pen = true }
                drawPath(path, color, style = Stroke(width, cap = StrokeCap.Round, pathEffect = if (dash) PathEffect.dashPathEffect(floatArrayOf(18f, 16f)) else null))
            }
            fun write(text: String, at: Offset, style: androidx.compose.ui.text.TextStyle, color: Color = Color.White) {
                val shown = writer.measure(text, style)
                val corner = at - Offset(shown.size.width / 2f, shown.size.height / 2f)
                if (corner.x < -shown.size.width || corner.y < -shown.size.height || corner.x > size.width || corner.y > size.height) return
                drawText(shown, color, corner, shadow = androidx.compose.ui.graphics.Shadow(Color.Black.copy(0.6f), Offset.Zero, 10f))
            }
            line((0..360 step 3).map { view.place(it.toDouble(), 0.0, focal, size) }, Color.White.copy(0.55f), 1.5.dp.toPx())
            for (i in 0 until 8) view.place(i * 45.0, 0.0, focal, size)?.let { write(Sun.name(i * 45.0).replaceFirstChar(Char::uppercase), it + Offset(0f, 14.dp.toPx()), label) }
            fun arc(day: List<SunAt>, color: Color, wide: Float, name: String, dash: Boolean) {
                line(day.map { if (it.altitude > -1) view.place(it.azimuth, it.altitude, focal, size) else null }, color, wide, dash)
                if (dash) day.maxBy { it.altitude }.let { top -> view.place(top.azimuth, top.altitude, focal, size)?.let { write(name, it - Offset(0f, 14.dp.toPx()), small, color) } }
            }
            arc(june, Color(0xFFFFE3A8), 2.dp.toPx(), "Longest day", true)
            arc(december, Color(0xFFBFE1FF), 2.dp.toPx(), "Shortest day", true)
            arc(today, Ink.lamp, 4.dp.toPx(), "", false)
            for (sun in today) if (sun.minute % 60 == 0 && sun.altitude > 0) view.place(sun.azimuth, sun.altitude, focal, size)?.let { drawCircle(Color.White, 3.dp.toPx(), it); write(Sun.clock(sun.minute).replace(":00", ""), it + Offset(0f, 15.dp.toPx()), small) }
            val sun = today[(minute.roundToInt() / 5).coerceIn(0, today.lastIndex)]
            if (sun.altitude > -1) view.place(sun.azimuth, sun.altitude, focal, size)?.let {
                drawCircle(Brush.radialGradient(listOf(Color(0xFFFFF4D6), Ink.lamp.copy(0.65f), Color.Transparent), it, 74.dp.toPx()), 74.dp.toPx(), it)
                drawCircle(Color(0xFFFFFBEF), 15.dp.toPx(), it)
            }
        }
        Column(Modifier.fillMaxWidth().background(Brush.verticalGradient(listOf(Ink.night.copy(0.8f), Color.Transparent))).statusBarsPadding().padding(16.dp), Arrangement.spacedBy(6.dp)) {
            Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
                Round(Icons.AutoMirrored.Rounded.ArrowBack, "Back", dark = true, onClick = back)
                Chip(if (here != null) "Your place" else area.short, dark = true, icon = Icons.Rounded.MyLocation) { if (context.allowed(Manifest.permission.ACCESS_COARSE_LOCATION)) locate() else askPlace.launch(Manifest.permission.ACCESS_COARSE_LOCATION) }
            }
            if (!compass) Text("This phone has no compass. Drag to look around.", color = Color.White, style = type.bodyMedium)
            else if (!steady) Text("The compass is unsure. Move the phone in a figure eight.", color = Color.White, style = type.bodyMedium)
        }
        Column(Modifier.align(androidx.compose.ui.Alignment.BottomCenter).fillMaxWidth().background(Brush.verticalGradient(listOf(Color.Transparent, Ink.night.copy(0.88f), Ink.night))).navigationBarsPadding().padding(22.dp, 44.dp, 22.dp, 16.dp), Arrangement.spacedBy(10.dp)) {
            androidx.compose.runtime.CompositionLocalProvider(androidx.compose.material3.LocalContentColor provides Color.White) {
                Text("A window facing ${Sun.name(facing)}", style = type.headlineMedium)
                for ((name, day) in listOf("Today" to today, "Longest day" to june, "Shortest day" to december)) Row {
                    val hours = remember(day, facing) { Sun.through(day, facing) }
                    Text(name, Modifier.width(112.dp), color = Color.White.copy(0.75f), style = type.bodyMedium)
                    Text(if (hours.isEmpty()) "No direct sun" else hours.joinToString(" and ") { "${Sun.clock(it.first)} to ${Sun.clock(it.last)}" }, style = type.labelMedium)
                }
                Dial("Move the sun", minute, 0f..1435f, Sun.clock(minute.roundToInt()), dark = true) { minute = it }
                Text("Hold the phone inside, looking out of the window. Trees and buildings in the way aren’t counted, and compasses are often off by a few degrees.", color = Color.White.copy(0.75f), style = type.labelSmall)
            }
        }
    }
}
