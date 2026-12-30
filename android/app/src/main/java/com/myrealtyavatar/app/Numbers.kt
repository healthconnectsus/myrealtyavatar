package com.myrealtyavatar.app

import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.abs
import kotlin.math.pow
import kotlin.math.roundToInt

/** The arithmetic behind every figure. It mirrors src/lib/money.ts, market.ts and decide.ts of the website, so both give the same answer. */

/** Data classes extend this so that Kotlin does not write their names and fields into the app as text. */
abstract class Plain { final override fun toString() = "" }

enum class Mode { buyer, seller }

data class Home(
    val mode: Mode = Mode.buyer,
    val address: String = "2841 Willow Creek Lane",
    val city: String = "Denver, CO 80238",
    val price: Double = 1_250_000.0,
    val sqft: Double = 3240.0,
    val beds: Int = 4,
    val baths: Double = 3.5,
    val payoff: Double = 610_000.0,
    val rent: Double = 4400.0,
    val sample: Boolean = true,
) : Plain()

data class Area(val id: String, val name: String, val lat: Double, val lon: Double, val zone: String, val also: String = "") : Plain() {
    val short get() = name.substringBefore(",")
}

val areas = listOf(
    Area("US", "United States", 39.74, -104.99, "America/Denver"),
    Area("12060", "Atlanta, GA", 33.75, -84.39, "America/New_York", "Sandy Springs,Roswell"),
    Area("12420", "Austin, TX", 30.27, -97.74, "America/Chicago", "Round Rock"),
    Area("12580", "Baltimore, MD", 39.29, -76.61, "America/New_York", "Columbia,Towson"),
    Area("14460", "Boston, MA", 42.36, -71.06, "America/New_York", "Cambridge,Newton"),
    Area("16740", "Charlotte, NC", 35.23, -80.84, "America/New_York", "Concord,Gastonia"),
    Area("16980", "Chicago, IL", 41.88, -87.63, "America/Chicago", "Naperville,Elgin"),
    Area("17140", "Cincinnati, OH", 39.10, -84.51, "America/New_York"),
    Area("18140", "Columbus, OH", 39.96, -83.00, "America/New_York"),
    Area("19100", "Dallas, TX", 32.78, -96.80, "America/Chicago", "Fort Worth,Arlington"),
    Area("19740", "Denver, CO", 39.74, -104.99, "America/Denver", "Aurora,Lakewood,Centennial"),
    Area("19820", "Detroit, MI", 42.33, -83.05, "America/Detroit", "Warren,Dearborn"),
    Area("26420", "Houston, TX", 29.76, -95.37, "America/Chicago", "The Woodlands,Sugar Land,Pasadena"),
    Area("28140", "Kansas City, MO", 39.10, -94.58, "America/Chicago"),
    Area("29820", "Las Vegas, NV", 36.17, -115.14, "America/Los_Angeles", "Henderson,Paradise"),
    Area("31080", "Los Angeles, CA", 34.05, -118.24, "America/Los_Angeles", "Long Beach,Anaheim"),
    Area("33100", "Miami, FL", 25.76, -80.19, "America/New_York", "Fort Lauderdale,West Palm Beach"),
    Area("33460", "Minneapolis, MN", 44.98, -93.27, "America/Chicago", "St. Paul,Bloomington"),
    Area("34980", "Nashville, TN", 36.16, -86.78, "America/Chicago", "Murfreesboro,Franklin"),
    Area("35620", "New York, NY", 40.71, -74.01, "America/New_York"),
    Area("36740", "Orlando, FL", 28.54, -81.38, "America/New_York", "Kissimmee,Sanford"),
    Area("37980", "Philadelphia, PA", 39.95, -75.17, "America/New_York"),
    Area("38060", "Phoenix, AZ", 33.45, -112.07, "America/Phoenix", "Mesa,Scottsdale,Chandler"),
    Area("38300", "Pittsburgh, PA", 40.44, -80.00, "America/New_York"),
    Area("38900", "Portland, OR", 45.52, -122.68, "America/Los_Angeles"),
    Area("40900", "Sacramento, CA", 38.58, -121.49, "America/Los_Angeles", "Roseville,Folsom"),
    Area("41700", "San Antonio, TX", 29.42, -98.49, "America/Chicago", "New Braunfels"),
    Area("41740", "San Diego, CA", 32.72, -117.16, "America/Los_Angeles", "Carlsbad,Chula Vista"),
    Area("41860", "San Francisco, CA", 37.77, -122.42, "America/Los_Angeles", "Oakland,Berkeley,Hayward,Fremont"),
    Area("42660", "Seattle, WA", 47.61, -122.33, "America/Los_Angeles", "Tacoma,Bellevue"),
    Area("41180", "St. Louis, MO", 38.63, -90.20, "America/Chicago"),
    Area("45300", "Tampa, FL", 27.95, -82.46, "America/New_York", "St. Petersburg,Clearwater"),
    Area("47900", "Washington, DC", 38.91, -77.04, "America/New_York", "Arlington,Alexandria"),
)

