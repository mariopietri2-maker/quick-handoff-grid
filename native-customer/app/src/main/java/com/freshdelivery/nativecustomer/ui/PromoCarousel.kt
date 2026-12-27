@file:OptIn(androidx.compose.foundation.ExperimentalFoundationApi::class)
package com.freshdelivery.nativecustomer.ui

import com.freshdelivery.nativecustomer.i18n.tr
import com.freshdelivery.nativecustomer.i18n.trf
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.layout.size
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.platform.LocalDensity
import com.airbnb.lottie.compose.LottieAnimation
import com.airbnb.lottie.compose.LottieCompositionSpec
import com.airbnb.lottie.compose.LottieConstants
import com.airbnb.lottie.compose.animateLottieCompositionAsState
import com.airbnb.lottie.compose.rememberLottieComposition
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.runtime.remember
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import androidx.compose.ui.layout.ContentScale
import coil.compose.AsyncImage

@Composable
internal fun PromoCarousel(
    promos: List<com.freshdelivery.nativecustomer.data.PromoBanner>,
    onPromoClick: (com.freshdelivery.nativecustomer.data.PromoBanner) -> Unit = {},
) {
    if (promos.isEmpty()) return
    val pagerState = rememberPagerState(pageCount = { promos.size })
    LaunchedEffect(promos.size) {
        if (promos.size <= 1) return@LaunchedEffect
        while (true) {
            delay(5000) // one full round of a card's animation
            val next = (pagerState.currentPage + 1) % promos.size
            runCatching { pagerState.animateScrollToPage(next) }
        }
    }
    val infinite = rememberInfiniteTransition(label = "promoMotion")
    val sheen by infinite.animateFloat(
        initialValue = -1f,
        targetValue = 2f,
        animationSpec = infiniteRepeatable(
            animation = tween(2800, easing = LinearEasing),
            repeatMode = RepeatMode.Restart,
        ),
        label = "sheen",
    )
    val sway by infinite.animateFloat(
        initialValue = -1f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(1250, easing = FastOutSlowInEasing), RepeatMode.Reverse),
        label = "sway",
    )
    val pulse by infinite.animateFloat(
        initialValue = 1f,
        targetValue = 1.05f,
        animationSpec = infiniteRepeatable(tween(800, easing = FastOutSlowInEasing), RepeatMode.Reverse),
        label = "pulse",
    )
    Column(
        Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp)
            .padding(top = 2.dp, bottom = 0.dp),
    ) {
        val passVertical = remember {
            object : NestedScrollConnection {
                override fun onPreScroll(available: Offset, source: NestedScrollSource): Offset {
                    return Offset(0f, 0f)
                }
            }
        }
        HorizontalPager(
            state = pagerState,
            modifier = Modifier
                .fillMaxWidth()
                .height(136.dp)
                .nestedScroll(passVertical)
                .clip(RoundedCornerShape(24.dp)),
            pageSpacing = 0.dp,
            userScrollEnabled = true,
        ) { page ->
            val promo = promos[page]
            val gradient = when (promo.gradient) {
                "dark" -> Brush.linearGradient(
                    listOf(Color(0xFF0F172A), Color(0xFF1E293B), Color(0xFF334155)),
                )
                else -> Brush.linearGradient(
                    listOf(Color(0xFFEA580C), Color(0xFFF97316), Color(0xFFC2410C)),
                )
            }
            Box(
                Modifier
                    .fillMaxSize()
                    .shadow(8.dp, RoundedCornerShape(24.dp))
                    .clip(RoundedCornerShape(24.dp))
                    .background(gradient)
                    .clickable { onPromoClick(promo) },
            ) {
                val animation = promo.animationUrl
                val photo = promo.imageUrl?.takeIf { it.isNotBlank() } ?: animation
                val active = pagerState.currentPage == page
                if (photo != null) {
                    PromoArt(still = promo.imageUrl, animation = animation, title = promo.title, active = active)
                    // Darken the left side so the text stays readable over the picture
                    // (animated cards are already dark there and keep only a light shade).
                    Box(
                        Modifier
                            .fillMaxSize()
                            .background(
                                if (animation != null) {
                                    Brush.horizontalGradient(
                                        0f to Color(0x6B000000),
                                        0.34f to Color(0x29000000),
                                        0.5f to Color.Transparent,
                                    )
                                } else {
                                    Brush.horizontalGradient(
                                        0f to Color(0xE6431407),
                                        0.45f to Color(0x99431407),
                                        0.7f to Color.Transparent,
                                    )
                                },
                            ),
                    )
                }
                if (animation == null) {
                    Box(
                        Modifier
                            .fillMaxSize()
                            .graphicsLayer {
                                translationX = sheen * 400f
                                alpha = 0.18f
                            }
                            .background(
                                Brush.horizontalGradient(
                                    listOf(Color.Transparent, Color.White, Color.Transparent),
                                ),
                            ),
                    )
                }
                Row(
                    Modifier.fillMaxSize().padding(18.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (photo == null) {
                        Box(
                            Modifier
                                .padding(end = 12.dp)
                                .clip(RoundedCornerShape(16.dp))
                                .background(Color.Black.copy(alpha = 0.35f))
                                .padding(12.dp),
                        ) {
                            Text("\uD83C\uDF81", style = MaterialTheme.typography.headlineMedium)
                        }
                    }
                    Column(Modifier.weight(1f).then(if (photo != null) Modifier.padding(end = 130.dp) else Modifier)) {
                        if (promo.tag.isNotBlank()) {
                            Text(
                                promo.tag,
                                color = Color.White.copy(alpha = 0.9f),
                                fontWeight = FontWeight.Bold,
                                style = MaterialTheme.typography.labelMedium,
                            )
                        }
                        Text(
                            promo.title,
                            color = Color.White,
                            fontWeight = FontWeight.Bold,
                            style = MaterialTheme.typography.titleMedium,
                            maxLines = 2,
                        )
                        if (promo.subtitle.isNotBlank()) {
                            Text(
                                promo.subtitle,
                                color = Color.White.copy(alpha = 0.9f),
                                style = MaterialTheme.typography.bodySmall,
                                maxLines = 2,
                            )
                        }
                        if (photo != null) {
                            Spacer(Modifier.height(6.dp))
                            Text(
                                tr("Παράγγειλε →"),
                                color = Color(0xFF7C2D12),
                                fontWeight = FontWeight.ExtraBold,
                                style = MaterialTheme.typography.labelMedium,
                                modifier = Modifier
                                    .graphicsLayer { scaleX = pulse; scaleY = pulse }
                                    .clip(RoundedCornerShape(99.dp))
                                    .background(Color(0xFFFDE047))
                                    .padding(horizontal = 10.dp, vertical = 4.dp),
                            )
                        }
                    }
                }
                promo.sticker?.let { text ->
                    PromoSticker(
                        text = text,
                        active = active,
                        sway = { sway },
                        modifier = Modifier.align(Alignment.TopEnd).padding(top = 10.dp, end = 12.dp),
                    )
                }
            }
        }
        if (promos.size > 1) {
            Spacer(Modifier.height(8.dp))
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.Center,
            ) {
                repeat(promos.size) { i ->
                    Box(
                        Modifier
                            .padding(horizontal = 3.dp)
                            .height(6.dp)
                            .width(if (i == pagerState.currentPage) 16.dp else 6.dp)
                            .clip(RoundedCornerShape(99.dp))
                            .background(
                                if (i == pagerState.currentPage) Color(0xFFEA580C)
                                else Color(0xFFCBD5E1),
                            ),
                    )
                }
            }
        }
    }
}

