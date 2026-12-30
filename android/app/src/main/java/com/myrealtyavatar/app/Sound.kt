package com.myrealtyavatar.app

import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.MediaRecorder
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.isActive
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.roundToInt
import kotlin.math.sqrt

/** How loud a home was when somebody listened. */
data class Reading(val place: String, val level: Int, val peak: Int, val bursts: Int, val at: Long) : Plain()
data class Heard(val level: Int, val peak: Int, val bursts: Int) : Plain()

object Sound {
    const val SECONDS = 15
    const val SLICES_A_SECOND = 10
    private const val RATE = 44100

    /**
     * Decibels of a slice of sound. Android asks phone makers to set the microphone so that 90 dB at the phone
     * gives an average sample of 2500. Phones differ by a few decibels, so this is a guide and not a measurement.
     */
    fun decibels(samples: ShortArray, count: Int = samples.size): Double {
        var sum = 0.0
        for (i in 0 until count) sum += samples[i].toDouble() * samples[i]
        val average = if (count == 0) 0.0 else sqrt(sum / count)
        return (90 + 20 * log10(max(average, 1.0) / 2500)).coerceIn(20.0, 120.0)
    }

    /** The usual level is the middle one, so a door that slams once doesn't decide it. Louder moments are counted apart. */
    fun summary(slices: List<Double>): Heard {
        if (slices.isEmpty()) return Heard(0, 0, 0)
        val usual = slices.sorted()[slices.size / 2]
        var bursts = 0
        var inside = false
        for (slice in slices) { val loud = slice >= usual + 10; if (loud && !inside) bursts++; inside = loud }
        return Heard(usual.roundToInt(), slices.max().roundToInt(), bursts)
    }

    fun name(level: Int) = when {
        level < 35 -> "Very quiet"
        level < 45 -> "Quiet"
        level < 55 -> "Moderate"
        level < 65 -> "Lively"
        level < 75 -> "Loud"
        else -> "Very loud"
    }
    fun like(level: Int) = when {
        level < 35 -> "like a library"
        level < 45 -> "like a calm bedroom"
        level < 55 -> "like a quiet office"
        level < 65 -> "like people talking"
        level < 75 -> "like a busy street"
        else -> "like a vacuum cleaner next to you"
    }

    /** Listens and gives the loudness ten times a second. Nothing is stored or sent: each slice is measured and forgotten. */
    @SuppressLint("MissingPermission")
    fun listen(context: Context, seconds: Int = SECONDS): Flow<Double> = flow {
        // The plain microphone, without the phone making quiet things louder.
        val plain = context.getSystemService(AudioManager::class.java).getProperty(AudioManager.PROPERTY_SUPPORT_AUDIO_SOURCE_UNPROCESSED) == "true"
        val size = max(AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT), RATE / 2)
        val microphone = AudioRecord(if (plain) MediaRecorder.AudioSource.UNPROCESSED else MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, size)
        check(microphone.state == AudioRecord.STATE_INITIALIZED)
        try {
            microphone.startRecording()
            check(microphone.recordingState == AudioRecord.RECORDSTATE_RECORDING)
            val slice = ShortArray(RATE / SLICES_A_SECOND)
            // The first moments carry the click of the microphone opening.
            for (i in -3 until seconds * SLICES_A_SECOND) {
                var got = 0
                while (got < slice.size && currentCoroutineContext().isActive) { val read = microphone.read(slice, got, slice.size - got); check(read > 0); got += read }
                if (i >= 0) emit(decibels(slice, got))
            }
        } finally {
            runCatching { microphone.stop() }
            microphone.release()
        }
    }.flowOn(Dispatchers.IO)
}
