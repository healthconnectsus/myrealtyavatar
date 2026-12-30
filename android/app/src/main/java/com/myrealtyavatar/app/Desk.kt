package com.myrealtyavatar.app

import android.app.Application
import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.content.edit
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.time.LocalDate

class RealtyApp : Application() {
    val desk by lazy { Desk(this) }
}
val Context.desk get() = (applicationContext as RealtyApp).desk

/** What the whole app shares: the home in question, the advisor, the market, and what was kept. */
class Desk(val context: Context) {
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val store = context.getSharedPreferences("desk", Context.MODE_PRIVATE)
    val lines = Lines(context)
    val voices = Voices(context)
    val moments = Moments(context)
    val player = Player(context)
    val team = Team(this)

    var advisor by mutableStateOf(store.getString("advisor", "nina")!!)
        private set
    var home by mutableStateOf(readHome())
        private set
    var market by mutableStateOf(savedMarket(areaFor(home.city)))
        private set
    /** True when the figures came from the website just now, rather than from the copy inside the app. */
    var live by mutableStateOf(false)
        private set
    /** Every home being looked at. The one in question is among them. */
    val homes = mutableStateListOf<Home>()
    /** How loud it was, home by home. Only the level is kept, never the sound. */
    val readings = mutableStateListOf<Reading>()
    /** A notification when mortgage rates move. Off until somebody asks for it. */
    var alerts by mutableStateOf(store.getBoolean("alerts", false))
        private set
    val votes = mutableStateMapOf<String, Vote>()
    var met: Boolean
        get() = store.getBoolean("met", false)
        set(value) = store.edit { putBoolean("met", value) }

    init {
        runCatching { JSONArray(store.getString("homes", "[]")).let { list -> for (i in 0 until list.length()) homes += home(list.getJSONObject(i)) } }
        if (homes.none { it.address == home.address }) homes.add(0, home)
        runCatching { JSONArray(store.getString("quiet", "[]")).let { list -> for (i in 0 until list.length()) list.getJSONObject(i).run { readings += Reading(getString("place"), getInt("level"), getInt("peak"), getInt("bursts"), getLong("at")) } } }
        refresh()
    }

    fun choose(who: String) { advisor = who; store.edit { putString("advisor", who) } }
    /** Changes the home in question. */
    fun change(next: Home) {
        val before = home
        val at = homes.indexOfFirst { it.address == before.address }
        homes.removeAll { it.address == next.address && it.address != before.address } // two homes can't share an address
        if (at in homes.indices) homes[at] = next else homes.add(0, next)
        if (before.address != next.address) {
            moments.moved(before.address, next.address)
            for (i in readings.indices) if (readings[i].place == before.address) readings[i] = readings[i].copy(place = next.address)
            saveReadings()
        }
        put(next, before)
    }
    /** Puts another home in question: one from the list, or a new one. */
    fun look(next: Home) {
        val at = homes.indexOfFirst { it.address == next.address }
        if (at >= 0) homes[at] = next else homes += next
        if (next.address != home.address) votes.clear()
        put(next, home)
    }
    fun drop(address: String) {
        if (address == home.address) return
        homes.removeAll { it.address == address }
        saveHomes()
    }
    private fun put(next: Home, before: Home) {
        home = next
        saveHomes()
        if (before.mode != next.mode) votes.clear()
        if (areaFor(next.city) != market.area) { market = savedMarket(areaFor(next.city)); live = false; refresh() }
    }
    private fun json(h: Home) = JSONObject().put("mode", h.mode.name).put("address", h.address).put("city", h.city).put("price", h.price).put("sqft", h.sqft)
        .put("beds", h.beds).put("baths", h.baths).put("payoff", h.payoff).put("rent", h.rent).put("sample", h.sample)
    private fun home(o: JSONObject) = o.run { Home(Mode.valueOf(getString("mode")), getString("address"), getString("city"), getDouble("price"), getDouble("sqft"), getInt("beds"), getDouble("baths"), getDouble("payoff"), getDouble("rent"), getBoolean("sample")) }
    private fun saveHomes() = store.edit { putString("home", json(home).toString()); putString("homes", JSONArray(homes.map { json(it) }).toString()) }
    private fun readHome() = runCatching { home(JSONObject(store.getString("home", null)!!)) }.getOrDefault(Home())

