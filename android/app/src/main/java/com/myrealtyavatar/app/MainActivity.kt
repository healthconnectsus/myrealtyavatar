package com.myrealtyavatar.app

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Balance
import androidx.compose.material.icons.rounded.Forum
import androidx.compose.material.icons.rounded.Group
import androidx.compose.material.icons.rounded.Videocam
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp

enum class Tab(val label: String, val icon: ImageVector) { ask("Ask", Icons.Rounded.Forum), tour("Tour", Icons.Rounded.Videocam), decide("Decide", Icons.Rounded.Balance), team("Team", Icons.Rounded.Group) }

sealed interface Screen {
    data class Tabs(val tab: Tab, val ask: String? = null) : Plain(), Screen
    data class Capture(val voiceOnly: Boolean) : Plain(), Screen
    data class Story(val id: String) : Plain(), Screen
    object SunFinder : Screen
    object Weigh : Screen
    object Quiet : Screen
    object Compare : Screen
}

class MainActivity : ComponentActivity() {
    private var wanted by mutableStateOf<Screen?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(SystemBarStyle.dark(android.graphics.Color.TRANSPARENT), SystemBarStyle.dark(android.graphics.Color.TRANSPARENT))
        if (savedInstanceState == null) wanted = from(intent)
        setContent { AppTheme { Everything() } }
    }
    override fun onNewIntent(intent: Intent) { super.onNewIntent(intent); wanted = from(intent) }

    /** The shortcuts on the app's icon, and the widget. */
    private fun from(intent: Intent?): Screen? = when (intent?.action) {
        "com.myrealtyavatar.app.TOUR" -> Screen.Capture(false)
        "com.myrealtyavatar.app.NOTE" -> Screen.Capture(true)
        "com.myrealtyavatar.app.SUN" -> Screen.SunFinder
        "com.myrealtyavatar.app.RATES" -> Screen.Tabs(Tab.ask, "What are interest rates doing?")
        else -> null
    }

    @androidx.compose.runtime.Composable
    private fun Everything() {
        val desk = desk
        val path = remember { mutableStateListOf<Screen>(Screen.Tabs(Tab.ask)) }
        val now = path.last()
        fun open(next: Screen) {
            desk.player.close()
            if (next is Screen.Tabs) path.clear()
            if (path.lastOrNull() != next) path += next
        }
        fun back() { desk.player.close(); if (path.size > 1) path.removeAt(path.lastIndex) else open(Screen.Tabs(Tab.ask)) }
        LaunchedEffect(wanted) { wanted?.let { wanted = null; if (it !is Screen.Tabs) open(Screen.Tabs(Tab.tour)); open(it) } }
        BackHandler(path.size > 1 || (now as? Screen.Tabs)?.tab != Tab.ask) { back() }

        val dark = !(now is Screen.Tabs && now.tab != Tab.ask) && now != Screen.Compare
        // Tour and an empty Team begin with a photo under the clock.
        val photo = now is Screen.Tabs && (now.tab == Tab.tour || now.tab == Tab.team && desk.team.key.isEmpty())
        LaunchedEffect(dark, photo) {
            val clear = Color.Transparent.toArgb()
            val style = if (dark) SystemBarStyle.dark(clear) else SystemBarStyle.light(clear, clear)
            enableEdgeToEdge(if (photo) SystemBarStyle.dark(clear) else style, style)
        }
        Column(Modifier.fillMaxSize().background(if (dark) Ink.night else Ink.mist)) {
            Box(Modifier.weight(1f)) {
                AnimatedContent(now, transitionSpec = { (fadeIn() + scaleIn(initialScale = 0.96f)) togetherWith fadeOut() }, label = "screen") { screen ->
                    when (screen) {
                        is Screen.Tabs -> when (screen.tab) {
                            Tab.ask -> AskScreen(desk, screen.ask, { open(it) })
                            Tab.tour -> TourScreen(desk, { open(it) })
                            Tab.decide -> DecideScreen(desk, { open(it) })
                            Tab.team -> TeamScreen(desk)
                        }
                        is Screen.Capture -> CaptureScreen(desk, screen.voiceOnly, { back() }) { id -> path.removeAt(path.lastIndex); open(Screen.Story(id)) }
                        is Screen.Story -> StoryScreen(desk, screen.id, { back() })
                        Screen.SunFinder -> SunScreen(desk, { back() })
                        Screen.Weigh -> WeighScreen(desk, { back() })
                        Screen.Quiet -> QuietScreen(desk, { back() })
                        Screen.Compare -> CompareScreen(desk, { back() })
                    }
                }
                if (photo) Box(Modifier.fillMaxWidth().background(Brush.verticalGradient(listOf(Ink.night.copy(0.75f), Color.Transparent))).statusBarsPadding().height(12.dp))
            }
            if (now is Screen.Tabs) Row(Modifier.fillMaxWidth().background(if (dark) Ink.night else Color.White).navigationBarsPadding().padding(vertical = 6.dp), Arrangement.SpaceEvenly) {
                for (tab in Tab.entries) {
                    val on = tab == now.tab
                    val color = if (dark) Color.White.copy(if (on) 1f else 0.65f) else if (on) Ink.ink else Ink.soft
                    Column(Modifier.clip(androidx.compose.foundation.shape.RoundedCornerShape(16.dp)).clickable(role = Role.Tab) { if (!on) open(Screen.Tabs(tab)) }.semantics { selected = on }.width(80.dp).padding(vertical = 4.dp), Arrangement.spacedBy(2.dp), Alignment.CenterHorizontally) {
                        Box(Modifier.clip(CircleShape).background(if (on) Ink.lamp else Color.Transparent).padding(horizontal = 16.dp, vertical = 4.dp)) { Icon(tab.icon, null, Modifier.size(24.dp), tint = if (on) Ink.ink else color) }
                        Text(tab.label, color = color, style = type.labelSmall)
                    }
                }
            }
        }
    }
}
