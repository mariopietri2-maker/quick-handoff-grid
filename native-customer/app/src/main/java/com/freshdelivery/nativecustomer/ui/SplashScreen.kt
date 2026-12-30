package com.freshdelivery.nativecustomer.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.Easing
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathMeasure
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.freshdelivery.nativecustomer.ui.theme.FreshInk
import com.freshdelivery.nativecustomer.ui.theme.FreshTealSoft
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withTimeoutOrNull

/** Where the opening logo lands: the logo of the first screen, which stays hidden until then. */
object LaunchLogo {
    var target by mutableStateOf<Rect?>(null)
    var opening by mutableStateOf(false)
}

/** Put on the logo of the first screen (home header, login). */
fun Modifier.launchLogoTarget(): Modifier = this
    .onGloballyPositioned { if (LaunchLogo.opening) LaunchLogo.target = it.boundsInRoot() }
    .graphicsLayer { alpha = if (LaunchLogo.opening) 0f else 1f }

private class Key(val at: Float, val value: Float, val ease: Easing = LinearEasing)

/** Value of a keyframe track at [t]; the easing of a key leads to the next one. */
private fun track(t: Float, vararg k: Key): Float {
    if (t <= k.first().at) return k.first().value
    for (i in 0 until k.size - 1) {
        if (t < k[i + 1].at) {
            val p = k[i].ease.transform((t - k[i].at) / (k[i + 1].at - k[i].at))
            return k[i].value + (k[i + 1].value - k[i].value) * p
        }
    }
    return k.last().value
}

private val In = CubicBezierEasing(0.42f, 0f, 1f, 1f)
private val Out = CubicBezierEasing(0f, 0f, 0.4f, 1f)
private const val INTRO_MS = 1300
private const val QUICK_FROM = 780f
private val Orange = Color(0xFFEA580C)

private fun svg(d: String): Path = PathParser().parsePathString(d).toPath()

/**
 * Opening: the logo drops, bounces, its leaf pops out, then it flies to its place on the first screen.
 * [full] = first opening of the day; otherwise only the last part plays.
 * [ready] = the app knows which screen to show. [onIntro] = time to build that screen under this one.
 */
@Composable
fun OpeningSplash(full: Boolean, ready: Boolean, onIntro: () -> Unit, onDone: () -> Unit) {
    val clock = remember { Animatable(if (full) 0f else QUICK_FROM) }
    val fly = remember { Animatable(0f) }
    var waiting by remember { mutableStateOf(false) }
    val isReady by rememberUpdatedState(ready)

    DisposableEffect(Unit) {
        LaunchLogo.target = null
        LaunchLogo.opening = true
        onDispose { LaunchLogo.opening = false }
    }
    LaunchedEffect(Unit) {
        val end = INTRO_MS.toFloat()
        clock.animateTo(end, tween((end - clock.value).toInt(), easing = LinearEasing))
        onIntro()
        waiting = !isReady
        snapshotFlow { isReady }.first { it }
        waiting = false
        // The first screen is built during this still moment, so the flight itself stays smooth.
        clock.animateTo(end + 220f, tween(220, easing = LinearEasing))
        withTimeoutOrNull(700) { snapshotFlow { LaunchLogo.target }.first { it != null } }
        repeat(2) { withFrameNanos { } }
        fly.animateTo(1f, tween(520, easing = CubicBezierEasing(0.6f, 0f, 0.2f, 1f)))
        onDone()
    }

    BoxWithConstraints(
        Modifier
            .fillMaxSize()
            // Nothing under the opening can be pressed by accident.
            .pointerInput(Unit) { awaitPointerEventScope { while (true) awaitPointerEvent().changes.forEach { it.consume() } } },
    ) {
        val density = LocalDensity.current
        val logo = 150.dp
        val logoPx = with(density) { logo.toPx() }
        val left = (constraints.maxWidth - logoPx) / 2f
        val top = constraints.maxHeight * 0.45f - logoPx / 2f

        Box(Modifier.fillMaxSize().graphicsLayer { alpha = 1f - ((fly.value - 0.25f) / 0.6f).coerceIn(0f, 1f) }.background(FreshTealSoft))

        // Shadow on the floor
        Canvas(Modifier.fillMaxSize()) {
            val t = if (full) clock.value else 1000f
            val s = track(t, Key(0f, 0.2f, In), Key(420f, 1f, Out), Key(700f, 0.75f, In), Key(860f, 1f))
            val a = track(t, Key(0f, 0f, In), Key(420f, 0.12f)) * (1f - fly.value * 5f).coerceIn(0f, 1f)
            val w = logoPx * 0.84f * s
            drawOval(Color.Black.copy(alpha = a), Offset(size.width / 2f - w / 2f, top + logoPx + 6.dp.toPx()), Size(w, 10.dp.toPx()))
        }

        // Name
        Row(
            Modifier
                .align(Alignment.TopCenter)
                .offset(y = with(density) { (top + logoPx).toDp() } + 34.dp)
                .graphicsLayer { alpha = (1f - fly.value * 4f).coerceIn(0f, 1f) },
        ) {
            val word = { t: Float -> track(t, Key(880f, 0f, Out), Key(1240f, 1f)) }
            Text(
                "Fresh", color = FreshInk, fontWeight = FontWeight.Black, fontSize = 34.sp,
                modifier = Modifier.graphicsLayer { val p = word(clock.value); alpha = p; translationX = (1f - p) * 26.dp.toPx() },
            )
            Text(
                "2GO", color = Orange, fontWeight = FontWeight.Black, fontSize = 34.sp,
                modifier = Modifier.graphicsLayer { val p = word(clock.value); alpha = p; translationX = -(1f - p) * 26.dp.toPx() },
            )
        }

        // Logo: the outer layer flies, the inner one drops and bounces
        Box(
            Modifier
                .size(logo)
                .graphicsLayer {
                    val to = LaunchLogo.target
                    val p = fly.value
                    transformOrigin = TransformOrigin(0f, 0f)
                    translationX = left + ((to?.left ?: left) - left) * p
                    translationY = top + ((to?.top ?: top) - top) * p
                    val s = 1f + ((to?.width ?: logoPx) / logoPx - 1f) * p
                    scaleX = s
                    scaleY = s
                    if (to == null) alpha = 1f - p
                },
        ) {
            BouncingLogo(full = full, waiting = waiting, clock = { clock.value }, dropFrom = { top + logoPx * 1.2f })
        }
    }
}

