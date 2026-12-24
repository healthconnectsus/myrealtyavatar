package com.myrealtyavatar.app

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.provider.Settings
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import androidx.core.content.FileProvider
import java.io.File

/** Colors: the navy of the advisors' jackets, the light in the windows at dusk, and the brand's pink to orange for the one thing to press. */
object Ink {
    val night = Color(0xFF0B1A2A)
    val deep = Color(0xFF14304A)
    val ink = Color(0xFF10243A)
    val soft = Color(0xFF54677A)
    val line = Color(0xFFD5DFE7)
    val mist = Color(0xFFF1F5F8)
    val lamp = Color(0xFFFFC874)
    val pink = Color(0xFFD9096F)
    val sea = Color(0xFF1F6E8C)
    val good = Color(0xFF0B7550)
    val bad = Color(0xFFB3261E)
    val brand = Brush.linearGradient(listOf(Color(0xFFE00A7C), Color(0xFFEF3F45), Color(0xFFF1660A)), Offset.Zero, Offset(700f, 200f))
}

@OptIn(androidx.compose.ui.text.ExperimentalTextApi::class)
private val schibsted = FontFamily(listOf(400, 500, 600, 700, 800).map { Font(R.font.schibsted, FontWeight(it), variationSettings = FontVariation.Settings(FontVariation.weight(it))) })

@Composable
fun AppTheme(content: @Composable () -> Unit) {
    val base = TextStyle(fontFamily = schibsted, color = Color.Unspecified)
    fun style(size: Int, weight: Int, line: Double, spacing: Double = 0.0) = base.copy(fontSize = size.sp, fontWeight = FontWeight(weight), lineHeight = line.em, letterSpacing = spacing.em)
    MaterialTheme(
        colorScheme = lightColorScheme(primary = Ink.pink, onPrimary = Color.White, background = Ink.mist, surface = Color.White, onBackground = Ink.ink, onSurface = Ink.ink, onSurfaceVariant = Ink.soft, outline = Ink.line, surfaceContainerHigh = Color.White, error = Ink.bad),
        typography = Typography(
            displayLarge = style(52, 800, 1.0, -0.045), headlineLarge = style(32, 750, 1.08, -0.03), headlineMedium = style(25, 750, 1.12, -0.025), titleLarge = style(20, 700, 1.2, -0.015),
            titleMedium = style(17, 650, 1.3, -0.005), bodyLarge = style(17, 400, 1.45), bodyMedium = style(15, 400, 1.42), labelLarge = style(16, 650, 1.2), labelMedium = style(14, 600, 1.25), labelSmall = style(12, 600, 1.2),
        ),
    ) { CompositionLocalProvider(LocalContentColor provides Ink.ink, LocalTextStyle provides MaterialTheme.typography.bodyLarge, content = content) }
}

val type @Composable get() = MaterialTheme.typography

@Composable
private fun pressed(source: MutableInteractionSource): Float {
    val down by source.collectIsPressedAsState()
    return animateFloatAsState(if (down) 0.95f else 1f, label = "press").value
}

@Composable
fun Press(text: String, modifier: Modifier = Modifier, icon: ImageVector? = null, hot: Boolean = false, dark: Boolean = false, enabled: Boolean = true, onClick: () -> Unit) {
    val source = remember { MutableInteractionSource() }
    val scale = pressed(source)
    val shape = CircleShape
    val fill = if (hot) Modifier.background(Ink.brand, shape) else if (dark) Modifier.background(Color.White.copy(0.14f), shape) else Modifier.background(Color.White, shape).border(1.dp, Ink.line, shape)
    CompositionLocalProvider(LocalContentColor provides if (hot || dark) Color.White else Ink.ink) {
        Row(
            modifier.graphicsLayer { scaleX = scale; scaleY = scale; alpha = if (enabled) 1f else 0.5f }.clip(shape).then(fill).clickable(source, androidx.compose.material3.ripple(), enabled, role = Role.Button, onClick = onClick).defaultMinSize(minHeight = 50.dp).padding(horizontal = 20.dp, vertical = 8.dp),
            Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), Alignment.CenterVertically,
        ) {
            if (icon != null) Icon(icon, null, Modifier.size(22.dp))
            Text(text, style = type.labelLarge)
        }
    }
}

