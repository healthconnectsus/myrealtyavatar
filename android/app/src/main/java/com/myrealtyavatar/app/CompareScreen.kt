package com.myrealtyavatar.app

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp

/** The place of the one clear winner among the values, or null: with fewer than two to compare, or a tie at the top. */
fun best(values: List<Double?>, lowest: Boolean): Int? {
    val known = values.filterNotNull()
    if (known.size < 2) return null
    val top = if (lowest) known.min() else known.max()
    return values.indexOf(top).takeIf { known.count { it == top } == 1 }
}

private class Line(val name: String, val word: String, val shown: List<String>, val winner: Int?)

/** What the homes are compared on. A line nobody has a value for still shows, so people see what they could add. */
private fun lines(desk: Desk, homes: List<Home>): List<Line> {
    val rate = desk.market.rate
    val buyer = desk.home.mode == Mode.buyer
    fun line(name: String, word: String, lowest: Boolean, value: (Home) -> Double?, show: (Home, Double) -> String, none: String = "") =
        homes.map(value).let { values -> Line(name, word, homes.mapIndexed { i, home -> values[i]?.let { show(home, it) } ?: none }, best(values, lowest)) }
    val hearts = homes.map { home -> desk.shots(home.address).let { shots -> shots.count { it.feeling == "love" } to shots.size } }
    return listOf(
        line("Price", "Lowest", true, { it.price }, { _, v -> short(v) }),
        line("A square foot", "Lowest", true, { it.price / it.sqft }, { _, v -> money(v) }),
        if (buyer) line("A month", "Lowest", true, { payment(it.price * 0.8, rate) }, { _, v -> money(v) })
        else line("You’d keep", "Most", false, { takeHome(it.price, it.payoff) }, { _, v -> short(v) }),
        line("Size", "Largest", false, { it.sqft }, { home, v -> "${"%,.0f".format(v)} sq ft, ${home.beds} bed" }),
        Line(if (buyer) "Photos you love" else "Photos that are ready", "Most", hearts.map { (love, all) -> if (all == 0) "No photos yet" else "$love of $all" }, best(hearts.map { (love, all) -> if (all == 0) null else love.toDouble() }, false)),
        line("Loudness", "Quietest", true, { desk.quiet(it.address)?.level?.toDouble() }, { _, v -> "${v.toInt()} dB, ${Sound.name(v.toInt()).lowercase()}" }, "Not measured"),
    )
}

/** Every home somebody is looking at, side by side, on the same figures. */
@Composable
fun CompareScreen(desk: Desk, back: () -> Unit) {
    val homes = desk.homes.toList()
    val all = lines(desk, homes)
    var adding by remember { mutableStateOf(false) }
    var dropping by remember { mutableStateOf<Home?>(null) }
    Column(Modifier.fillMaxSize().background(Ink.mist).statusBarsPadding().navigationBarsPadding().verticalScroll(rememberScrollState())) {
        Row(Modifier.padding(horizontal = 16.dp, vertical = 10.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
            Round(Icons.AutoMirrored.Rounded.ArrowBack, "Back", onClick = back)
            Text("Side by side", style = type.headlineMedium)
        }
        Text(if (homes.size < 2) "Add the other homes you’re looking at. They line up on the same figures, with your own photos and what you measured." else "The same figures for each home. A mark shows the one clear winner on each line.", Modifier.padding(horizontal = 22.dp), color = Ink.soft)
        Row(Modifier.horizontalScroll(rememberScrollState()).height(IntrinsicSize.Max).padding(horizontal = 16.dp, vertical = 18.dp), Arrangement.spacedBy(12.dp)) {
            for ((i, home) in homes.withIndex()) {
                val current = home.address == desk.home.address
                Column(Modifier.width(206.dp).fillMaxHeight().clip(RoundedCornerShape(22.dp)).background(Color.White).border(if (current) 2.dp else 0.dp, if (current) Ink.pink else Color.Transparent, RoundedCornerShape(22.dp))) {
                    Box(Modifier.fillMaxWidth().height(128.dp).background(Ink.deep), Alignment.Center) {
                        val cover = desk.shots(home.address).let { shots -> shots.firstOrNull { it.feeling == "love" } ?: shots.firstOrNull() }
                        if (cover != null) rememberPicture(cover.file, 600)?.let { Image(it, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop) }
                        else Icon(Icons.Rounded.Home, null, Modifier.size(44.dp), tint = Color.White.copy(0.5f))
                    }
                    Column(Modifier.padding(14.dp), Arrangement.spacedBy(10.dp)) {
                        Column {
                            Text(home.address, style = type.titleMedium, minLines = 2, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            Text(home.city + if (home.sample) ". Sample" else "", color = Ink.soft, style = type.bodyMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                        for (line in all) Column {
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                Text(line.name, color = Ink.soft, style = type.labelSmall)
                                if (line.winner == i) Text(line.word, Modifier.clip(CircleShape).background(Ink.good).padding(horizontal = 8.dp, vertical = 1.dp), color = Color.White, style = type.labelSmall)
                            }
                            Text(line.shown[i], style = type.titleMedium, color = if (line.shown[i].startsWith("No")) Ink.soft else Ink.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                        if (current) Text("You’re looking at this one", color = Ink.pink, style = type.labelMedium, modifier = Modifier.padding(vertical = 12.dp))
                        else Row(verticalAlignment = Alignment.CenterVertically) {
                            Press("Look at it", Modifier.weight(1f)) { desk.look(home) }
                            Round(Icons.Rounded.Close, "Remove ${home.address}", Modifier.padding(start = 8.dp), 44.dp) { dropping = home }
                        }
                    }
                }
            }
            Column(Modifier.width(150.dp).fillMaxHeight().clip(RoundedCornerShape(22.dp)).border(2.dp, Ink.line, RoundedCornerShape(22.dp)).clickable(role = Role.Button) { adding = true }.padding(16.dp), Arrangement.spacedBy(10.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
                Box(Modifier.size(56.dp).clip(CircleShape).background(Color.White), Alignment.Center) { Icon(Icons.Rounded.Add, null, tint = Ink.ink) }
                Text("Add a home", style = type.titleMedium)
            }
        }
        Text("Payments use this week’s average rate of ${rateText(desk.market.rate)} with 20% down, before tax and insurance. Tours, photos and loudness belong to the home you were looking at when you made them.", Modifier.padding(horizontal = 22.dp).padding(bottom = 24.dp), color = Ink.soft, style = type.bodyMedium)
    }
    if (adding) EditHome(Home(desk.home.mode, "", desk.home.city, 0.0, 0.0, 3, 2.0, 0.0, desk.home.rent, false), { adding = false }, "Another home") { desk.look(it); adding = false }
    dropping?.let { home ->
        AlertDialog({ dropping = null }, { TextButton({ desk.drop(home.address); dropping = null }) { Text("Remove", color = Ink.bad) } }, dismissButton = { TextButton({ dropping = null }) { Text("Keep") } },
            title = { Text("Remove ${home.address}?") }, text = { Text("It leaves this list. Its tours and photos stay on your phone.") })
    }
}
