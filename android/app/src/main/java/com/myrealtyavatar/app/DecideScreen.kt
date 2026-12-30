package com.myrealtyavatar.app

import android.graphics.Bitmap
import android.graphics.Paint
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.VolumeUp
import androidx.compose.material.icons.rounded.Balance
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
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
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.content.res.ResourcesCompat
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.ViewColumn
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin

@Composable
fun DecideScreen(desk: Desk, open: (Screen) -> Unit) {
    val home = desk.home
    val market = desk.market
    val scope = rememberCoroutineScope()
    var editing by remember { mutableStateOf(false) }
    var making by remember { mutableStateOf(false) }
    val context = androidx.compose.ui.platform.LocalContext.current
    fun change(next: Home) = desk.change(next)
    fun tell() { scope.launch { runCatching { desk.team.push() } } }

    Column(Modifier.fillMaxSize().statusBarsPadding().verticalScroll(rememberScrollState())) {
        Column(Modifier.padding(horizontal = 20.dp, vertical = 16.dp), Arrangement.spacedBy(14.dp)) {
            Pair2("I’m buying", "I’m selling", home.mode == Mode.buyer, Modifier.fillMaxWidth()) { change(home.copy(mode = if (it) Mode.buyer else Mode.seller)); tell() }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(home.address, style = type.headlineMedium)
                    Text("${home.city}. ${home.beds} bed, ${"%.1f".format(home.baths).removeSuffix(".0")} bath, ${"%,.0f".format(home.sqft)} sq ft" + if (home.sample) ". Sample home" else "", color = Ink.soft, style = type.bodyMedium)
                }
                Round(Icons.Rounded.Edit, "Change the home") { editing = true }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Press(if (desk.homes.size > 1) "${desk.homes.size} homes" else "Compare", Modifier.weight(1f), Icons.Rounded.ViewColumn) { open(Screen.Compare) }
                Press(if (making) "Writing…" else "Send a brief", Modifier.weight(1f), Icons.Rounded.Description, enabled = !making) {
                    making = true
                    scope.launch {
                        val file = runCatching { withContext(Dispatchers.Default) { brief(context, desk) } }.getOrNull()
                        making = false
                        if (file != null) shareFiles(context, listOf(file), "application/pdf", "${home.address}: the figures, the market and what we saw. Made with MyRealtyAvatar.")
                    }
                }
            }
        }
        Column(Modifier.fillMaxWidth().background(Ink.deep).padding(20.dp), Arrangement.spacedBy(12.dp), Alignment.CenterHorizontally) {
            val votes = desk.votes.values.toList()
            Scale(desk.votes.toMap(), Modifier.fillMaxWidth().height(170.dp))
            val questions = rounds(home, market, 0, 0, 0).size
            Text(when { votes.isEmpty() -> "What does your gut say?"; votes.size < questions -> "${votes.size} of $questions weighed"; else -> verdict(votes, home.mode).title }, color = Color.White, style = type.headlineMedium, textAlign = TextAlign.Center)
            if (votes.isEmpty()) Text("Two advisors argue both sides with the same numbers. You decide which one weighs more.", color = Color.White.copy(0.82f), style = type.bodyMedium, textAlign = TextAlign.Center)
            Press(if (votes.isEmpty()) "Weigh it" else if (votes.size < questions) "Go on" else "See my answer", icon = Icons.Rounded.Balance, hot = true) { open(Screen.Weigh) }
        }
        Column(Modifier.padding(horizontal = 16.dp, vertical = 20.dp), Arrangement.spacedBy(14.dp)) {
            Panel { YourLine(home, market.rate) { change(home.copy(price = it)) } }
            Panel { if (home.mode == Mode.buyer) PaymentFigure(home.price, market.rate) else FigureCard(Card.net, desk, open) }
            Panel { Text(if (home.mode == Mode.buyer) "Rent or buy" else "Rent it out or sell", style = type.titleMedium, color = Ink.soft); RentFigure(home, market.rate) { change(home.copy(rent = it)) } }
            Panel { LeaningFigure(market) }
            Panel { Text("Middle asking price, ${market.area.short}", style = type.titleMedium); Chart(market.price, { short(it) }, { it.day.month() }); Text("Realtor.com, five years.", color = Ink.soft, style = type.labelSmall) }
            Panel { FigureCard(Card.rates, desk, open) }
            if (home.mode == Mode.seller) Panel { WorksFigure() }
            Text(if (desk.live) "Figures checked just now." else "These figures are the last ones saved on this phone.", Modifier.padding(horizontal = 6.dp), color = Ink.soft, style = type.bodyMedium)
            Text("This is information to help you think. It isn’t financial, legal or tax advice.", Modifier.padding(horizontal = 6.dp), color = Ink.soft, style = type.bodyMedium)
        }
    }
    if (editing) EditHome(home, { editing = false }) { change(it); editing = false; tell() }
}

