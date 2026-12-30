package com.myrealtyavatar.app

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.content.edit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import kotlin.math.roundToInt

data class Member(val name: String, val role: String, val online: Boolean, val me: Boolean, val sample: Boolean) : Plain()
data class TeamNote(val id: String, val author: String, val title: String, val body: String, val audio: String, val seconds: Int, val mine: Boolean, val created: String) : Plain()
data class TeamPhoto(val id: String, val author: String, val room: String, val url: String, val mine: Boolean) : Plain()
data class Happening(val id: Int, val author: String, val mine: Boolean, val kind: String, val text: String, val created: String) : Plain()
data class Shared(val address: String, val members: List<Member>, val notes: List<TeamNote>, val photos: List<TeamPhoto>, val events: List<Happening>, val invite: String) : Plain()

/** The shared home on the website. The people invited need no app: the link opens in any browser. */
class Team(private val desk: Desk) {
    private val store = desk.context.getSharedPreferences("team", Context.MODE_PRIVATE)
    private val site = BuildConfig.SITE
    /** The key to the shared home. It stays in the app's private storage and is only ever sent to our own website. */
    var key by mutableStateOf(store.getString("key", "")!!)
        private set
    var shared by mutableStateOf<Shared?>(null)
        private set
    val headers get() = mapOf("Cookie" to "mra_key=$key")
    fun address(url: String) = if (url.startsWith("/")) site + url else url

    private fun keep(value: String) { key = value; store.edit { putString("key", value) } }
    private suspend fun send(method: String, path: String, body: JSONObject? = null) = withContext(Dispatchers.IO) { http(method, site + path, body?.toString()?.toByteArray(), key = key.ifEmpty { null }) }

    /** Opens a shared home on the website and puts this home's facts in it. */
    suspend fun open() {
        keep(send("POST", "/api/home").cookie ?: throw Trouble(0, "The website didn’t open a shared home. Try again in a moment."))
        push()
        load()
    }
    suspend fun push() {
        if (key.isEmpty()) return
        val h = desk.home
        send("PATCH", "/api/home", JSONObject().put("mode", h.mode.name).put("property", JSONObject().put("address", h.address).put("city", h.city).put("price", h.price.roundToInt()).put("beds", h.beds).put("baths", h.baths).put("sqft", h.sqft.roundToInt()).put("payoff", h.payoff.roundToInt())))
    }
    suspend fun join(link: String, name: String) {
        val token = Regex("/join/([A-Za-z0-9_-]{16,80})").find(link)?.groupValues?.get(1) ?: throw Trouble(0, "That doesn’t look like an invitation. Paste the whole link.")
        keep(send("POST", "/api/join", JSONObject().put("token", token).put("name", name)).cookie ?: key)
        load()
    }
    /** The person who opened the home deletes all of it on the website; a teammate only leaves. What is on the phone stays. */
    suspend fun leave() {
        try { send("DELETE", "/api/home") } catch (problem: Trouble) { if (problem.status != 401) throw problem }
        forget()
    }
    private fun forget() {
        keep("")
        shared = null
        desk.moments.all.toList().filter { m -> m.remote.isNotEmpty() || m.shots.any { it.remote.isNotEmpty() } }.forEach { m -> desk.moments.change(m.id) { old -> old.copy(remote = "", shots = old.shots.map { it.copy(remote = "") }) } }
    }

    suspend fun load() {
        if (key.isEmpty()) return
        val o = try { JSONObject(send("GET", "/api/home").text) } catch (problem: Trouble) {
            if (problem.status == 404) { forget(); throw Trouble(404, "This shared home has closed. Shared homes last 14 days. What’s on your phone is still here.") }
            throw problem
        }
        shared = Shared(
            o.getJSONObject("property").getString("address"),
            o.getJSONArray("members").each { Member(getString("name"), getString("role"), getBoolean("online"), getBoolean("me"), getBoolean("sample")) },
            o.getJSONArray("notes").each { TeamNote(getString("id"), getString("author"), getString("title"), getString("body"), if (isNull("audio")) "" else getString("audio"), getInt("seconds"), getBoolean("mine"), getString("created_at")) },
            o.getJSONArray("photos").each { TeamPhoto(getString("id"), getString("author"), getString("room"), getString("url"), getBoolean("mine")) },
            o.getJSONArray("events").each { Happening(getInt("id"), getString("author"), getBoolean("mine"), getString("kind"), getString("text"), getString("created_at")) },
            "$site/join/${o.getString("inviteToken")}",
        )
    }

    /** Sends a tour, a note or photos to the team. What already arrived is not sent twice. */
    suspend fun share(id: String, progress: (Float) -> Unit) {
        if (key.isEmpty()) open()
        val moment = desk.moments.find(id) ?: return
        val waiting = moment.shots.filter { it.remote.isEmpty() }
        val steps = waiting.size + 1f
        for ((i, shot) in waiting.withIndex()) {
            progress(i / steps)
            val data = withContext(Dispatchers.IO) { small(bytesOf(desk.context, shot.file)) }
            val reply = upload("/api/photos", "photo", "photo.jpg", "image/jpeg", data, mapOf("room" to shot.room, "shared" to "true", "announce" to if (i == waiting.lastIndex) "${waiting.size}" else "0"))
            desk.moments.change(id) { old -> old.copy(shots = old.shots.map { if (it.id == shot.id) it.copy(remote = reply) else it }) }
        }
        progress(waiting.size / steps)
        if (moment.audio.isNotEmpty() && moment.remote.isEmpty()) {
            val data = withContext(Dispatchers.IO) { bytesOf(desk.context, moment.audio) }
            val rooms = moment.shots.map { it.room }.distinct()
            val body = if (rooms.isEmpty()) "" else "Recorded while walking through: ${rooms.joinToString(", ").lowercase()}."
            val reply = upload("/api/notes", "audio", "note.m4a", "audio/mp4", data, mapOf("title" to moment.title, "body" to body, "seconds" to "${moment.seconds.roundToInt()}", "shared" to "true"))
            desk.moments.change(id) { it.copy(remote = reply) }
        }
        progress(1f)
        runCatching { load() }
    }

    private suspend fun upload(path: String, field: String, name: String, type: String, data: ByteArray, fields: Map<String, String>): String = withContext(Dispatchers.IO) {
        val edge = "mra-${newId()}"
        val body = ByteArrayOutputStream()
        fun line(text: String) = body.write("$text\r\n".toByteArray())
        for ((key, value) in fields) { line("--$edge"); line("Content-Disposition: form-data; name=\"$key\""); line(""); line(value) }
        line("--$edge"); line("Content-Disposition: form-data; name=\"$field\"; filename=\"$name\""); line("Content-Type: $type"); line("")
        body.write(data); line(""); line("--$edge--")
        JSONObject(http("POST", site + path, body.toByteArray(), "multipart/form-data; boundary=$edge", key).text).getString("id")
    }

    private fun <T> JSONArray.each(read: JSONObject.() -> T) = List(length()) { getJSONObject(it).read() }
}

/** The website takes photos up to 1.5 MB. */
private fun small(bytes: ByteArray): ByteArray {
    val picture = upright(bytes, 1800) ?: throw Trouble(0, "This photo could not be read.")
    return listOf(84, 70, 50).firstNotNullOfOrNull { quality -> jpeg(picture, quality).takeIf { it.size < 1_400_000 } } ?: jpeg(picture, 30)
}
