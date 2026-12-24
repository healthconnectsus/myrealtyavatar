package com.myrealtyavatar.app

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime

/** The expected figures were worked out with the website's own code (src/lib/money.ts, market.ts, decide.ts). */
class NumbersTest {
    private val saved = JSONObject(File("../../src/lib/market-snapshot.json").readText())
    private fun points(list: JSONArray?) = if (list == null) emptyList() else List(list.length()) { i -> list.getJSONArray(i).let { Point(LocalDate.parse(it.getString(0)), it.getDouble(1)) } }
    private fun market(id: String) = Market(areas.first { it.id == id }, listOf("price", "sqft", "days", "homes", "values").associateWith { points(saved.optJSONArray("$it:$id")) } + ("rate30" to points(saved.getJSONArray("rate30"))))

    @Test fun moneyMatchesTheWebsite() {
        assertEquals(6754.0676, payment(1e6, 7.15), 0.001)
        assertEquals(552500.0, takeHome(1250000.0, 610000.0), 0.01)
        assertEquals(-174677.622, buyingAhead(1250000.0, 4400.0, 3, 0.03, 7.15), 0.01)
        assertEquals(-404495.4817, buyingAhead(1250000.0, 4400.0, 15, 0.03, 7.15), 0.01)
        assertEquals(818767.791, owned(1250000.0, 7.15, 10), 0.01)
        assertEquals(1250000.0, priceFor(payment(1000000.0, 7.15), 7.15), 0.01)
        assertEquals("$1.25M", short(1250000.0)); assertEquals("$28k", short(28458.0)); assertEquals("−$500", money(-500.0))
    }

    @Test fun areasMatchTheWebsite() {
        assertEquals(listOf("19740", "19740", "19100", "US", "US"), listOf("Aurora, CO 80010", "denver, co", "Fort Worth, TX", "Nowhere, ZZ", "").map { areaFor(it).id })
        for (area in areas) { assertTrue(saved.has("price:${area.id}")); ZoneId.of(area.zone) }
    }

    @Test fun everyRoundHasBothSides() {
        for (area in areas) for (mode in Mode.entries) {
            val home = Home(mode)
            val list = rounds(home, market(area.id), 0, 0, 0)
            assertEquals(if (mode == Mode.buyer) 5 else 4, list.size)
            for (round in list) assertTrue(listOf(round.pro, round.con).none { it.big.isEmpty() || it.text.isEmpty() || "NaN" in it.big + it.text })
        }
        assertEquals("You’re leaning yes.", verdict(listOf(Vote.`for`, Vote.`for`, Vote.even), Mode.buyer).title)
    }

    @Test fun marketLeanMatchesTheWebsite() = assertEquals(mapOf("19740" to "buyers", "12420" to "buyers", "35620" to "buyers", "US" to "buyers"), listOf("19740", "12420", "35620", "US").associateWith { leaning(market(it)).side.name })

    @Test fun questionsFindTheirAnswer() {
        val expected = mapOf("Is it a buyer’s market?" to "market", "What are interest rates doing?" to "rates", "What would it cost a month?" to "payment", "Should we rent or buy?" to "rent", "Is it priced right?" to "price_buy", "What should I check on the tour?" to "inspect", "Should we buy this home?" to "decide_buy")
        for ((question, line) in expected) { assertEquals(question, line, answer(question, Mode.buyer)?.line); assertEquals(question, null, command(question)) }
        assertEquals(Go.sun, command("How much sun does it get?")?.go)
        assertEquals(Go.tour, command("Take a photo")?.go)
        assertEquals(Go.note, command("Record a voice note")?.go)
        assertEquals(Go.quiet, command("Is it noisy here?")?.go)
        assertEquals(Go.compare, command("Compare my homes")?.go)
        assertEquals(null, answer("What is escrow?", Mode.buyer))
        for (mode in Mode.entries) for (question in suggestions.getValue(mode)) assertEquals(question, null, command(question)?.go?.takeIf { it == Go.quiet || it == Go.compare })
        val lines = JSONObject(File("src/main/assets/lines.json").readText()).getJSONObject("lines")
        for (mode in Mode.entries) for (question in suggestions.getValue(mode)) answer(question, mode)?.let { found ->
            assertTrue(lines.has(found.line))
            for (who in listOf("nina", "mateo", "amara", "aiko")) assertTrue("$who-${found.line}", File("../../public/voices/$who-${found.line}.mp3").exists())
        }
    }

    @Test fun sunMatchesTheReference() {
        // The worked example of NREL's Solar Position Algorithm: azimuth 194.34°, zenith 50.11°.
        val (azimuth, altitude) = Sun.position(ZonedDateTime.of(2003, 10, 17, 12, 30, 30, 0, ZoneId.of("-7")), 39.742476, -105.1786)
        assertEquals(194.34, azimuth, 0.05)
        assertEquals(39.88, altitude, 0.05)
        // South of the equator the sun stands in the north at midday.
        val sydney = Sun.day(LocalDate.of(2026, 12, 21), -33.87, 151.21, ZoneId.of("Australia/Sydney"))
        assertTrue(sydney.maxBy { it.altitude }.azimuth.let { it < 20 || it > 340 })
    }