/** The price where the answer turns: the monthly budget for a buyer, the sum to take home for a seller. */
@Composable
private fun YourLine(home: Home, rate: Double, change: (Double) -> Unit) {
    val buyer = home.mode == Mode.buyer
    val haptic = LocalHapticFeedback.current
    var budget by androidx.compose.runtime.saveable.rememberSaveable { mutableIntStateOf(7000) }
    var need by androidx.compose.runtime.saveable.rememberSaveable { mutableIntStateOf(500_000) }
    val line = if (buyer) priceFor(budget.toDouble(), rate) else (need + home.payoff) / 0.93
    val yes = if (buyer) home.price <= line else home.price >= line
    val before = remember { arrayOf(yes) }
    LaunchedEffect(yes) { if (before[0] != yes) haptic.performHapticFeedback(HapticFeedbackType.LongPress); before[0] = yes }
    Text("Your line", style = type.titleMedium, color = Ink.soft)
    Text(short(line), style = type.displayLarge)
    Text(if (buyer) "Above this price, the answer turns to no." else "Below this price, the answer turns to no.", style = type.bodyMedium)
    val low = line * 0.6
    val high = line * 1.4
    val at by animateFloatAsState(((home.price - low) / (high - low)).toFloat().coerceIn(0.02f, 0.98f), spring(0.8f, 300f), label = "at")
    Box(Modifier.fillMaxWidth().height(34.dp).semantics { contentDescription = "This home at ${short(home.price)} is on the ${if (yes) "yes" else "no"} side" }) {
        Canvas(Modifier.fillMaxSize()) {
            val mid = size.height / 2
            val split = size.width / 2
            val left = if (buyer) Ink.good else Ink.bad
            val right = if (buyer) Ink.bad else Ink.good
            drawLine(left.copy(0.75f), Offset(8f, mid), Offset(split - 6, mid), 10.dp.toPx(), StrokeCap.Round)
            drawLine(right.copy(0.75f), Offset(split + 6, mid), Offset(size.width - 8, mid), 10.dp.toPx(), StrokeCap.Round)
            drawLine(Ink.ink, Offset(split, 0f), Offset(split, size.height), 3.dp.toPx())
            drawCircle(Color.White, 13.dp.toPx(), Offset(at * size.width, mid))
            drawCircle(Ink.ink, 10.dp.toPx(), Offset(at * size.width, mid))
        }
    }
    Text(if (yes) "At ${short(home.price)}, this home is a yes." else "At ${short(home.price)}, it’s ${short(kotlin.math.abs(home.price - line))} ${if (buyer) "over" else "short"}.", style = type.titleMedium, color = if (yes) Ink.good else Ink.bad)
    if (buyer) Dial("What you can pay a month", budget.toFloat(), 1000f..15000f, money(budget.toDouble())) { budget = (it / 100).roundToInt() * 100 }
    else Dial("What you need to take home", need.toFloat(), 0f..2_000_000f, short(need.toDouble())) { need = (it / 10_000).roundToInt() * 10_000 }
    Dial("Price of this home", home.price.toFloat(), 100_000f..3_000_000f, short(home.price)) { change((it / 5000).roundToInt() * 5000.0) }
    Text(if (buyer) "With 20% down at ${rateText(rate)}, before tax and insurance." else "After a 5% commission, 2% in costs and your mortgage payoff.", color = Ink.soft, style = type.labelSmall)
}

