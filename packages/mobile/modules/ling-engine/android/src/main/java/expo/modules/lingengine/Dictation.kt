package expo.modules.lingengine

import android.Manifest
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import expo.modules.interfaces.permissions.Permissions
import expo.modules.kotlin.Promise
import java.util.Locale

class Dictation {
  private val main = Handler(Looper.getMainLooper())
  private var generation = 0
  private var recognizer: SpeechRecognizer? = null
  private var pending: Promise? = null
  private var partial = ""

  fun start(context: Context, permissions: Permissions?, language: String, promise: Promise) {
    finish("cancelled")
    val id = generation
    pending = promise
    if (permissions == null || !SpeechRecognizer.isRecognitionAvailable(context)) {
      finish("unavailable")
      return
    }
    val mic = Manifest.permission.RECORD_AUDIO
    if (permissions.hasGrantedPermissions(mic)) listen(context, language, id)
    else permissions.askForPermissions({
      main.post {
        if (generation == id) {
          if (permissions.hasGrantedPermissions(mic)) listen(context, language, id)
          else finish("denied")
        }
      }
    }, mic)
  }

  private fun listen(context: Context, language: String, id: Int) {
    try {
      val speech = SpeechRecognizer.createSpeechRecognizer(context)
      recognizer = speech
      speech.setRecognitionListener(object : RecognitionListener {
        override fun onReadyForSpeech(params: Bundle?) {}
        override fun onBeginningOfSpeech() {}
        override fun onRmsChanged(rmsdB: Float) {}
        override fun onBufferReceived(buffer: ByteArray?) {}
        override fun onEndOfSpeech() {}
        override fun onEvent(eventType: Int, params: Bundle?) {}
        override fun onError(error: Int) {
          if (generation != id) return
          if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) finish("denied")
          else finish(if (partial.isEmpty()) "failed" else "partial", partial)
        }
        override fun onResults(results: Bundle?) {
          if (generation != id) return
          val text = transcript(results)
          if (text.isBlank()) finish("partial", partial) else finish("ok", text)
        }
        override fun onPartialResults(results: Bundle?) {
          if (generation == id) partial = transcript(results)
        }
      })
      speech.startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
        putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        putExtra(RecognizerIntent.EXTRA_LANGUAGE, language.ifBlank { Locale.getDefault().toLanguageTag() })
        putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
        putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
      })
      main.postDelayed({ if (generation == id) stop() }, 55000)
    } catch (_: RuntimeException) { finish("unavailable") }
  }

  private fun transcript(bundle: Bundle?) =
    bundle?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()

  fun stop() {
    val speech = recognizer ?: return cancel()
    val id = generation
    speech.stopListening()
    main.postDelayed({ if (generation == id) finish("partial", partial) }, 5000)
  }

  fun cancel() = finish("cancelled")

  private fun finish(status: String, text: String = "") {
    generation++
    recognizer?.destroy()
    recognizer = null
    partial = ""
    pending?.resolve(mapOf("status" to status, "text" to text))
    pending = null
  }
}
