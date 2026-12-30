package com.freshdelivery.nativecustomer.data

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/** Capacitor parity tabs: Home · Browse · Orders · Account (+ Track overlay). */
enum class CustomerTab { Home, Browse, Orders, Profile, Track }

@Serializable
data class StoreRow(
    val id: String,
    val menu_category_order: List<String>? = null,
    val name: String? = null,
    val address: String? = null,
    val latitude: Double? = null,
    val longitude: Double? = null,
    val is_active: Boolean? = true,
    val image_url: String? = null,
    val cover_image_url: String? = null,
    val tagline: String? = null,
    val promo_badge: String? = null,
    val highlight_color: String? = null,
    val covers_delivery_fee: Boolean? = false,
    val delivery_fee: Double? = null,
    val delivery_free_min: Double? = null,
    val min_order_amount: Double? = null,
    val prep_buffer_minutes: Int? = 0,
    val busy_mode: Boolean? = false,
    val opening_hours: kotlinx.serialization.json.JsonElement? = null,
    val holiday_dates: List<String>? = null,
    val fulfilment_mode: String? = "platform",
    val status_override: String? = null,
    /** Customer may collect the order at the store (no delivery fee). */
    val pickup_enabled: Boolean? = true,
    /** Set when the owner opens the store: the store closes automatically at this time. */
    val auto_close_at: String? = null,
    val pause_until: String? = null,
    /** Used for automatic «Νέο» badge (first 30 days). */
    val created_at: String? = null,
    /** How far the store delivers (km); [delivery_area] (GeoJSON Polygon) wins when set. */
    val delivery_radius_km: Double? = null,
    val delivery_area: kotlinx.serialization.json.JsonElement? = null,
    val afm: String? = null,
    val legal_name: String? = null,
)

@Serializable
data class DishSearchHit(
    val id: String,
    val store_id: String,
    val name: String,
    val price: Double = 0.0,
    val store_name: String? = null,
)

@Serializable
data class OrderItemRow(
    val id: String? = null,
    val order_id: String? = null,
    val menu_item_id: String? = null,
    val name: String? = null,
    val quantity: Int = 1,
    val unit_price: Double? = null,
    val price: Double? = null,
)

/** Option of a past order line. */
@Serializable
data class OrderItemOptionRow(
    val order_item_id: String,
    val group_name: String? = null,
    val option_name: String? = null,
)

@Serializable
data class MenuItemRow(
    val id: String,
    val store_id: String,
    val name: String,
    val price: Double,
    val description: String? = null,
    val category: String? = null,
    val is_available: Boolean? = true,
    val image_url: String? = null,
    val allergens: List<String>? = null,
    val is_vegetarian: Boolean? = null,
    val is_vegan: Boolean? = null,
    val is_gluten_free: Boolean? = null,
    val spicy_level: Int? = null,
)

/** Paid placement live now (get_active_ads): store app → Προβολή. */
@Serializable
data class ActiveAd(
    val id: String,
    val store_id: String,
    /** top_list | home_banner | new_store */
    val product: String,
    val headline: String? = null,
    val image_url: String? = null,
)

/** Admin-made store label (get_store_tags), e.g. «Δωρεάν διανομή». */
@Serializable
data class StoreTag(
    val store_id: String,
    val label: String,
    /** orange | red | green | blue | purple | pink | yellow | black */
    val color: String = "orange",
)

/** One change of the customer's points (my_points_history RPC). */
@Serializable
data class PointsEntry(val created_at: String, val points: Int, val reason: String, val store: String? = null)

/** Invite-a-friend status from the get_my_invite RPC. */
@Serializable
data class InviteStatus(
    val enabled: Boolean = false,
    val code: String? = null,
    val reward_euro: Double = 3.0,
    val min_order: Double = 10.0,
    val invited: Int = 0,
    val completed: Int = 0,
    val earned_euro: Double = 0.0,
    val can_apply: Boolean = false,
    /** Unused €3 friend code (FILOS-…) the customer can spend. */
    val unused_code: String? = null,
)

