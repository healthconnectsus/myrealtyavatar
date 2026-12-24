package com.myrealtyavatar.app

import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMuxer
import androidx.media3.common.util.UnstableApi
import androidx.test.platform.app.InstrumentationRegistry
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import java.io.File
import java.nio.ByteBuffer

/** What only a device can check: making a film, and sharing with a website that runs on this computer. */
class DeviceTest {
    private val context = InstrumentationRegistry.getInstrumentation().targetContext

    @androidx.annotation.OptIn(UnstableApi::class)
    @Test fun aTourBecomesAFilmWithItsVoice() {
        val whole = context.desk.moments.find("sample")!!
        val tour = whole.copy(id = "short", seconds = 3f, audio = opening(whole.audio, 3f).path, shots = whole.shots.take(2).mapIndexed { i, shot -> shot.copy(at = i * 1.5f) })
        var seen = 0f
        val file = runBlocking(Dispatchers.Main) { film(context, tour, "Sample home") { seen = it } }
        val film = MediaExtractor().apply { setDataSource(file.path) }
        val tracks = List(film.trackCount) { film.getTrackFormat(it) }
        film.release()
        assertEquals(listOf("audio/mp4a-latm", "video/avc"), tracks.map { it.getString(MediaFormat.KEY_MIME)!! }.sorted())
        for (track in tracks) assertEquals(tour.seconds, track.getLong(MediaFormat.KEY_DURATION) / 1e6f, 0.6f)
        assertTrue("progress was reported", seen > 0f)
    }

    /** The first seconds of a recording, so that the film is quick to make. */
    private fun opening(audio: String, seconds: Float): File {
        val from = File(context.cacheDir, "whole.m4a").apply { writeBytes(bytesOf(context, audio)) }
        val to = File(context.cacheDir, "opening.m4a")
        val reader = MediaExtractor().apply { setDataSource(from.path); selectTrack(0) }
        val writer = MediaMuxer(to.path, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
        val track = writer.addTrack(reader.getTrackFormat(0))
        writer.start()
        val buffer = ByteBuffer.allocate(1 shl 16)
        val sample = MediaCodec.BufferInfo()
        while (reader.sampleTrackIndex >= 0 && reader.sampleTime < seconds * 1e6) {
            sample.set(0, reader.readSampleData(buffer, 0), reader.sampleTime, MediaCodec.BUFFER_FLAG_KEY_FRAME)
            if (reader.sampleTime >= 0) writer.writeSampleData(track, buffer, sample) // the encoder's run-in is before zero
            reader.advance()
        }
        writer.stop(); writer.release(); reader.release()
        return to
    }

    /** It opens and deletes a shared home, so it never runs against the real website. */
    @Test fun aTourReachesTheTeam() {
        assumeTrue(BuildConfig.SITE.startsWith("http://10.0.2.2"))
        val desk = context.desk
        runBlocking(Dispatchers.Main) {
            desk.team.open()
            desk.team.share("sample") {}
            desk.team.load()
            val tour = desk.moments.find("sample")!!
            val shared = desk.team.shared!!
            assertEquals(tour.shots.map { it.room }.sorted(), shared.photos.filter { it.mine }.map { it.room }.sorted())
            assertTrue(shared.notes.any { it.mine && it.title == tour.title && it.audio.isNotEmpty() })
            assertTrue(tour.shared)
            assertTrue(shared.invite.contains("/join/"))
            desk.team.leave()
            assertTrue(desk.team.key.isEmpty() && !desk.moments.find("sample")!!.shared)
        }
    }

    @Test fun theBriefIsAPdfWithTheHomeOnIt() {
        val desk = context.desk
        val file = runBlocking(Dispatchers.Main) { desk.keep(Reading(desk.home.address, 43, 71, 2, System.currentTimeMillis())); kotlinx.coroutines.withContext(Dispatchers.Default) { brief(context, desk) } }
        val pages = android.graphics.pdf.PdfRenderer(android.os.ParcelFileDescriptor.open(file, android.os.ParcelFileDescriptor.MODE_READ_ONLY))
        assertEquals(2, pages.pageCount)
        // Kept as pictures, so that a person can look at them after the test.
        for (i in 0 until pages.pageCount) pages.openPage(i).use { page ->
            val picture = android.graphics.Bitmap.createBitmap(page.width * 2, page.height * 2, android.graphics.Bitmap.Config.ARGB_8888).apply { eraseColor(-1) }
            page.render(picture, null, null, android.graphics.pdf.PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
            File(context.cacheDir, "brief-${i + 1}.png").outputStream().use { picture.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) }
            assertTrue("page ${i + 1} is not empty", (0 until picture.height step 9).any { y -> (0 until picture.width step 9).any { x -> picture.getPixel(x, y) != -1 } })
        }
        pages.close()
    }

    @Test fun homesKeepTheirOwnPhotos() {
        val desk = context.desk
        runBlocking(Dispatchers.Main) {
            val first = desk.home
            val other = Home(first.mode, "14 Test Street", first.city, 900_000.0, 2000.0, 3, 2.0, 0.0, first.rent, false)
            desk.look(other)
            assertEquals(other.address, desk.home.address)
            assertTrue(desk.shots(other.address).isEmpty() && desk.shots(first.address).isNotEmpty())
            desk.look(first)
            desk.drop(other.address)
            assertTrue(desk.homes.none { it.address == other.address })
        }
    }

    /** It needs the website, so it runs with the local one only. */
    @Test fun aNewRateIsTold() {
        assumeTrue(BuildConfig.SITE.startsWith("http://10.0.2.2"))
        assumeTrue(context.allowed("android.permission.POST_NOTIFICATIONS")) // install with -g
        val desk = context.desk
        runBlocking(Dispatchers.Main) { desk.alert(true) }
        context.getSharedPreferences("rate-watch", 0).edit().putFloat("seen", 9.5f).commit()
        val news = RateWatch.check(context)!!
        assertTrue(news.first, news.first.startsWith("Mortgage rates fell to"))
        val shown = context.getSystemService(android.app.NotificationManager::class.java).activeNotifications
        assertTrue(shown.any { it.notification.extras.getString("android.title") == news.first })
        assertEquals(null, RateWatch.check(context)) // told once
        runBlocking(Dispatchers.Main) { desk.alert(false) }
    }
}
