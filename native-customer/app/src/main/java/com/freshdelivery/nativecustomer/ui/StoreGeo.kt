package com.freshdelivery.nativecustomer.ui

import com.freshdelivery.nativecustomer.i18n.tr
import com.freshdelivery.nativecustomer.i18n.trf
import com.freshdelivery.nativecustomer.data.StoreRow
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

internal enum class HomeFilter { All, Open, Near, Fav, Deals, Soon, FreeDelivery, HighRated }

private const val EARTH_RADIUS_KM = 6371.0

internal fun storeDistanceKm(lat: Double, lng: Double, store: StoreRow): Double {
    val slat = store.latitude ?: return Double.MAX_VALUE
    val slng = store.longitude ?: return Double.MAX_VALUE
    val dLat = Math.toRadians(slat - lat)
    val dLng = Math.toRadians(slng - lng)
    val a = sin(dLat / 2) * sin(dLat / 2) +
        cos(Math.toRadians(lat)) * cos(Math.toRadians(slat)) *
        sin(dLng / 2) * sin(dLng / 2)
    return EARTH_RADIUS_KM * 2 * atan2(sqrt(a), sqrt(1 - a))
}

/** Does the store deliver to (lat,lng)? Drawn area first, then its km radius (default 7). Same rule as the server. */
internal fun storeDeliversTo(lat: Double, lng: Double, store: StoreRow): Boolean {
    val ring = runCatching {
        store.delivery_area?.jsonObject?.get("coordinates")?.let { it as kotlinx.serialization.json.JsonArray }?.get(0) as? kotlinx.serialization.json.JsonArray
    }.getOrNull()
    if (ring != null && ring.size >= 4) {
        var inside = false
        var j = ring.size - 1
        for (i in ring.indices) {
            val pi = ring[i] as kotlinx.serialization.json.JsonArray
            val pj = ring[j] as kotlinx.serialization.json.JsonArray
            val xi = pi[0].jsonPrimitive.content.toDouble(); val yi = pi[1].jsonPrimitive.content.toDouble()
            val xj = pj[0].jsonPrimitive.content.toDouble(); val yj = pj[1].jsonPrimitive.content.toDouble()
            if ((yi > lat) != (yj > lat) && lng < (xj - xi) * (lat - yi) / ((yj - yi).takeIf { it != 0.0 } ?: 1e-12) + xi) inside = !inside
            j = i
        }
        return inside
    }
    if (store.latitude == null || store.longitude == null) return true
    return storeDistanceKm(lat, lng, store) <= (store.delivery_radius_km ?: 7.0)
}

/** A store is open if the owner didn't force an override and it has no holiday
 *  today and today's opening_hours window covers the current time. */
private fun parseInstant(s: String?): java.time.Instant? =
    s?.let { runCatching { java.time.OffsetDateTime.parse(it).toInstant() }.getOrNull() }

/**
 * A store is open only after the owner taps "open" (status_override = open). It never opens by
 * itself; the server closes it automatically at the end of the shift (auto_close_at).
 */
internal fun isStoreOpenNow(store: StoreRow): Boolean {
    if (store.is_active == false) return false
    val ov = store.status_override?.trim()?.lowercase().orEmpty()
    if (ov !in setOf("open", "force_open")) return false
    val now = java.time.Instant.now()
    parseInstant(store.pause_until)?.let { if (it.isAfter(now)) return false }
    parseInstant(store.auto_close_at)?.let { if (!it.isAfter(now)) return false }
    return true
}

/** Same as [isStoreOpenNow] for a future moment (order-for-later slots). */
internal fun isStoreOpenAt(store: StoreRow, at: java.time.ZonedDateTime): Boolean {
    if (!isStoreOpenNow(store)) return false
    val close = parseInstant(store.auto_close_at) ?: return true
    return !at.toInstant().isAfter(close.minusSeconds(600))
}

/** Pickable times: every 15 min from ~30 min ahead, up to 6 hours, only while the store is open. */
internal fun scheduleSlots(store: StoreRow, now: java.time.ZonedDateTime = java.time.ZonedDateTime.now(ZoneId.of("Europe/Athens"))): List<java.time.ZonedDateTime> {
    var t = now.plusMinutes(30).withSecond(0).withNano(0)
    val rem = t.minute % 15
    if (rem != 0) t = t.plusMinutes((15 - rem).toLong())
    val end = now.plusHours(6).minusMinutes(5)
    val out = mutableListOf<java.time.ZonedDateTime>()
    while (!t.isAfter(end)) {
        if (isStoreOpenAt(store, t)) out += t
        t = t.plusMinutes(15)
    }
    return out
}