/** Small actions for pickup / order-for-later / invites (passed down via LocalGrowth). */
sealed interface GrowthAction {
    data class SetFulfilment(val mode: String) : GrowthAction
    data class SetSchedule(val iso: String?) : GrowthAction
    data class ApplyInvite(val code: String) : GrowthAction
    data object RefreshInvite : GrowthAction
    /** Basket switch: "points", "coupon", "friend", or null = off. */
    data class UseReward(val kind: String?) : GrowthAction
    data object LoadPoints : GrowthAction
    /** [done] gets an error text, or null when the password changed. */
    data class ChangePassword(val password: String, val done: (String?) -> Unit) : GrowthAction
    /** Offer card with a code: put it in the cart. */
    data class UseCode(val code: String) : GrowthAction
    /** kind = "view" | "click" */
    data class AdEvent(val adId: String, val kind: String) : GrowthAction
}

@Serializable
data class MenuModifierRow(
    val id: String,
    val menu_item_id: String,
    val group_name: String,
    val option_name: String,
    val price_delta: Double = 0.0,
    val is_required: Boolean = false,
    val is_multi: Boolean = false,
    val sort_order: Int = 0,
)

/** One chosen option. The group goes to the server too: the same name can be in two groups
 *  ("mozzarella" on the 1st and on the 2nd pizza, "φράουλα" as jam and as syrup) at different prices. */
data class CartOption(val group: String, val name: String)

data class CartLine(
    val menuItemId: String,
    /** Dish name without its options (those are in [modifierLabel]). */
    val name: String,
    val price: Double,
    val quantity: Int,
    /** Human-readable selected options (shown in the basket and, via the order notes, in the kitchen). */
    val modifierLabel: String = "",
    val selectedModifierIds: List<String> = emptyList(),
    /** Options sent to place_order, so the server adds their price. */
    val options: List<CartOption> = emptyList(),
    /** Per-line kitchen note e.g. χωρίς κρεμμύδι */
    val note: String = "",
) {
    /** The same dish with other options is another line. */
    val key: String
        get() = if (selectedModifierIds.isEmpty()) menuItemId else menuItemId + "|" + selectedModifierIds.sorted().joinToString(",")
}

@Serializable
data class OrderRow(
    val id: String,
    val store_id: String,
    val status: String,
    val delivery_address: String? = null,
    val delivery_latitude: Double? = null,
    val delivery_longitude: Double? = null,
    val total_amount: Double? = null,
    val driver_id: String? = null,
    val created_at: String? = null,
    val store_order_number: Int? = null,
    /** Minutes the store set when accepting (kitchen prep). */
    val estimated_prep_time: Int? = null,
    val predicted_ready_at: String? = null,
    val accepted_at: String? = null,
    val payment_method: String? = null,
    val payment_status: String? = null,
    val refunded_amount: Double? = null,
    val delivery_fee: Double? = null,
    val tip_amount: Double? = null,
    /** Internal note; only used to tell why an order was cancelled (never shown raw). */
    val notes: String? = null,
    val scheduled_for: String? = null,
)

@Serializable
data class SavedCardRow(
    val id: String,
    val brand: String? = null,
    val last4: String? = null,
    val exp_month: Int? = null,
    val exp_year: Int? = null,
    val is_default: Boolean? = false,
)

@Serializable
data class DriverLocationRow(
    val driver_id: String,
    val latitude: Double,
    val longitude: Double,
    val updated_at: String? = null,
)

@Serializable
data class ProfileRow(
    val id: String,
    val full_name: String? = null,
    val phone: String? = null,
)

@Serializable
data class PushTokenUpsert(
    val user_id: String,
    val token: String,
    val platform: String = "android",
    val app: String = "customer",
)