@Composable
fun EditHome(home: Home, close: () -> Unit, title: String = "The home", save: (Home) -> Unit) {
    var address by remember { mutableStateOf(home.address) }
    var city by remember { mutableStateOf(home.city) }
    fun whole(value: Double) = if (value == 0.0) "" else "%.0f".format(value)
    var price by remember { mutableStateOf(whole(home.price)) }
    var sqft by remember { mutableStateOf(whole(home.sqft)) }
    var beds by remember { mutableStateOf("${home.beds}") }
    var baths by remember { mutableStateOf("${home.baths}".removeSuffix(".0")) }
    var payoff by remember { mutableStateOf(whole(home.payoff)) }
    var problem by remember { mutableStateOf("") }
    AlertDialog(close, {
        TextButton({
            fun number(text: String) = text.filter { it.isDigit() || it == '.' }.toDoubleOrNull()
            val p = number(price); val s = number(sqft); val b = number(beds); val t = number(baths); val o = number(payoff.ifBlank { "0" })
            when {
                address.isBlank() || city.isBlank() -> problem = "Add the address and the city."
                p == null || p !in 1.0..999_999_999.0 -> problem = "Check the price."
                s == null || s !in 1.0..999_999.0 -> problem = "Check the square feet."
                b == null || t == null || b > 99 || t > 99 -> problem = "Check the bedrooms and bathrooms."
                o == null || o > 999_999_999 -> problem = "Check the mortgage payoff."
                else -> save(home.copy(address = address.trim(), city = city.trim(), price = p, sqft = s, beds = b.toInt(), baths = (t * 2).roundToInt() / 2.0, payoff = o, sample = home.sample && address.trim() == home.address))
            }
        }) { Text("Save") }
    }, dismissButton = { TextButton(close) { Text("Cancel") } }, title = { Text(title) }, text = {
        Column(Modifier.verticalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
            val digits = KeyboardOptions(keyboardType = KeyboardType.Decimal)
            OutlinedTextField(address, { address = it.take(80) }, label = { Text("Address") }, singleLine = true)
            OutlinedTextField(city, { city = it.take(80) }, label = { Text("City, state and ZIP") }, singleLine = true, supportingText = { Text(areaFor(city).let { if (it.id == "US") "We’ll use national figures here." else "Figures for the ${it.short} area." }) })
            OutlinedTextField(price, { price = it }, label = { Text("Price") }, singleLine = true, keyboardOptions = digits)
            OutlinedTextField(sqft, { sqft = it }, label = { Text("Square feet") }, singleLine = true, keyboardOptions = digits)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(beds, { beds = it }, Modifier.weight(1f), label = { Text("Beds") }, singleLine = true, keyboardOptions = digits)
                OutlinedTextField(baths, { baths = it }, Modifier.weight(1f), label = { Text("Baths") }, singleLine = true, keyboardOptions = digits)
            }
            if (home.mode == Mode.seller) OutlinedTextField(payoff, { payoff = it }, label = { Text("Mortgage payoff") }, singleLine = true, keyboardOptions = digits)
            if (problem.isNotEmpty()) Text(problem, color = Ink.bad, style = type.bodyMedium)
        }
    })
}

private val stones = listOf(Color(0xFFFFC874), Color(0xFFEF3F45), Color(0xFF7FC4DD), Color(0xFFF1660A), Color(0xFFE9F1F5))