/** The moving picture of a card: its animation when it has one, otherwise its photo with a slow zoom. */
@Composable
private fun PromoArt(still: String?, animation: String?, title: String, active: Boolean) {
    val zoom by animateFloatAsState(
        targetValue = if (active && animation == null) 1.12f else 1f,
        animationSpec = tween(if (active) 6000 else 500, easing = LinearEasing),
        label = "promoZoom",
    )
    if (!still.isNullOrBlank()) {
        AsyncImage(
            model = still,
            contentDescription = title,
            contentScale = ContentScale.Crop,
            alignment = Alignment.CenterEnd,
            modifier = Modifier
                .fillMaxSize()
                .graphicsLayer {
                    scaleX = zoom
                    scaleY = zoom
                    transformOrigin = TransformOrigin(0.8f, 0.5f)
                },
        )
    }
    if (animation != null) {
        // Until it is loaded (or if it can't be) the still picture above stays; frame 0 looks the same.
        val composition by rememberLottieComposition(LottieCompositionSpec.Url(animation))
        val progress by animateLottieCompositionAsState(
            composition = composition,
            isPlaying = active,
            restartOnPlay = true,
            iterations = LottieConstants.IterateForever,
        )
        if (composition != null) {
            LottieAnimation(
                composition = composition,
                progress = { progress },
                contentScale = ContentScale.Crop,
                alignment = Alignment.CenterEnd,
                modifier = Modifier.fillMaxSize(),
            )
        }
    }
}

/** Yellow star with a short text ("ΔΩΡΟ", "−20%") that pops in when its card appears and then sways. */
@Composable
private fun PromoSticker(text: String, active: Boolean, sway: () -> Float, modifier: Modifier = Modifier) {
    val pop = remember { Animatable(1f) }
    LaunchedEffect(active) {
        if (active) {
            pop.snapTo(0f)
            delay(350)
            pop.animateTo(1f, spring(dampingRatio = 0.38f, stiffness = 320f))
        }
    }
    val size = when {
        text.length <= 3 -> 19.dp
        text.length <= 5 -> 15.dp
        text.length <= 8 -> 11.dp
        else -> 9.dp
    }
    Box(
        modifier
            .size(68.dp)
            .graphicsLayer {
                scaleX = pop.value
                scaleY = pop.value
                rotationZ = -10f + 6f * sway()
            }
            .drawBehind {
                val outer = this.size.minDimension / 2f
                val star = Path()
                for (i in 0 until 36) {
                    val r = if (i % 2 == 0) outer else outer * 0.87f
                    val a = Math.PI * i / 18
                    val x = center.x + r * kotlin.math.cos(a).toFloat()
                    val y = center.y + r * kotlin.math.sin(a).toFloat()
                    if (i == 0) star.moveTo(x, y) else star.lineTo(x, y)
                }
                star.close()
                drawPath(star, Color(0xFFFFD228))
            },
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text,
            color = Color(0xFF701C0A),
            fontWeight = FontWeight.Black,
            fontSize = with(LocalDensity.current) { size.toSp() },
            maxLines = 1,
        )
    }
}