/** The metro a "City, ST ZIP" belongs to, or the whole country when it isn't one we know. */
fun areaFor(city: String): Area {
    val (town, state) = Regex("^\\s*([^,]+),?\\s+([A-Za-z]{2})\\b").find(city)?.destructured ?: return areas[0]
    return areas.find { area ->
        area.name.substringAfter(", ").equals(state, true) && (listOf(area.short) + area.also.split(",")).any { it.equals(town.trim(), true) }
    } ?: areas[0]
}

data class Point(val day: LocalDate, val value: Double) : Plain()

class Market(val area: Area, private val series: Map<String, List<Point>>) {
    fun of(name: String) = series[name].orEmpty()
    val price get() = of("price")
    val sqft get() = of("sqft")
    val days get() = of("days")
    val homes get() = of("homes")
    val cuts get() = of("cuts")
    val values get() = of("values")
    val rates get() = of("rate30")
    val rate get() = rates.lastOrNull()?.value ?: SAMPLE_RATE
}

/** Freddie Mac's weekly average for a 30-year fixed loan, 17 December 2026. Only used if there are no figures at all. */
const val SAMPLE_RATE = 7.15

private fun List<Point>.before(months: Long): Point? {
    val target = (lastOrNull() ?: return null).day.minusMonths(months)
    return lastOrNull { it.day <= target }?.takeIf { target.toEpochDay() - it.day.toEpochDay() < 100 }
}
fun List<Point>.valueBefore(months: Long = 12) = before(months)?.value
fun List<Point>.change(months: Long = 12) = before(months)?.let { last().value / it.value - 1 }

fun money(value: Double) = (if (value < -0.5) "−" else "") + "$" + String.format(Locale.US, "%,.0f", abs(value))
fun short(value: Double): String {
    val size = abs(value)
    val sign = if (value < 0) "−" else ""
    return when {
        size >= 1e6 -> sign + "$" + String.format(Locale.US, "%.2f", size / 1e6).removeSuffix("0") + "M"
        size >= 1e4 -> sign + "$" + (size / 1e3).roundToInt() + "k"
        else -> money(value)
    }
}
fun percent(value: Double, digits: Int = 1) = String.format(Locale.US, "%.${digits}f", abs(value * 100)).removeSuffix(".0") + "%"
fun signed(value: Double, digits: Int = 1) = (if (value < 0) "−" else "+") + percent(value, digits)
fun rateText(value: Double) = String.format(Locale.US, "%.2f%%", value)
private val monthFormat = DateTimeFormatter.ofPattern("MMMM yyyy", Locale.US)
private val dayFormat = DateTimeFormatter.ofPattern("MMMM d, yyyy", Locale.US)
fun LocalDate.month(): String = format(monthFormat)
fun LocalDate.full(): String = format(dayFormat)

