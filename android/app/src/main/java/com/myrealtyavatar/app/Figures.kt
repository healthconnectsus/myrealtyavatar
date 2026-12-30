package com.myrealtyavatar.app

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Balance
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Group
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import kotlin.math.abs
import kotlin.math.roundToInt

private const val CREDIT = "Rates: Freddie Mac. Homes: Realtor.com. Values: FHFA."

@Composable
private fun Small(text: String) = Text(text, style = type.labelSmall.copy(fontWeight = FontWeight.Normal), color = Ink.soft)

/** The figures behind an answer. The advisor says what to look at; this shows it for the person's own home. */
@Composable
fun FigureCard(card: Card, desk: Desk, open: (Screen) -> Unit) {
    val home = desk.home
    val market = desk.market
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        when (card) {
            Card.payment -> PaymentFigure(home.price, market.rate)
            Card.rates -> {
                Text("30-year fixed rate", style = type.titleMedium)
                Chart(market.rates.takeLast(104), { rateText(it) }, { it.day.full() })
                val now = payment(home.price * 0.8, market.rate)
                market.rates.valueBefore()?.let { then ->
                    val gap = now - payment(home.price * 0.8, then)
                    Text(if (abs(gap) < 20) "For this home, that’s about the same payment as a year ago: ${money(now)} a month." else "For this home, that’s ${money(now)} a month, ${money(abs(gap))} ${if (gap > 0) "more" else "less"} than a year ago.", style = type.bodyMedium)
                }
                Small("Freddie Mac weekly average, 20% down, before tax and insurance.")
                RateAlert(desk)
            }
            Card.market -> LeaningFigure(market)
            Card.sales, Card.price -> {
                val mine = home.price / home.sqft
                val local = market.sqft.lastOrNull()
                Text("${money(mine)} a square foot", style = type.headlineMedium)
                if (local != null) {
                    Compare(listOf("This home" to mine, market.area.short to local.value))
                    val gap = mine / local.value - 1
                    Text("This home asks ${percent(gap, 0)} ${if (gap >= 0) "more" else "less"} than the middle asking price in ${if (market.area.id == "US") "the country" else "the ${market.area.short} area"}.", style = type.bodyMedium)
                    Small("Asking prices, Realtor.com, ${local.day.month()}. Ask your agent for the last three sales nearby, because those aren’t public everywhere.")
                }
            }
            Card.rent -> RentFigure(home, market.rate) { desk.change(home.copy(rent = it)) }
            Card.net -> {
                Text("You could keep", color = Ink.soft)
                Text(money(takeHome(home.price, home.payoff)), style = type.displayLarge)
                Lines2("Sale price" to money(home.price), "Commission, 5%" to "−" + money(home.price * 0.05), "Closing costs, 2%" to "−" + money(home.price * 0.02), "Mortgage payoff" to "−" + money(home.payoff))
                Small("Before tax. Change the price and the payoff under Decide.")
            }
            Card.works -> WorksFigure()
            Card.checklist -> Ticks(checklist)
            Card.staging -> Ticks(shots)
            Card.team -> { Text("Share a tour, a note or a photo, and your team sees it on the web. Nobody needs the app to look.", style = type.bodyMedium); Press("Open team", icon = Icons.Rounded.Group) { open(Screen.Tabs(Tab.team)) } }
            Card.decide -> { Text("Put both sides on a scale, one question at a time, and see which way it tips.", style = type.bodyMedium); Press("Weigh it", icon = Icons.Rounded.Balance, hot = true) { open(Screen.Weigh) } }
            Card.none -> {}
        }
    }
}

@Composable
fun Lines2(vararg rows: Pair<String, String>) = Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
    for ((name, value) in rows) Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) { Text(name, color = Ink.soft, style = type.bodyMedium); Text(value, style = type.labelMedium) }
}

@Composable
private fun Compare(rows: List<Pair<String, Double>>) {
    val most = rows.maxOf { it.second }
    for ((i, row) in rows.withIndex()) Row2 {
        Text(row.first, Modifier.width(84.dp), style = type.bodyMedium)
        Box(Modifier.weight(1f)) { Box(Modifier.fillMaxWidth((row.second / most).toFloat()).height(18.dp).clip(CircleShape).background(if (i == 0) Ink.pink else Ink.sea)) }
        Text(money(row.second), style = type.labelMedium)
    }
}

@Composable
fun PaymentFigure(price: Double, today: Double) {
    var down by rememberSaveable { mutableFloatStateOf(20f) }
    var rate by rememberSaveable(today) { mutableFloatStateOf(today.toFloat()) }
    val loan = price * (1 - down / 100)
    Text("${money(payment(loan, rate.toDouble()))} a month", style = type.headlineLarge)
    Dial("Down payment", down, 0f..60f, "${down.roundToInt()}%, ${short(price * down / 100)}") { down = it.roundToInt().toFloat() }
    Dial("Interest rate", rate, 3f..10f, rateText(rate.toDouble())) { rate = (it * 20).roundToInt() / 20f }
    Small("For ${short(price)} over 30 years, before tax and insurance. Starts at this week’s average of ${rateText(today)}. A lender’s quote will differ.")
}

