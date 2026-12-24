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
}