/** A real balance: every answer is a stone, and the beam swings before it rests. Left is for, right is against. */
@Composable
fun Scale(votes: Map<String, Vote>, modifier: Modifier = Modifier) {
    val score = votes.values.count { it == Vote.`for` } - votes.values.count { it == Vote.against }
    val tilt = remember { Animatable(0f) }
    LaunchedEffect(score, votes.size) { tilt.animateTo(-score * 5.2f, spring(0.22f, Spring.StiffnessVeryLow * 1.2f)) }
    val order = listOf("price", "market", "money", "years", "home")
    Canvas(modifier.semantics { contentDescription = "Scale: ${votes.values.count { it == Vote.`for` }} for, ${votes.values.count { it == Vote.against }} against" }) {
        val top = Offset(size.width / 2, size.height * 0.16f)
        val arm = minOf(size.width * 0.34f, size.height * 0.95f)
        val brass = Color(0xFFE8C98F)
        val floor = size.height * 0.97f
        drawLine(brass, top, Offset(top.x, floor), 6.dp.toPx(), StrokeCap.Round)
        drawRoundRect(brass, Offset(top.x - 44.dp.toPx(), floor - 5.dp.toPx()), Size(88.dp.toPx(), 9.dp.toPx()), CornerRadius(9.dp.toPx()))
        val turn = tilt.value * PI / 180
        val along = Offset(cos(turn).toFloat(), sin(turn).toFloat()) * arm
        drawLine(brass, top - along, top + along, 6.dp.toPx(), StrokeCap.Round)
        drawCircle(Color(0xFFFFF1D6), 8.dp.toPx(), top)
        for ((side, vote) in listOf(-1f to Vote.`for`, 1f to Vote.against)) {
            val hook = top + along * side
            val wide = arm * 0.56f
            val dish = Offset(hook.x, hook.y + size.height * 0.44f)
            drawLine(brass.copy(0.7f), hook, dish + Offset(-wide, 0f), 1.5.dp.toPx())
            drawLine(brass.copy(0.7f), hook, dish + Offset(wide, 0f), 1.5.dp.toPx())
            val r = wide * 0.31f
            votes.filterValues { it == vote }.keys.sortedBy(order::indexOf).forEachIndexed { i, id ->
                val at = dish + (if (i < 3) Offset((i - 1) * r * 2.02f * (if (votes.values.count { it == vote } == 1) 0f else 1f), -r * 0.8f) else Offset((i - 3.5f) * r * 2.02f, -r * 2.5f))
                drawCircle(stones[order.indexOf(id).coerceAtLeast(0)], r, at)
                drawCircle(Color.White.copy(0.35f), r * 0.35f, at + Offset(-r * 0.3f, -r * 0.35f))
            }
            val bowl = Path().apply { moveTo(dish.x - wide, dish.y); quadraticTo(dish.x, dish.y + wide * 0.75f, dish.x + wide, dish.y); close() }
            drawPath(bowl, brass)
        }
    }
}