/** A mortgage payment a month, without taxes and insurance. */
fun payment(loan: Double, yearlyRate: Double, years: Int = 30): Double {
    val rate = yearlyRate / 1200
    return if (rate == 0.0) loan / (years * 12) else loan * rate / (1 - (1 + rate).pow(-years * 12))
}

fun takeHome(price: Double, payoff: Double, commission: Double = 5.0, closing: Double = 2.0) = price * (1 - (commission + closing) / 100) - payoff

/** Assumptions of the rent-or-buy comparison. The screen shows them. */
object Assumed { const val down = 0.2; const val buying = 0.02; const val selling = 0.07; const val running = 0.02; const val rentGrowth = 0.03; const val savings = 0.04 }

/** How far ahead buying is of renting after some years; negative when renting wins. */
fun buyingAhead(price: Double, rent: Double, years: Int, growth: Double, rate: Double): Double {
    val loan = price * (1 - Assumed.down)
    val month = rate / 1200
    val pay = payment(loan, rate)
    var owed = loan
    var saved = price * (Assumed.down + Assumed.buying)
    for (i in 0 until years * 12) {
        val year = i / 12
        val own = pay + price * (1 + growth).pow(year) * Assumed.running / 12
        owed = owed * (1 + month) - pay
        saved = saved * (1 + Assumed.savings / 12) + (own - rent * (1 + Assumed.rentGrowth).pow(year))
    }
    return price * (1 + growth).pow(years) * (1 - Assumed.selling) - owed - saved
}
fun breakEven(home: Home, rate: Double, growth: Double = 0.03) = (1..30).firstOrNull { buyingAhead(home.price, home.rent, it, growth, rate) > 0 }

/** What is paid off after some years, if prices rise by the same share every year. */
fun owned(price: Double, rate: Double, years: Int, growth: Double = 0.03): Double {
    val loan = price * 0.8
    val month = rate / 1200
    val n = years * 12
    val pay = payment(loan, rate)
    val owed = if (month == 0.0) loan - pay * n else loan * (1 + month).pow(n) - pay * ((1 + month).pow(n) - 1) / month
    return price * (1 + growth).pow(years) - maxOf(0.0, owed)
}

/** The price where a monthly budget runs out, with 20% down. */
fun priceFor(budget: Double, rate: Double) = budget / payment(0.8, rate)

/** National averages from the 2025 Cost vs. Value report (Zonda, Remodeling magazine). */
data class Job(val id: String, val name: String, val cost: Double, val adds: Double, val note: String) : Plain()
val jobs = listOf(
    Job("garage", "New garage door", 4672.0, 12507.0, "The largest thing buyers see from the street."),
    Job("door", "Steel front door", 2435.0, 5270.0, "A day’s work, and the first thing people touch."),
    Job("stone", "Stone veneer on the front", 11702.0, 24328.0, "Replaces a strip of tired siding at street level."),
    Job("siding", "Fiber-cement siding", 21485.0, 24420.0, "Worth pricing when the old siding needs paint anyway."),
    Job("kitchen", "Kitchen refresh", 28458.0, 32141.0, "New fronts, counters and sink. The cabinets stay."),
    Job("deck", "Wood deck", 18263.0, 17350.0, "Close to break-even, and you get to use it."),
    Job("bath", "Bathroom remodel", 26138.0, 20915.0, "Do it for yourself. A sale won’t return all of it."),
    Job("windows", "Vinyl windows", 22073.0, 16657.0, "Lower bills help, but resale covers about three quarters."),
    Job("bigkitchen", "Full kitchen remodel", 82793.0, 42130.0, "About half comes back. Rarely right just before a sale."),
)

/** Which side has more room right now. Each sign counts once, and the screen shows them all. */
enum class Side { buyers, sellers, neither }
data class Sign(val text: String, val to: Side) : Plain()
data class Leaning(val signs: List<Sign>, val side: Side) : Plain()