    fun keep(reading: Reading) { readings += reading; while (readings.size > 60) readings.removeAt(0); saveReadings() }
    fun quiet(address: String) = readings.lastOrNull { it.place == address }
    private fun saveReadings() = store.edit { putString("quiet", JSONArray(readings.map { JSONObject().put("place", it.place).put("level", it.level).put("peak", it.peak).put("bursts", it.bursts).put("at", it.at) }).toString()) }

    fun alert(on: Boolean) { alerts = on; store.edit { putBoolean("alerts", on) }; RateWatch.set(context, on) }

    /** The photos taken in one home. Older ones carry no address and count for the home in question. */
    fun shots(address: String) = moments.all.filter { it.place == address || (it.place.isEmpty() && address == home.address) }.flatMap { it.shots }

    /** Hearts and changes marked on photos. They feed the last question of the scale. */
    val marks get() = shots(home.address).map { it.feeling }.filter { it.isNotEmpty() }

    private fun cache(area: Area) = File(context.cacheDir, "market-${area.id}.json")
    private fun savedMarket(area: Area): Market =
        runCatching { parse(area, JSONObject(cache(area).readText())) }.getOrNull() ?: bundled(area)
    private fun bundled(area: Area): Market {
        val all = JSONObject(context.assets.open("market-snapshot.json").use { it.readBytes().decodeToString() })
        val names = listOf("price", "sqft", "days", "homes", "cuts", "values").associateWith { "$it:${area.id}" } + listOf("rate30", "rate15", "rents").associateWith { it }
        return Market(area, names.mapValues { (_, key) -> points(all.optJSONArray(key)) })
    }

    fun refresh() {
        val area = market.area
        scope.launch {
            val fresh = withContext(Dispatchers.IO) { fetch(area) }
            if (fresh != null && market.area == area) { market = fresh; live = true; RateWidget.update(context) }
        }
    }

    /** Asks the website, off the main thread. Null when it can't be reached. Only the area's number is sent. */
    fun fetch(area: Area): Market? = runCatching {
        val text = http("GET", "${BuildConfig.SITE}/api/market?area=${area.id}").text
        parse(area, JSONObject(text)).also { cache(area).writeText(text) }
    }.getOrNull()

    private fun parse(area: Area, o: JSONObject): Market {
        val a = o.getJSONObject("area")
        val s = a.getJSONObject("series")
        val n = o.getJSONObject("national")
        val all = s.keys().asSequence().associateWith { points(s.getJSONArray(it)) } + ("values" to points(a.getJSONArray("values"))) + n.keys().asSequence().associateWith { points(n.getJSONArray(it)) }
        check(all["rate30"].orEmpty().isNotEmpty())
        return Market(area, all)
    }
    private fun points(list: JSONArray?) = if (list == null) emptyList() else List(list.length()) { i -> list.getJSONArray(i).let { Point(LocalDate.parse(it.getString(0)), it.getDouble(1)) } }
}

class Reply(val status: Int, val text: String, val cookie: String?)

/** One request, off the main thread. Throws a sentence that can be shown. */
fun http(method: String, address: String, body: ByteArray? = null, type: String = "application/json", key: String? = null): Reply {
    val line = URL(address).openConnection() as HttpURLConnection
    try {
        line.requestMethod = method
        line.connectTimeout = 10_000
        line.readTimeout = 25_000
        line.instanceFollowRedirects = false // the key must not travel to another address
        line.setRequestProperty("Accept", "application/json")
        line.setRequestProperty("Origin", BuildConfig.SITE)
        if (key != null) line.setRequestProperty("Cookie", "mra_key=$key")
        if (body != null) {
            line.doOutput = true
            line.setRequestProperty("Content-Type", type)
            line.setFixedLengthStreamingMode(body.size)
            line.outputStream.use { it.write(body) }
        }
        val status = line.responseCode
        val text = (if (status < 400) line.inputStream else line.errorStream)?.use { it.readBytes().decodeToString() }.orEmpty()
        val cookie = line.headerFields.entries.filter { it.key.equals("set-cookie", true) }.flatMap { it.value }.firstNotNullOfOrNull { Regex("^mra_key=([^;]+)").find(it)?.groupValues?.get(1) }
        if (status !in 200..299) throw Trouble(status, runCatching { JSONObject(text).getString("error") }.getOrDefault("The website didn’t answer as expected ($status). Try again in a moment."))
        return Reply(status, text, cookie)
    } catch (problem: java.io.IOException) {
        throw Trouble(0, "Couldn’t reach the website. Check your connection and try again.")
    } finally {
        line.disconnect()
    }
}
class Trouble(val status: Int, message: String) : Exception(message)