@Composable
private fun BouncingLogo(full: Boolean, waiting: Boolean, clock: () -> Float, dropFrom: () -> Float) {
    val handle = remember { svg("M38,37 V31 a12,12 0 0 1 24,0 V37") }
    val bag = remember { svg("M25,38 h50 l-3.4,39.6 a5,5 0 0 1 -5,4.4 H33.4 a5,5 0 0 1 -5,-4.4 Z") }
    val leaf = remember { svg("M63,22 c5,-8 14,-9 18,-7 c-1,8 -9,13 -18,7z") }
    val arrow = remember { svg("M44,51 l11,8.5 l-11,8.5") }
    val arrowMeasure = remember { PathMeasure().apply { setPath(arrow, false) } }
    val arrowPart = remember { Path() }
    // Still loading after the intro: the arrow keeps nudging, so the app never looks frozen.
    val nudge = if (waiting) {
        rememberInfiniteTransition(label = "waiting").animateFloat(
            0f, 5f, infiniteRepeatable(tween(420, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "nudge",
        ).value
    } else 0f

    Canvas(
        Modifier.fillMaxSize().graphicsLayer {
            val t = if (full) clock() else 1000f
            transformOrigin = TransformOrigin(0.5f, 1f)
            translationY = track(
                t, Key(0f, -dropFrom(), In), Key(420f, 0f), Key(520f, 0f, Out),
                Key(700f, -size.height * 0.2f, In), Key(860f, 0f),
            )
            scaleX = track(t, Key(0f, 0.92f), Key(420f, 0.92f, Out), Key(520f, 1.16f, Out), Key(700f, 0.97f, In), Key(860f, 1.05f, Out), Key(1000f, 1f))
            scaleY = track(t, Key(0f, 1.08f), Key(420f, 1.08f, Out), Key(520f, 0.82f, Out), Key(700f, 1.04f, In), Key(860f, 0.95f, Out), Key(1000f, 1f))
        },
    ) {
        val t = clock()
        scale(size.width / 100f, pivot = Offset.Zero) {
            drawRoundRect(Orange, size = Size(100f, 100f), cornerRadius = CornerRadius(23f))
            drawPath(handle, Color.White, style = Stroke(6f, cap = StrokeCap.Round))
            drawPath(bag, Color.White)
            val drawn = if (full) track(t, Key(620f, 0f, Out), Key(1000f, 1f)) else 1f
            if (drawn > 0f) {
                arrowPart.rewind()
                arrowMeasure.getSegment(0f, arrowMeasure.length * drawn, arrowPart, true)
                withTransform({ translate(nudge - if (nudge > 0f) 2.5f else 0f, 0f) }) {
                    drawPath(arrowPart, Orange, style = Stroke(7f, cap = StrokeCap.Round, join = StrokeJoin.Round))
                }
            }
            val size = track(t, Key(820f, 0f, Out), Key(1060f, 1.25f, FastOutSlowInEasing), Key(1300f, 1f))
            val turn = track(t, Key(820f, -70f, Out), Key(1060f, 14f, FastOutSlowInEasing), Key(1300f, 0f))
            if (size > 0f) {
                withTransform({
                    rotate(turn, Offset(63f, 22f))
                    scale(size, size, Offset(63f, 22f))
                }) { drawPath(leaf, Color(0xFFFDE68A)) }
            }
        }
    }
}