@Composable
fun LeaningFigure(market: Market) {
    val lean = leaning(market)
    val place = if (market.area.id == "US") "the country" else market.area.short
    Text(when (lean.side) { Side.buyers -> "$place leans toward buyers".cap(); Side.sellers -> "$place leans toward sellers".cap(); else -> "Neither side has the edge in $place" }, style = type.headlineMedium)
    for (sign in lean.signs) Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        val color = when (sign.to) { Side.buyers -> Ink.sea; Side.sellers -> Ink.pink; else -> Ink.soft }
        Text(when (sign.to) { Side.buyers -> "Buyers"; Side.sellers -> "Sellers"; else -> "Even" }, Modifier.width(58.dp), color = color, style = type.labelMedium)
        Text(sign.text, style = type.bodyMedium)
    }
    market.days.lastOrNull()?.let { Small("${it.day.month()}. $CREDIT") }
}
private fun String.cap() = replaceFirstChar { it.uppercase() }

@Composable
fun RentFigure(home: Home, rate: Double, dark: Boolean = false, change: (Double) -> Unit) {
    var years by rememberSaveable { mutableFloatStateOf(7f) }
    var growth by rememberSaveable { mutableFloatStateOf(3f) }
    val ahead = buyingAhead(home.price, home.rent, years.roundToInt(), growth / 100.0, rate)
    val turn = breakEven(home, rate, growth / 100.0)
    Text(if (ahead >= 0) "Buying is ahead by ${short(ahead)}" else "Renting is ahead by ${short(-ahead)}", style = type.headlineMedium, color = if (dark) (if (ahead >= 0) Ink.lamp else Color.White) else if (ahead >= 0) Ink.good else Ink.ink)
    Dial("If you stay", years, 1f..30f, "${years.roundToInt()} year${if (years.roundToInt() == 1) "" else "s"}", dark = dark) { years = it.roundToInt().toFloat() }
    Dial("Rent for a similar home", home.rent.toFloat(), 1000f..12000f, "${money(home.rent)} a month", dark = dark) { change((it / 50).roundToInt() * 50.0) }
    Dial("Prices rise each year", growth, -2f..8f, (if (growth < 0) "−" else "") + percent(growth / 100.0), dark = dark) { growth = (it * 2).roundToInt() / 2f }
    Text(when (turn) { null -> "With these numbers, renting stays ahead for 30 years."; 1 -> "Buying pulls ahead within the first year."; else -> "It turns in year $turn." }, style = type.bodyMedium)
    Text("Assumes 20% down, 2% to buy, 7% to sell, 2% a year for tax and upkeep, rent up 3% a year, and 4% on savings.", style = type.labelSmall.copy(fontWeight = FontWeight.Normal), color = if (dark) Color.White.copy(0.7f) else Ink.soft)
}

@Composable
fun WorksFigure() {
    val picked = remember { mutableStateListOf("door", "kitchen") }
    val chosen = jobs.filter { it.id in picked }
    val gain = chosen.sumOf { it.adds - it.cost }
    Text(if (chosen.isEmpty()) "Pick what you’d do" else if (gain >= 0) "Adds ${money(gain)} more than it costs" else "Costs ${money(-gain)} more than it adds", style = type.headlineMedium)
    if (chosen.isNotEmpty()) Text("Costs ${short(chosen.sumOf { it.cost })}, adds ${short(chosen.sumOf { it.adds })} to the resale price.", style = type.bodyMedium)
    for (job in jobs) {
        val on = job.id in picked
        TickRow(job.name, "${short(job.cost)} in, ${short(job.adds)} back", on) { if (on) picked -= job.id else picked += job.id }
    }
    Small("National averages, 2025 Cost vs. Value report. Get local quotes.")
}

@Composable
private fun Ticks(rows: List<Pair<String, String>>) {
    val done = remember { mutableStateListOf<String>() }
    for ((name, text) in rows) TickRow(name, text, name in done) { if (name in done) done -= name else done += name }
}

@Composable
private fun TickRow(name: String, text: String, on: Boolean, flip: () -> Unit) {
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).toggleable(on, role = Role.Checkbox) { flip() }.padding(vertical = 6.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        Box(Modifier.size(26.dp).clip(CircleShape).background(if (on) Ink.ink else Ink.line), Alignment.Center) { if (on) Icon(Icons.Rounded.Check, null, Modifier.size(18.dp), tint = Color.White) }
        Column { Text(name, style = type.titleMedium); Text(text, style = type.bodyMedium, color = Ink.soft) }
    }
}

/** A switch for the notification when rates move. Asking for it is the only thing that turns it on. */
@Composable
private fun RateAlert(desk: Desk) {
    val context = androidx.compose.ui.platform.LocalContext.current
    var refused by remember { androidx.compose.runtime.mutableStateOf(false) }
    val ask = androidx.activity.compose.rememberLauncherForActivityResult(androidx.activity.result.contract.ActivityResultContracts.RequestPermission()) { if (it) desk.alert(true) else refused = true }
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).toggleable(desk.alerts, role = Role.Switch) { on ->
        refused = false
        if (on && android.os.Build.VERSION.SDK_INT >= 33 && !context.allowed(android.Manifest.permission.POST_NOTIFICATIONS)) ask.launch(android.Manifest.permission.POST_NOTIFICATIONS) else desk.alert(on)
    }.padding(vertical = 4.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text("Tell me when rates move", style = type.titleMedium)
            Text(if (refused) "Notifications are off for this app. Turn them on in the phone’s settings." else "A notification with what it means for this home, in dollars a month.", style = type.bodyMedium, color = Ink.soft)
        }
        androidx.compose.material3.Switch(desk.alerts, null)
    }
}