private fun withinSchedule(store: StoreRow, at: LocalDateTime? = null): Boolean {
    val hours = store.opening_hours ?: return true
    val now = at ?: LocalDateTime.now(ZoneId.of("Europe/Athens"))
    val key = when (now.dayOfWeek) {
        DayOfWeek.MONDAY -> "mon"
        DayOfWeek.TUESDAY -> "tue"
        DayOfWeek.WEDNESDAY -> "wed"
        DayOfWeek.THURSDAY -> "thu"
        DayOfWeek.FRIDAY -> "fri"
        DayOfWeek.SATURDAY -> "sat"
        DayOfWeek.SUNDAY -> "sun"
    }
    val obj = hours.jsonObject[key]?.jsonObject ?: return true
    val enabled = obj["enabled"]?.jsonPrimitive?.booleanOrNull ?: true
    if (!enabled) return false
    fun toMin(v: String): Int? {
        val hhmm = v.trim().split(":")
        if (hhmm.size != 2) return null
        return hhmm[0].toIntOrNull()?.times(60)?.plus(hhmm[1].toIntOrNull() ?: 0)
    }
    val open = obj["open"]?.jsonPrimitive?.contentOrNull ?: return true
    val close = obj["close"]?.jsonPrimitive?.contentOrNull ?: return true
    val openMin = toMin(open) ?: return true
    val closeMin = toMin(close) ?: return true
    val nowMin = now.hour * 60 + now.minute
    // Overnight (17:00–04:00)
    if (closeMin <= openMin) return nowMin >= openMin || nowMin <= closeMin
    return nowMin >= openMin && nowMin <= closeMin
}

/** Next open window label for closed stores, e.g. "Ανοίγει 12:00" or null. */

/** True if store is closed now but opens within [withinMin] minutes (Europe/Athens). */
internal fun isOpeningSoon(store: StoreRow, withinMin: Int = 60): Boolean {
    if (isStoreOpenNow(store)) return false
    if (store.is_active == false) return false
    if (store.status_override?.trim()?.lowercase() in setOf("closed", "force_closed")) return false
    val hours = store.opening_hours ?: return false
    val now = LocalDateTime.now(ZoneId.of("Europe/Athens"))
    val key = when (now.dayOfWeek) {
        DayOfWeek.MONDAY -> "mon"
        DayOfWeek.TUESDAY -> "tue"
        DayOfWeek.WEDNESDAY -> "wed"
        DayOfWeek.THURSDAY -> "thu"
        DayOfWeek.FRIDAY -> "fri"
        DayOfWeek.SATURDAY -> "sat"
        DayOfWeek.SUNDAY -> "sun"
    }
    val obj = hours.jsonObject[key]?.jsonObject ?: return false
    val enabled = obj["enabled"]?.jsonPrimitive?.booleanOrNull ?: true
    if (!enabled) return false
    val open = obj["open"]?.jsonPrimitive?.contentOrNull ?: return false
    val parts = open.trim().split(":")
    if (parts.size != 2) return false
    val openMin = (parts[0].toIntOrNull() ?: return false) * 60 + (parts[1].toIntOrNull() ?: 0)
    val nowMin = now.hour * 60 + now.minute
    val delta = openMin - nowMin
    return delta in 1..withinMin
}