fun leaning(market: Market): Leaning {
    val signs = mutableListOf<Sign>()
    fun sign(text: String, value: Double, edge: Double) { signs += Sign(text, if (value > edge) Side.buyers else if (value < -edge) Side.sellers else Side.neither) }
    fun move(value: Double, what: String, flat: String) = if (abs(value) < 0.005) flat else "$what ${if (value > 0) "up" else "down"} ${percent(value, 0)}"
    val days = market.days.lastOrNull()?.value
    val daysThen = market.days.valueBefore()
    if (days != null && daysThen != null) {
        val gap = (days - daysThen).roundToInt()
        sign("Homes take ${days.roundToInt()} days, ${if (gap == 0) "the same as" else "${abs(gap)} ${if (gap > 0) "more" else "fewer"} than"} a year ago", days / daysThen - 1, 0.03)
    }
    market.homes.change()?.let { sign(move(it, "Homes for sale are", "Homes for sale are level with last year"), it, 0.03) }
    val cuts = market.cuts.lastOrNull()?.value
    val cutsThen = market.cuts.valueBefore()
    if (cuts != null && cutsThen != null) sign("${percent(cuts)} of homes cut their price in the month, ${if (abs(cuts - cutsThen) < 0.0005) "the same as" else "${if (cuts > cutsThen) "up from" else "down from"} ${percent(cutsThen)}"} a year ago", cuts - cutsThen, 0.005)
    market.sqft.change()?.let { sign(move(it, "Asking prices per square foot are", "Asking prices per square foot are flat"), -it, 0.01) }
    val score = signs.count { it.to == Side.buyers } - signs.count { it.to == Side.sellers }
    return Leaning(signs, if (score >= 2) Side.buyers else if (score <= -2) Side.sellers else Side.neither)
}

enum class Vote { `for`, even, against }
data class Case(val big: String, val text: String) : Plain()
data class Round(val id: String, val name: String, val lineFor: String, val lineAgainst: String, val pro: Case, val con: Case) : Plain()

