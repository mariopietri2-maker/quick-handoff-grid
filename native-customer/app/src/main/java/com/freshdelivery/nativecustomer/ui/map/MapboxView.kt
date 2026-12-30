package com.freshdelivery.nativecustomer.ui.map

import com.freshdelivery.nativecustomer.i18n.tr
import com.freshdelivery.nativecustomer.i18n.trf
import com.freshdelivery.nativecustomer.ui.theme.FreshMist
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import coil.compose.SubcomposeAsyncImage
import com.freshdelivery.nativecustomer.BuildConfig
import java.net.URLEncoder


data class MapMarker(
    val lat: Double,
    val lng: Double,
    val label: String,
    val color: String,
)

private const val DEFAULT_LAT = 39.6650
private const val DEFAULT_LNG = 20.8537

/**
 * Customer tracking map — Mapbox **Static Images** (no WebGL / WebView).
 * Fixes the black screen on Track after order.
 *
 * Pins (from TrackTab):
 *  - Store  #F97316
 *  - Customer delivery address #10B981
 *  - No driver pin (platform does not operate delivery)
 */
@Composable
fun MapboxView(
    modifier: Modifier = Modifier,
    centerLat: Double?,
    centerLng: Double?,
    markers: List<MapMarker>,
) {
    val token = BuildConfig.MAPBOX_TOKEN
    val lat = centerLat ?: DEFAULT_LAT
    val lng = centerLng ?: DEFAULT_LNG

    val url = remember(lat, lng, markers) {
        buildStaticMapUrl(token, lat, lng, markers)
    }

    Box(modifier.background(FreshMist)) {
        SubcomposeAsyncImage(
            model = url,
            contentDescription = tr("Χάρτης παραγγελίας"),
            modifier = Modifier.fillMaxSize(),
            contentScale = ContentScale.Crop,
            loading = {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = Color(0xFF06C167))
                }
            },
            error = {
                Box(Modifier.fillMaxSize().background(FreshMist))
            },
        )
    }
}

private fun buildStaticMapUrl(
    token: String,
    centerLat: Double,
    centerLng: Double,
    markers: List<MapMarker>,
): String {
    // Same shape as the map box on the tracking page, so the crop does not cut the pins off.
    // pin-l+HEX(lng,lat) — Mapbox Static Images overlay
    val overlay = markers.joinToString(",") { m ->
        val hex = m.color.removePrefix("#").uppercase().filter { it.isLetterOrDigit() }.take(6)
            .ifBlank { "22C55E" }
        "pin-l+$hex(${m.lng},${m.lat})"
    }.ifBlank { null }

    val path = when {
        overlay != null && markers.size > 1 ->
            "https://api.mapbox.com/styles/v1/mapbox/streets-v12/static/$overlay/auto/800x680@2x"
        overlay != null ->
            "https://api.mapbox.com/styles/v1/mapbox/streets-v12/static/$overlay/$centerLng,$centerLat,14.2,0/800x680@2x"
        else ->
            "https://api.mapbox.com/styles/v1/mapbox/streets-v12/static/$centerLng,$centerLat,13.2,0/800x680@2x"
    }

    @Suppress("DEPRECATION")
    val encodedToken = URLEncoder.encode(token, "UTF-8")
    return if (markers.size > 1) {
        "$path?padding=110&access_token=$encodedToken"
    } else {
        "$path?access_token=$encodedToken"
    }
}
