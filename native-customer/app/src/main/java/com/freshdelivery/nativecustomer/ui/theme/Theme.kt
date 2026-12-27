package com.freshdelivery.nativecustomer.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Light / dark switch, set from the phone's setting in MainActivity (before the UI is drawn). */
object FreshPalette {
    @Volatile var dark: Boolean = false
}

private inline fun pick(light: Long, dark: Long): Color = Color(if (FreshPalette.dark) dark else light)

/** Fresh2GO orange brand — matches web themeColor #EA580C. */
val FreshGreen = Color(0xFFEA580C)      // primary orange
val FreshGreenDark: Color get() = pick(0xFFC2410C, 0xFFFB923C)  // deep orange (lighter on dark)
val FreshGreenSoft: Color get() = pick(0xFFFFEDD5, 0xFF3B2416)  // soft peach chip
val FreshTeal = Color(0xFFF97316)       // bright brand orange
val FreshTealDark = Color(0xFFEA580C)
val FreshTealSoft: Color get() = pick(0xFFFFF7ED, 0xFF2A1D14)
val FreshGold = Color(0xFFFBBF24)
val FreshViolet = Color(0xFFF97316)     // warm orange secondary accent
val FreshVioletSoft: Color get() = pick(0xFFFFEDD5, 0xFF3B2416)
val FreshAmber = Color(0xFFF59E0B)
val FreshAmberSoft: Color get() = pick(0xFFFFF4E5, 0xFF33270F)
val FreshRose = Color(0xFFF43F5E)
val FreshRoseSoft: Color get() = pick(0xFFFFE9EC, 0xFF3A1C22)
val FreshInk: Color get() = pick(0xFF1C1917, 0xFFF5F5F4)        // text
val FreshMuted: Color get() = pick(0xFF78716C, 0xFFA8A29E)
val FreshBg: Color get() = pick(0xFFFAFAF9, 0xFF0F0D0C)         // page
val FreshSurface: Color get() = pick(0xFFFFFFFF, 0xFF1C1917)    // cards
val FreshChip: Color get() = pick(0xFFF5F5F4, 0xFF292524)
val FreshDivider: Color get() = pick(0xFFE7E5E4, 0xFF3A3532)
/** Light tints that used to be hard-coded. */
val FreshWarnBg: Color get() = pick(0xFFFFF3E0, 0xFF3A2614)
val FreshCream: Color get() = pick(0xFFF3F0EB, 0xFF1F1B18)
val FreshSand: Color get() = pick(0xFFEEE6DC, 0xFF2A2420)
val FreshStone: Color get() = pick(0xFFF5F2EE, 0xFF221E1B)
val FreshMist: Color get() = pick(0xFFE8EEF2, 0xFF1E2327)
val FreshPlaceholder: Color get() = pick(0xFFEEEEEC, 0xFF292524)

val LoginGradient = Brush.linearGradient(
    listOf(Color(0xFFEA580C), Color(0xFFF97316), Color(0xFFC2410C)),
)

private fun freshColors() = if (FreshPalette.dark) darkColorScheme(
    primary = FreshGreen,
    onPrimary = Color.White,
    primaryContainer = FreshGreenSoft,
    onPrimaryContainer = FreshGreenDark,
    secondary = FreshViolet,
    onSecondary = Color.White,
    secondaryContainer = FreshVioletSoft,
    onSecondaryContainer = FreshGreenDark,
    background = FreshBg,
    surface = FreshSurface,
    surfaceVariant = FreshChip,
    surfaceContainerLowest = FreshSurface,
    surfaceContainerLow = FreshSurface,
    surfaceContainer = FreshSurface,
    surfaceContainerHigh = FreshSurface, // dialogs (Material's own colour is lilac)
    surfaceContainerHighest = FreshChip,
    onBackground = FreshInk,
    onSurface = FreshInk,
    onSurfaceVariant = FreshMuted,
    outline = FreshDivider,
    error = FreshRose,
    onError = Color.White,
) else lightColorScheme(
    primary = FreshGreen,
    onPrimary = Color.White,
    primaryContainer = FreshGreenSoft,
    onPrimaryContainer = FreshGreenDark,
    secondary = FreshViolet,
    onSecondary = Color.White,
    secondaryContainer = FreshVioletSoft,
    onSecondaryContainer = FreshGreenDark,
    background = FreshBg,
    surface = FreshSurface,
    surfaceVariant = FreshChip,
    surfaceContainerLowest = FreshSurface,
    surfaceContainerLow = FreshSurface,
    surfaceContainer = FreshSurface,
    surfaceContainerHigh = FreshSurface, // dialogs (Material's own colour is lilac)
    surfaceContainerHighest = FreshChip,
    onBackground = FreshInk,
    onSurface = FreshInk,
    onSurfaceVariant = FreshMuted,
    outline = FreshDivider,
    error = FreshRose,
    onError = Color.White,
)

private val FreshType = Typography(
    displaySmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.ExtraBold,
        fontSize = 30.sp,
        letterSpacing = (-0.5).sp,
    ),
    headlineMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 24.sp,
        letterSpacing = (-0.3).sp,
    ),
    headlineSmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 20.sp,
    ),
    titleLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 18.sp,
    ),
    titleMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 16.sp,
    ),
    bodyLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 16.sp,
    ),
    bodyMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
    ),
    bodySmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 12.sp,
    ),
    labelLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 14.sp,
    ),
    labelSmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Medium,
        fontSize = 11.sp,
    ),
)

private val FreshShapes = Shapes(
    extraSmall = RoundedCornerShape(8.dp),
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(20.dp),
    extraLarge = RoundedCornerShape(28.dp),
)

@Composable
fun FreshTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = freshColors(),
        typography = FreshType,
        shapes = FreshShapes,
    ) {
        // Texts and icons without their own colour follow light / dark mode. Without this they are black
        // on every screen that isn't inside a Surface or Scaffold (cart, address, support ...).
        CompositionLocalProvider(LocalContentColor provides FreshInk, content = content)
    }
}

/** Alias kept for MainActivity (expects FreshCustomerTheme). */
@Composable
fun FreshCustomerTheme(content: @Composable () -> Unit) {
    FreshTheme(content)
}