@Composable
fun Round(icon: ImageVector, label: String, modifier: Modifier = Modifier, size: Dp = 48.dp, dark: Boolean = false, hot: Boolean = false, onClick: () -> Unit) {
    val source = remember { MutableInteractionSource() }
    val scale = pressed(source)
    val fill = if (hot) Modifier.background(Ink.brand, CircleShape) else if (dark) Modifier.background(Ink.night.copy(0.55f), CircleShape) else Modifier.background(Color.White, CircleShape).border(1.dp, Ink.line, CircleShape)
    Box(modifier.graphicsLayer { scaleX = scale; scaleY = scale }.size(size).clip(CircleShape).then(fill).clickable(source, androidx.compose.material3.ripple(), role = Role.Button, onClick = onClick), Alignment.Center) {
        Icon(icon, label, Modifier.size(size * 0.46f), tint = if (dark || hot) Color.White else Ink.ink)
    }
}

@Composable
fun Chip(text: String, on: Boolean = false, dark: Boolean = false, icon: ImageVector? = null, onClick: () -> Unit) {
    val shape = CircleShape
    val back = when { on && dark -> Color.White; on -> Ink.ink; dark -> Ink.night.copy(0.55f); else -> Color.White }
    val front = when { on && dark -> Ink.ink; on || dark -> Color.White; else -> Ink.ink }
    Row(Modifier.clip(shape).background(back).border(1.dp, if (dark || on) Color.Transparent else Ink.line, shape).clickable(role = Role.Button, onClick = onClick).defaultMinSize(minHeight = 44.dp).padding(horizontal = 16.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
        if (icon != null) Icon(icon, null, Modifier.size(18.dp), tint = front)
        Text(text, color = front, style = type.labelMedium, maxLines = 1)
    }
}

@Composable
fun Pair2(left: String, right: String, first: Boolean, modifier: Modifier = Modifier, pick: (Boolean) -> Unit) {
    Row(modifier.clip(CircleShape).background(Ink.line.copy(0.6f)).padding(4.dp)) {
        for ((text, mine) in listOf(left to true, right to false)) {
            val on = first == mine
            Box(Modifier.weight(1f).clip(CircleShape).background(if (on) Color.White else Color.Transparent).clickable(role = Role.Tab) { pick(mine) }.defaultMinSize(minHeight = 42.dp), Alignment.Center) { Text(text, style = type.labelMedium, color = if (on) Ink.ink else Ink.soft) }
        }
    }
}

@Composable
fun Dial(label: String, value: Float, range: ClosedFloatingPointRange<Float>, shown: String, steps: Int = 0, dark: Boolean = false, done: () -> Unit = {}, change: (Float) -> Unit) {
    val soft = if (dark) Color.White.copy(0.75f) else Ink.soft
    Column {
        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
            Text(label, color = soft, style = type.bodyMedium)
            Text(shown, style = type.titleMedium)
        }
        Slider(value.coerceIn(range), change, Modifier.semantics { contentDescription = "$label, $shown" }.height(38.dp), valueRange = range, steps = steps, onValueChangeFinished = done,
            colors = SliderDefaults.colors(thumbColor = Ink.pink, activeTrackColor = Ink.pink, inactiveTrackColor = if (dark) Color.White.copy(0.25f) else Ink.line, activeTickColor = Color.Transparent, inactiveTickColor = Color.Transparent))
    }
}

/** A line of figures over time. Touch it to read a point. */
@Composable
fun Chart(points: List<Point>, show: (Double) -> String, day: (Point) -> String, modifier: Modifier = Modifier, dark: Boolean = false, color: Color = if (dark) Ink.lamp else Ink.sea) {
    if (points.size < 2) return
    var picked by remember(points) { mutableStateOf<Int?>(null) }
    val at = picked ?: points.lastIndex
    val low = points.minOf { it.value }
    val high = points.maxOf { it.value }
    val soft = if (dark) Color.White.copy(0.75f) else Ink.soft
    fun index(x: Float, width: Int) = (x / width * points.lastIndex).toInt().coerceIn(0, points.lastIndex)
    Column(modifier) {
        Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(show(points[at].value), style = type.headlineMedium)
            Text(day(points[at]), color = soft, style = type.bodyMedium, modifier = Modifier.padding(bottom = 2.dp))
        }
        Canvas(Modifier.fillMaxWidth().height(116.dp).padding(vertical = 10.dp)
            .semantics { contentDescription = "Chart from ${show(points.first().value)}, ${day(points.first())}, to ${show(points.last().value)}, ${day(points.last())}" }
            .pointerInput(points) { detectTapGestures { picked = index(it.x, size.width) } }
            .pointerInput(points) { detectHorizontalDragGestures(onDragEnd = { picked = null }) { change, _ -> picked = index(change.position.x, size.width) } }) {
            val span = (high - low).takeIf { it > 0 } ?: 1.0
            fun x(i: Int) = i * size.width / points.lastIndex
            fun y(v: Double) = (size.height * (1 - (v - low) / span)).toFloat()
            val line = Path().apply { points.forEachIndexed { i, p -> if (i == 0) moveTo(0f, y(p.value)) else lineTo(x(i), y(p.value)) } }
            val under = Path().apply { addPath(line); lineTo(size.width, size.height + 10); lineTo(0f, size.height + 10); close() }
            drawPath(under, Brush.verticalGradient(listOf(color.copy(0.28f), color.copy(0f))))
            drawPath(line, color, style = Stroke(2.5.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
            val dot = Offset(x(at), y(points[at].value))
            if (picked != null) drawLine(soft.copy(0.5f), Offset(dot.x, 0f), Offset(dot.x, size.height), 1.dp.toPx())
            drawCircle(if (dark) Ink.night else Color.White, 7.dp.toPx(), dot)
            drawCircle(color, 5.dp.toPx(), dot)
        }
        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
            Text("Lowest ${show(low)}", color = soft, style = type.labelSmall)
            Text("Highest ${show(high)}", color = soft, style = type.labelSmall)
        }
    }
}

