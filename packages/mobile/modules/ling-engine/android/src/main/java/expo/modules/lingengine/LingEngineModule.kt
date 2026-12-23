package expo.modules.lingengine

import android.speech.tts.TextToSpeech
import android.os.Handler
import android.os.Looper
import java.util.Locale
import android.app.AlertDialog
import android.content.Context
import android.net.Uri
import android.text.InputType
import android.view.WindowManager
import android.widget.EditText
import expo.modules.kotlin.Promise
import java.net.HttpURLConnection
import java.net.URL
import java.net.Proxy
import org.json.JSONObject
import android.content.res.AssetManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.UUID

class LingEngineModule : Module() {
  private val main = Handler(Looper.getMainLooper())
  private val dictation = Dictation()
  private var reader: TextToSpeech? = null
  private var generation = 0

  private fun stopReading() {
    generation++
    reader?.stop()
    reader?.shutdown()
    reader = null
  }

  override fun definition() = ModuleDefinition {
    Name("LingEngine")
    OnDestroy { main.post { stopReading(); dictation.cancel() } }
    AsyncFunction("dictate") { language: String, promise: Promise ->
      val context = requireNotNull(appContext.reactContext).applicationContext
      main.post {
        stopReading()
        dictation.start(context, appContext.permissions, language, promise)
      }
    }
    AsyncFunction("finishDictation") { cancel: Boolean ->
      main.post { if (cancel) dictation.cancel() else dictation.stop() }
      Unit
    }
    AsyncFunction("notifyExtension") { title: String, body: String, tag: String ->
      val context = requireNotNull(appContext.reactContext).applicationContext
      LingMessagingService.post(context, title, body, "extension.$tag", System.currentTimeMillis())
    }
    AsyncFunction("pushToken") { prompt: Boolean, promise: Promise ->
      val context = requireNotNull(appContext.reactContext).applicationContext
      main.post { LingMessagingService.register(context, appContext.permissions, prompt, promise) }
    }
    AsyncFunction("setPushEnabled") { enabled: Boolean, promise: Promise ->
      LingMessagingService.setEnabled(requireNotNull(appContext.reactContext).applicationContext, enabled, promise)
    }
    AsyncFunction("isSpeaking") { promise: Promise ->
      main.post { promise.resolve(reader?.isSpeaking == true) }
    }
    AsyncFunction("speak") { text: String, language: String, rate: Double, pitch: Double, promise: Promise ->
      val context = requireNotNull(appContext.reactContext).applicationContext
      main.post {
        stopReading()
        if (text.isEmpty()) {
          promise.resolve(true)
          return@post
        }
        val request = generation
        reader = TextToSpeech(context) { status ->
          main.post ready@{
            val engine = reader
            if (request != generation || status != TextToSpeech.SUCCESS || engine == null) {
              promise.resolve(false)
              return@ready
            }
            val locale = Locale.forLanguageTag(language)
            val voice = engine.voices?.filter { !it.isNetworkConnectionRequired && it.locale.language == locale.language }
              ?.maxByOrNull { if (it.locale == locale) Int.MAX_VALUE else it.quality }
            if (voice == null || engine.setVoice(voice) != TextToSpeech.SUCCESS) {
              promise.resolve(false)
              return@ready
            }
            engine.setSpeechRate(rate.toFloat())
            engine.setPitch(pitch.toFloat())
            val ok = text.chunked(TextToSpeech.getMaxSpeechInputLength()).all { chunk ->
              engine.speak(chunk, TextToSpeech.QUEUE_ADD, null, UUID.randomUUID().toString()) == TextToSpeech.SUCCESS
            }
            if (!ok) stopReading()
            promise.resolve(ok)
          }
        }
      }
    }
    Function("reading") { preferences().getString("reading", "{}") ?: "{}" }
    Function("saveReading") { value: String ->
      preferences().edit().putString("reading", value).apply()
    }
    AsyncFunction("connectKey") { path: String, submit: String, cancel: String, promise: Promise ->
      require(Regex("/api/integration/[a-zA-Z0-9_-]+/connect/key").matches(path))
      val activity = requireNotNull(appContext.currentActivity)
      val info = synchronized(LingEngineModule::class.java) { JSONObject(requireNotNull(connection)) }
      val url = URL(URL(info.getString("url")), path)
      require(url.protocol == "http" && url.host == "127.0.0.1" && url.port > 0)
      activity.runOnUiThread {
        if (activity.isFinishing || activity.isDestroyed) {
          promise.resolve(0)
          return@runOnUiThread
        }
        val field = EditText(activity).apply {
          inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
          isSaveEnabled = false
          hint = "API Key"
        }
        val dialog = AlertDialog.Builder(activity).setTitle(path.split("/")[3]).setView(field)
          .setNegativeButton(cancel) { _, _ -> promise.resolve(0) }
          .setOnCancelListener { promise.resolve(0) }
          .setPositiveButton(submit) { _, _ ->
            val key = field.text.toString().trim()
            field.text.clear()
            if (key.isEmpty()) promise.resolve(0)
            else Thread {
              val status = runCatching {
                val http = url.openConnection(Proxy.NO_PROXY) as HttpURLConnection
                try {
                  http.instanceFollowRedirects = false
                  http.connectTimeout = 10000
                  http.readTimeout = 30000
                  http.requestMethod = "POST"
                  http.doOutput = true
                  http.setRequestProperty("Content-Type", "application/json")
                  http.setRequestProperty("Authorization", info.getString("authorization"))
                  http.setRequestProperty("x-opencode-directory", Uri.encode(info.getString("workspace")))
                  http.outputStream.use { it.write(JSONObject().put("key", key).toString().toByteArray()) }
                  http.responseCode
                } finally {
                  http.disconnect()
                }
              }.getOrDefault(-1)
              promise.resolve(status)
            }.start()
          }.create()
        dialog.window?.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        dialog.show()
      }
    }
    AsyncFunction("start") {
      val context = requireNotNull(appContext.reactContext).applicationContext
      synchronized(LingEngineModule::class.java) { start(context) }
    }
  }