/** Both sides of each question, told with the same figures. Neither side gets a number the other can't see. */
fun rounds(home: Home, market: Market, loved: Int, seen: Int, change: Int): List<Round> {
    val place = if (market.area.id == "US") "the country" else "the ${market.area.short} area"
    val buyer = home.mode == Mode.buyer
    val rate = market.rate
    val mine = home.price / home.sqft
    val local = market.sqft.lastOrNull()?.value
    val cuts = market.cuts.lastOrNull()?.value
    val value = market.values.change()
    val five = market.values.change(60)
    val days = market.days.lastOrNull()?.value
    val homes = market.homes.change()
    val overArea = if (local != null) Case(signed(mine / local - 1, 0), "This home asks ${money(mine)} a square foot. The middle of $place is ${money(local)}. ${if (mine > local) "Ask what makes up the difference." else "Ask why it’s lower."}")
    else Case(money(mine), "That’s the price of every square foot, hallways included.")
    val asking = if (cuts != null) Case(percent(cuts), "of homes in $place cut their price in one month. An asking price is where the talking starts.")
    else Case(money(home.price * 0.03), "That’s what 3% off the asking price is worth. It starts with asking.")
    val slow = Case(days?.let { "${it.roundToInt()} days" } ?: "Slow", "That’s how long homes in $place sit." + if (homes != null && homes > 0) " There are ${percent(homes, 0)} more of them than a year ago." else "")
    val drift = if (value == null) Case("?", "Nobody knows where prices in $place go next. Don’t build your plan on it.") else Case(signed(value), "That’s what values in $place did in a year.")
    val list = mutableListOf<Round>()
    if (buyer) list += Round("price", "The price", "d_price_for", "d_price_against", asking, overArea)
    else list += Round("price", "The price", "d_price_for", "d_price_against",
        if (five != null && five > 0) Case(signed(five), "Homes in $place are worth that much more than five years ago. You’d be selling some of that gain.") else Case(money(home.price), "A fair price today is a fact. A better price next year is a hope."),
        if (cuts != null) Case(percent(cuts), "of homes in $place cut their price in one month. If yours is one of them, you lose time and bargaining room.") else overArea)
    list += if (buyer) Round("market", "The market", "d_market_for", "d_market_against",
        if (leaning(market).side == Side.sellers && homes != null) Case(signed(homes, 0), "That’s the change in homes for sale in $place. Waiting may not bring you more choice.") else slow.copy(text = slow.text + " You have time to look twice and ask for more."),
        drift.copy(text = drift.text + if (value == null) "" else if (value <= 0.02) " Waiting a few months may cost you little." else " You’d be buying after the climb, not before it."))
    else Round("market", "The market", "d_market_for", "d_market_against",
        drift.copy(text = drift.text + if (value == null) "" else if (value <= 0.02) " Waiting hasn’t been paying." else " You’d sell while buyers can see it going up."),
        slow.copy(text = slow.text + " Plan for a longer sale than you’d like."))
    if (buyer) {
        val pay = payment(home.price * 0.8, rate)
        list += Round("money", "The money", "d_money_for", "d_money_against",
            Case("−" + money(pay - payment(home.price * 0.8, rate - 1)), "a month, if rates ever fall by one point and you refinance. Nobody can promise that, but the price you agree on stays the same."),
            Case(money(pay), "a month at ${rateText(rate)}, with 20% down and before tax and insurance."))
        val years = breakEven(home, rate)
        list += Round("years", "The years", "d_years_for", "d_years_against",
            Case(short(owned(home.price, rate, 10)), "is the part of the home you could own after ten years, if prices rise 3% a year. A landlord never sends that back."),
            Case(if (years == null) "30+ years" else if (years == 1) "1 year" else "$years years", if (years == null) "aren’t enough to beat renting at ${money(home.rent)} a month, with prices up 3% a year." else "is how long it takes to beat renting at ${money(home.rent)} a month."))
    } else list += Round("money", "The money", "d_net_for", "d_net_against",
        Case(money(takeHome(home.price, home.payoff)), "is what you’d keep, after your mortgage, a 5% commission and 2% in costs. Before tax."),
        Case(rateText(rate), "is the average rate on your next mortgage. If your loan today is cheaper, moving costs more than the movers."))
    list += Round("home", "The house", "d_home_for", "d_home_against",
        if (seen == 0) Case("Not yet", "You haven’t marked a photo with a heart. Walk through with the tour camera, and this side fills itself.") else Case("$loved of $seen", if (buyer) "of the photos you marked have a heart. That was you, not me." else "of the photos you marked are ready for buyers, by your own count."),
        if (seen == 0) Case("Not yet", "You haven’t marked anything to change. An inspector will find a few things, so keep that step.") else Case("$change", if (change == 1) "photo shows something you’d change. Get a quote before you agree on a price." else "photos show something you’d change. Get quotes before you agree on a price."))
    return list
}

data class Verdict(val title: String, val next: String) : Plain()
fun verdict(votes: Collection<Vote>, mode: Mode): Verdict {
    val total = votes.count { it == Vote.`for` } - votes.count { it == Vote.against }
    val buyer = mode == Mode.buyer
    return when {
        total >= 2 -> if (buyer) Verdict("You’re leaning yes.", "Get your loan approval, book the inspection, and set your limit before you make an offer.") else Verdict("You’re leaning toward selling.", "Agree on the repairs, get the photos done, and pick the week you go live.")
        total <= -2 -> if (buyer) Verdict("Not this one, or not yet.", "That’s an answer too. Say what would have to change, and let the numbers come to you.") else Verdict("You’re leaning toward waiting.", "Then wait on purpose. Say what you’re waiting for, so you’ll know when it’s here.")
        else -> Verdict("You’re on the fence.", if (Vote.even in votes) "Look at the points you called too close. One better number could settle it." else "Both sides won points with you. Pick the one that matters most, and see what would tip it.")
    }
}
