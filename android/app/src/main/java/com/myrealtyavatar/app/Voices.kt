package com.myrealtyavatar.app

import android.content.Context
import android.os.SystemClock
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL

/**
 * The advisors' voice comes from My Avatar and Me, through our own website: the secret key stays on the server.
 * When the website can't give it, the recording inside the app is played, so nobody waits and nothing is silent.
 */
class Voices(private val context: Context) {
    private val folder = File(context.cacheDir, "voices").apply { mkdirs() }
    private var restUntil = 0L

    private fun saved(who: String, key: String) = File(folder, "$who-$key.mp3")
    private fun fresh(file: File) = file.length() > 0 && System.currentTimeMillis() - file.lastModified() < 3_600_000

    /** Fetches a line if there is time for it. */
    suspend fun prepare(who: String, key: String) = withContext(Dispatchers.IO) {
        val file = saved(who, key)
        if (fresh(file) || SystemClock.elapsedRealtime() < restUntil) return@withContext
        file.delete()
        val sound = runCatching {
            val line = URL("${BuildConfig.SITE}/api/voice/$who/$key").openConnection() as HttpURLConnection
            line.connectTimeout = 1500
            line.readTimeout = 2500
            line.instanceFollowRedirects = false // it would lead to the recording that is already here
            try { if (line.responseCode == 200 && line.contentType.orEmpty().startsWith("audio/")) line.inputStream.use { it.readBytes() } else null } finally { line.disconnect() }
        }.getOrNull()
        if (sound == null || sound.isEmpty()) restUntil = SystemClock.elapsedRealtime() + 600_000
        else { val part = File(folder, "$who-$key.part"); part.writeBytes(sound); part.renameTo(file) }
    }

    /** For the advisor's page: the name is "nina-hello.mp3". */
    fun open(name: String): InputStream? {
        if (!Regex("[a-z]+-[a-z_]+\\.mp3").matches(name)) return null
        val file = File(folder, name)
        return runCatching { if (file.length() > 0) file.inputStream() else context.assets.open("voices/$name") }.getOrNull()
    }
    /** For the app's own player. */
    fun source(who: String, key: String) = saved(who, key).let { if (it.length() > 0) it.path else "asset:voices/$who-$key.mp3" }
}