@Serializable
data class PlatformFees(
    val platform_service_fee: Double? = 0.0,
    val customer_base_fee: Double? = null,
    val customer_per_km_fee: Double? = null,
    /** platform_settings.delivery_enabled — Fresh2GO driver fleet on/off. */
    val delivery_enabled: Boolean = true,
)

data class OrderUi(
    val order: OrderRow,
    val storeName: String?,
    val storeLat: Double? = null,
    val storeLng: Double? = null,
    val itemCount: Int = 0,
)

/** Mirrors web customer_app_config.published_config (Capacitor admin branding). */
data class CategoryTile(
    val label: String,
    val emoji: String,
    val category: String = "all",
)

data class PromoBanner(
    val tag: String = "NEW",
    val title: String = "",
    val subtitle: String = "",
    val code: String = "",
    val gradient: String = "hero",
    val enabled: Boolean = true,
    val imageUrl: String? = null,
    /** Optional store id/name from admin promo link. */
    val storeId: String? = null,
    /** Lottie file (.json) that plays instead of the still picture. */
    val animationUrl: String? = null,
    /** Short text on a yellow star that pops, e.g. "ΔΩΡΟ" or "−20%". */
    val sticker: String? = null,
)

data class CustomerAppConfig(
    val appName: String = "Fresh2GO",
    val cityLabel: String = "Ιωάννινα",
    val tagline: String = "Φρέσκο φαγητό. Γρήγορη παράδοση.",
    val logoUrl: String? = null,
    /** Show logo/wordmark chip in the home header (web `branding.show_header_brand`). */
    val showHeaderBrand: Boolean = true,
    /** Brand accent as CSS HSL triplet, e.g. "218 78% 48%" (web `branding.accent_hsl`). */
    val accentHsl: String? = null,
    val tiles: List<CategoryTile> = listOf(
        CategoryTile("Φαγητό", "🍔", "all"),
        CategoryTile("Πίτσα", "🍕", "Πίτσες"),
        CategoryTile("Καφές", "☕", "Καφέδες"),
        CategoryTile("Γλυκά", "🍰", "Γλυκά"),
    ),
    /** Offers come only from the admin panel, so an old offer can never show up when the config can't load. */
    val promos: List<PromoBanner> = emptyList(),
    /** Food-only launch flag: when false, retail verticals (Supermarkets/Καταστήματα/Takeaway) stay hidden. Flip to true when you sign supply. */
    val showRetailVerticals: Boolean = false,
    val games: GameConfig = defaultGameConfig(),
    /** Admin → Customer app → Πληρωμές. Off until approved in Google Pay & Wallet Console. */
    val googlePay: Boolean = false,
)

@Serializable
data class CustomerAppConfigRow(
    val published_config: JsonElement? = null,
)

/** Next-wave: public store ratings (view or table). */
@Serializable
data class StoreRatingRow(
    val store_id: String,
    val avg_rating: Double? = 0.0,
    val review_count: Int? = 0,
)

data class StoreRating(val avg: Double = 0.0, val count: Int = 0)

@Serializable
data class FavoriteRow(
    val id: String = "",
    val store_id: String? = null,
    val menu_item_id: String? = null,
)

@Serializable
data class CustomerWalletRow(
    val balance: Double? = 0.0,
    val lifetime_credit: Double? = 0.0,
)

@Serializable
data class CustomerWalletLedgerRow(
    val id: String,
    val amount: Double,
    val type: String? = null,
    val description: String? = null,
    val created_at: String? = null,
)

/** One segment of the lucky discount wheel (mirrors web WHEEL_SEGS). */
data class WheelSegment(
    val label: String,
    val sub: String,
    val color: Long,
    val pct: Int? = null,
    val freeDelivery: Boolean = false,
)