/** One question at a time. Mateo argues for, Aiko against; the stone goes where the person puts it. */
@Composable
fun WeighScreen(desk: Desk, back: () -> Unit) {
    val context = LocalContext.current
    val haptic = LocalHapticFeedback.current
    val marks = desk.marks
    val list = remember(desk.home, desk.market, marks) { rounds(desk.home, desk.market, marks.count { it == "love" }, marks.size, marks.count { it == "change" }) }
    var step by remember { mutableIntStateOf(list.indexOfFirst { it.id !in desk.votes }.let { if (it < 0) list.size else it }) }
    BackHandler(step in 1..list.size) { desk.player.close(); step-- }
    fun vote(id: String, what: Vote) { desk.player.close(); desk.votes[id] = what; haptic.performHapticFeedback(HapticFeedbackType.LongPress); step++ }

    Column(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Ink.deep, Ink.night))).statusBarsPadding().navigationBarsPadding(), horizontalAlignment = Alignment.CenterHorizontally) {
        Row(Modifier.fillMaxWidth().padding(16.dp, 10.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
            Round(Icons.AutoMirrored.Rounded.ArrowBack, "Back", dark = true) { desk.player.close(); if (step > 0) step-- else back() }
            Text(if (step < list.size) "${step + 1} of ${list.size}" else "", color = Color.White.copy(0.8f), style = type.labelLarge)
            if (step < list.size) TextButton(back) { Text("Later", color = Color.White) } else Box(Modifier.size(48.dp))
        }
        Scale(desk.votes.toMap(), Modifier.fillMaxWidth().height(210.dp).padding(horizontal = 20.dp))
        AnimatedContent(step, Modifier.weight(1f), transitionSpec = { (slideInHorizontally { it / 3 } + fadeIn()) togetherWith fadeOut() }, label = "round") { at ->
            if (at < list.size) RoundPage(desk, list[at], stones[listOf("price", "market", "money", "years", "home").indexOf(list[at].id)]) { vote(list[at].id, it) }
            else {
                val result = verdict(desk.votes.values, desk.home.mode)
                LaunchedEffect(Unit) { desk.voices.prepare("nina", "w_verdict"); desk.player.open(desk.voices.source("nina", "w_verdict"), begin = true) }
                Column(Modifier.fillMaxSize().padding(26.dp), Arrangement.spacedBy(16.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
                    Text(result.title, color = Color.White, style = type.displayLarge.copy(fontSize = type.headlineLarge.fontSize * 1.3f), textAlign = TextAlign.Center)
                    Text(result.next, color = Color.White.copy(0.9f), textAlign = TextAlign.Center)
                    Press("Send my answer", icon = Icons.Rounded.Share, hot = true) { sharePicture(context, answerPicture(context, desk, list, result), "my-answer.png", "${result.title} ${desk.home.address}. Weighed with MyRealtyAvatar.") }
                    Press("Weigh it again", dark = true) { desk.player.close(); desk.votes.clear(); step = 0 }
                }
            }
        }
    }
}

@Composable
private fun RoundPage(desk: Desk, round: Round, stone: Color, vote: (Vote) -> Unit) {
    val scope = rememberCoroutineScope()
    val drag = remember { Animatable(Offset.Zero, Offset.VectorConverter) }
    val haptic = LocalHapticFeedback.current
    var side by remember { mutableIntStateOf(0) }
    Column(Modifier.fillMaxSize().padding(horizontal = 14.dp), Arrangement.spacedBy(12.dp), Alignment.CenterHorizontally) {
        Text(round.name, color = Color.White, style = type.headlineLarge)
        Row(Modifier.weight(1f, false), Arrangement.spacedBy(10.dp)) {
            Argument(desk, "mateo", if (desk.home.mode == Mode.buyer) "For buying" else "For selling", round.pro, round.lineFor, side == -1, Modifier.weight(1f)) { vote(Vote.`for`) }
            Argument(desk, "aiko", "Against", round.con, round.lineAgainst, side == 1, Modifier.weight(1f)) { vote(Vote.against) }
        }
        Box(Modifier.fillMaxWidth().height(96.dp), Alignment.Center) {
            Text("‹  for", Modifier.align(Alignment.CenterStart).padding(start = 26.dp), color = Color.White.copy(0.6f), style = type.labelLarge)
            Text("against  ›", Modifier.align(Alignment.CenterEnd).padding(end = 26.dp), color = Color.White.copy(0.6f), style = type.labelLarge)
            Box(Modifier.graphicsLayer { translationX = drag.value.x; translationY = drag.value.y; rotationZ = drag.value.x / 6 }.size(76.dp).clip(CircleShape).background(Brush.radialGradient(listOf(Color.White, stone, stone), Offset(60f, 50f), 190f))
                .semantics { contentDescription = "Your stone. Drag it to a side, or tap a side." }
                .pointerInput(round.id) {
                    val far = 74.dp.toPx()
                    detectDragGestures(onDragEnd = { if (side != 0) vote(if (side < 0) Vote.`for` else Vote.against) else scope.launch { drag.animateTo(Offset.Zero, spring(0.5f)) } }, onDragCancel = { side = 0; scope.launch { drag.animateTo(Offset.Zero) } }) { change, by ->
                        change.consume()
                        scope.launch { drag.snapTo(drag.value + by) }
                        val now = if (drag.value.x < -far) -1 else if (drag.value.x > far) 1 else 0
                        if (now != side) { side = now; haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove) }
                    }
                })
        }
        TextButton({ vote(Vote.even) }) { Text("Too close to call", color = Color.White) }
    }
}
private val Offset.Companion.VectorConverter get() = androidx.compose.animation.core.TwoWayConverter<Offset, androidx.compose.animation.core.AnimationVector2D>({ androidx.compose.animation.core.AnimationVector2D(it.x, it.y) }, { Offset(it.v1, it.v2) })