  private fun preferences() = requireNotNull(appContext.reactContext).getSharedPreferences("Ling", Context.MODE_PRIVATE)

  private external fun launch(args: Array<String>): Int

  private fun start(context: Context): String {
    connection?.let { return it }
    if (channel == null) {
      System.loadLibrary("lingengine")
      val runtime = File(context.codeCacheDir, "LingRuntime.bundle")
      if (runtime.exists()) check(runtime.deleteRecursively())
      unpack(context.assets, runtime.name, runtime)
      val home = File(context.noBackupFilesDir, "LingEngine")
      val ready = File(context.cacheDir, UUID.randomUUID().toString())
      val pluginKeyPath = PluginVault.prepare(home)
      val args = arrayOf("node", File(runtime, "engine.mjs").path, home.path, ready.path, pluginKeyPath)
      val thread = Thread(null, {
        try {
          launch(args)
        } finally {
          if (pluginKeyPath.isNotEmpty()) File(pluginKeyPath).delete()
        }
      }, "LingEngine", 8L * 1024 * 1024)
      thread.start()
      channel = ready
    }
    val ready = requireNotNull(channel)
    repeat(600) {
      if (ready.exists()) {
        val result = ready.readText()
        check(ready.delete())
        connection = result
        return result
      }
      Thread.sleep(50)
    }
    error("Engine startup timed out")
  }

  private fun unpack(assets: AssetManager, path: String, output: File) {
    val entries = requireNotNull(assets.list(path))
    if (entries.isEmpty()) {
      assets.open(path).use { input -> output.outputStream().use { input.copyTo(it) } }
      return
    }
    check(output.mkdirs())
    entries.forEach { unpack(assets, "$path/$it", File(output, it)) }
  }

  private companion object {
    var channel: File? = null
    var connection: String? = null
  }
}
