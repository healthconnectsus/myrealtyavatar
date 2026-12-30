package com.myrealtyavatar.app

import android.content.Context
import org.json.JSONObject

data class Advisor(val id: String, val name: String, val focus: String, val hello: String, val welcome: String) : Plain()

enum class Card { none, market, sales, rates, payment, rent, net, works, checklist, staging, price, team, decide }
enum class Go { tour, note, sun, weigh, quiet, compare }
data class Answer(val line: String, val card: Card, val go: Go? = null) : Plain()

/** Every advisor has these lines recorded in their own voice: voices/ID-KEY.mp3. */
class Lines(context: Context) {
    private val raw = JSONObject(context.assets.open("lines.json").bufferedReader().readText())
    private val lines = raw.getJSONObject("lines")
    val advisors = raw.getJSONArray("advisors").let { list -> List(list.length()) { i -> list.getJSONObject(i).run { Advisor(getString("id"), getString("name"), getString("focus"), getString("hello"), getString("welcome")) } } }
    fun advisor(id: String) = advisors.find { it.id == id } ?: advisors[0]
    fun text(who: String, key: String): String = when (key) {
        "hello" -> advisor(who).hello
        "welcome" -> advisor(who).welcome
        else -> lines.optString(key)
    }
}

private fun has(question: String, pattern: String) = Regex(pattern, RegexOption.IGNORE_CASE).containsMatchIn(question)

/** Things the app can do when somebody asks for them. */
fun command(question: String): Answer? = when {
    has(question, "\\bsun(light|ny|set|rise)?\\b|day ?light|which way .*face|natural light") -> Answer("", Card.none, Go.sun)
    has(question, "(start|begin|record|make|film|do) .*\\b(tour|walk|video)|walk ?through") -> Answer("w_front", Card.none, Go.tour)
    has(question, "(take|snap|shoot|get) .*(photo|picture|pic)s?\\b|open .*camera") -> Answer("", Card.none, Go.tour)
    has(question, "(record|take|leave|make|start) .*(note|memo)") -> Answer("", Card.none, Go.note)
    has(question, "nois[ey]|\\bloud|\\bquiet|decibel|sound level") -> Answer("", Card.none, Go.quiet)
    has(question, "compare (the |my |our |these |both |two )?(homes|houses|places)|side by side|shortlist|which (home|house|one) (is|should|would)") -> Answer("", Card.none, Go.compare)
    has(question, "weigh|scale|both sides|for and against|pros and cons") -> Answer("", Card.none, Go.weigh)
    else -> null
}

/** Prepared answers: the first topic that matches wins, so the narrow ones come first. Null means nobody prepared this one. Same order as src/lib/expert.ts. */
fun answer(question: String, mode: Mode): Answer? {
    val sell = mode == Mode.seller
    fun q(pattern: String) = has(question, pattern)
    return when {
        q("crime|\\bsafe(ty)?\\b|school|demographic|who lives|(good|nice|bad|best) (area|neighbou?rhood)|(area|neighbou?rhood|neighbou?rs) like") -> Answer("fair", Card.none)
        q("\\brent|\\blease|tenant|landlord") -> Answer(if (sell) "rent_sell" else "rent", Card.rent)
        q("\\bsold\\b|(recent|nearby|neighbou?rhood|local|last|latest) sales?|sell(s|ing)? for|sales (near|around|in)|\\bcomps?\\b|comparable") -> Answer("sales", Card.sales)
        q("(interest|mortgage) rates?|rates? (going|doing|now|today|this|drop|fall|rise|high|low|up|down)|are rates|refinanc|wait for .*rate") -> Answer("rates", Card.rates)
        q("(buyer|seller)[’']?s['’]? market|market|trend|inventory|going (up|down)|(rising|falling|dropping|forecast)|neighbou?rhood|days? (on|to)|how (long|fast|quickly)") -> Answer("market", Card.market)
        q("mortgage|month|down payment|afford|loan|interest|rate\\b|financ") -> Answer("payment", Card.payment)
        q("take home|walk away with|net\\b|proceeds|commission|closing cost|payoff|keep after|left after") -> Answer("net", Card.net)
        q("renovat|remodel|kitchen|bath|improv|upgrade|paint|roi|worth (doing|fixing)|garage|deck\\b|siding|window|before (i|we) sell") -> Answer("reno", Card.works)
        q("inspect|roof|furnace|drain|check|look (for|at)|tour|viewing|repair|condition|problem|hidden|surprise|red flag") -> Answer("inspect", Card.checklist)
        q("offer|negotiat|bid|counter|walk.?away|below asking|over asking") -> Answer("offer", Card.price)
        q("stag|photo|show|open house|curb|get(ting)? .*ready|prepare|present") -> Answer("staging", Card.staging)
        q("price|worth|value|fair|compar|cost|expensive|per square") -> Answer(if (sell) "price_sell" else "price_buy", Card.price)
        q("team|share|partner|invite|privat") -> Answer("team", Card.team)
        q("should (i|we)|decid|decision|right (home|house|time)|ready to (buy|sell)|unsure") -> Answer(if (sell) "decide_sell" else "decide_buy", Card.decide)
        else -> null
    }
}

val suggestions = mapOf(
    Mode.buyer to listOf("Is it a buyer’s market?", "What are interest rates doing?", "What would it cost a month?", "Should we rent or buy?", "Is it priced right?", "What should I check on the tour?", "How much sun does it get?", "Should we buy this home?"),
    Mode.seller to listOf("Is it a seller’s market?", "What should we list it for?", "What would I take home?", "What is worth fixing before we sell?", "Would renting it out make sense?", "How do I get it ready for photos?", "Is now the right time to sell?"),
)
val checklist = listOf(
    "Roof" to "Age, last repair, and who did it",
    "Drainage" to "Does the ground slope away from the foundation?",
    "Furnace and AC" to "The year on the sticker, and the service record",
    "Electrical panel" to "Brand, age, and room for more circuits",
    "Water heater" to "Year, and any rust at the base",
    "Windows" to "Fog between the panes means a failed seal",
)
val shots = listOf(
    "Front of the house" to "Early or late light, cars out of the driveway",
    "Kitchen" to "Counters clear, one bowl of fruit at most",
    "Living room" to "Curtains open, lamps on",
    "Primary bedroom" to "Plain bedding, nothing under the bed",
    "Outdoor space" to "Set the table as if someone is coming",
)
val rooms = listOf("Front", "Living room", "Kitchen", "Primary bedroom", "Bathroom", "Patio", "Other")