internal fun nextOpenHint(store: StoreRow): String? {
    if (isStoreOpenNow(store)) return null
    if (store.status_override == "closed") return "Κλειστό σήμερα"
    val hours = store.opening_hours ?: return null
    val now = LocalDateTime.now(ZoneId.of("Europe/Athens"))
    val days = listOf(
        DayOfWeek.MONDAY to "mon",
        DayOfWeek.TUESDAY to "tue",
        DayOfWeek.WEDNESDAY to "wed",
        DayOfWeek.THURSDAY to "thu",
        DayOfWeek.FRIDAY to "fri",
        DayOfWeek.SATURDAY to "sat",
        DayOfWeek.SUNDAY to "sun",
    )
    fun toMin(v: String): Int? {
        val hhmm = v.trim().split(":")
        if (hhmm.size != 2) return null
        return hhmm[0].toIntOrNull()?.times(60)?.plus(hhmm[1].toIntOrNull() ?: 0)
    }
    fun fmt(min: Int): String = "%02d:%02d".format(min / 60, min % 60)
    // Search today then next 6 days
    for (offset in 0..6) {
        val day = now.toLocalDate().plusDays(offset.toLong()).dayOfWeek
        val key = days.first { it.first == day }.second
        val schedule = hours.jsonObject[key] ?: continue
        val obj = schedule.jsonObject
        val enabled = obj["enabled"]?.jsonPrimitive?.booleanOrNull ?: true
        if (!enabled) continue
        val open = obj["open"]?.jsonPrimitive?.contentOrNull ?: continue
        val openMin = toMin(open) ?: continue
        val minuteOfDay = now.hour * 60 + now.minute
        if (offset == 0 && minuteOfDay < openMin) {
            return trf("Ανοίγει %s", fmt(openMin))
        }
        if (offset > 0) {
            val label = when (offset) {
                1 -> tr("Αύριο")
                else -> when (day) {
                    DayOfWeek.MONDAY -> tr("Δευ")
                    DayOfWeek.TUESDAY -> tr("Τρί")
                    DayOfWeek.WEDNESDAY -> tr("Τετ")
                    DayOfWeek.THURSDAY -> tr("Πέμ")
                    DayOfWeek.FRIDAY -> tr("Παρ")
                    DayOfWeek.SATURDAY -> tr("Σάβ")
                    DayOfWeek.SUNDAY -> tr("Κυρ")
                }
            }
            return "$label ${fmt(openMin)}"
        }
    }
    return null
}


/** True when customer pays €0 delivery for this store. */
internal fun isFreeDeliveryStore(store: StoreRow): Boolean {
    if (store.covers_delivery_fee == true) return true
    val fee = store.delivery_fee
    return fee != null && fee <= 0.0
}

internal fun storeDeliveryFeeLabel(store: StoreRow): String {
    if (isFreeDeliveryStore(store)) return tr("Δωρεάν")
    val fee = store.delivery_fee
    return if (fee != null && fee > 0.0) {
        val s = if (fee % 1.0 == 0.0) fee.toInt().toString() else "%.1f".format(fee)
        trf("€%s παράδοση", s)
    } else {
        tr("Παράδοση")
    }
}

/** Who delivers this store — shown so customers know Fresh2GO vs store courier. */
internal fun storeFulfilmentLabel(store: StoreRow): String =
    if (isPlatformFulfilment(store)) tr("Παράδοση Fresh2GO") else tr("Παράδοση καταστήματος")

/**
 * Fresh2GO driver fleet master switch (platform_settings.delivery_enabled), set at sign-in.
 * Off → every store delivers with its own courier, whatever its fulfilment_mode says,
 * so the app never promises a Fresh2GO driver that won't come.
 */
@Volatile
internal var fresh2goFleetEnabled: Boolean = true

internal fun isPlatformFulfilment(store: StoreRow): Boolean {
    if (!fresh2goFleetEnabled) return false
    val mode = store.fulfilment_mode?.trim()?.lowercase().orEmpty()
    return mode !in setOf("store", "merchant", "self")
}

/** Compact label for mini cards. */
internal fun storeFulfilmentLabelShort(store: StoreRow): String =
    if (isPlatformFulfilment(store)) "Fresh2GO" else tr("Κατάστημα")

internal fun storeDistanceLabel(store: StoreRow, deliveryLat: Double?, deliveryLng: Double?): String? {
    if (deliveryLat == null || deliveryLng == null) return null
    val km = storeDistanceKm(deliveryLat, deliveryLng, store)
    if (km == Double.MAX_VALUE) return null
    return if (km < 1.0) "${(km * 1000).toInt()} m" else "%.1f km".format(km)
}

internal fun storeDeliveryEstimate(store: StoreRow, deliveryLat: Double?, deliveryLng: Double?): String {
    val base = (store.prep_buffer_minutes ?: 0).takeIf { it > 0 } ?: 15
    val km = if (deliveryLat != null && deliveryLng != null) storeDistanceKm(deliveryLat, deliveryLng, store) else 0.0
    val extra = if (km == Double.MAX_VALUE) 0 else (km * 2).toInt().coerceIn(0, 20)
    val lo = (base + extra).coerceIn(10, 70)
    val hi = (lo + 5).coerceAtMost(75)
    return "$lo–$hi'"
}

