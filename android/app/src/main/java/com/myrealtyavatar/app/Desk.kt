package com.myrealtyavatar.app

import android.app.Application
import android.content.Context
import androidx.compose.runtime.getValue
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
    val votes = mutableStateMapOf<String, Vote>()
    var met: Boolean
        get() = store.getBoolean("met", false)
        set(value) = store.edit { putBoolean("met", value) }

    init { refresh() }

    fun choose(who: String) { advisor = who; store.edit { putString("advisor", who) } }
    fun change(next: Home) {
        val before = home
        home = next
        store.edit {
            putString("home", JSONObject().put("mode", next.mode.name).put("address", next.address).put("city", next.city).put("price", next.price).put("sqft", next.sqft)
                .put("beds", next.beds).put("baths", next.baths).put("payoff", next.payoff).put("rent", next.rent).put("sample", next.sample).toString())
        }
        if (before.mode != next.mode) votes.clear()
        if (before.city != next.city && areaFor(next.city) != market.area) { market = savedMarket(areaFor(next.city)); live = false; refresh() }
    }
    private fun readHome() = runCatching {
        JSONObject(store.getString("home", null)!!).run {
            Home(Mode.valueOf(getString("mode")), getString("address"), getString("city"), getDouble("price"), getDouble("sqft"), getInt("beds"), getDouble("baths"), getDouble("payoff"), getDouble("rent"), getBoolean("sample"))
        }
    }.getOrDefault(Home())

    /** Hearts and changes marked on photos. They feed the last question of the scale. */
    val marks get() = moments.all.flatMap { it.shots }.map { it.feeling }.filter { it.isNotEmpty() }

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
            val fresh = withContext(Dispatchers.IO) {
                runCatching {
                    val text = http("GET", "${BuildConfig.SITE}/api/market?area=${area.id}").text
                    parse(area, JSONObject(text)).also { cache(area).writeText(text) }
                }.getOrNull()
            }
            if (fresh != null && market.area == area) { market = fresh; live = true; RateWidget.update(context) }
        }
    }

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