/** Fixed 6-segment wheel. Order matches the web conic-gradient. */
val WHEEL_SEGMENTS: List<WheelSegment> = listOf(
    WheelSegment("10%", "FRESH10", 0xFFF97316, pct = 10),
    WheelSegment("15%", "FRESH15", 0xFFEA580C, pct = 15),
    WheelSegment("20%", "FRESH20", 0xFFFF8A3D, pct = 20),
    WheelSegment("Καμία", "ΞΑΝΑ", 0xFFC2410C),
    WheelSegment("Καμία", "ΞΑΝΑ", 0xFFF4A125),
    WheelSegment("5%", "FRESH5", 0xFFFFB03A, pct = 5),
)

/** Result of a finished wheel spin (what the user sees in the banner). */
data class GamePrize(
    val label: String,
    val code: String,
    val pct: Int? = null,
    val freeDelivery: Boolean = false,
)

/** Discount that has been applied to the cart until the game cycle resets. */
data class GameDeal(
    val code: String,
    val pct: Int? = null,
    val freeDelivery: Boolean = false,
    val label: String,
)

/** A mystery card as configured by the admin panel. */
data class MysteryCardDef(
    val tag: String,
    val name: String,
    val prize: String,
    val enabled: Boolean = true,
)

fun defaultMysteryCards(): List<MysteryCardDef> = listOf(
    MysteryCardDef("A", "Μυστική κάρτα 1", "10% έκπτωση"),
    MysteryCardDef("B", "Μυστική κάρτα 2", "Δωρεάν παράδοση"),
    MysteryCardDef("C", "Μυστική κάρτα 3", "15% έκπτωση"),
)

/** Games section of the published customer_app_config (mirrors web `games`). */
data class GameConfig(
    val enabled: Boolean = true,
    val active: String = "wheel",
    val wheelSegments: List<WheelSegment> = WHEEL_SEGMENTS,
    val cards: List<MysteryCardDef> = defaultMysteryCards(),
    /** How many stores to suggest after a wheel win (admin can raise this). */
    val wheelRecommendCount: Int = 4,
)

fun defaultGameConfig(): GameConfig = GameConfig()

/** Parse a "#RRGGBB" / "0xFFRRGGBB" hex color into a packed ARGB Long. */
fun parseSegmentColor(hex: String?): Long {
    if (hex.isNullOrBlank()) return 0xFFEA580CL
    val h = hex.removePrefix("#").removePrefix("0x")
    val v = h.toLongOrNull(16) ?: return 0xFFEA580CL
    return if (h.length <= 6) 0xFF000000L or v else v
}

/** One message in the customer's live support chat channel (live_chat_messages). */
@Serializable
data class LiveChatMessageRow(
    val id: String = "",
    val customer_id: String? = null,
    val order_id: String? = null,
    val sender_id: String? = null,
    val sender_role: String? = null,
    val topic: String? = null,
    val message: String? = null,
    val created_at: String? = null,
)

/** The customer's live chat session (live_chat_sessions) — only support can close it. */
@Serializable
data class LiveChatSessionRow(
    val id: String? = null,
    val status: String? = "open",
    val topic: String? = null,
    val closed_at: String? = null,
    val created_at: String? = null,
)

/** A customer support ticket (support_tickets) — the non-urgent async queue. */
@Serializable
data class SupportTicketRow(
    val id: String = "",
    val category: String? = null,
    val description: String? = null,
    val status: String? = "open",
    val created_at: String? = null,
    val order_id: String? = null,
)

/** One message in a ticket thread (ticket_messages). */
@Serializable
data class TicketMessageRow(
    val id: String = "",
    val ticket_id: String? = null,
    val sender_id: String? = null,
    val sender_role: String? = null,
    val message: String? = null,
    val created_at: String? = null,
)

/** Row from the shared `suggest_cached_addresses` RPC (cross-customer geocode cache). */
@Serializable
data class CachedSuggestionRow(
    val display_address: String,
    val latitude: Double? = null,
    val longitude: Double? = null,
)

/** A personally saved delivery address (saved_addresses). */
@Serializable
data class SavedAddressRow(
    val id: String,
    val label: String? = null,
    val address: String,
    val latitude: Double? = null,
    val longitude: Double? = null,
    val is_default: Boolean? = false,
)

