package com.myrealtyavatar.app

import android.annotation.SuppressLint
import android.graphics.Color
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.webkit.WebViewAssetLoader
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.delay
import org.json.JSONArray
import org.json.JSONObject

/** The app's own address. Its pages come from inside the app; only the live answers use the network. */
private const val APP_HOST = "app.myrealtyavatar.com"

data class Said(val text: String, val status: Int) : Plain()

/** Moves the advisor's face and voice. One line at a time: a new one ends the one before. */
class Stage {
    internal var web: WebView? = null
    internal var opened by mutableStateOf(false)
    /** The advisor whose moving face is on screen; until then the portrait shows. */
    var ready by mutableStateOf("")
        internal set
    /** What is being said now, for the captions. */
    var words by mutableStateOf("")
        internal set
    private var run = 0
    private var speaking: CompletableDeferred<Boolean>? = null
    private var asking: CompletableDeferred<Said>? = null

    internal fun js(code: String) { web?.evaluateJavascript(code, null) }
    private fun quote(text: String) = JSONObject.quote(text)

    suspend fun say(who: String, key: String, text: String): Boolean = saying(text) { "stage.say($it, ${quote(text)}, ${quote("/voices/$who-$key.mp3")})" }
    private suspend fun saying(text: String, code: (Int) -> String): Boolean {
        hush()
        val mine = run
        val done = CompletableDeferred<Boolean>()
        speaking = done
        words = text
        if (opened) js(code(mine)) else { // the page isn't there: the words stay long enough to read
            delay(900L + text.length * 60)
            spoke(mine, true)
        }
        return done.await()
    }

    /** Asks the live persona. The answer comes back first; the voice follows and ends by itself. */
    suspend fun ask(turns: List<Pair<String, String>>): Said {
        hush()
        if (!opened) return Said("", 0)
        mood("thinking")
        val answer = CompletableDeferred<Said>()
        asking = answer
        js("stage.ask($run, ${JSONArray(turns.map { JSONObject().put("role", it.first).put("text", it.second) })})")
        return answer.await().also { mood("") }
    }

    fun hush() {
        run++
        words = ""
        speaking?.complete(false)
        speaking = null
        asking?.complete(Said("", -1))
        asking = null
        js("stage.stop()")
    }
    fun mood(state: String) = js("stage.mood(${quote(state)})")
    fun hearing(on: Boolean) = js("stage.hearing($on)")
    fun show(look: String) = js("stage.show(${quote(look)})")
    fun small(on: Boolean) = js("stage.small($on)")
    fun look(way: String) = js("stage.look(${quote(way)})")

    internal fun spoke(which: Int, done: Boolean) { if (which == run) { words = ""; speaking?.complete(done); speaking = null } }
    internal fun answered(which: Int, text: String, status: Int) { if (which == run) { if (status == 200) words = text; asking?.complete(Said(text, status)); asking = null } }
}

/** What the page may tell the app. It arrives on another thread. */
class StageBridge(private val stage: Stage, private val post: (() -> Unit) -> Unit) {
    @JavascriptInterface fun open() = post { stage.opened = true }
    @JavascriptInterface fun ready(who: String) = post { stage.ready = who }
    @JavascriptInterface fun failed(why: String) = post { android.util.Log.w("Stage", why) }
    @JavascriptInterface fun spoke(run: Int, done: Boolean) = post { stage.spoke(run, done) }
    @JavascriptInterface fun answered(run: Int, text: String, status: Int) = post { stage.answered(run, text, status) }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun StageView(stage: Stage, who: String, name: String, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val owner = LocalLifecycleOwner.current
    val web = remember {
        val loader = WebViewAssetLoader.Builder().setDomain(APP_HOST).addPathHandler("/voices/") { name -> context.desk.voices.open(name)?.let { WebResourceResponse("audio/mpeg", null, it) } }.addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(context)).build()
        WebView(context).apply {
            setBackgroundColor(Color.TRANSPARENT)
            settings.javaScriptEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            importantForAccessibility = android.view.View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest) = loader.shouldInterceptRequest(request.url)
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = request.url.host != APP_HOST
                override fun onRenderProcessGone(view: WebView, detail: android.webkit.RenderProcessGoneDetail): Boolean { stage.ready = ""; stage.opened = false; stage.web = null; stage.hush(); return true }
            }
            addJavascriptInterface(StageBridge(stage) { work -> post { work() } }, "Host")
            loadUrl("https://$APP_HOST/stage/index.html")
        }
    }
    DisposableEffect(web) {
        stage.web = web
        val watch = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_PAUSE) { stage.hush(); web.onPause() } else if (event == Lifecycle.Event.ON_RESUME) web.onResume()
        }
        owner.lifecycle.addObserver(watch)
        onDispose {
            owner.lifecycle.removeObserver(watch)
            stage.hush()
            stage.web = null
            stage.ready = ""
            stage.opened = false
            web.destroy()
        }
    }
    LaunchedEffect(who, stage.opened) { if (stage.opened) { stage.hush(); stage.js("stage.load('$who')") } }

    Box(modifier.semantics { contentDescription = "$name, an AI avatar" }) {
        if (stage.ready != who) rememberPicture("asset:avatar/$who.webp", 1200)?.let { Image(it, null, Modifier.align(Alignment.BottomCenter).fillMaxHeight(0.9f), contentScale = ContentScale.FillHeight) }
        // No touches: the page is only a picture that moves.
        AndroidView({ web }, Modifier.fillMaxSize())
    }
}