    @Test fun windowsGetTheirHours() {
        val june = Sun.day(LocalDate.of(2026, 6, 21), 39.74, -104.99, ZoneId.of("America/Denver"), 5)
        val east = Sun.through(june, 90.0).single()
        assertTrue(east.first in 330..370 && east.last in 660..800)
        val december = Sun.day(LocalDate.of(2026, 12, 21), 39.74, -104.99, ZoneId.of("America/Denver"), 5)
        assertTrue(Sun.through(december, 0.0).isEmpty())
        assertEquals("12:05 AM", Sun.clock(5)); assertEquals("southwest", Sun.name(230.0))
    }

    @Test fun scenesCoverTheWholeRecording() {
        fun shots(vararg at: Float) = at.mapIndexed { i, t -> Shot("$i", "", t, "") }
        for ((list, length) in listOf(shots(0f, 0.1f, 0.2f) to 20f, shots(5f, 19.9f) to 20f, shots(0f, 0f, 0f, 0f) to 2f, shots(3f) to 0.8f)) {
            val made = scenes(list, length)
            assertEquals(0f, made.first().second, 0f)
            assertEquals(maxOf(length, 1.2f), made.last().third, 0.001f)
            made.zipWithNext { a, b -> assertEquals(a.third, b.second, 0f) }
            assertTrue(made.all { it.third - it.second > 0.25f })
        }
        assertTrue(scenes(emptyList(), 5f).isEmpty())
    }

    @Test fun loudnessFollowsTheMicrophone() {
        // A steady tone whose average sample is 2500 is what Android calls 90 decibels; a tenth of that is 20 fewer.
        fun tone(size: Int) = ShortArray(4410) { i -> (size * 1.41421356 * kotlin.math.sin(i * 0.3)).toInt().toShort() }
        assertEquals(90.0, Sound.decibels(tone(2500)), 0.2)
        assertEquals(70.0, Sound.decibels(tone(250)), 0.3)
        assertEquals(22.0, Sound.decibels(ShortArray(4410)), 0.1) // silence: the lowest it can say
        // One slam doesn't move the usual level; it is counted once, however long it lasts.
        val room = List(150) { i -> if (i in 40..44 || i == 90) 71.0 else 42.0 + i % 3 }
        assertEquals(Heard(43, 71, 2), Sound.summary(room))
        assertEquals("Quiet", Sound.name(43)); assertEquals("Loud", Sound.name(70))
    }

    @Test fun oneClearWinner() {
        assertEquals(1, best(listOf(5.0, 3.0, null), true))
        assertEquals(0, best(listOf(5.0, 3.0, null), false))
        assertEquals(null, best(listOf(3.0, 3.0), true))
        assertEquals(null, best(listOf(3.0, null), true))
    }

    @Test fun rateNewsIsInDollars() {
        val home = Home()
        val (title, text) = rateNews(home, 7.15, 6.90)!!
        assertEquals("Mortgage rates fell to 6.90%", title)
        // The same sum as the payment card: a 1,000,000 loan at each rate.
        val gap = payment(1e6, 7.15) - payment(1e6, 6.90)
        assertTrue(text, text.contains("${money(gap)} less a month") && text.contains(home.address))
        assertTrue(rateNews(home.copy(mode = Mode.seller), 6.90, 7.15)!!.second.contains("more a month"))
        assertEquals(null, rateNews(home, 7.15, 7.15))
    }

    @Test fun theBriefSaysWhatTheAppSays() {
        val home = Home()
        val shots = listOf(Shot("a", "", 0f, "Kitchen", "love"), Shot("b", "", 0f, "Patio"), Shot("c", "", 0f, "Bath", "change"))
        val facts = briefFacts(home, market("19740"), shots, Reading(home.address, 43, 71, 2, 0), emptyMap(), LocalDate.of(2026, 12, 23))
        assertEquals(listOf("Asking price", "Against the area", "A month"), facts.figures.map { it.first })
        assertEquals(money(payment(home.price * 0.8, market("19740").rate)), facts.figures[2].second)
        assertEquals("3 photos: 1 loved, 1 to change.", facts.seen)
        assertEquals(listOf("a", "c", "b"), facts.shots.map { it.id })
        assertTrue(facts.notes.any { it.first == "How loud it was" && it.second.contains("43 decibels") })
        assertTrue(facts.notes.none { it.first == "Where you stand" })
        assertTrue(facts.footer.contains("December 23, 2026") && facts.footer.contains("sample home"))
        val seller = briefFacts(home.copy(mode = Mode.seller, sample = false), market("US"), emptyList(), null, emptyMap(), LocalDate.of(2026, 12, 23))
        assertEquals(short(takeHome(home.price, home.payoff)), seller.figures.last().second)
        assertTrue(seller.seen.isEmpty() && !seller.footer.contains("sample"))
    }
}
