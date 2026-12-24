package com.myrealtyavatar.app

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.pdf.PdfDocument
import android.text.StaticLayout
import android.text.TextPaint
import androidx.core.content.res.ResourcesCompat
import java.io.File
import java.time.LocalDate
import kotlin.math.abs
import kotlin.math.max

/** What goes on the paper. Worked out apart from the drawing, so it can be checked. */
class BriefFacts(val title: String, val facts: String, val figures: List<Triple<String, String, String>>, val market: String, val signs: List<Sign>, val notes: List<Pair<String, String>>, val seen: String, val shots: List<Shot>, val footer: String)

fun briefFacts(home: Home, market: Market, shots: List<Shot>, quiet: Reading?, votes: Map<String, Vote>, day: LocalDate): BriefFacts {
    val buyer = home.mode == Mode.buyer
    val place = if (market.area.id == "US") "the country" else "the ${market.area.short} area"
    val rate = market.rate
    val mine = home.price / home.sqft
    val local = market.sqft.lastOrNull()
    val pay = payment(home.price * 0.8, rate)
    val figures = mutableListOf(Triple(if (buyer) "Asking price" else "Sale price", short(home.price), "${money(mine)} a square foot."))
    if (local != null) figures += Triple("Against the area", signed(mine / local.value - 1, 0), "The middle asking price in $place is ${money(local.value)} a square foot (${local.day.month()}).")
    figures += if (buyer) Triple("A month", money(pay), "At ${rateText(rate)} over 30 years with 20% down, before tax and insurance.")
    else Triple("You could keep", short(takeHome(home.price, home.payoff)), "After a 5% commission, 2% in costs and a ${short(home.payoff)} mortgage payoff. Before tax.")

    val lean = leaning(market)
    val notes = mutableListOf<Pair<String, String>>()
    market.rates.valueBefore()?.let { then ->
        val gap = pay - payment(home.price * 0.8, then)
        notes += "Rates" to "A 30-year loan averages ${rateText(rate)} this week. A year ago it was ${rateText(then)}. " + (if (abs(gap) < 20) "For this home the payment is about the same." else "For this home that’s ${money(abs(gap))} ${if (gap > 0) "more" else "less"} a month.")
    }
    if (buyer) notes += "Rent or buy" to when (val years = breakEven(home, rate)) {
        null -> "Against a rent of ${money(home.rent)} a month, renting stays ahead for 30 years if prices rise 3% a year."
        1 -> "Against a rent of ${money(home.rent)} a month, buying pulls ahead within the first year."
        else -> "Against a rent of ${money(home.rent)} a month, buying pulls ahead in year $years, if prices rise 3% a year."
    }
    if (quiet != null) notes += "How loud it was" to "About ${quiet.level} decibels: ${Sound.name(quiet.level).lowercase()}, ${Sound.like(quiet.level)}. The loudest moment was ${quiet.peak}. Measured with a phone, so it’s a guide."
    val asked = rounds(home, market, 0, 0, 0)
    if (asked.all { it.id in votes }) verdict(asked.map { votes.getValue(it.id) }, home.mode).let { notes += "Where you stand" to "${it.title} ${it.next}" }

    val love = shots.count { it.feeling == "love" }
    val change = shots.count { it.feeling == "change" }
    val seen = if (shots.isEmpty()) "" else "${shots.size} photo${if (shots.size == 1) "" else "s"}" + (if (love + change == 0) "." else ": $love ${if (buyer) "loved" else "ready"}, $change to ${if (buyer) "change" else "fix first"}.")
    return BriefFacts(
        home.address,
        listOf(home.city, "${home.beds} bed", "${"%.1f".format(home.baths).removeSuffix(".0")} bath", "${"%,.0f".format(home.sqft)} sq ft").joinToString("  ·  "),
        figures,
        when (lean.side) { Side.buyers -> "${place.replaceFirstChar { it.uppercase() }} leans toward buyers"; Side.sellers -> "${place.replaceFirstChar { it.uppercase() }} leans toward sellers"; else -> "Neither side has the edge in $place" },
        lean.signs, notes, seen,
        shots.sortedBy { if (it.feeling.isEmpty()) 1 else 0 }.take(9),
        "Made with MyRealtyAvatar on ${day.full()}${if (home.sample) ", for a sample home" else ""}. Rates: Freddie Mac. Homes: Realtor.com. Values: FHFA. Figures change every week. This is information to help you think. It isn’t financial, legal or tax advice.",
    )
}