@Composable
private fun Argument(desk: Desk, who: String, side: String, case: Case, line: String, on: Boolean, modifier: Modifier, pick: () -> Unit) {
    val scope = rememberCoroutineScope()
    val speaking = desk.player.playing && desk.player.source.endsWith("$who-$line.mp3")
    val advisor = desk.lines.advisor(who)
    val lift by animateFloatAsState(if (on) 1.03f else 1f, label = "lift")
    Column(modifier.graphicsLayer { scaleX = lift; scaleY = lift }.clip(RoundedCornerShape(20.dp)).background(if (on) Color.White.copy(0.24f) else Color.White.copy(0.1f)).clickable(role = Role.Button, onClickLabel = "Put the stone here", onClick = pick).verticalScroll(rememberScrollState()).padding(14.dp), Arrangement.spacedBy(8.dp)) {
        Row(Modifier.clip(CircleShape).clickable(role = Role.Button) { if (speaking) desk.player.close() else scope.launch { desk.voices.prepare(who, line); desk.player.open(desk.voices.source(who, line), begin = true) } }.semantics { contentDescription = "Hear ${advisor.name}" }, Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            Box {
                rememberPicture("asset:avatar/$who.jpg", 320)?.let { Image(it, null, Modifier.size(50.dp).clip(CircleShape).border(if (speaking) 3.dp else 0.dp, if (speaking) Ink.lamp else Color.Transparent, CircleShape), contentScale = ContentScale.Crop, alignment = Alignment.TopCenter) }
                Box(Modifier.align(Alignment.BottomEnd).size(22.dp).clip(CircleShape).background(Color.White), Alignment.Center) { Icon(Icons.AutoMirrored.Rounded.VolumeUp, null, Modifier.size(14.dp), tint = Ink.ink) }
            }
            Column(Modifier.padding(end = 10.dp)) { Text(advisor.name, color = Color.White, style = type.labelMedium); Text(side, color = Color.White.copy(0.75f), style = type.labelSmall) }
        }
        Text(case.big, color = Color.White, style = type.headlineMedium)
        Text(case.text, color = Color.White.copy(0.9f), style = type.bodyMedium)
    }
}

/** The answer as a picture, for sending to whoever decides too. */
private fun answerPicture(context: android.content.Context, desk: Desk, list: List<Round>, result: Verdict): Bitmap {
    val bitmap = Bitmap.createBitmap(1080, 1350, Bitmap.Config.ARGB_8888)
    val canvas = android.graphics.Canvas(bitmap)
    canvas.drawColor(0xFF14304A.toInt())
    val pen = Paint(Paint.ANTI_ALIAS_FLAG).apply { typeface = ResourcesCompat.getFont(context, R.font.schibsted) }
    fun write(text: String, x: Float, y: Float, size: Float, weight: Int, color: Long, wide: Float = 920f): Float {
        pen.textSize = size; pen.fontVariationSettings = "'wght' $weight"; pen.color = color.toInt(); pen.letterSpacing = if (size > 50) -0.03f else 0f
        var line = ""; var at = y
        for (word in text.split(" ")) { val next = "$line $word".trim(); if (pen.measureText(next) > wide && line.isNotEmpty()) { canvas.drawText(line, x, at, pen); at += size * 1.2f; line = word } else line = next }
        canvas.drawText(line, x, at, pen)
        return at + size * 1.2f
    }
    var y = write(desk.home.address + if (desk.home.sample) " (sample)" else "", 80f, 130f, 38f, 500, 0xFFFFC874)
    y = write(result.title, 80f, y + 60, 92f, 780, 0xFFFFFFFF)
    y += 40
    for (round in list) {
        val vote = desk.votes[round.id]
        val text = when (vote) { Vote.`for` -> "For"; Vote.against -> "Against"; else -> "Too close" }
        write(round.name, 80f, y + 40, 44f, 600, 0xFFFFFFFF, 420f)
        write("$text, ${(if (vote == Vote.against) round.con else round.pro).big}".let { if (vote == Vote.even) "Too close to call" else it }, 470f, y + 40, 40f, 500, if (vote == Vote.`for`) 0xFFFFC874 else 0xFFD5DFE7, 560f)
        y += 92
    }
    write(result.next, 80f, y + 60, 38f, 400, 0xFFFFFFFF)
    write("Weighed with MyRealtyAvatar", 80f, 1280f, 32f, 500, 0xFFB5C6D3)
    return bitmap
}