/**
 * Streak loyalty status returned by the `get_loyalty_status` RPC
 * (customer_rewards + streak_milestones). Mirrors the web RewardsCard.
 */
@Serializable
data class LoyaltyStatus(
    val points: Long = 0,
    val tier: String = "bronze",
    val lifetime_points: Long = 0,
    val current_streak: Int = 0,
    val best_streak: Int = 0,
    val streak_last_delivered: String? = null,
    val next_milestone_day: Int = 3,
    val next_milestone_bonus: Int = 50,
    val next_milestone_label: String = "Ember",
    val is_at_milestone: Boolean = false,
    val enabled: Boolean = true,
    val redeem_points: Long = 100,
    val redeem_euro: Double = 3.0,
    val redeem_min_order: Double = 10.0,
    /** Unused €3 points code, if the customer has one. */
    val coupon_code: String? = null,
    val coupon_euro: Double? = null,
    val coupon_min_order: Double? = null,
    val coupon_expires_at: String? = null,
    /** What the points are worth now; spent with the switch in the basket. */
    val balance_euro: Double = 0.0,
    val point_euro: Double = 0.03,
    val points_per_euro: Double = 1.0,
    val min_use_euro: Double = 1.0,
) {
    /** Reward for €10 of food. */
    val per10: Double get() = point_euro * points_per_euro * 10

    companion object {
        /** Defensive parse of the RPC's JSONB object (handles missing/malformed fields). */
        fun fromJson(el: JsonElement): LoyaltyStatus {
            val obj = el.jsonObject
            fun str(key: String): String? = obj[key].orNull()?.jsonPrimitive?.contentOrNull
            fun longValue(key: String): Long? = str(key)?.toLongOrNull()
            fun intValue(key: String): Int? = str(key)?.toIntOrNull()
            fun boolValue(key: String): Boolean? = str(key)?.toBooleanStrictOrNull()
            return LoyaltyStatus(
                points = longValue("points") ?: 0,
                tier = str("tier") ?: "bronze",
                lifetime_points = longValue("lifetime_points") ?: 0,
                current_streak = intValue("current_streak") ?: 0,
                best_streak = intValue("best_streak") ?: 0,
                streak_last_delivered = str("streak_last_delivered"),
                next_milestone_day = intValue("next_milestone_day") ?: 3,
                next_milestone_bonus = intValue("next_milestone_bonus") ?: 50,
                next_milestone_label = str("next_milestone_label") ?: "Ember",
                is_at_milestone = boolValue("is_at_milestone") ?: false,
                enabled = boolValue("enabled") ?: true,
                redeem_points = longValue("redeem_points") ?: 100,
                redeem_euro = str("redeem_euro")?.toDoubleOrNull() ?: 3.0,
                redeem_min_order = str("redeem_min_order")?.toDoubleOrNull() ?: 10.0,
                coupon_code = str("coupon_code"),
                coupon_euro = str("coupon_euro")?.toDoubleOrNull(),
                coupon_min_order = str("coupon_min_order")?.toDoubleOrNull(),
                coupon_expires_at = str("coupon_expires_at"),
                balance_euro = str("balance_euro")?.toDoubleOrNull() ?: 0.0,
                point_euro = str("point_euro")?.toDoubleOrNull() ?: 0.03,
                points_per_euro = str("points_per_euro")?.toDoubleOrNull() ?: 1.0,
                min_use_euro = str("min_use_euro")?.toDoubleOrNull() ?: 1.0,
            )
        }

        private fun JsonElement?.orNull(): JsonElement? = this?.takeIf { it !is kotlinx.serialization.json.JsonNull }
    }
}


@Serializable
data class PromoLookupRow(
    val code: String = "",
    val discount_type: String? = null,
    val discount_value: Double? = null,
    val free_delivery: Boolean? = false,
    val is_active: Boolean? = true,
    val min_order_amount: Double? = null,
)
