package com.myrealtyavatar.app

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

/** Turns speech into a question, with the phone's own speech service. */
class Ears(private val context: Context) {
    private var recognizer: SpeechRecognizer? = null
    var on by mutableStateOf(false)
        private set
    var heard by mutableStateOf("")
        private set
    var level by mutableFloatStateOf(0f)
        private set
    val able get() = SpeechRecognizer.isRecognitionAvailable(context)

    fun listen(done: (String) -> Unit, problem: (String) -> Unit) {
        stop()
        heard = ""
        val made = SpeechRecognizer.createSpeechRecognizer(context)
        recognizer = made
        fun words(bundle: Bundle?) = bundle?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()
        made.setRecognitionListener(object : RecognitionListener {
            override fun onPartialResults(partial: Bundle?) { words(partial).let { if (it.isNotEmpty()) heard = it } }
            override fun onResults(results: Bundle?) { if (recognizer !== made) return; val said = words(results).ifEmpty { heard }; stop(); if (said.isBlank()) problem("I didn’t hear anything. Tap the microphone and try again.") else done(said) }
            override fun onError(error: Int) {
                if (recognizer !== made) return
                val said = heard
                stop()
                if (said.isNotBlank()) done(said)
                else problem(when (error) {
                    SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "I didn’t hear anything. Tap the microphone and try again."
                    SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "Speech needs a connection on this phone. You can type instead."
                    SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "The phone’s speech service may not use the microphone. You can type instead."
                    else -> "The phone couldn’t listen just now. You can type instead."
                })
            }
            override fun onRmsChanged(db: Float) { level = ((db + 2) / 12).coerceIn(0f, 1f) }
            override fun onReadyForSpeech(params: Bundle?) {}
            override fun onBeginningOfSpeech() {}
            override fun onBufferReceived(buffer: ByteArray?) {}
            override fun onEndOfSpeech() { level = 0f }
            override fun onEvent(type: Int, params: Bundle?) {}
        })
        on = true
        made.startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM).putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-US").putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true))
    }
    /** The person is done talking: work with what was heard. */
    fun finish() { recognizer?.stopListening() }
    fun stop() { on = false; level = 0f; recognizer?.destroy(); recognizer = null }
}
