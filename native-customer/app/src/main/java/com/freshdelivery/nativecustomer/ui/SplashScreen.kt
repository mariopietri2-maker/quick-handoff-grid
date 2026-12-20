package com.freshdelivery.nativecustomer.ui

import com.freshdelivery.nativecustomer.i18n.tr
import com.freshdelivery.nativecustomer.i18n.trf
import com.freshdelivery.nativecustomer.ui.theme.FreshSurface
import com.freshdelivery.nativecustomer.ui.theme.FreshInk
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.sin

/**
 * Launch splash — Fresh2GO stamp: orange app icon, white delivery bag,
 * souvlaki / crepe / pizza slice animate out of the bag (matches merch mark).
 */
@Composable
fun SplashScreen(
    appName: String = "Fresh2GO",
    tagline: String = tr("Φρέσκο φαγητό. Γρήγορη παράδοση."),
) {
    val infinite = rememberInfiniteTransition(label = "splash")

    // Full loop ~3.2s: food rises out, holds, settles
    val t by infinite.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            animation = tween(3200, easing = LinearEasing),
            repeatMode = RepeatMode.Restart,
        ),
        label = "progress",
    )

    // Soft pulse on the icon
    val pulse by infinite.animateFloat(
        initialValue = 0.98f,
        targetValue = 1.02f,
        animationSpec = infiniteRepeatable(
            animation = tween(1400, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "pulse",
    )

    // Loading dots
    val dotPhase by infinite.animateFloat(
        initialValue = 0f,
        targetValue = 3f,
        animationSpec = infiniteRepeatable(
            animation = tween(900, easing = LinearEasing),
            repeatMode = RepeatMode.Restart,
        ),
        label = "dots",
    )

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(FreshSurface),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Fresh2GoBagMark(
            size = 168.dp,
            modifier = Modifier.graphicsLayer {
                scaleX = pulse
                scaleY = pulse
            },
        )

        Spacer(Modifier.height(28.dp))

        // Wordmark: Fresh + 2GO
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Fresh", color = FreshInk, fontWeight = FontWeight.Black, fontSize = 30.sp)
            Text("2GO", color = Color(0xFFEA580C), fontWeight = FontWeight.Black, fontSize = 30.sp)
        }

        Spacer(Modifier.height(10.dp))
        Text(
            tagline,
            color = Color(0xFF9CA3AF),
            fontWeight = FontWeight.Medium,
            fontSize = 14.sp,
        )

        Spacer(Modifier.height(28.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            for (i in 0..2) {
                val active = (dotPhase.toInt() % 3) == i
                Box(
                    Modifier
                        .size(if (active) 9.dp else 7.dp)
                        .clip(CircleShape)
                        .background(
                            if (active) Color(0xFFFF8A3D) else Color(0xFFFF8A3D).copy(alpha = 0.28f),
                        ),
                )
            }
        }
    }
}
