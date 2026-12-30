package com.freshdelivery.nativecustomer.data

import io.github.jan.supabase.SupabaseClient
import io.github.jan.supabase.auth.auth
import io.github.jan.supabase.auth.providers.builtin.Email
import io.github.jan.supabase.auth.providers.builtin.IDToken
import io.github.jan.supabase.auth.providers.Google
import io.github.jan.supabase.functions.functions
import io.ktor.client.statement.bodyAsText
import io.github.jan.supabase.postgrest.from
import io.github.jan.supabase.postgrest.postgrest
import io.github.jan.supabase.postgrest.query.Columns
import io.github.jan.supabase.postgrest.query.Count
import io.github.jan.supabase.postgrest.query.Order
import io.github.jan.supabase.postgrest.query.filter.FilterOperator
import io.github.jan.supabase.realtime.PostgresAction
import io.github.jan.supabase.realtime.channel
import io.github.jan.supabase.realtime.postgresChangeFlow
import io.github.jan.supabase.realtime.realtime
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlinx.serialization.json.JsonObject

/**
 * Customer repository. Ordering, tracking and driver-location are wired to
 * Supabase (mirrors the web app); the rest are safe compile-only stubs.
 * Data classes live in Models.kt — do not redeclare them here.
 */
class CustomerRepository(
    private val client: SupabaseClient = SupabaseModule.client,
) {
    suspend fun signIn(email: String, password: String) {
        client.auth.signInWith(Email) {
            this.email = email
            this.password = password
        }
    }

    suspend fun signInWithGoogle(idToken: String) {
        client.auth.signInWith(IDToken) {
            this.idToken = idToken
            provider = Google
        }
    }

    suspend fun signUp(email: String, password: String, fullName: String? = null, phone: String? = null) {
        client.auth.signUpWith(Email) {
            this.email = email
            this.password = password
            data = buildJsonObject {
                if (!fullName.isNullOrBlank()) put("full_name", fullName)
                if (!phone.isNullOrBlank()) put("phone", phone)
            }
        }
    }

    suspend fun signOut() {
        // Only this phone: a global sign-out would also log the user out on the website and other devices.
        client.auth.signOut(io.github.jan.supabase.auth.SignOutScope.LOCAL)
    }

    suspend fun loadProfile(userId: String): ProfileRow? =
        runCatching {
            client.from("profiles").select(Columns.list("id", "full_name", "phone")) {
                filter { eq("user_id", userId) }
                limit(1L)
            }.decodeList<ProfileRow>().firstOrNull()
        }.getOrNull()

    /** Streak loyalty status from the `get_loyalty_status` RPC (customer_rewards). */
    suspend fun fetchLoyaltyStatus(): LoyaltyStatus {
        return runCatching {
            client.postgrest.rpc("get_loyalty_status")
        }.mapCatching { resp ->
            // Prefer strict typed decode; fall back to a defensive manual parse.
            runCatching { resp.decodeAs<LoyaltyStatus>() }
                .getOrElse {
                    val raw = resp.decodeAs<kotlinx.serialization.json.JsonElement>()
                    LoyaltyStatus.fromJson(raw)
                }
        }.getOrDefault(LoyaltyStatus())
    }

    suspend fun updateProfile(userId: String, fullName: String?, phone: String?) {
        val name = fullName?.trim()?.takeIf { it.isNotEmpty() }
        val tel = phone?.trim()?.takeIf { it.isNotEmpty() }
        val obj = buildJsonObject {
            put("full_name", name?.let { JsonPrimitive(it) } ?: JsonNull)
            put("phone", tel?.let { JsonPrimitive(it) } ?: JsonNull)
        }
        client.from("profiles").update(obj) {
            filter { eq("user_id", userId) }
        }
    }

    suspend fun platformFees(): PlatformFees {
        return runCatching {
            val raw = client.postgrest.rpc("get_platform_settings_public")
            val row = raw.decodeList<JsonObject>().firstOrNull() ?: return@runCatching PlatformFees()
            fun num(key: String): Double? = row[key]?.jsonPrimitive?.contentOrNull?.toDoubleOrNull()
            PlatformFees(
                platform_service_fee = num("platform_service_fee") ?: 0.0,
                customer_base_fee = num("customer_base_fee"),
                customer_per_km_fee = num("customer_per_km_fee"),
                delivery_enabled = row["delivery_enabled"]?.jsonPrimitive?.booleanOrNull ?: true,
            )
        }.getOrDefault(PlatformFees(platform_service_fee = 0.0))
    }

    /**
     * Reads the PUBLISHED customer app config (mirrors web `useCustomerAppConfig.loadShared`).
     * Only branding fields are consumed natively today; games/tiles stay on defaults.
     */
    suspend fun fetchAppConfig(): CustomerAppConfig = fetchAppConfigOrNull() ?: CustomerAppConfig()

    /** null = couldn't be loaded (no connection): callers keep what they already show. */
    suspend fun fetchAppConfigOrNull(): CustomerAppConfig? {
        val defaults = CustomerAppConfig()
        return runCatching {
            val row = client.from("customer_app_config")
                .select(Columns.list("published_config"))
                .decodeSingleOrNull<CustomerAppConfigRow>()
            val cfg = row?.published_config?.jsonObject ?: return@runCatching null
            val branding = cfg["branding"]?.jsonObject
            val layout = cfg["layout"]?.jsonObject
            fun brandStr(key: String): String? =
                branding?.get(key)?.jsonPrimitive?.contentOrNull?.takeIf { it.isNotBlank() }
            fun layoutBool(vararg keys: String): Boolean? {
                keys.forEach { k ->
                    layout?.get(k)?.jsonPrimitive?.booleanOrNull?.let { return it }
                    cfg[k]?.jsonPrimitive?.booleanOrNull?.let { return it }
                }
                return null
            }
            val promosJson = cfg["promos"]?.jsonArray
            val today = java.time.LocalDate.now(java.time.ZoneId.of("Europe/Athens")).toString()
            val promos = promosJson?.mapNotNull { el ->
                val o = el.jsonObject
                val enabled = o["enabled"]?.jsonPrimitive?.booleanOrNull ?: true
                if (!enabled) return@mapNotNull null
                fun text(key: String): String? = o[key]?.jsonPrimitive?.contentOrNull?.trim()?.takeIf { it.isNotEmpty() }
                // Admin "from / until" days (YYYY-MM-DD, both included).
                if (text("starts_at")?.let { today < it.take(10) } == true) return@mapNotNull null
                if (text("ends_at")?.let { today > it.take(10) } == true) return@mapNotNull null
                PromoBanner(
                    tag = o["tag"]?.jsonPrimitive?.contentOrNull.orEmpty().ifBlank { "NEW" },
                    title = o["title"]?.jsonPrimitive?.contentOrNull.orEmpty(),
                    subtitle = o["subtitle"]?.jsonPrimitive?.contentOrNull.orEmpty(),
                    code = o["code"]?.jsonPrimitive?.contentOrNull.orEmpty(),
                    gradient = o["gradient"]?.jsonPrimitive?.contentOrNull ?: "hero",
                    enabled = true,
                    imageUrl = o["image_url"]?.jsonPrimitive?.contentOrNull?.takeIf { it.isNotBlank() },
                    storeId = (o["store_id"] ?: o["storeId"])?.jsonPrimitive?.contentOrNull?.takeIf { it.isNotBlank() },
                    animationUrl = text("animation_url"),
                    sticker = text("sticker"),
                )
            }?.filter { it.title.isNotBlank() }.orEmpty()
            defaults.copy(
                appName = brandStr("app_name") ?: defaults.appName,
                cityLabel = brandStr("city_label") ?: defaults.cityLabel,
                tagline = brandStr("tagline") ?: defaults.tagline,
                logoUrl = brandStr("logo_url"),
                showHeaderBrand = branding?.get("show_header_brand")
                    ?.jsonPrimitive?.booleanOrNull ?: true,
                accentHsl = brandStr("accent_hsl"),
                promos = promos,
                // Food-only launch: explicit opt-in. Set customer_app_config.published_config
                // { layout: { show_retail_verticals: true } } when supermarkets go live.
                showRetailVerticals = layoutBool("show_retail_verticals", "showRetailVerticals") ?: false,
                googlePay = cfg["payments"]?.jsonObject?.get("google_pay")?.jsonPrimitive?.booleanOrNull ?: false,
            )
        }.getOrNull()
    }

    suspend fun canManageGames(): Boolean = false
    suspend fun subscribeOrders(userId: String): Flow<Unit> {
        val channel = client.channel("customer-orders-$userId")
        val flow = channel.postgresChangeFlow<PostgresAction>(schema = "public") {
            table = "orders"
        }
        channel.subscribe()
        return flow.map { }
    }
    suspend fun subscribeDriverLocations(driverId: String): Flow<Unit> {
        val channel = client.channel("customer-driver-loc-$driverId")
        val flow = channel.postgresChangeFlow<PostgresAction>(schema = "public") {
            table = "driver_locations"
            filter("driver_id", FilterOperator.EQ, driverId)
        }
        channel.subscribe()
        return flow.map { }
    }
    private var menuChannel: io.github.jan.supabase.realtime.RealtimeChannel? = null

    /** Live menu changes (new items, photos, sold out) for the store the customer has open. */
    suspend fun subscribeMenu(storeId: String): Flow<Unit> {
        unsubscribeMenu()
        val channel = client.channel("customer-menu-$storeId")
        val items = channel.postgresChangeFlow<PostgresAction>(schema = "public") {
            table = "menu_items"
            filter("store_id", FilterOperator.EQ, storeId)
        }
        // Options/ingredients (sizes, extras, prices). No store column to filter on;
        // changes are rare, and the reload only touches the open store's menu.
        val modifiers = channel.postgresChangeFlow<PostgresAction>(schema = "public") {
            table = "menu_item_modifiers"
        }
        channel.subscribe()
        menuChannel = channel
        return kotlinx.coroutines.flow.merge(items.map { }, modifiers.map { })
    }

    suspend fun unsubscribeMenu() {
        val ch = menuChannel ?: return
        menuChannel = null
        runCatching { client.realtime.removeChannel(ch) }
    }

    suspend fun unsubscribeDriverLocations() {
        runCatching { client.realtime.removeAllChannels() }
    }
    suspend fun unsubscribeAll() {
        runCatching { client.realtime.removeAllChannels() }
    }
    /** Stop this phone receiving the account's notifications (called before signing out). */
    suspend fun deletePushToken(token: String) {
        if (token.isBlank()) return
        runCatching {
            client.from("push_tokens").delete { filter { eq("token", token) } }
        }
    }

    suspend fun upsertPushToken(userId: String, token: String) {
        if (token.isBlank()) return
        runCatching {
            client.from("push_tokens").upsert(
                buildJsonObject {
                    put("user_id", userId)
                    put("token", token)
                    put("platform", "android")
                    put("app", "customer")
                }
            ) {
                onConflict = "token"
            }
        }
    }

    suspend fun searchStores(query: String): List<StoreRow> {
        val q = query.trim()
        if (q.isEmpty()) return fetchStores()
        val full = listOf(
            "id", "name", "address", "latitude", "longitude", "is_active",
            "image_url", "cover_image_url", "tagline", "promo_badge", "highlight_color",
            "covers_delivery_fee", "delivery_fee", "delivery_free_min", "min_order_amount",
            "prep_buffer_minutes", "busy_mode", "opening_hours", "holiday_dates",
            "fulfilment_mode", "status_override", "created_at", "menu_category_order", "pickup_enabled", "auto_close_at", "pause_until", "delivery_radius_km", "delivery_area", "afm", "legal_name",
        )
        val legacy = listOf(
            "id", "name", "address", "latitude", "longitude", "is_active",
            "image_url", "cover_image_url", "tagline", "promo_badge", "highlight_color",
            "covers_delivery_fee",
            "prep_buffer_minutes", "busy_mode", "opening_hours", "holiday_dates",
            "fulfilment_mode", "status_override", "created_at",
        )
        // 1) Stores by name / tagline
        val byName = runCatching {
            client.from("stores_public")
                .select(Columns.list(full)) {
                    filter {
                        eq("is_active", true)
                        or {
                            ilike("name", "%$q%")
                            ilike("tagline", "%$q%")
                        }
                    }
                    order("name", Order.ASCENDING)
                    limit(100L)
                }.decodeList<StoreRow>()
        }.recoverCatching {
            client.from("stores_public")
                .select(Columns.list(full)) {
                    filter {
                        eq("is_active", true)
                        ilike("name", "%$q%")
                    }
                    order("name", Order.ASCENDING)
                    limit(100L)
                }.decodeList<StoreRow>()
        }.recoverCatching {
            client.from("stores_public")
                .select(Columns.list(legacy)) {
                    filter {
                        eq("is_active", true)
                        ilike("name", "%$q%")
                    }
                    order("name", Order.ASCENDING)
                    limit(100L)
                }.decodeList<StoreRow>()
        }.getOrDefault(emptyList())

        // 2) Stores that sell a matching menu item (dish search)
        val menuStoreIds = runCatching {
            client.from("menu_items")
                .select(Columns.list("store_id")) {
                    filter {
                        eq("is_available", true)
                        eq("is_snoozed", false)
                        ilike("name", "%$q%")
                    }
                    limit(80L)
                }.decodeList<kotlinx.serialization.json.JsonObject>()
                .mapNotNull { it["store_id"]?.jsonPrimitive?.contentOrNull }
                .distinct()
        }.getOrDefault(emptyList())

        val byMenu = if (menuStoreIds.isEmpty()) {
            emptyList()
        } else {
            runCatching {
                client.from("stores_public")
                    .select(Columns.list(full)) {
                        filter {
                            eq("is_active", true)
                            isIn("id", menuStoreIds)
                        }
                        order("name", Order.ASCENDING)
                        limit(100L)
                    }.decodeList<StoreRow>()
            }.recoverCatching {
                client.from("stores_public")
                    .select(Columns.list(legacy)) {
                        filter {
                            eq("is_active", true)
                            isIn("id", menuStoreIds)
                        }
                        order("name", Order.ASCENDING)
                        limit(100L)
                    }.decodeList<StoreRow>()
            }.getOrDefault(emptyList())
        }

        // Name hits first, then menu-only stores
        val seen = linkedSetOf<String>()
        val merged = mutableListOf<StoreRow>()
        for (s in byName + byMenu) {
            if (seen.add(s.id)) merged.add(s)
        }
        return merged
    }

    suspend fun searchDishes(query: String): List<DishSearchHit> {
        val q = query.trim()
        if (q.length < 2) return emptyList()
        return runCatching {
            client.from("menu_items")
                .select(Columns.list("id", "store_id", "name", "price")) {
                    filter {
                        eq("is_available", true)
                        eq("is_snoozed", false)
                        ilike("name", "%$q%")
                    }
                    order("name", Order.ASCENDING)
                    limit(30L)
                }.decodeList<MenuItemRow>()
                .map { DishSearchHit(it.id, it.store_id, it.name, it.price, null) }
        }.getOrDefault(emptyList())
    }

    /** Light list of every available dish, for menu-wide search. */
    suspend fun fetchSearchItems(): List<MenuItemRow> =
        runCatching {
            client.from("menu_items")
                .select(Columns.list("id", "store_id", "name", "price", "category", "image_url")) {
                    filter {
                        eq("is_available", true)
                        eq("is_snoozed", false)
                    }
                    limit(3000L)
                }.decodeList<MenuItemRow>()
        }.getOrDefault(emptyList())

    suspend fun fetchMenu(storeId: String): List<MenuItemRow> {
        return client.from("menu_items")
            .select(Columns.list(
                "id", "store_id", "name", "price", "description", "category",
                "is_available", "image_url",
                "allergens", "is_vegetarian", "is_vegan", "is_gluten_free", "spicy_level",
            )) {
                filter {
                    eq("store_id", storeId)
                    eq("is_available", true)
                    eq("is_snoozed", false)
                }
                order("category", Order.ASCENDING)
                order("name", Order.ASCENDING)
                limit(500L)
            }.decodeList<MenuItemRow>()
    }

    /**
     * Every option (sizes, extras) of these dishes. The database sends a limited number of rows per
     * request (1000) and one menu can have more (Mama Mia: 1700), so read on until all are here:
     * a cut list hid the 2nd pizza of an offer. Throws when a request fails.
     */
    suspend fun fetchModifiers(menuItemIds: List<String>): List<MenuModifierRow> {
        if (menuItemIds.isEmpty()) return emptyList()
        val all = mutableListOf<MenuModifierRow>()
        while (true) {
            val from = all.size.toLong()
            val result = client.from("menu_item_modifiers")
                .select(Columns.list("id", "menu_item_id", "group_name", "option_name", "price_delta", "is_required", "is_multi", "sort_order")) {
                    count(Count.EXACT)
                    filter { isIn("menu_item_id", menuItemIds) }
                    order("sort_order", Order.ASCENDING)
                    order("id", Order.ASCENDING)
                    range(from, from + 999L)
                }
            val rows = result.decodeList<MenuModifierRow>()
            all += rows
            val total = result.countOrNull()
            if (rows.isEmpty() || (total != null && all.size >= total)) return all.sortedBy { it.sort_order }
        }
    }

    /**
     * Stripe PaymentSheet payload for a pending card order.
     * Requires edge function `create-payment-sheet` deployed.
     */
    private suspend fun getStripeEnvironment(): String {
        val raw = client.postgrest.rpc("get_platform_settings_public")
        val key = runCatching {
            raw.decodeList<JsonObject>()
                .firstOrNull()
                ?.get("stripe_publishable_key")
                ?.jsonPrimitive
                ?.contentOrNull
        }.getOrNull().orEmpty()
        return if (key.startsWith("pk_test_")) "sandbox" else "live"
    }


    /** Deletes the signed-in customer's account and personal data (Google Play requirement). */
    suspend fun deleteAccount() {
        client.functions.invoke(function = "delete-account", body = buildJsonObject { })
    }

    suspend fun requestPasswordReset(email: String): String {
        val raw = client.functions.invoke(
            function = "request-password-reset",
            body = buildJsonObject { put("email", email.trim().lowercase()) },
        )
        val el = Json.parseToJsonElement(raw.bodyAsText()).jsonObject
        if (el["throttled"]?.jsonPrimitive?.booleanOrNull == true) {
            return el["message"]?.jsonPrimitive?.contentOrNull ?: "Πολλά αιτήματα. Δοκίμασε ξανά σε λίγα λεπτά."
        }
        return el["message"]?.jsonPrimitive?.contentOrNull
            ?: "Αν υπάρχει λογαριασμός, στάλθηκε κωδικός στο email σου."
    }

    suspend fun confirmPasswordReset(email: String, otp: String, password: String) {
        val raw = client.functions.invoke(
            function = "confirm-password-reset",
            body = buildJsonObject {
                put("email", email.trim().lowercase())
                put("otp", otp.trim())
                put("password", password)
            },
        )
        val el = Json.parseToJsonElement(raw.bodyAsText()).jsonObject
        val err = el["error"]?.jsonPrimitive?.contentOrNull
        val ok = el["ok"]?.jsonPrimitive?.booleanOrNull == true
        if (!ok || !err.isNullOrBlank()) {
            error(el["message"]?.jsonPrimitive?.contentOrNull ?: err ?: "Λάθος ή ληγμένος κωδικός.")
        }
    }

    suspend fun createVivaCheckoutUrl(orderId: String): String {
        val raw = client.functions.invoke(
            function = "create-viva-checkout",
            body = buildJsonObject { put("orderId", orderId) },
        )
        val el = Json.parseToJsonElement(raw.bodyAsText()).jsonObject
        el["error"]?.jsonPrimitive?.contentOrNull?.let { error(it) }
        return el["checkoutUrl"]?.jsonPrimitive?.contentOrNull
            ?: error("Δεν δημιουργήθηκε σύνδεσμος Viva")
    }

    suspend fun createPaymentSheet(orderId: String): PaymentSheetPayload {
        val env = getStripeEnvironment()
        val raw = client.functions.invoke(
            function = "create-payment-sheet",
            body = buildJsonObject {
                put("orderId", orderId)
                put("environment", env)
            },
        )
        val text = raw.bodyAsText()
        val el = Json.parseToJsonElement(text).jsonObject
        el["error"]?.jsonPrimitive?.contentOrNull?.let { error(it) }
        return PaymentSheetPayload(
            paymentIntentClientSecret = el["paymentIntent"]?.jsonPrimitive?.content
                ?: error("missing paymentIntent"),
            ephemeralKey = el["ephemeralKey"]?.jsonPrimitive?.content,
            customerId = el["customer"]?.jsonPrimitive?.content,
            publishableKey = el["publishableKey"]?.jsonPrimitive?.content.orEmpty(),
            googlePay = el["googlePay"]?.jsonPrimitive?.booleanOrNull ?: false,
        )
    }


    suspend fun confirmCardPayment(orderId: String): Boolean {
        val raw = client.functions.invoke(
            function = "confirm-card-payment",
            body = buildJsonObject { put("orderId", orderId) },
        )
        val text = raw.bodyAsText()
        val el = Json.parseToJsonElement(text).jsonObject
        el["error"]?.jsonPrimitive?.contentOrNull?.let { error(it) }
        return el["status"]?.jsonPrimitive?.contentOrNull == "placed" ||
            el["ok"]?.jsonPrimitive?.booleanOrNull == true
    }

    /**
     * Resolve an unpaid card order: action = "cash" (send to store as cash on delivery)
     * or "cancel". Returns the order status after the change ("placed", "cancelled", …).
     * If Stripe shows the card was actually charged, the server places it as paid instead.
     */
    suspend fun resolveUnpaidOrder(orderId: String, action: String): String {
        val raw = client.functions.invoke(
            function = "resolve-unpaid-order",
            body = buildJsonObject {
                put("orderId", orderId)
                put("action", action)
            },
        )
        val el = Json.parseToJsonElement(raw.bodyAsText()).jsonObject
        el["error"]?.jsonPrimitive?.contentOrNull?.let { error(it) }
        return el["status"]?.jsonPrimitive?.contentOrNull ?: "unknown"
    }

    suspend fun createSetupIntent(): PaymentSheetPayload {
        val env = getStripeEnvironment()
        val raw = client.functions.invoke(
            function = "create-setup-intent",
            body = buildJsonObject { put("environment", env) },
        )
        val text = raw.bodyAsText()
        val el = Json.parseToJsonElement(text).jsonObject
        el["error"]?.jsonPrimitive?.contentOrNull?.let { error(it) }
        return PaymentSheetPayload(
            paymentIntentClientSecret = el["setupIntent"]?.jsonPrimitive?.content
                ?: error("missing setupIntent"),
            ephemeralKey = el["ephemeralKey"]?.jsonPrimitive?.content,
            customerId = el["customer"]?.jsonPrimitive?.content,
            publishableKey = el["publishableKey"]?.jsonPrimitive?.content.orEmpty(),
        )
    }

    suspend fun fetchSavedCards(): List<SavedCardRow> {
        return runCatching {
            client.from("customer_payment_methods")
                .select(Columns.list("id", "brand", "last4", "exp_month", "exp_year", "is_default")) {
                    order("is_default", Order.DESCENDING)
                    limit(10L)
                }.decodeList<SavedCardRow>()
        }.getOrDefault(emptyList())
    }

    suspend fun submitReview(orderId: String, storeId: String, rating: Int, comment: String?): Boolean {
        val uid = client.auth.currentUserOrNull()?.id ?: return false
        return runCatching {
            client.from("reviews").insert(
                buildJsonObject {
                    put("customer_id", uid)
                    put("store_id", storeId)
                    put("order_id", orderId)
                    put("rating", rating)
                    put("comment", comment)
                },
            )
            true
        }.getOrDefault(false)
    }

    suspend fun hasReviewed(orderId: String): Boolean {
        return runCatching {
            val rows = client.from("reviews")
                .select(Columns.list("id")) {
                    filter { eq("order_id", orderId) }
                    limit(1L)
                }.decodeList<kotlinx.serialization.json.JsonObject>()
            rows.isNotEmpty()
        }.getOrDefault(false)
    }

    /**
     * Persist the current delivery address as the user's (default) saved address.
     * Mirrors web `SavedAddresses.handleSave` → `remember_my_delivery_address` RPC
     * (upserts into `saved_addresses` + seeds the shared `cached_addresses` cache).
     */
    suspend fun saveMyDeliveryAddress(address: String, lat: Double?, lng: Double?, label: String = "Σπίτι") {
        val addr = address.trim()
        if (addr.length < 5) return
        runCatching {
            client.postgrest.rpc("remember_my_delivery_address", buildJsonObject {
                put("p_address", addr)
                put("p_lat", lat)
                put("p_lng", lng)
                put("p_label", label)
            })
        }
    }

    /**
     * Seed the shared geocode cache (`cached_addresses`) so other customers and
     * this device get instant suggestions. Mirrors web `rememberAddressGeocode`.
     */
    suspend fun rememberAddressGeocode(label: String, address: String, lat: Double, lng: Double) {
        if (lat.isNaN() || lng.isNaN()) return
        runCatching {
            client.postgrest.rpc("remember_address_geocode", buildJsonObject {
                put("p_q", label)
                put("p_display", address)
                put("p_lat", lat)
                put("p_lng", lng)
            })
        }
    }

    /**
     * Instant cross-customer address suggestions from the shared `cached_addresses`
     * table. Mirrors web `suggestCachedAddresses` RPC.
     */
    suspend fun suggestCachedAddresses(query: String, limit: Int = 8): List<CachedSuggestionRow> {
        val q = query.trim()
        if (q.length < 3) return emptyList()
        return runCatching {
            client.postgrest.rpc("suggest_cached_addresses", buildJsonObject {
                put("p_q", q)
                put("p_limit", limit.coerceIn(1, 12))
            }).decodeList<CachedSuggestionRow>()
        }.getOrDefault(emptyList())
    }

    suspend fun deleteSavedAddress(id: String) {
        runCatching {
            client.from("saved_addresses").delete {
                filter { eq("id", id) }
            }
        }
    }

    /** Two-step: clear the previous default, then set the chosen row (mirrors web). */
    suspend fun setDefaultSavedAddress(userId: String, id: String) {
        runCatching {
            client.from("saved_addresses").update(buildJsonObject {
                put("is_default", false)
            }) { filter { eq("user_id", userId) } }
            client.from("saved_addresses").update(buildJsonObject {
                put("is_default", true)
            }) { filter { eq("id", id) } }
        }
    }

    /** Fetch the current user's saved addresses, default first (mirrors web). */
    suspend fun fetchSavedAddresses(): List<SavedAddressRow> {
        return runCatching {
            client.from("saved_addresses")
                .select(Columns.list("id", "label", "address", "latitude", "longitude", "is_default")) {
                    order("is_default", Order.DESCENDING)
                    order("created_at", Order.DESCENDING)
                }.decodeList<SavedAddressRow>()
        }.getOrDefault(emptyList())
    }
    data class PromoLookup(
        val code: String,
        val percentOff: Double,
        val freeDelivery: Boolean,
        val label: String,
        /** Fixed euro discount (e.g. €3 points code). */
        val fixedOff: Double = 0.0,
        val minOrder: Double = 0.0,
    )

    // Parsed by hand (like the other defensive reads here): a typed decode silently came back empty in release builds.
    suspend fun fetchStoreTags(): List<StoreTag> =
        client.postgrest.rpc("get_store_tags").decodeList<JsonObject>().mapNotNull { o ->
            val sid = o["store_id"]?.jsonPrimitive?.contentOrNull ?: return@mapNotNull null
            val label = o["label"]?.jsonPrimitive?.contentOrNull ?: return@mapNotNull null
            StoreTag(store_id = sid, label = label, color = o["color"]?.jsonPrimitive?.contentOrNull ?: "orange")
        }

    suspend fun fetchActiveAds(): List<ActiveAd> =
        client.postgrest.rpc("get_active_ads").decodeList<JsonObject>().mapNotNull { o ->
            val id = o["id"]?.jsonPrimitive?.contentOrNull ?: return@mapNotNull null
            val sid = o["store_id"]?.jsonPrimitive?.contentOrNull ?: return@mapNotNull null
            val product = o["product"]?.jsonPrimitive?.contentOrNull ?: return@mapNotNull null
            ActiveAd(
                id = id,
                store_id = sid,
                product = product,
                headline = o["headline"]?.jsonPrimitive?.contentOrNull,
                image_url = o["image_url"]?.jsonPrimitive?.contentOrNull,
            )
        }

    suspend fun logAdEvent(adId: String, kind: String, viewer: String) {
        client.postgrest.rpc("log_ad_event", buildJsonObject {
            put("p_ad_id", adId); put("p_kind", kind); put("p_viewer", viewer)
        })
    }

    suspend fun fetchInvite(): InviteStatus =
        client.postgrest.rpc("get_my_invite").decodeAs<InviteStatus>()

    suspend fun fetchPointsHistory(): List<PointsEntry> =
        client.postgrest.rpc("my_points_history").decodeList<JsonObject>().mapNotNull { o ->
            PointsEntry(
                created_at = o["created_at"]?.jsonPrimitive?.contentOrNull ?: return@mapNotNull null,
                points = o["points"]?.jsonPrimitive?.contentOrNull?.toDoubleOrNull()?.toInt() ?: return@mapNotNull null,
                reason = o["reason"]?.jsonPrimitive?.contentOrNull.orEmpty(),
                store = o["store"]?.jsonPrimitive?.contentOrNull,
            )
        }

    suspend fun changePassword(new: String) {
        client.auth.updateUser { password = new }
    }

    /** Friend's invite code → returns the new customer's €3 code. */
    suspend fun applyInviteCode(code: String): String {
        val resp = client.postgrest.rpc("apply_invite_code", buildJsonObject { put("p_code", code.trim()) })
        val obj = resp.decodeAs<kotlinx.serialization.json.JsonObject>()
        return obj["code"]?.jsonPrimitive?.contentOrNull ?: error("Δεν δημιουργήθηκε κωδικός")
    }

    suspend fun lookupPromoCode(code: String): PromoLookup? {
        val rows = client.from("promo_codes")
            .select(Columns.list("code", "discount_type", "discount_value", "free_delivery", "is_active", "min_order_amount")) {
                filter {
                    eq("is_active", true)
                }
            }
            .decodeList<PromoLookupRow>()
        val row = rows.firstOrNull { it.code.equals(code.trim(), ignoreCase = true) } ?: return null
        val type = (row.discount_type ?: "").lowercase()
        val value = row.discount_value ?: 0.0
        val free = row.free_delivery == true || type.contains("free_delivery") || type == "free_delivery"
        val pct = when {
            type == "percentage" || type.contains("percent") || type == "pct" -> value
            type == "fixed" -> 0.0
            else -> if (!free && value > 0 && value <= 100) value else 0.0
        }
        val fixed = if (type == "fixed") value else 0.0
        val label = buildString {
            append("Εφαρμόστηκε ")
            append(row.code)
            if (pct > 0) append(" · −${pct.toInt()}%")
            if (fixed > 0) append(" · −€%.2f".format(fixed))
            if (free) append(" · δωρεάν παράδοση")
            val min = row.min_order_amount ?: 0.0
            if (min > 0) append(" · από €%.0f".format(min))
        }
        return PromoLookup(code = row.code, percentOff = pct, freeDelivery = free, label = label, fixedOff = fixed, minOrder = row.min_order_amount ?: 0.0)
    }

    /** Best-effort product analytics — never throws to callers. */
    suspend fun logClientEvent(name: String, props: Map<String, String> = emptyMap()) {
        runCatching {
            client.from("app_client_events").insert(
                buildJsonObject {
                    put("app", "customer_native")
                    put("event", name)
                    put("props", buildJsonObject {
                        props.forEach { (k, v) -> put(k, v) }
                    })
                },
            )
        }
    }

    /**
     * Trace card payment steps so admins can see why a customer failed.
     * Writes to app_client_events (always) and app_errors (on failure).
     */
    suspend fun reportPaymentTrace(
        step: String,
        orderId: String?,
        ok: Boolean,
        detail: String? = null,
        extra: Map<String, String> = emptyMap(),
    ) {
        val props = buildMap {
            put("step", step)
            put("ok", ok.toString())
            if (!orderId.isNullOrBlank()) put("order_id", orderId.take(12))
            if (!detail.isNullOrBlank()) put("detail", detail.take(200))
            putAll(extra)
        }
        logClientEvent(if (ok) "card_pay_ok" else "card_pay_fail", props)
        // A customer closing the card sheet, or the Play review account being blocked from ordering,
        // is expected — keep it in the event log, not in the error list.
        val expected = detail?.contains("ακυρώθηκε") == true || detail?.contains("Review tester") == true
        if (!ok && !expected) {
            runCatching {
                val uid = client.auth.currentSessionOrNull()?.user?.id
                client.from("app_errors").insert(
                    buildJsonObject {
                        put("app", "customer")
                        if (uid != null) put("user_id", uid)
                        put("message", "card_pay: $step")
                        put("context", buildString {
                            append(detail ?: "")
                            if (!orderId.isNullOrBlank()) append(" order=").append(orderId.take(12))
                        }.take(500))
                    },
                )
            }
        }
    }

    suspend fun placeOrder(
        storeId: String,
        items: List<CartLine>,
        deliveryAddress: String,
        deliveryLat: Double?,
        deliveryLng: Double?,
        paymentMethod: String,
        tipAmount: Double,
        deliveryFee: Double,
        notes: String?,
        distanceKm: Double?,
        promoCode: String? = null,
        fulfilment: String = "delivery",
        scheduledFor: String? = null,
    ): String {
        // place_order returns a bare UUID string (not a JSON array).
        // decodeSingle/decodeList expect '[' and crash with:
        //   Expected start of the array '[', but had '"'
        val response = client.postgrest.rpc(
            "place_order",
            buildJsonObject {
                put("p_store_id", storeId)
                put(
                    "p_items",
                    buildJsonArray {
                        items.forEach { line ->
                            add(
                                buildJsonObject {
                                    put("menu_item_id", line.menuItemId)
                                    put("quantity", line.quantity)
                                    if (line.options.isNotEmpty()) {
                                        put(
                                            "modifiers",
                                            buildJsonArray {
                                                line.options.forEach { option ->
                                                    add(
                                                        buildJsonObject {
                                                            put("group_name", option.group)
                                                            put("option_name", option.name)
                                                        },
                                                    )
                                                }
                                            },
                                        )
                                    }
                                },
                            )
                        }
                    },
                )
                put("p_delivery_address", deliveryAddress)
                put("p_delivery_latitude", deliveryLat)
                put("p_delivery_longitude", deliveryLng)
                put("p_payment_method", paymentMethod)
                put("p_tip_amount", tipAmount)
                put("p_delivery_fee", deliveryFee)
                put("p_notes", buildOrderNotes(notes, items))
                if (scheduledFor.isNullOrBlank()) put("p_scheduled_for", JsonNull) else put("p_scheduled_for", scheduledFor)
                put("p_distance_km", distanceKm)
                put("p_promo_code", promoCode)
                put("p_fulfilment", fulfilment)
            },
        )
        val orderId = runCatching {
            response.decodeAs<String>()
        }.recoverCatching {
            response.decodeList<String>().first()
        }.recoverCatching {
            // Parse raw JSON body: "uuid" or ["uuid"]
            val text = response.data.toString().trim()
            val element = Json.parseToJsonElement(text)
            when {
                element is kotlinx.serialization.json.JsonPrimitive -> element.content
                else -> element.jsonArray.first().jsonPrimitive.content
            }
        }.getOrElse {
            error("place_order: unexpected response (expected UUID string)")
        }
        val cleaned = orderId.trim().trim('"')
        if (cleaned.isBlank()) error("place_order returned empty id")
        return cleaned
    }
    suspend fun fetchStoreById(storeId: String): StoreRow? {
        val cols = listOf(
            "id", "name", "address", "latitude", "longitude", "is_active",
            "image_url", "cover_image_url", "tagline", "promo_badge", "highlight_color",
            "covers_delivery_fee", "delivery_fee", "delivery_free_min", "min_order_amount",
            "prep_buffer_minutes", "busy_mode", "opening_hours", "holiday_dates",
            "fulfilment_mode", "status_override", "created_at", "menu_category_order", "pickup_enabled", "auto_close_at", "pause_until", "delivery_radius_km", "delivery_area", "afm", "legal_name",
        )
        return runCatching {
            client.from("stores_public")
                .select(Columns.list(cols)) {
                    filter { eq("id", storeId) }
                    limit(1L)
                }.decodeList<StoreRow>().firstOrNull()
        }.getOrNull()
    }

        suspend fun fetchStores(): List<StoreRow> {
        val full = listOf(
            "id", "name", "address", "latitude", "longitude", "is_active",
            "image_url", "cover_image_url", "tagline", "promo_badge", "highlight_color",
            "covers_delivery_fee", "delivery_fee", "delivery_free_min", "min_order_amount",
            "prep_buffer_minutes", "busy_mode", "opening_hours", "holiday_dates",
            "fulfilment_mode", "status_override", "created_at", "menu_category_order", "pickup_enabled", "auto_close_at", "pause_until", "delivery_radius_km", "delivery_area", "afm", "legal_name",
        )
        val legacy = listOf(
            "id", "name", "address", "latitude", "longitude", "is_active",
            "image_url", "cover_image_url", "tagline", "promo_badge", "highlight_color",
            "covers_delivery_fee",
            "prep_buffer_minutes", "busy_mode", "opening_hours", "holiday_dates",
            "fulfilment_mode", "status_override", "created_at",
        )
        return runCatching {
            client.from("stores_public")
                .select(Columns.list(full)) {
                    filter { eq("is_active", true) }
                    order("name", Order.ASCENDING)
                    limit(200L)
                }.decodeList<StoreRow>()
        }.recoverCatching {
            // Pre-migration view without delivery_fee/delivery_free_min.
            client.from("stores_public")
                .select(Columns.list(legacy)) {
                    filter { eq("is_active", true) }
                    order("name", Order.ASCENDING)
                    limit(200L)
                }.decodeList<StoreRow>()
        }.getOrThrow()
    }
    suspend fun fetchStoreRatings(): Map<String, StoreRating> {
        return runCatching {
            client.from("store_ratings_public")
                .select(Columns.list("store_id", "avg_rating", "review_count")) {
                    order("store_id", Order.ASCENDING)
                    limit(200L)
                }
                .decodeList<StoreRatingRow>()
                .associate { row ->
                    row.store_id to StoreRating(
                        avg = row.avg_rating ?: 0.0,
                        count = row.review_count ?: 0,
                    )
                }
        }.getOrDefault(emptyMap())
    }

    suspend fun fetchFavoriteStoreIds(userId: String): Set<String> {
        return runCatching {
            client.from("customer_favorites")
                .select(Columns.list("store_id")) {
                    filter { eq("user_id", userId) }
                    order("created_at", Order.DESCENDING)
                    limit(1000L)
                }
                .decodeList<FavoriteRow>()
                .mapNotNull { it.store_id?.takeIf { id -> id.isNotBlank() } }
                .toSet()
        }.getOrDefault(emptySet())
    }

    suspend fun addFavoriteStore(userId: String, storeId: String) {
        runCatching {
            client.from("customer_favorites").insert(
                buildJsonObject {
                    put("user_id", userId)
                    put("store_id", storeId)
                    put("menu_item_id", JsonNull)
                }
            )
        }
    }

    suspend fun removeFavoriteStore(userId: String, storeId: String) {
        runCatching {
            client.from("customer_favorites").delete {
                filter {
                    eq("user_id", userId)
                    eq("store_id", storeId)
                }
            }
        }
    }
    suspend fun fetchOrderItems(orderId: String): List<OrderItemRow> =
        runCatching { loadOrderItems(orderId) }.getOrDefault(emptyList())

    /** Throws when it can't be read (order again must not take a bad connection for an empty order). */
    suspend fun loadOrderItems(orderId: String): List<OrderItemRow> =
        client.from("order_items")
            .select(Columns.list("id", "order_id", "menu_item_id", "name", "quantity", "unit_price")) { // order_items has no "price" column; asking for it failed the whole read
                filter { eq("order_id", orderId) }
                limit(100L)
            }.decodeList<OrderItemRow>()

    /** Sizes and extras of past order lines. */
    suspend fun loadOrderItemOptions(orderItemIds: List<String>): List<OrderItemOptionRow> {
        if (orderItemIds.isEmpty()) return emptyList()
        return client.from("order_item_modifiers")
            .select(Columns.list("order_item_id", "group_name", "option_name")) {
                filter { isIn("order_item_id", orderItemIds) }
                limit(1000L)
            }.decodeList<OrderItemOptionRow>()
    }

    suspend fun fetchOrders(userId: String): List<OrderUi> {
        val orders = client.from("orders")
            .select(Columns.list(
                "id", "store_id", "status", "customer_id", "driver_id",
                "delivery_address", "delivery_latitude", "delivery_longitude",
                "total_amount", "created_at", "store_order_number",
                "estimated_prep_time", "predicted_ready_at",
                "payment_method", "payment_status", "refunded_amount",
                "delivery_fee", "tip_amount", "notes", "scheduled_for",
            )) {
                filter { eq("customer_id", userId) }
                order("created_at", Order.DESCENDING)
            }.decodeList<OrderRow>()
        val storeById = runCatching { storesByIds(orders.map { it.store_id }) }.getOrDefault(emptyMap())
        val orderIds = orders.map { it.id }
        val counts = runCatching {
            if (orderIds.isEmpty()) emptyMap()
            else {
                client.from("order_items")
                    .select(Columns.list("order_id", "quantity")) {
                        filter { isIn("order_id", orderIds) }
                        limit(500L)
                    }.decodeList<OrderItemRow>()
                    .groupBy { it.order_id ?: "" }
                    .mapValues { (_, rows) -> rows.sumOf { (it.quantity).coerceAtLeast(1) } }
            }
        }.getOrDefault(emptyMap())
        return orders.map { o ->
            val s = storeById[o.store_id]
            OrderUi(
                order = o,
                storeName = s?.name,
                storeLat = s?.latitude,
                storeLng = s?.longitude,
                itemCount = counts[o.id] ?: 0,
            )
        }
    }

    private suspend fun storesByIds(ids: List<String>): Map<String, StoreRow> {
        if (ids.isEmpty()) return emptyMap()
        return client.from("stores")
            .select(Columns.list("id", "name", "latitude", "longitude")) {
                filter { isIn("id", ids) }
            }.decodeList<StoreRow>().associateBy { it.id }
    }

    suspend fun fetchDriverProfile(driverId: String): ProfileRow? =
        runCatching {
            client.from("profiles").select(Columns.list("id", "full_name", "phone")) {
                filter { eq("user_id", driverId) }
                limit(1L)
            }.decodeList<ProfileRow>().firstOrNull()
        }.getOrNull()

    suspend fun fetchDriverLocation(driverId: String): DriverLocationRow? =
        runCatching {
            client.from("driver_locations")
                .select(Columns.list("driver_id", "latitude", "longitude", "updated_at")) {
                    filter { eq("driver_id", driverId) }
                    limit(1L)
                }.decodeList<DriverLocationRow>().firstOrNull()
        }.getOrNull()
    suspend fun fetchMyTickets(userId: String): List<SupportTicketRow> {
        return runCatching {
            client.from("support_tickets")
                .select(Columns.list("id", "category", "description", "status", "created_at", "order_id")) {
                    filter { eq("requester_id", userId) }
                    order("created_at", Order.DESCENDING)
                    limit(100L)
                }
                .decodeList<SupportTicketRow>()
        }.getOrDefault(emptyList())
    }

    suspend fun getMyLiveChatSession(): LiveChatSessionRow? {
        return runCatching {
            client.postgrest.rpc("get_my_live_chat_session")
                .decodeList<LiveChatSessionRow>()
                .firstOrNull()
        }.getOrNull()
    }

    /** Recent sessions for this customer (open first, then closed). */
    suspend fun getMyLiveChatHistory(limit: Int = 15): List<LiveChatSessionRow> {
        return runCatching {
            client.postgrest.rpc(
                "get_my_live_chat_history",
                buildJsonObject { put("p_limit", limit) },
            ).decodeList<LiveChatSessionRow>()
        }.getOrDefault(emptyList())
    }

    /** Open or resume the customer's live-chat session; returns session id. */
    suspend fun ensureMyLiveChatSession(topic: String?): String? {
        return runCatching {
            val response = client.postgrest.rpc(
                "ensure_my_live_chat_session",
                buildJsonObject { put("p_topic", topic ?: "") },
            )
            runCatching { response.decodeAs<String>() }
                .getOrElse {
                    runCatching { response.decodeList<String>().firstOrNull() }.getOrNull()
                }
                ?.trim()
                ?.trim('"')
        }.getOrNull()
    }

    suspend fun createTicket(userId: String, topic: String, message: String, orderId: String?): List<SupportTicketRow> {
        return runCatching {
            client.from("support_tickets").insert(
                buildJsonObject {
                    put("requester_id", userId)
                    put("category", topic)
                    put("description", message)
                    put("status", "open")
                    if (orderId != null) put("order_id", orderId) else put("order_id", JsonNull)
                }
            )
            fetchMyTickets(userId)
        }.getOrDefault(emptyList())
    }

    suspend fun fetchTicketMessages(ticketId: String): List<TicketMessageRow> {
        return runCatching {
            client.from("ticket_messages")
                .select(Columns.list("id", "ticket_id", "sender_id", "sender_role", "message", "created_at")) {
                    filter { eq("ticket_id", ticketId) }
                    order("created_at", Order.ASCENDING)
                    limit(200L)
                }
                .decodeList<TicketMessageRow>()
        }.getOrDefault(emptyList())
    }

    suspend fun subscribeTicketMessages(ticketId: String): Flow<Unit> {
        val channel = client.channel("customer-ticket-$ticketId")
        val flow = channel.postgresChangeFlow<PostgresAction>(schema = "public") {
            table = "ticket_messages"
            filter("ticket_id", FilterOperator.EQ, ticketId)
        }
        channel.subscribe()
        return flow.map { }
    }

    suspend fun sendTicketMessage(ticketId: String, userId: String, message: String) {
        client.from("ticket_messages").insert(
            buildJsonObject {
                put("ticket_id", ticketId)
                put("sender_id", userId)
                put("sender_role", "customer")
                put("message", message)
            }
        )
    }

    suspend fun unsubscribeTickets() {
        runCatching { client.realtime.removeAllChannels() }
    }

    /** History for this customer's support channel (oldest → newest). */
    suspend fun fetchLiveChat(customerId: String): List<LiveChatMessageRow> {
        return runCatching {
            client.from("live_chat_messages")
                .select(
                    Columns.list(
                        "id", "customer_id", "sender_id", "sender_role",
                        "message", "created_at", "topic",
                    ),
                ) {
                    filter { eq("customer_id", customerId) }
                    order("created_at", Order.ASCENDING)
                    limit(200L)
                }
                .decodeList<LiveChatMessageRow>()
        }.getOrDefault(emptyList())
    }

    /** Insert a customer message — customer_id is required by RLS / channel rule. */
    suspend fun sendLiveChatMessage(customerId: String, senderId: String, message: String, topic: String?, orderId: String? = null) {
        client.from("live_chat_messages").insert(
            buildJsonObject {
                put("customer_id", customerId)
                put("sender_id", senderId)
                put("sender_role", "customer")
                put("message", message)
                if (!topic.isNullOrBlank()) put("topic", topic)
                if (!orderId.isNullOrBlank()) put("order_id", orderId)
            },
        )
    }

    /** Customer feedback (separate from support). */
    suspend fun submitFeedback(rating: Int?, kind: String, message: String, appVersion: String) {
        val uid = client.auth.currentUserOrNull()?.id ?: error("not_signed_in")
        client.from("app_feedback").insert(
            buildJsonObject {
                put("user_id", uid)
                if (rating != null) put("rating", rating)
                put("kind", kind)
                if (message.isNotBlank()) put("message", message.take(2000))
                put("app", "customer")
                put("app_version", appVersion)
            },
        )
    }

    fun currentEmail(): String? = runCatching { client.auth.currentUserOrNull()?.email }.getOrNull()

    suspend fun subscribeLiveChat(customerId: String): Flow<Unit> {
        val channel = client.channel("customer-live-chat-$customerId")
        val flow = channel.postgresChangeFlow<PostgresAction>(schema = "public") {
            table = "live_chat_messages"
            filter("customer_id", FilterOperator.EQ, customerId)
        }
        channel.subscribe()
        return flow.map { }
    }

    suspend fun subscribeLiveChatSessions(customerId: String): Flow<Unit> {
        val channel = client.channel("customer-live-session-$customerId")
        val flow = channel.postgresChangeFlow<PostgresAction>(schema = "public") {
            table = "live_chat_sessions"
            filter("customer_id", FilterOperator.EQ, customerId)
        }
        channel.subscribe()
        return flow.map { }
    }
}


private fun buildOrderNotes(notes: String?, items: List<CartLine>): String? {
    // One line per dish, "name: group: option · group: option": receipts print it under the dish.
    val modLines = items.mapNotNull { line ->
        val parts = listOfNotNull(
            line.modifierLabel.takeIf { it.isNotBlank() },
            line.note.takeIf { it.isNotBlank() }?.let { "Σημείωση: $it" },
        )
        if (parts.isEmpty()) null else "${line.name.trim()}: ${parts.joinToString(" | ")}"
    }
    val parts = listOfNotNull(notes?.takeIf { it.isNotBlank() }, modLines.takeIf { it.isNotEmpty() }?.joinToString("\n"))
    return parts.takeIf { it.isNotEmpty() }?.joinToString("\n")
}


@kotlinx.serialization.Serializable
data class PaymentSheetPayload(
    val paymentIntentClientSecret: String,
    val ephemeralKey: String? = null,
    val customerId: String? = null,
    val publishableKey: String = "",
    /** Server switch (customer_app_config.payments.google_pay). */
    val googlePay: Boolean = false,
)