/** A summary of the home on paper, made on the phone: the figures, the market, and what was seen. */
fun brief(context: Context, desk: Desk): File {
    val home = desk.home
    val all = briefFacts(home, desk.market, desk.shots(home.address), desk.quiet(home.address), desk.votes.toMap(), LocalDate.now())
    val wide = 612; val tall = 792; val edge = 44f; val inner = wide - 2 * edge
    val night = 0xFF0B1A2A.toInt(); val ink = 0xFF10243A.toInt(); val soft = 0xFF54677A.toInt(); val line = 0xFFD5DFE7.toInt(); val lamp = 0xFFFFC874.toInt(); val pink = 0xFFD9096F.toInt(); val sea = 0xFF1F6E8C.toInt(); val good = 0xFF0B7550.toInt()
    val face = ResourcesCompat.getFont(context, R.font.schibsted)
    fun pen(size: Float, weight: Int, color: Int, spacing: Float = 0f) = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = face; fontVariationSettings = "'wght' $weight"; textSize = size; this.color = color; letterSpacing = spacing }
    fun layout(text: String, width: Float, paint: TextPaint) = StaticLayout.Builder.obtain(text, 0, text.length, paint, width.toInt()).setLineSpacing(0f, 1.18f).setIncludePad(false).build()
    /** Writes a paragraph and returns where it ends. */
    fun Canvas.write(text: String, x: Float, y: Float, width: Float, paint: TextPaint): Float { val block = layout(text, width, paint); save(); translate(x, y); block.draw(this); restore(); return y + block.height }
    val fill = Paint(Paint.ANTI_ALIAS_FLAG)
    fun Canvas.box(left: Float, top: Float, right: Float, bottom: Float, color: Int, round: Float = 0f) { fill.color = color; drawRoundRect(RectF(left, top, right, bottom), round, round, fill) }
    /** A photo, cut to fill its frame. It is made small first: a PDF keeps every dot of a picture, and this one has to fit in a message. */
    fun Canvas.photo(picture: Bitmap, into: RectF, round: Float = 0f) {
        val scale = max(into.width() / picture.width, into.height() / picture.height)
        val w = into.width() / scale; val h = into.height() / scale
        val cut = Bitmap.createBitmap(picture, ((picture.width - w) / 2).toInt(), ((picture.height - h) / 2).toInt(), w.toInt().coerceIn(1, picture.width), h.toInt().coerceIn(1, picture.height))
        val small = Bitmap.createScaledBitmap(cut, (into.width() * 1.5f).toInt(), (into.height() * 1.5f).toInt(), true)
        save(); if (round > 0) clipPath(android.graphics.Path().apply { addRoundRect(into, round, round, android.graphics.Path.Direction.CW) }); drawBitmap(small, null, into, Paint(Paint.FILTER_BITMAP_FLAG)); restore()
    }
    fun Canvas.foot(page: Int, pages: Int) {
        box(edge, tall - 74f, wide - edge, tall - 73.2f, line)
        write(all.footer, edge, tall - 64f, inner - 40, pen(7.6f, 420, soft))
        pen(7.6f, 600, soft).let { drawText("$page / $pages", wide - edge - it.measureText("$page / $pages"), tall - 56f, it) }
    }
    val label = pen(7.8f, 700, soft, 0.1f)
    val words = pen(9.8f, 430, ink)
    /** The notes that fit above the foot of the page are written; the rest are handed back for the next page. */
    fun Canvas.notes(list: List<Pair<String, String>>, from: Float): List<Pair<String, String>> {
        var y = from
        for ((i, note) in list.withIndex()) {
            if (y + layout(note.second, inner - 118f, words).height > tall - 86f) return list.drop(i)
            drawText(note.first.uppercase(), edge, y + 8f, label)
            y = write(note.second, edge + 118f, y, inner - 118f, words) + 12f
        }
        return emptyList()
    }
    var later = all.notes
    val paper = PdfDocument()
    try {
        var sheet = paper.startPage(PdfDocument.PageInfo.Builder(wide, tall, 1).create())
        sheet.canvas.run {
            // The top: whose home this is.
            val name = layout(all.title, inner, pen(29f, 760, 0xFFFFFFFF.toInt(), -0.025f))
            val top = 74f + name.height + 40f
            box(0f, 0f, wide.toFloat(), top, night)
            drawText("MYREALTYAVATAR", edge, 46f, pen(8.6f, 760, lamp, 0.16f))
            pen(8.6f, 600, 0xB3FFFFFF.toInt(), 0.1f).let { val words = "HOME BRIEF FOR A ${if (home.mode == Mode.buyer) "BUYER" else "SELLER"}"; drawText(words, wide - edge - it.measureText(words), 46f, it) }
            write(all.title, edge, 68f, inner, pen(29f, 760, 0xFFFFFFFF.toInt(), -0.025f))
            drawText(all.facts, edge, 74f + name.height + 16f, pen(10.6f, 480, 0xD9FFFFFF.toInt()))
            var y = top
            val cover = all.shots.firstOrNull()?.let { picture(context, it.file, 1700) }
            if (cover != null) { photo(cover, RectF(0f, y, wide.toFloat(), y + 196f)); y += 196f }
            y += 30f
            // Three figures, each with the sentence that makes it honest.
            val gap = 18f
            val column = (inner - gap * (all.figures.size - 1)) / all.figures.size
            var lowest = y
            for ((i, figure) in all.figures.withIndex()) {
                val x = edge + i * (column + gap)
                drawText(figure.first.uppercase(), x, y + 8f, pen(7.8f, 700, soft, 0.1f))
                drawText(figure.second, x, y + 42f, pen(27f, 780, if (i == 0) ink else if (figure.second.startsWith("+")) pink else if (figure.second.startsWith("−")) good else ink, -0.03f))
                lowest = max(lowest, write(figure.third, x, y + 54f, column, pen(8.8f, 430, soft)))
            }
            y = lowest + 26f
            box(edge, y, wide - edge, y + 0.8f, line)
            y += 24f
            drawText("THE MARKET", edge, y, pen(7.8f, 700, soft, 0.1f))
            y = write(all.market, edge, y + 10f, inner, pen(17f, 740, ink, -0.02f)) + 10f
            for (sign in all.signs) {
                val tag = when (sign.to) { Side.buyers -> "Buyers"; Side.sellers -> "Sellers"; else -> "Even" }
                drawText(tag, edge, y + 9.5f, pen(9.4f, 700, when (sign.to) { Side.buyers -> sea; Side.sellers -> pink; else -> soft }))
                y = write(sign.text + ".", edge + 58f, y, inner - 58f, pen(9.8f, 430, ink)) + 6f
            }
            y += 12f
            later = notes(all.notes, y)
            foot(1, if (all.shots.isEmpty() && later.isEmpty()) 1 else 2)
        }
        paper.finishPage(sheet)
        if (all.shots.isNotEmpty() || later.isNotEmpty()) {
            sheet = paper.startPage(PdfDocument.PageInfo.Builder(wide, tall, 2).create())
            sheet.canvas.run {
                drawText("MYREALTYAVATAR", edge, 46f, pen(8.6f, 760, pink, 0.16f))
                var y = write(if (all.shots.isEmpty()) "More to know" else "What we saw", edge, 62f, inner, pen(25f, 760, ink, -0.025f)) + 6f
                y = write(listOf(all.title, all.seen).filter { it.isNotEmpty() }.joinToString(". "), edge, y, inner, pen(10.4f, 430, soft)) + 20f
                val gap = 12f
                val side = (inner - 2 * gap) / 3
                val high = side * 0.72f
                for ((i, shot) in all.shots.withIndex()) {
                    val x = edge + (i % 3) * (side + gap)
                    val top = y + (i / 3) * (high + 44f)
                    val frame = RectF(x, top, x + side, top + high)
                    val picture = picture(context, shot.file, 700)
                    if (picture != null) photo(picture, frame, 9f) else box(frame.left, frame.top, frame.right, frame.bottom, line, 9f)
                    drawText(shot.room.takeIf { it != "Other" } ?: "Photo ${i + 1}", x, top + high + 15f, pen(9.6f, 680, ink))
                    val mark = when (shot.feeling) { "love" -> if (home.mode == Mode.buyer) "Love it" else "Ready"; "change" -> if (home.mode == Mode.buyer) "I’d change it" else "Fix first"; else -> "" }
                    if (mark.isNotEmpty()) drawText(mark, x, top + high + 28f, pen(8.6f, 620, if (shot.feeling == "love") good else pink))
                }
                notes(later, y + ((all.shots.size + 2) / 3) * (high + 44f) + 14f)
                foot(2, 2)
            }
            paper.finishPage(sheet)
        }
        return outbox(context, "home-brief.pdf").also { file -> file.outputStream().use { paper.writeTo(it) } }
    } finally { paper.close() }
}