/** The voice, drawn. Drag along it to move through the recording; marks show where photos were taken. */
@Composable
fun Wave(levels: List<Float>, progress: Float, modifier: Modifier = Modifier, marks: List<Float> = emptyList(), dark: Boolean = false, seek: ((Float) -> Unit)? = null) {
    val past = if (dark) Ink.lamp else Ink.pink
    val next = if (dark) Color.White.copy(0.4f) else Color(0xFFAFC0CD)
    val touch = if (seek == null) Modifier else Modifier
        .pointerInput(Unit) { detectTapGestures { seek((it.x / size.width).coerceIn(0f, 1f)) } }
        .pointerInput(Unit) { detectHorizontalDragGestures { change, _ -> seek((change.position.x / size.width).coerceIn(0f, 1f)) } }
    Canvas(modifier.then(touch)) {
        if (levels.isEmpty()) return@Canvas
        val step = size.width / levels.size
        val top = if (marks.isEmpty()) 0f else 12.dp.toPx()
        val tall = size.height - top
        levels.forEachIndexed { i, level ->
            val h = (tall * level).coerceAtLeast(3.dp.toPx())
            drawRoundRect(if ((i + 0.5f) / levels.size <= progress) past else next, Offset(i * step + step * 0.18f, top + (tall - h) / 2), Size(step * 0.64f, h), CornerRadius(step))
        }
        for (mark in marks) drawCircle(if (dark) Color.White else Ink.ink, 3.5.dp.toPx(), Offset((mark * size.width).coerceIn(4.dp.toPx(), size.width - 4.dp.toPx()), 4.dp.toPx()))
    }
}

@Composable
fun Row2(modifier: Modifier = Modifier, content: @Composable RowScope.() -> Unit) = Row(modifier, Arrangement.spacedBy(10.dp), Alignment.CenterVertically, content)

@Composable
fun Panel(modifier: Modifier = Modifier, dark: Boolean = false, content: @Composable () -> Unit) {
    CompositionLocalProvider(LocalContentColor provides if (dark) Color.White else Ink.ink) {
        Column(modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(if (dark) Ink.deep else Color.White).padding(20.dp), Arrangement.spacedBy(10.dp)) { content() }
    }
}

fun clock(seconds: Float) = "${seconds.toInt() / 60}:${"%02d".format(seconds.toInt() % 60)}"

tailrec fun Context.activity(): Activity? = this as? Activity ?: (this as? ContextWrapper)?.baseContext?.activity()

/** Hands files to whichever app the person picks. */
fun shareFiles(context: Context, files: List<File>, mime: String, words: String) {
    val links = ArrayList(files.map { FileProvider.getUriForFile(context, "${context.packageName}.files", it) })
    val intent = Intent(if (links.size == 1) Intent.ACTION_SEND else Intent.ACTION_SEND_MULTIPLE).apply {
        type = mime
        if (links.size == 1) putExtra(Intent.EXTRA_STREAM, links[0]) else putParcelableArrayListExtra(Intent.EXTRA_STREAM, links)
        putExtra(Intent.EXTRA_TEXT, words)
        clipData = android.content.ClipData.newUri(context.contentResolver, "", links[0]).apply { links.drop(1).forEach { addItem(android.content.ClipData.Item(it)) } }
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
    context.startActivity(Intent.createChooser(intent, null).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
}
fun shareText(context: Context, words: String) = context.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, words), null).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
fun outbox(context: Context, name: String) = File(File(context.cacheDir, "outbox").apply { mkdirs() }, name)
fun sharePicture(context: Context, bitmap: Bitmap, name: String, words: String) = shareFiles(context, listOf(outbox(context, name).also { file -> file.outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) } }), "image/png", words)

fun openSettings(context: Context) = try {
    context.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
} catch (_: ActivityNotFoundException) {}
