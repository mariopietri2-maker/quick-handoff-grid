package com.freshdelivery.nativecustomer.ui
import com.freshdelivery.nativecustomer.i18n.tr
import com.freshdelivery.nativecustomer.i18n.trf
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.Json
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.contentOrNull

import android.app.Application
import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.content.Intent
import android.net.Uri
import android.content.pm.PackageManager
import android.location.Geocoder
import androidx.core.content.ContextCompat
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.freshdelivery.nativecustomer.data.CachedSuggestionRow
import com.freshdelivery.nativecustomer.data.PastItem
import com.freshdelivery.nativecustomer.data.PastOption
import com.freshdelivery.nativecustomer.data.cartLineOf
import com.freshdelivery.nativecustomer.data.rebuildOrder
import com.freshdelivery.nativecustomer.data.CartLine
import com.freshdelivery.nativecustomer.data.CustomerRepository
import com.freshdelivery.nativecustomer.data.CustomerTab
import com.freshdelivery.nativecustomer.data.DriverLocationRow
import com.freshdelivery.nativecustomer.data.GameConfig
import com.freshdelivery.nativecustomer.data.GameDeal
import com.freshdelivery.nativecustomer.data.GamePrize
import com.freshdelivery.nativecustomer.data.LoyaltyStatus
import com.freshdelivery.nativecustomer.data.InviteStatus
import com.freshdelivery.nativecustomer.data.GrowthAction
import com.freshdelivery.nativecustomer.data.LiveChatMessageRow
import com.freshdelivery.nativecustomer.data.MenuItemRow
import com.freshdelivery.nativecustomer.data.MysteryCardDef
import com.freshdelivery.nativecustomer.data.OrderRow
import com.freshdelivery.nativecustomer.data.OrderUi
import com.freshdelivery.nativecustomer.data.ProfileRow
import com.freshdelivery.nativecustomer.data.SavedAddressRow
import com.freshdelivery.nativecustomer.data.StoreRow
import com.freshdelivery.nativecustomer.data.StoreRating
import com.freshdelivery.nativecustomer.data.SupportTicketRow
import com.freshdelivery.nativecustomer.data.SupabaseModule
import com.freshdelivery.nativecustomer.data.TicketMessageRow
import com.freshdelivery.nativecustomer.data.WHEEL_SEGMENTS
import com.freshdelivery.nativecustomer.data.WheelSegment
import com.freshdelivery.nativecustomer.data.defaultMysteryCards
import com.freshdelivery.nativecustomer.push.PushTokenHolder
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.firebase.messaging.FirebaseMessaging
import io.github.jan.supabase.auth.auth
import io.github.jan.supabase.auth.status.SessionStatus
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import java.util.Locale
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.random.Random

data class AddressSuggestion(
    val label: String,
    val lat: Double,
    val lng: Double,
)

/** Which support surface the customer is on: picker, ticket composer, list, or a thread. */
enum class SupportView { Topics, Compose, MyTickets, Live, Ticket }

/** Topics that skip the async ticket queue and open the urgent live chat instead (mirrors web). */
private val URGENT_TOPICS = setOf(
    "late_delivery",
    "missing_items",
    "wrong_order",
    "address_issue",
    "driver_issue",
)

/** How long the games section stays visible once it appears — then it hides for the rest of the day. */
private const val GAME_SHOW_WINDOW_MS = 15 * 60 * 1000L

/** A won prize stays valid 10 minutes after the customer claims it. */
private const val GAME_DEAL_WINDOW_MS = 10 * 60 * 1000L

data class PaymentSheetRequest(
    val orderId: String,
    val clientSecret: String,
    val publishableKey: String,
    val ephemeralKey: String? = null,
    val customerId: String? = null,
    /** Offer Google Pay in the sheet (server switch). The sheet itself hides it if the device can't pay. */
    val googlePay: Boolean = false,
)

data class CustomerUiState(
    val bootstrapping: Boolean = true,
    val signedIn: Boolean = false,
    val userId: String? = null,
    val profile: ProfileRow? = null,
    val tab: CustomerTab = CustomerTab.Home,
    val stores: List<StoreRow> = emptyList(),
    /** Until the first answer: home shows a spinner, not "no stores". */
    val storesLoading: Boolean = true,
    val storeRatings: Map<String, StoreRating> = emptyMap(),
    val favoriteStoreIds: Set<String> = emptySet(),
    val recentStoreIds: List<String> = emptyList(),
    val orderDetailId: String? = null,
    val canManageGames: Boolean = false,
    val selectedStore: StoreRow? = null,
    val menu: List<MenuItemRow> = emptyList(),
    val cart: List<CartLine> = emptyList(),
    val cartStoreId: String? = null,
    val cartStoreName: String? = null,
    val showCart: Boolean = false,
    val deliveryAddress: String = "",
    val deliveryLat: Double? = null,
    val deliveryLng: Double? = null,
    val notes: String = "",
    val doorbell: String = "",
    val tipAmount: Double = 0.0,
    val deliveryFee: Double = 0.0,
    val paymentMethod: String = "card",
    /** Modifiers for current store menu (keyed by menu_item_id). */
    val menuModifiers: Map<String, List<com.freshdelivery.nativecustomer.data.MenuModifierRow>> = emptyMap(),
    /** The options of the open menu could not be read: ask again before a dish goes in the basket. */
    val menuOptionsFailed: Boolean = false,
    val modifierPickerItem: com.freshdelivery.nativecustomer.data.MenuItemRow? = null,
    /** "Order again": dishes that still need a choice; the first one is in the options window. */
    val reorderPicks: List<com.freshdelivery.nativecustomer.data.ReorderLine> = emptyList(),
    /** Stripe PaymentSheet launch request (consumed by MainActivity). */
    val paymentSheetRequest: PaymentSheetRequest? = null,
    val reviewedOrderIds: Set<String> = emptySet(),
    val loyalty: LoyaltyStatus? = null,
    val orders: List<OrderUi> = emptyList(),
    val trackingOrder: OrderUi? = null,
    /** Items of the tracked order (for the summary on the tracking screen). */
    val trackingItems: List<com.freshdelivery.nativecustomer.data.OrderItemRow> = emptyList(),
    val trackingItemsFor: String? = null,
    /** All available dishes (menu-wide search on the Search tab). */
    val searchItems: List<com.freshdelivery.nativecustomer.data.MenuItemRow> = emptyList(),
    val driverLocation: DriverLocationRow? = null,
    val driverName: String? = null,
    val driverPhone: String? = null,
    val savedCards: List<com.freshdelivery.nativecustomer.data.SavedCardRow> = emptyList(),
    val paymentsOpen: Boolean = false,
    val busy: Boolean = false,
    val locating: Boolean = false,
    val savingProfile: Boolean = false,
    val searchQuery: String = "",
    val dishHits: List<com.freshdelivery.nativecustomer.data.DishSearchHit> = emptyList(),
    val highlightMenuItemId: String? = null,
    val signupMode: Boolean = false,
    val addressSuggestions: List<AddressSuggestion> = emptyList(),
    val cachedSuggestions: List<CachedSuggestionRow> = emptyList(),
    val saveLabel: String = "Σπίτι",
    val savedAddresses: List<SavedAddressRow> = emptyList(),
    val feeBase: Double = 0.0,
    val feePerKm: Double = 0.0,
    val error: String? = null,
    /** True when device has no validated network (soft banner). */
    val isOffline: Boolean = false,
    val info: String? = null,
    val appConfig: com.freshdelivery.nativecustomer.data.CustomerAppConfig = com.freshdelivery.nativecustomer.data.CustomerAppConfig(),
    // Emerald v2 games — lucky wheel / mystery cards (mirrors the web prototype)
    val gameActive: String = "wheel",
    val gameShow: Boolean = false, // roulette disabled
    val gameEnabled: Boolean = false,
    val wheelSegments: List<WheelSegment> = WHEEL_SEGMENTS,
    val dealSeconds: Int = 899,
    val spinning: Boolean = false,
    val wheelPendingTarget: Int? = null,
    val spinLocked: Boolean = false,
    val wheelResult: GamePrize? = null,
    /** Stores suggested after a wheel win so the customer can use the discount. */
    val wheelRecommendStores: List<StoreRow> = emptyList(),
    val cardClaimed: Boolean = false,
    val claimedCardIndex: Int? = null,
    val openedCards: Set<Int> = emptySet(),
    val cards: List<MysteryCardDef> = defaultMysteryCards(),
    val appliedDeal: GameDeal? = null,
    /** Manual coupon typed in cart (validated against promo_codes). */
    val promoCodeInput: String = "",
    val promoCodeApplied: String? = null,
    val promoCodeMessage: String? = null,
    val promoPercentOff: Double = 0.0,
    val promoFixedOff: Double = 0.0,
    val promoMinOrder: Double = 0.0,
    val promoFreeDelivery: Boolean = false,
    /** "delivery" or "pickup" (collect at the store, no delivery fee). */
    val fulfilment: String = "delivery",
    /** Order for later: ISO time, or null for "as soon as possible". */
    val scheduledFor: String? = null,
    val invite: InviteStatus? = null,
    /** Every change of the points; null until opened. */
    val pointsHistory: List<com.freshdelivery.nativecustomer.data.PointsEntry>? = null,
    /** Paid placements live now (sponsored stores + home banners). */
    val activeAds: List<com.freshdelivery.nativecustomer.data.ActiveAd> = emptyList(),
    /** Admin-made labels per store id (admin → Διαφημίσεις → Ετικέτες). */
    val storeTags: Map<String, List<com.freshdelivery.nativecustomer.data.StoreTag>> = emptyMap(),
    val applyingInvite: Boolean = false,
    val adminOpen: Boolean = false,
    // Live support chat (live_chat_messages, customer channel)
    val supportOpen: Boolean = false,
    /** Order the customer needs help with (chosen in support). */
    val supportOrderId: String? = null,
    val feedbackOpen: Boolean = false,
    val feedbackSending: Boolean = false,
    val feedbackSent: Boolean = false,
    val userEmail: String? = null,
    val supportView: SupportView = SupportView.Topics,
    val liveChatTopic: String? = null,
    val liveChatSessionId: String? = null,
    val liveChatClosed: Boolean = false,
    val liveChatMessages: List<LiveChatMessageRow> = emptyList(),
    val liveChatLoading: Boolean = false,
    val liveChatSubscribed: Boolean = false,
    val liveChatError: String? = null,
    /** Open live session shown on Topics as "active chat" (may not be the open Live view). */
    val activeLiveSession: com.freshdelivery.nativecustomer.data.LiveChatSessionRow? = null,
    val liveChatHistory: List<com.freshdelivery.nativecustomer.data.LiveChatSessionRow> = emptyList(),
    // Async support tickets (support_tickets, ticket_messages)
    val ticketTopic: String? = null,
    val tickets: List<SupportTicketRow> = emptyList(),
    val activeTicket: SupportTicketRow? = null,
    val ticketMessages: List<TicketMessageRow> = emptyList(),
    val ticketLoading: Boolean = false,
    val ticketPending: Boolean = false,
    val ticketError: String? = null,
) {
    val cartSubtotal: Double get() = cart.sumOf { it.price * it.quantity }
    val cartCount: Int get() = cart.sumOf { it.quantity }
    val gameDiscount: Double
        get() {
            // Prefer explicit coupon; else game prize
            if (promoPercentOff > 0) {
                return Math.round(cartSubtotal * promoPercentOff / 100.0 * 100.0) / 100.0
            }
            if (promoFixedOff > 0) {
                // Points: at least €1 stays to pay (same rule as the server).
                if (promoCodeApplied == POINTS_CODE) {
                    if (cartSubtotal < promoMinOrder) return 0.0
                    return minOf(promoFixedOff, Math.floor((cartSubtotal - 1) * 100 + 1e-6) / 100.0)
                }
                // Server applies it only from the code's minimum food total.
                return if (cartSubtotal >= promoMinOrder) minOf(promoFixedOff, cartSubtotal) else 0.0
            }
            val deal = appliedDeal ?: return 0.0
            if (deal.freeDelivery) return 0.0 // handled via effectiveDeliveryFee
            val pct = deal.pct ?: 0
            return Math.round(cartSubtotal * pct / 100.0 * 100.0) / 100.0
        }
    val effectiveDeliveryFee: Double
        get() {
            if (fulfilment == "pickup") return 0.0
            if (promoFreeDelivery) return 0.0
            val deal = appliedDeal
            if (deal?.freeDelivery == true) return 0.0
            return deliveryFee
        }
    val grandTotal: Double
        get() = (cartSubtotal + effectiveDeliveryFee + tipAmount - gameDiscount).coerceAtLeast(0.0)
    val visibleStores: List<StoreRow>
        get() {
            val base = stores
            val lat = deliveryLat
            val lng = deliveryLng
            if (lat == null || lng == null) return base
            val nearby = base.filter { storeDeliversTo(lat, lng, it) }
            return nearby.ifEmpty { base }
        }
    val activeOrders: List<OrderUi>
        get() = orders.filter { it.order.status !in TERMINAL_STATUSES }
}

val TERMINAL_STATUSES = listOf("delivered", "cancelled", "rejected", "refunded")

private const val PREF_LAST_PAYMENT = "last_payment_method"

class CustomerViewModel(app: Application) : AndroidViewModel(app) {
    private val repo = CustomerRepository()
    private val _state = MutableStateFlow(CustomerUiState())
    val state: StateFlow<CustomerUiState> = _state.asStateFlow()
    private var pollJob: Job? = null
    private var ordersRealtimeJob: Job? = null
    private var driverRealtimeJob: Job? = null
    private var driverChannelFor: String? = null
    private var gameTickerJob: Job? = null
    private var liveChatJob: Job? = null
    private var liveChatSessionJob: Job? = null
    /** When set, only show messages at/after this ISO timestamp (new chat after close). */
    private var liveChatSinceIso: String? = null
    /** Code waiting for the first product in the cart. */
    private var pendingCode: String? = null
    private var ticketJob: Job? = null
    private var searchJob: Job? = null
    private var gameShowUntilMs = 0L
    /** Full store list for local search when the network query is empty/fails. */
    /** Last order waiting for Stripe — survives trackingOrder being cleared. */
    private var pendingPayOrderId: String? = null
    private var storesCacheAtMs: Long = 0L
    private var allStoresCache: List<StoreRow> = emptyList()
    private var networkCallback: ConnectivityManager.NetworkCallback? = null

    init {
        _state.value = _state.value.copy(gameShow = rollDailyGameShow())
        // Store free-delivery thresholds depend on the cart subtotal.
        viewModelScope.launch {
            _state.map { it.cart to it.cartStoreId }.distinctUntilChanged().collect { (cart, _) ->
                recomputeDeliveryFee()
                val code = pendingCode
                if (code != null && cart.isNotEmpty()) {
                    pendingCode = null
                    _state.value = _state.value.copy(promoCodeInput = code)
                    applyPromoCode()
                }
                syncBasketReward()
            }
        }
        loadAdminState()
        startNetworkMonitor()
        PushTokenHolder.listener = { token ->
            val uid = _state.value.userId
            if (uid != null) {
                viewModelScope.launch { runCatching { repo.upsertPushToken(uid, token) } }
            }
        }
        viewModelScope.launch {
            SupabaseModule.client.auth.sessionStatus.collect { status ->
                when (status) {
                    is SessionStatus.Authenticated -> {
                        val uid = status.session.user?.id
                        if (uid != null) rememberUserId(uid)
                        saveSessionBackup(status.session)
                        _state.value = _state.value.copy(
                            bootstrapping = false,
                            signedIn = true,
                            userId = uid,
                        )
                        if (uid != null) onSignedIn(uid)
                    }
                    is SessionStatus.NotAuthenticated -> {
                        // ONLY explicit sign-out may clear the session UI.
                        val explicitSignOut = runCatching { status.isSignOut }.getOrDefault(false)
                        if (explicitSignOut) {
                            clearSessionPrefs()
                            pollJob?.cancel()
                            ordersRealtimeJob?.cancel()
                            driverRealtimeJob?.cancel()
                            driverChannelFor = null
                            liveChatJob?.cancel()
                            liveChatJob = null
                            liveChatSessionJob?.cancel()
                            liveChatSessionJob = null
                            ticketJob?.cancel()
                            ticketJob = null
                            repo.unsubscribeAll()
                            val gameActive = _state.value.gameActive
                            val cards = _state.value.cards
                            _state.value = CustomerUiState(bootstrapping = false, signedIn = false).copy(
                                gameActive = gameActive,
                                cards = cards,
                                gameShow = rollDailyGameShow(),
                            )
                        } else {
                            if (_state.value.signedIn || lastKnownUserId() != null) {
                                val cachedUid = _state.value.userId ?: lastKnownUserId()
                                if (!_state.value.signedIn && cachedUid != null) {
                                    _state.value = _state.value.copy(
                                        signedIn = true,
                                        userId = cachedUid,
                                        bootstrapping = false,
                                    )
                                }
                                viewModelScope.launch {
                                    kotlinx.coroutines.delay(800)
                                    runCatching { safeRefresh() }
                                    kotlinx.coroutines.delay(2000)
                                    runCatching { safeRefresh() }
                                    kotlinx.coroutines.delay(4000)
                                    runCatching { safeRefresh() }
                                }
                            } else if (_state.value.bootstrapping) {
                                viewModelScope.launch {
                                    kotlinx.coroutines.delay(1200)
                                    runCatching { safeRefresh() }
                                    kotlinx.coroutines.delay(2500)
                                    val still = SupabaseModule.client.auth.currentSessionOrNull()
                                    if (still == null && _state.value.bootstrapping && lastKnownUserId() == null) {
                                        _state.value = _state.value.copy(bootstrapping = false, signedIn = false)
                                    } else if (still == null && lastKnownUserId() != null) {
                                        val uid = lastKnownUserId()
                                        _state.value = _state.value.copy(
                                            bootstrapping = false,
                                            signedIn = true,
                                            userId = uid,
                                        )
                                        kotlinx.coroutines.delay(8000)
                                        runCatching { safeRefresh() }
                                    }
                                }
                            }
                        }
                    }
                    is SessionStatus.RefreshFailure -> {
                        _state.value = _state.value.copy(bootstrapping = false)
                        viewModelScope.launch {
                            repeat(5) {
                                kotlinx.coroutines.delay(1500L * (it + 1))
                                runCatching { safeRefresh() }
                            }
                        }
                    }
                    is SessionStatus.Initializing -> {
                        // Loading or returning from background. Do not clear the session.
                    }
                    else -> Unit
                }
            }
        }
    }

    private suspend fun onSignedIn(userId: String) {
        runCatching {
            val profile = repo.loadProfile(userId)
            val fees = repo.platformFees()
            fresh2goFleetEnabled = fees.delivery_enabled
            val base = fees.customer_base_fee ?: fees.platform_service_fee ?: 0.0
            val perKm = fees.customer_per_km_fee ?: 0.0
            val prefs = getApplication<Application>().getSharedPreferences("fresh_customer", Context.MODE_PRIVATE)
            val savedAddr = prefs.getString("last_delivery_address", "") ?: ""
            val savedLat = prefs.getString("last_delivery_lat", null)?.toDoubleOrNull()
            val savedLng = prefs.getString("last_delivery_lng", null)?.toDoubleOrNull()
            // Restore the user's default saved address when there's no local address yet.
            val saved = repo.fetchSavedAddresses()
            val default = saved.firstOrNull { it.is_default == true }
            var addr = savedAddr
            var dLat = savedLat
            var dLng = savedLng
            if (addr.isBlank() && default != null) {
                addr = default.address
                dLat = default.latitude
                dLng = default.longitude
            }
            _state.value = _state.value.copy(
                profile = profile,
                userEmail = repo.currentEmail(),
                feeBase = base,
                feePerKm = perKm,
                deliveryFee = base,
                deliveryAddress = if (addr.isNotBlank()) addr else _state.value.deliveryAddress,
                deliveryLat = dLat ?: _state.value.deliveryLat,
                deliveryLng = dLng ?: _state.value.deliveryLng,
                savedAddresses = saved,
                paymentMethod = restoredPaymentMethod(prefs.getString(PREF_LAST_PAYMENT, null)),
            )
            recomputeDeliveryFee()
        }
        runCatching { refreshFavorites() }
        runCatching {
            val cfg = repo.fetchAppConfig()
            _state.value = _state.value.copy(appConfig = cfg).applyGameConfig(cfg.games)
        }
        viewModelScope.launch {
            runCatching { repo.canManageGames() }
                .onSuccess { can -> _state.value = _state.value.copy(canManageGames = can) }
        }
        runCatching { registerFcm(userId) }
        // Never let post-login data load take down the session.
        runCatching { refreshAll() }
        runCatching { startRealtime(userId) }
        runCatching { startPolling() }
        runCatching { startGameTicker() }
    }

    private fun startRealtime(userId: String) {
        ordersRealtimeJob?.cancel()
        ordersRealtimeJob = viewModelScope.launch {
            runCatching {
                repo.subscribeOrders(userId).collect { refreshOrders() }
            }
        }
    }

    private fun watchDriver(driverId: String) {
        if (driverChannelFor == driverId) return
        driverRealtimeJob?.cancel()
        driverChannelFor = driverId
        driverRealtimeJob = viewModelScope.launch {
            runCatching {
                repo.subscribeDriverLocations(driverId).collect { refreshDriverLocation() }
            }
        }
    }

    private fun stopWatchingDriver() {
        if (driverChannelFor == null && driverRealtimeJob == null) return
        driverRealtimeJob?.cancel()
        driverRealtimeJob = null
        driverChannelFor = null
        viewModelScope.launch { runCatching { repo.unsubscribeDriverLocations() } }
    }

    private fun registerFcm(userId: String) {
        viewModelScope.launch {
            runCatching {
                val token = PushTokenHolder.pendingToken
                    ?: FirebaseMessaging.getInstance().token.await()
                if (!token.isNullOrBlank()) repo.upsertPushToken(userId, token)
                runCatching { repo.logClientEvent("session", mapOf("uid" to userId.take(8))) }
            }
        }
    }


    fun requestPasswordReset(email: String, onDone: (String?, String?) -> Unit) {
        viewModelScope.launch {
            runCatching { repo.requestPasswordReset(email) }
                .onSuccess { msg -> onDone(msg, null) }
                .onFailure { e -> onDone(null, e.message ?: "Αποτυχία αποστολής") }
        }
    }

    fun confirmPasswordReset(email: String, otp: String, password: String, onDone: (String?) -> Unit) {
        viewModelScope.launch {
            runCatching { repo.confirmPasswordReset(email, otp, password) }
                .onSuccess {
                    runCatching { repo.signIn(email, password) }
                    onDone(null)
                }
                .onFailure { e -> onDone(e.message ?: "Αποτυχία επαναφοράς") }
        }
    }

    fun signIn(email: String, password: String) {
        viewModelScope.launch {
            _state.value = _state.value.copy(busy = true, error = null)
            runCatching { repo.signIn(email, password) }
                .onFailure { e ->
                    _state.value = _state.value.copy(busy = false, error = e.message ?: "Login failed")
                }
                .onSuccess { _state.value = _state.value.copy(busy = false) }
        }
    }

    fun signInWithGoogle(idToken: String) {
        if (idToken.isBlank()) {
            _state.value = _state.value.copy(error = tr("Δεν ελήφθη token Google"))
            return
        }
        viewModelScope.launch {
            _state.value = _state.value.copy(busy = true, error = null)
            runCatching { repo.signInWithGoogle(idToken) }
                .onFailure { e ->
                    _state.value = _state.value.copy(
                        busy = false,
                        error = e.message ?: "Αποτυχία σύνδεσης με Google",
                    )
                }
        }
    }

    fun toggleSignupMode(on: Boolean) {
        _state.value = _state.value.copy(signupMode = on, error = null, info = null)
    }

    fun signUp(email: String, password: String, fullName: String, phone: String, friendCode: String = "") {
        viewModelScope.launch {
            _state.value = _state.value.copy(busy = true, error = null, info = null)
            val emailNorm = email.trim()
            val pass = password
            runCatching {
                run {
                    if (fullName.trim().length < 2) error("NAME_REQUIRED")
                    if (phone.filter { it.isDigit() }.length < 10) error("PHONE_REQUIRED")
                    repo.signUp(emailNorm, pass, fullName.trim(), phone.trim())
                }
                // Complete in-app: sign in right after register so user does not leave the app.
                runCatching { repo.signIn(emailNorm, pass) }
                    .onFailure {
                        // If email confirmation is required, sign-in fails — surface clear Greek message.
                        error("CONFIRM_REQUIRED")
                    }
            }
                .onFailure { e ->
                    val raw = (e.message ?: "").lowercase()
                    val msg = when {
                        "confirm_required" in raw ->
                            "Ο λογαριασμός δημιουργήθηκε. Αν ζητηθεί, επιβεβαίωσε το email και μετά πάτα Σύνδεση."
                        "already" in raw || "registered" in raw || "exists" in raw ->
                            "Υπάρχει ήδη λογαριασμός με αυτό το email. Κάνε σύνδεση."
                        "password" in raw && ("weak" in raw || "least" in raw) ->
                            "Ο κωδικός είναι πολύ απλός (τουλάχιστον 6 χαρακτήρες)."
                        "invalid" in raw && "email" in raw ->
                            "Μη έγκυρο email."
                        "name_required" in raw ->
                            "Το όνομα είναι υποχρεωτικό."
                        "phone_required" in raw ->
                            "Το κινητό είναι υποχρεωτικό (10 ψηφία)."
                        else -> e.message ?: "Αποτυχία δημιουργίας λογαριασμού"
                    }
                    _state.value = _state.value.copy(busy = false, error = msg)
                }
                .onSuccess {
                    _state.value = _state.value.copy(
                        busy = false,
                        signupMode = false,
                        error = null,
                        info = tr("Ο λογαριασμός δημιουργήθηκε. Καλώς ήρθες στο Fresh2GO!"),
                    )
                    if (friendCode.isNotBlank()) {
                        // The account is made either way; a wrong friend's code can be typed again in the basket.
                        useInvite(friendCode)
                            .onSuccess { _state.value = _state.value.copy(info = trf("Καλώς ήρθες! Έχεις %s από τον φίλο σου για την πρώτη σου παραγγελία.", inviteEuro())) }
                            .onFailure { e -> _state.value = _state.value.copy(info = trf("Ο λογαριασμός έγινε, αλλά όχι ο κωδικός φίλου: %s. Μπορείς να τον ξαναβάλεις στο καλάθι.", inviteError(e))) }
                    }
                }
        }
    }

    fun saveProfile(fullName: String, phone: String) {
        val uid = _state.value.userId ?: return
        viewModelScope.launch {
            _state.value = _state.value.copy(savingProfile = true, error = null)
            runCatching {
                repo.updateProfile(uid, fullName, phone)
                repo.loadProfile(uid)
            }.onSuccess { profile ->
                _state.value = _state.value.copy(
                    savingProfile = false,
                    profile = profile ?: _state.value.profile,
                    info = tr("Το προφίλ αποθηκεύτηκε"),
                )
            }.onFailure { e ->
                _state.value = _state.value.copy(savingProfile = false, error = e.message)
            }
        }
    }

    fun setSearchQuery(q: String) {
        _state.value = _state.value.copy(searchQuery = q)
        searchJob?.cancel()
        val trimmed = q.trim()
        if (trimmed.isBlank()) {
            // Restore full catalogue (from cache if available for instant UI).
            if (allStoresCache.isNotEmpty()) {
                _state.value = _state.value.copy(stores = allStoresCache, dishHits = emptyList())
            }
            refreshStores()
            return
        }
        // Instant local filter so typing always feels responsive.
        val local = filterStoresLocal(
            if (allStoresCache.isNotEmpty()) allStoresCache else _state.value.stores,
            trimmed,
        )
        _state.value = _state.value.copy(stores = local)
        searchJob = viewModelScope.launch {
            delay(220)
            runCatching { repo.searchStores(trimmed) }
                .onSuccess { remote ->
                    // Prefer remote when it finds matches; otherwise keep local.
                    if (remote.isNotEmpty()) {
                        _state.value = _state.value.copy(stores = remote)
                    }
                    val dishes = runCatching { repo.searchDishes(trimmed) }.getOrDefault(emptyList())
                    val names = _state.value.stores.associate { it.id to (it.name ?: "") }
                    _state.value = _state.value.copy(
                        dishHits = dishes.map { d -> d.copy(store_name = names[d.store_id] ?: d.store_name) },
                    )
                    runCatching {
                        repo.logClientEvent(
                            "search",
                            mapOf(
                                "q" to trimmed.take(40),
                                "n" to (if (remote.isNotEmpty()) remote.size else local.size).toString(),
                            ),
                        )
                    }
                }
                .onFailure {
                    // Keep local results — search must not hard-fail the UI.
                }
        }
    }

    private fun filterStoresLocal(source: List<StoreRow>, query: String): List<StoreRow> {
        val tokens = query.lowercase().split(Regex("\\s+")).filter { it.isNotBlank() }
        if (tokens.isEmpty()) return source
        return source.filter { store ->
            val hay = listOfNotNull(store.name, store.tagline, store.promo_badge, store.address)
                .joinToString(" ")
                .lowercase()
            tokens.all { hay.contains(it) }
        }
    }

    fun useCurrentLocation() {
        val app = getApplication<Application>()
        if (ContextCompat.checkSelfPermission(app, android.Manifest.permission.ACCESS_FINE_LOCATION)
            != PackageManager.PERMISSION_GRANTED
        ) {
            _state.value = _state.value.copy(error = tr("Ενεργοποίησε την πρόσβαση τοποθεσίας από τις ρυθμίσεις της συσκευής"))
            return
        }
        viewModelScope.launch {
            _state.value = _state.value.copy(locating = true, error = null)
            runCatching {
                val fused = LocationServices.getFusedLocationProviderClient(getApplication())
                val loc = fused.getCurrentLocation(Priority.PRIORITY_BALANCED_POWER_ACCURACY, null).await()
                    ?: fused.lastLocation.await()
                    ?: error("Δεν βρέθηκε τοποθεσία")
                val label = reverseGeocode(loc.latitude, loc.longitude)
                _state.value = _state.value.copy(
                    locating = false,
                    deliveryLat = loc.latitude,
                    deliveryLng = loc.longitude,
                    deliveryAddress = label ?: _state.value.deliveryAddress,
                    addressSuggestions = emptyList(),
                    cachedSuggestions = emptyList(),
                    info = tr("Η τοποθεσία ενημερώθηκε"),
                )
                recomputeDeliveryFee()
                persistLastAddress()
                if (label != null) seedGeocodeCache(label, loc.latitude, loc.longitude)
            }.onFailure { e ->
                _state.value = _state.value.copy(locating = false, error = e.message ?: "Αποτυχία τοποθεσίας")
            }
        }
    }

    /** Live address suggestions while typing (cached shared-cache first, then Mapbox). */
    fun onAddressQuery(query: String) {
        _state.value = _state.value.copy(deliveryAddress = query)
        if (query.trim().length < 4) {
            _state.value = _state.value.copy(addressSuggestions = emptyList(), cachedSuggestions = emptyList())
            return
        }
        // Instant cached suggestions from Supabase shared cache (no Mapbox round-trip).
        viewModelScope.launch {
            val cached = runCatching { repo.suggestCachedAddresses(query) }.getOrNull().orEmpty()
            if (_state.value.deliveryAddress == query) {
                _state.value = _state.value.copy(cachedSuggestions = cached)
            }
        }
        viewModelScope.launch {
            kotlinx.coroutines.delay(350)
            if (_state.value.deliveryAddress != query) return@launch
            val hits = runCatching { forwardGeocodeMany(query) }.getOrNull().orEmpty()
            if (_state.value.deliveryAddress == query) {
                _state.value = _state.value.copy(addressSuggestions = hits)
            }
        }
    }

    fun geocodeAddress(address: String) {
        if (address.isBlank()) return
        viewModelScope.launch {
            _state.value = _state.value.copy(locating = true, error = null, addressSuggestions = emptyList(), cachedSuggestions = emptyList())
            val hits = runCatching { forwardGeocodeMany(address) }.getOrNull().orEmpty()
            when {
                hits.isEmpty() -> {
                    _state.value = _state.value.copy(locating = false, error = tr("Δεν βρέθηκε η διεύθυνση"))
                }
                hits.size == 1 -> {
                    val h = hits.first()
                    _state.value = _state.value.copy(
                        locating = false,
                        deliveryAddress = h.label,
                        deliveryLat = h.lat,
                        deliveryLng = h.lng,
                        addressSuggestions = emptyList(),
                        cachedSuggestions = emptyList(),
                        info = tr("Η διεύθυνση εντοπίστηκε στον χάρτη"),
                    )
                    recomputeDeliveryFee()
                    persistLastAddress()
                    seedGeocodeCache(h.label, h.lat, h.lng)
                }
                else -> {
                    _state.value = _state.value.copy(
                        locating = false,
                        addressSuggestions = hits,
                        info = tr("Επίλεξε διεύθυνση από τις προτάσεις"),
                    )
                }
            }
        }
    }

    fun pickAddressSuggestion(s: AddressSuggestion) {
        applyAddress(s.label, s.lat, s.lng)
        _state.value = _state.value.copy(info = tr("Η διεύθυνση επιλέχθηκε"))
        seedGeocodeCache(s.label, s.lat, s.lng)
    }

    private fun recomputeDeliveryFee() {
        val s = _state.value
        val store = s.stores.find { it.id == s.cartStoreId } ?: s.selectedStore
        val dLat = s.deliveryLat
        val dLng = s.deliveryLng
        // Match home cards: free if store covers fee; prefer store.delivery_fee;
        // only then fall back to platform base + per-km.
        val fee = when {
            store == null -> s.feeBase
            store.covers_delivery_fee == true -> 0.0
            store.delivery_fee != null -> {
                val minFree = store.delivery_free_min
                if (minFree != null && minFree > 0 && s.cartSubtotal >= minFree) 0.0
                else store.delivery_fee.coerceAtLeast(0.0)
            }
            // No store fee and Fresh2GO delivery off → nothing to charge (matches place_order).
            !fresh2goFleetEnabled -> 0.0
            store.latitude != null && store.longitude != null && dLat != null && dLng != null -> {
                val km = haversineKm(store.latitude ?: 0.0, store.longitude ?: 0.0, dLat, dLng)
                (s.feeBase + s.feePerKm * km).coerceAtLeast(s.feeBase)
            }
            else -> s.feeBase
        }
        _state.value = s.copy(deliveryFee = fee)
    }

    private fun persistLastAddress() {
        val s = _state.value
        val prefs = getApplication<Application>().getSharedPreferences("fresh_customer", Context.MODE_PRIVATE)
        prefs.edit()
            .putString("last_delivery_address", s.deliveryAddress)
            .putString("last_delivery_lat", s.deliveryLat?.toString())
            .putString("last_delivery_lng", s.deliveryLng?.toString())
            .apply()
    }

    private suspend fun reverseGeocode(lat: Double, lng: Double): String? = withContext(Dispatchers.IO) {
        runCatching {
            @Suppress("DEPRECATION")
            Geocoder(getApplication(), Locale.getDefault())
                .getFromLocation(lat, lng, 1)
                ?.firstOrNull()
                ?.getAddressLine(0)
        }.getOrNull()
    }

    private suspend fun forwardGeocodeMany(address: String): List<AddressSuggestion> = withContext(Dispatchers.IO) {
        val q = address.trim()
        if (q.length < 3) return@withContext emptyList()
        // 1) Mapbox Geocoding (autocomplete-quality, Greece bias)
        val mapbox = runCatching {
            val token = com.freshdelivery.nativecustomer.BuildConfig.MAPBOX_TOKEN
            val url = java.net.URL(
                "https://api.mapbox.com/geocoding/v5/mapbox.places/" +
                    java.net.URLEncoder.encode(q, "UTF-8") +
                    ".json?access_token=$token&country=gr&language=el&limit=6&types=address,place,locality,neighborhood,poi",
            )
            val conn = (url.openConnection() as java.net.HttpURLConnection).apply {
                connectTimeout = 8000
                readTimeout = 8000
                requestMethod = "GET"
            }
            val body = conn.inputStream.bufferedReader().readText()
            val root = kotlinx.serialization.json.Json.parseToJsonElement(body).jsonObject
            val features = root["features"]?.jsonArray.orEmpty()
            features.mapNotNull { f ->
                val obj = f.jsonObject
                val place = obj["place_name"]?.jsonPrimitive?.contentOrNull ?: return@mapNotNull null
                val center = obj["center"]?.jsonArray ?: return@mapNotNull null
                val lng = center.getOrNull(0)?.jsonPrimitive?.content?.toDoubleOrNull() ?: return@mapNotNull null
                val lat = center.getOrNull(1)?.jsonPrimitive?.content?.toDoubleOrNull() ?: return@mapNotNull null
                AddressSuggestion(place, lat, lng)
            }
        }.getOrElse { emptyList() }
        if (mapbox.isNotEmpty()) return@withContext mapbox.distinctBy { it.label }
        // 2) Android Geocoder fallback
        runCatching {
            @Suppress("DEPRECATION")
            Geocoder(getApplication(), Locale.getDefault())
                .getFromLocationName(q, 5)
                ?.mapNotNull { a ->
                    val line = a.getAddressLine(0) ?: return@mapNotNull null
                    AddressSuggestion(line, a.latitude, a.longitude)
                }
                ?.distinctBy { it.label }
                .orEmpty()
        }.getOrElse { emptyList() }
    }

    private fun sessionPrefs() =
        getApplication<Application>().getSharedPreferences("fresh_customer", Context.MODE_PRIVATE)

    private fun rememberUserId(uid: String) {
        sessionPrefs().edit().putString("last_user_id", uid).apply()
    }

    private fun lastKnownUserId(): String? =
        sessionPrefs().getString("last_user_id", null)?.takeIf { it.isNotBlank() }

    private fun clearSessionPrefs() {
        sessionPrefs().edit().remove("last_user_id").remove("session_backup").apply()
    }

    // ── Keep the customer signed in ──────────────────────────────────────────────
    // Only one session refresh at a time, and never two within 15 s: parallel refreshes with the same
    // refresh token collided (11:36 on 25/12: one 200, one 500) and the app lost its login.
    // A copy of the last good session is kept so a failed refresh (timeout, no signal, server error)
    // can restore it instead of signing the user out. Only «Αποσύνδεση» clears it.
    private val refreshMutex = kotlinx.coroutines.sync.Mutex()
    @Volatile private var lastRefreshAt = 0L
    @Volatile private var restoreAttempts = 0

    private fun saveSessionBackup(session: io.github.jan.supabase.auth.user.UserSession) {
        runCatching {
            val json = Json.encodeToString(io.github.jan.supabase.auth.user.UserSession.serializer(), session)
            sessionPrefs().edit().putString("session_backup", json).apply()
            restoreAttempts = 0
        }
    }

    private suspend fun safeRefresh() {
        val auth = SupabaseModule.client.auth
        if (auth.currentSessionOrNull() == null) {
            val json = sessionPrefs().getString("session_backup", null) ?: return
            if (restoreAttempts >= 4) return
            restoreAttempts++
            val backup = runCatching {
                Json { ignoreUnknownKeys = true }.decodeFromString(io.github.jan.supabase.auth.user.UserSession.serializer(), json)
            }.getOrNull() ?: return
            refreshMutex.withLock {
                if (auth.currentSessionOrNull() == null) {
                    // importSession refreshes it by itself when it has expired.
                    auth.importSession(backup, autoRefresh = true)
                    lastRefreshAt = System.currentTimeMillis()
                }
            }
            return
        }
        refreshMutex.withLock {
            if (System.currentTimeMillis() - lastRefreshAt < 15_000) return
            lastRefreshAt = System.currentTimeMillis()
            auth.refreshCurrentSession()
        }
    }

        fun deleteAccount() {
        viewModelScope.launch {
            _state.value = _state.value.copy(busy = true, error = null)
            val failure = runCatching { repo.deleteAccount() }.exceptionOrNull()
            if (failure == null) {
                signOut(info = tr("Ο λογαριασμός σου διαγράφηκε."))
                return@launch
            }
            val raw = (failure.message ?: "") + " " + failure.toString()
            val msg = when {
                raw.contains("active_order") -> "Έχεις παραγγελία σε εξέλιξη. Δοκίμασε ξανά όταν ολοκληρωθεί."
                raw.contains("staff_account") || raw.contains("store_owner") ->
                    "Αυτός ο λογαριασμός ανήκει σε κατάστημα ή συνεργάτη — επικοινώνησε με την υποστήριξη."
                else -> "Δεν ήταν δυνατή η διαγραφή. Δοκίμασε ξανά ή γράψε στο support@fresh2go.gr."
            }
            _state.value = _state.value.copy(busy = false, error = msg)
        }
    }

        fun signOut() = signOut(info = tr("Αποσυνδέθηκες."))

        private fun signOut(info: String) {
        viewModelScope.launch {
            clearSessionPrefs()
            // Unregister this phone first (needs the session), so a signed-out phone gets no notifications.
            runCatching {
                val token = PushTokenHolder.pendingToken
                    ?: FirebaseMessaging.getInstance().token.await()
                if (!token.isNullOrBlank()) repo.deletePushToken(token)
            }
            runCatching { repo.signOut() }
            // Clear UI immediately even if sessionStatus is slow/missed.
            pollJob?.cancel()
            ordersRealtimeJob?.cancel()
            driverRealtimeJob?.cancel()
            driverChannelFor = null
            liveChatJob?.cancel()
            liveChatJob = null
            liveChatSessionJob?.cancel()
            liveChatSessionJob = null
            ticketJob?.cancel()
            ticketJob = null
            runCatching { repo.unsubscribeAll() }
            val gameActive = _state.value.gameActive
            val cards = _state.value.cards
            _state.value = CustomerUiState(bootstrapping = false, signedIn = false).copy(
                gameActive = gameActive,
                cards = cards,
                gameShow = rollDailyGameShow(),
                info = info,
            )
        }
    }

    fun selectTab(tab: CustomerTab) {
        refreshNetworkStatus()
        val cur = _state.value
        val terminal = setOf("delivered", "cancelled", "canceled", "completed", "rejected", "failed")
        val trackOrder = when {
            tab != CustomerTab.Track -> null
            cur.trackingOrder != null -> cur.trackingOrder
            else -> cur.orders.firstOrNull { ou ->
                val st = ou.order.status?.lowercase().orEmpty()
                st.isNotBlank() && st !in terminal
            }
        }
        // Home = discovery feed; Browse = search — clear shared query when returning Home
        val nextQuery = if (tab == CustomerTab.Home) "" else cur.searchQuery
        _state.value = cur.copy(
            tab = tab,
            showCart = false,
            selectedStore = null,
            menu = emptyList(),
            menuModifiers = emptyMap(),
            menuOptionsFailed = false,
            modifierPickerItem = null,
            reorderPicks = emptyList(),
            error = null,
            searchQuery = nextQuery,
            trackingOrder = trackOrder,
        )
        when (tab) {
            CustomerTab.Orders, CustomerTab.Track -> refreshOrders()
            CustomerTab.Home -> refreshStores()
            CustomerTab.Browse -> { refreshStores(); loadSearchItems() }
            CustomerTab.Profile -> refreshSavedCards()
        }
        if (tab == CustomerTab.Track && trackOrder != null) {
            refreshDriverLocation()
            ensureDeliveryCoordsOnTrack(trackOrder)
        }
    }

    fun openStore(store: StoreRow) {
        viewModelScope.launch {
            val recent = (listOf(store.id) + _state.value.recentStoreIds).distinct().take(5)
            val fresh = runCatching { repo.fetchStoreById(store.id) }.getOrNull() ?: store
            if (fresh.id == store.id) {
                allStoresCache = allStoresCache.map { if (it.id == fresh.id) fresh else it }
                val list = _state.value.stores.map { if (it.id == fresh.id) fresh else it }
                _state.value = _state.value.copy(stores = list)
            }
            _state.value = _state.value.copy(selectedStore = fresh, busy = true, error = null, recentStoreIds = recent)
            runCatching {
                val menu = loadMenu(fresh.id)
                _state.value = _state.value.copy(
                    menu = menu.items,
                    menuModifiers = menu.options,
                    menuOptionsFailed = menu.optionsFailed,
                    busy = false,
                )
                startMenuLive(fresh.id)
                runCatching {
                    repo.logClientEvent(
                        "open_store",
                        mapOf("store_id" to store.id, "name" to (store.name ?: "").take(40)),
                    )
                }
            }.onFailure { e ->
                _state.value = _state.value.copy(busy = false, error = e.message)
            }
        }
    }

    private var menuLiveJob: Job? = null
    private var menuReloadJob: Job? = null

    /** Keep the open store's menu in sync with what the store/admin changes. */
    private fun startMenuLive(storeId: String) {
        menuLiveJob?.cancel()
        menuLiveJob = viewModelScope.launch {
            runCatching {
                repo.subscribeMenu(storeId).collect { scheduleMenuReload(storeId) }
            }
        }
    }

    private fun stopMenuLive() {
        menuLiveJob?.cancel()
        menuLiveJob = null
        menuReloadJob?.cancel()
        viewModelScope.launch { runCatching { repo.unsubscribeMenu() } }
    }

    /** Several rows often change at once (bulk edits) — reload once, shortly after. */
    private fun scheduleMenuReload(storeId: String) {
        menuReloadJob?.cancel()
        menuReloadJob = viewModelScope.launch {
            delay(600)
            reloadMenuSilently(storeId)
        }
    }

    private class LoadedMenu(
        val items: List<MenuItemRow>,
        val options: Map<String, List<com.freshdelivery.nativecustomer.data.MenuModifierRow>>,
        val optionsFailed: Boolean,
    )

    /** A menu always comes with its options (or with a note that they are missing). */
    private suspend fun loadMenu(storeId: String): LoadedMenu {
        val items = repo.fetchMenu(storeId)
        val options = runCatching { repo.fetchModifiers(items.map { it.id }) }
        options.exceptionOrNull()?.let { if (it is kotlinx.coroutines.CancellationException) throw it }
        return LoadedMenu(items, options.getOrDefault(emptyList()).groupBy { it.menu_item_id }, options.isFailure)
    }

    private suspend fun reloadMenuSilently(storeId: String) {
        runCatching {
            val menu = loadMenu(storeId)
            val s = _state.value
            if (s.selectedStore?.id == storeId) {
                _state.value = if (menu.optionsFailed) {
                    s.copy(menu = menu.items, menuOptionsFailed = true)
                } else {
                    s.copy(menu = menu.items, menuModifiers = menu.options, menuOptionsFailed = false)
                }
            }
        }
    }

    /** App back in the foreground: stores (open/closed, photos) and the open menu may have changed. */
    fun onAppResumed() {
        refreshStores(force = true)
        // New or ended offer cards show up without restarting the app.
        if (_state.value.signedIn) viewModelScope.launch {
            repo.fetchAppConfigOrNull()?.let { cfg -> _state.value = _state.value.copy(appConfig = cfg) }
        }
        val open = _state.value.selectedStore ?: return
        viewModelScope.launch {
            runCatching { repo.fetchStoreById(open.id) }.getOrNull()?.let { fresh ->
                if (_state.value.selectedStore?.id == fresh.id) {
                    _state.value = _state.value.copy(selectedStore = fresh)
                }
            }
            reloadMenuSilently(open.id)
            startMenuLive(open.id)
        }
    }

    fun closeStore() {
        _state.value = _state.value.copy(
            selectedStore = null, menu = emptyList(), menuModifiers = emptyMap(), menuOptionsFailed = false,
            modifierPickerItem = null, reorderPicks = emptyList(),
        )
        stopMenuLive()
    }

    fun addToCart(item: MenuItemRow) {
        // week1 closed guard
        run {
            val st = _state.value
            val store = st.selectedStore
                ?: st.stores.firstOrNull { it.id == (st.cartStoreId ?: item.store_id) }
            if (store != null) {
                if (store.is_active == false) {
                    _state.value = st.copy(error = tr("Το κατάστημα δεν δέχεται παραγγελίες"))
                    scheduleBannerClear()
                    return
                }
                if (store.status_override == "closed" || !isStoreOpenNow(store)) {
                    _state.value = st.copy(error = tr("Το κατάστημα είναι κλειστό — δεν μπορείς να προσθέσεις στο καλάθι"))
                    scheduleBannerClear()
                    return
                }
            }
        }
        if (_state.value.menuModifiers[item.id].orEmpty().isNotEmpty()) {
            _state.value = _state.value.copy(modifierPickerItem = item, reorderPicks = emptyList())
            return
        }
        if (_state.value.menuOptionsFailed) {
            // The options never arrived (bad connection). Ask again for this dish: adding it as it is
            // would send the store a pizza without its size.
            viewModelScope.launch {
                runCatching { repo.fetchModifiers(listOf(item.id)) }
                    .onSuccess { options ->
                        if (options.isEmpty()) {
                            addToCartWithModifiers(item, emptyList())
                        } else {
                            _state.value = _state.value.copy(
                                menuModifiers = _state.value.menuModifiers + (item.id to options),
                                modifierPickerItem = item,
                                reorderPicks = emptyList(),
                            )
                        }
                    }
                    .onFailure {
                        _state.value = _state.value.copy(error = tr("Δεν φόρτωσαν οι επιλογές. Έλεγξε τη σύνδεση και δοκίμασε ξανά."))
                        scheduleBannerClear()
                    }
            }
            return
        }
        addToCartWithModifiers(item, emptyList())
    }

    fun dismissModifierPicker() = nextReorderPick()

    fun confirmModifiers(item: MenuItemRow, selected: List<com.freshdelivery.nativecustomer.data.MenuModifierRow>) {
        addToCartWithModifiers(item, selected, _state.value.reorderPicks.firstOrNull()?.quantity ?: 1)
        nextReorderPick()
    }

    /** Closes the options window, or shows the next dish of an old order that needs a choice; the basket opens after the last one. */
    private fun nextReorderPick() {
        val s = _state.value
        val left = s.reorderPicks.drop(1)
        _state.value = s.copy(
            modifierPickerItem = left.firstOrNull()?.item,
            reorderPicks = left,
            showCart = s.showCart || (s.reorderPicks.isNotEmpty() && left.isEmpty() && s.cart.isNotEmpty()),
        )
    }

    private fun addToCartWithModifiers(
        item: MenuItemRow,
        selected: List<com.freshdelivery.nativecustomer.data.MenuModifierRow>,
        quantity: Int = 1,
    ) {
        val s = _state.value
        val storeId = s.selectedStore?.id ?: return
        // Switching store starts a fresh cart (efood-style) instead of hard-blocking
        val switched = s.cart.isNotEmpty() && s.cartStoreId != null && s.cartStoreId != storeId
        val next = (if (switched) emptyList() else s.cart).toMutableList()
        val line = cartLineOf(item, selected, quantity)
        val existing = next.indexOfFirst { it.key == line.key }
        if (existing >= 0) {
            next[existing] = next[existing].copy(quantity = next[existing].quantity + quantity)
        } else {
            next.add(line)
        }
        _state.value = s.copy(
            cart = next,
            cartStoreId = storeId,
            cartStoreName = s.selectedStore?.name,
            error = null,
            info = if (switched) {
                trf("Νέο καλάθι · %s (το προηγούμενο καθαρίστηκε)", s.selectedStore?.name?.trim() ?: tr("κατάστημα"))
            } else {
                null
            },
        )
        tickHaptic()
        scheduleBannerClear()
    }

    /** [lineKey] is [CartLine.key]: the same pizza in two sizes is two lines, and only the tapped one changes. */
    fun updateQty(lineKey: String, qty: Int) {
        val next = if (qty <= 0) {
            _state.value.cart.filter { it.key != lineKey }
        } else {
            _state.value.cart.map { if (it.key == lineKey) it.copy(quantity = qty) else it }
        }
        _state.value = _state.value.copy(
            cart = next,
            cartStoreId = if (next.isEmpty()) null else _state.value.cartStoreId,
            cartStoreName = if (next.isEmpty()) null else _state.value.cartStoreName,
            showCart = if (next.isEmpty()) false else _state.value.showCart,
        )
    }

    private var searchItemsAtMs = 0L

    /** Dishes for menu-wide search; refreshed at most every 5 minutes. */
    fun loadSearchItems() {
        val now = System.currentTimeMillis()
        if (_state.value.searchItems.isNotEmpty() && now - searchItemsAtMs < 5 * 60 * 1000L) return
        searchItemsAtMs = now
        viewModelScope.launch {
            val items = repo.fetchSearchItems()
            if (items.isNotEmpty()) _state.value = _state.value.copy(searchItems = items)
        }
    }

    /** Loads the tracked order's items once per order. */
    fun loadTrackingItems(orderId: String) {
        if (_state.value.trackingItemsFor == orderId) return
        viewModelScope.launch {
            val items = runCatching { repo.fetchOrderItems(orderId) }.getOrDefault(emptyList())
            _state.value = _state.value.copy(trackingItems = items, trackingItemsFor = orderId)
        }
    }

    private var reorderJob: kotlinx.coroutines.Job? = null

    /** Old order → basket, against today's menu and prices, with the sizes and extras it had. */
    fun reorderOrder(orderId: String, storeId: String) {
        if (reorderJob?.isActive == true) return
        reorderJob = viewModelScope.launch {
            runCatching {
                val store = runCatching { repo.fetchStoreById(storeId) }.getOrNull()
                    ?: _state.value.stores.firstOrNull { it.id == storeId }
                    ?: allStoresCache.firstOrNull { it.id == storeId }
                if (store == null || store.is_active == false) {
                    _state.value = _state.value.copy(error = tr("Το κατάστημα δεν δέχεται παραγγελίες"))
                    scheduleBannerClear()
                    return@runCatching
                }
                if (!isStoreOpenNow(store)) {
                    _state.value = _state.value.copy(error = "${store.name?.trim().orEmpty()}: ${storeClosedLabel(store)}")
                    scheduleBannerClear()
                    return@runCatching
                }
                val items = repo.loadOrderItems(orderId)
                val options = repo.loadOrderItemOptions(items.mapNotNull { it.id }).groupBy { it.order_item_id }
                val menu = repo.fetchMenu(storeId)
                val modifiers = repo.fetchModifiers(menu.map { it.id }).groupBy { it.menu_item_id }
                val past = items.map { oi ->
                    PastItem(
                        menuItemId = oi.menu_item_id,
                        name = oi.name.orEmpty(),
                        quantity = oi.quantity,
                        options = options[oi.id].orEmpty().map { PastOption(it.group_name.orEmpty(), it.option_name.orEmpty()) },
                    )
                }
                val order = rebuildOrder(past, menu, modifiers)
                val lines = order.lines.map { cartLineOf(it.item, it.options, it.quantity) }
                val note = listOfNotNull(
                    order.missing.takeIf { it.isNotEmpty() }?.let { trf("Δεν υπάρχει πια στο μενού: %s", it.joinToString(", ")) },
                    order.changed.takeIf { it.isNotEmpty() }?.let { trf("Άλλαξαν οι επιλογές, έλεγξέ τες: %s", it.joinToString(", ")) },
                    order.picks.takeIf { it.isNotEmpty() }?.let { p -> trf("Διάλεξε ξανά για: %s", p.joinToString(", ") { it.item.name }) },
                ).joinToString("\n").ifBlank { null }
                val empty = lines.isEmpty() && order.picks.isEmpty()
                _state.value = _state.value.copy(
                    selectedStore = store,
                    menu = menu,
                    menuModifiers = modifiers,
                    menuOptionsFailed = false,
                    // Nothing left of the old order: show the menu and leave the current basket alone.
                    cart = if (empty) _state.value.cart else lines,
                    cartStoreId = if (empty) _state.value.cartStoreId else storeId,
                    cartStoreName = if (empty) _state.value.cartStoreName else store.name,
                    tab = com.freshdelivery.nativecustomer.data.CustomerTab.Home,
                    showCart = lines.isNotEmpty() && order.picks.isEmpty(),
                    reorderPicks = order.picks,
                    modifierPickerItem = order.picks.firstOrNull()?.item,
                    error = null,
                    info = if (empty) trf("Κανένα είδος διαθέσιμο από την παλιά παραγγελία (%s μη διαθέσιμα)", items.size) else note,
                )
                startMenuLive(storeId)
                scheduleBannerClear(9000)
            }.onFailure {
                _state.value = _state.value.copy(error = tr("Δεν φόρτωσε η παραγγελία. Έλεγξε τη σύνδεση και δοκίμασε ξανά."))
                scheduleBannerClear()
            }
        }
    }

    fun toggleOrderDetail(orderId: String?) {
        _state.value = _state.value.copy(
            orderDetailId = if (_state.value.orderDetailId == orderId) null else orderId,
        )
    }

    fun rememberRecentStore(storeId: String) {
        val recent = (listOf(storeId) + _state.value.recentStoreIds).distinct().take(5)
        _state.value = _state.value.copy(recentStoreIds = recent)
    }

    fun openStoreHighlightingItem(storeId: String, menuItemId: String?) {
        viewModelScope.launch {
            runCatching {
                val store = _state.value.stores.firstOrNull { it.id == storeId }
                    ?: allStoresCache.firstOrNull { it.id == storeId }
                    ?: return@runCatching
                val menu = loadMenu(storeId)
                val recent = (listOf(storeId) + _state.value.recentStoreIds).distinct().take(5)
                _state.value = _state.value.copy(
                    selectedStore = store,
                    menu = menu.items,
                    menuModifiers = menu.options,
                    menuOptionsFailed = menu.optionsFailed,
                    highlightMenuItemId = menuItemId,
                    showCart = false,
                    tab = com.freshdelivery.nativecustomer.data.CustomerTab.Home,
                    recentStoreIds = recent,
                )
                startMenuLive(storeId)
            }
        }
    }

    fun clearMenuHighlight() {
        _state.value = _state.value.copy(highlightMenuItemId = null)
    }

    fun setCartLineNote(lineKey: String, note: String) {
        val cart = _state.value.cart.map {
            if (it.key == lineKey) it.copy(note = note.take(80)) else it
        }
        _state.value = _state.value.copy(cart = cart)
    }

    fun clearCart() {
        _state.value = _state.value.copy(
            cart = emptyList(),
            cartStoreId = null,
            cartStoreName = null,
            showCart = false,
            info = tr("Το καλάθι άδειασε"),
        )
        scheduleBannerClear()
    }

    fun toggleCart(open: Boolean = true) {
        _state.value = _state.value.copy(showCart = open)
    }

    fun setDelivery(address: String, lat: Double?, lng: Double?) {
        _state.value = _state.value.copy(
            deliveryAddress = address,
            deliveryLat = lat,
            deliveryLng = lng,
        )
    }

    /** Choose which label the next saved address gets (Σπίτι / Δουλειά / Άλλο). */
    fun setSaveLabel(label: String) {
        _state.value = _state.value.copy(saveLabel = label)
    }

    fun saveAddress() {
        val s = _state.value
        persistLastAddress()
        val addr = s.deliveryAddress.trim()
        if (addr.length < 5) return
        val lat = s.deliveryLat
        val lng = s.deliveryLng
        viewModelScope.launch {
            runCatching {
                repo.saveMyDeliveryAddress(addr, lat, lng, s.saveLabel)
                if (lat != null && lng != null) repo.rememberAddressGeocode(addr, addr, lat, lng)
                refreshSavedAddresses()
            }
        }
    }

    fun clearAddressSuggestions() {
        _state.value = _state.value.copy(addressSuggestions = emptyList())
    }

    /** Apply a personally saved address (resolves coords on the fly if missing). */
    fun selectSavedAddress(sa: SavedAddressRow) {
        val addr = sa.address.trim()
        if (sa.latitude != null && sa.longitude != null) {
            applyAddress(addr, sa.latitude, sa.longitude)
            saveAddress()
        } else {
            _state.value = _state.value.copy(locating = true, error = null)
            viewModelScope.launch {
                val hit = runCatching { forwardGeocodeMany(addr) }.getOrNull()?.firstOrNull()
                if (hit != null) {
                    applyAddress(hit.label, hit.lat, hit.lng)
                    saveAddress()
                } else {
                    _state.value = _state.value.copy(locating = false, error = tr("Δεν βρέθηκε η διεύθυνση"))
                }
            }
        }
    }

    fun deleteSavedAddress(id: String) {
        viewModelScope.launch {
            runCatching {
                repo.deleteSavedAddress(id)
                refreshSavedAddresses()
            }
        }
    }

    fun setDefaultSavedAddress(id: String) {
        val uid = _state.value.userId ?: return
        viewModelScope.launch {
            runCatching {
                repo.setDefaultSavedAddress(uid, id)
                refreshSavedAddresses()
            }
        }
    }

    fun refreshSavedAddresses() {
        val uid = _state.value.userId ?: return
        viewModelScope.launch {
            runCatching {
                _state.value = _state.value.copy(savedAddresses = repo.fetchSavedAddresses())
            }
        }
    }

    private fun applyAddress(label: String, lat: Double?, lng: Double?) {
        _state.value = _state.value.copy(
            deliveryAddress = label,
            deliveryLat = lat,
            deliveryLng = lng,
            addressSuggestions = emptyList(),
            cachedSuggestions = emptyList(),
        )
        recomputeDeliveryFee()
        persistLastAddress()
    }

    private fun seedGeocodeCache(label: String, lat: Double, lng: Double) {
        viewModelScope.launch {
            runCatching { repo.rememberAddressGeocode(label, label, lat, lng) }
        }
    }

    fun setNotes(notes: String) {
        _state.value = _state.value.copy(notes = notes)
    }

    fun setDoorbell(value: String) {
        _state.value = _state.value.copy(doorbell = value)
    }

    fun setTip(tip: Double) {
        _state.value = _state.value.copy(tipAmount = tip.coerceIn(0.0, 100.0))
    }

    fun setPaymentMethod(method: String) {
        // Viva is not wired in the native app (and is off in admin) — never select it here.
        val m = if (method == "card") "card" else "cash"
        _state.value = _state.value.copy(paymentMethod = m)
        runCatching {
            getApplication<Application>().getSharedPreferences("fresh_customer", Context.MODE_PRIVATE)
                .edit().putString(PREF_LAST_PAYMENT, m).apply()
        }
    }

    private fun restoredPaymentMethod(saved: String?): String =
        if (saved == "cash") "cash" else "card"


    fun setPromoCodeInput(code: String) {
        _state.value = _state.value.copy(promoCodeInput = code, promoCodeMessage = null)
    }

    fun clearPromoCode() {
        _state.value = _state.value.copy(
            promoCodeInput = "",
            promoCodeApplied = null,
            promoCodeMessage = null,
            promoPercentOff = 0.0,
                promoFixedOff = 0.0,
            promoFreeDelivery = false,
        )
    }

    /** The customer decided about the switches for this basket: don't turn one on for them. */
    private var rewardTouched = false

    private fun setReward(kind: String?) {
        val s = _state.value
        val code = when (kind) {
            "friend" -> s.invite?.unused_code
            "coupon" -> s.loyalty?.coupon_code
            else -> null
        }
        when {
            kind == "points" -> _state.value = s.copy(
                promoCodeInput = "", promoCodeMessage = null, promoCodeApplied = POINTS_CODE,
                promoFixedOff = s.loyalty?.balance_euro ?: 0.0, promoMinOrder = s.loyalty?.redeem_min_order ?: 10.0,
                promoPercentOff = 0.0, promoFreeDelivery = false, appliedDeal = null,
            )
            code != null -> { _state.value = s.copy(promoCodeInput = code); applyPromoCode() }
            else -> clearPromoCode()
        }
    }

    /** A friend's €3 goes in by itself; a reward that no longer fits the basket comes off. */
    private fun syncBasketReward() {
        val s = _state.value
        if (s.cart.isEmpty()) { rewardTouched = false; return }
        val friend = s.invite?.unused_code
        val rewards = setOfNotNull(POINTS_CODE, friend, s.loyalty?.coupon_code)
        val offer = cartHasOffer(s)
        if (s.promoCodeApplied in rewards) {
            if (offer || s.cartSubtotal < s.promoMinOrder) clearPromoCode()
        } else if (!rewardTouched && !offer && friend != null && s.promoCodeApplied == null && s.promoCodeInput.isBlank() &&
            s.appliedDeal == null && s.cartSubtotal >= (s.invite?.min_order ?: 10.0)
        ) setReward("friend")
    }

    /** Put a code into the cart's coupon field and apply it: now, or as soon as the cart has something. */
    fun usePointsCoupon(code: String) {
        _state.value = _state.value.copy(promoCodeInput = code)
        if (_state.value.cart.isNotEmpty()) {
            applyPromoCode()
            _state.value = _state.value.copy(info = trf("Ο κωδικός %s μπήκε στο καλάθι.", code))
        } else {
            pendingCode = code
            _state.value = _state.value.copy(info = trf("Ο κωδικός %s θα μπει μόνος του μόλις βάλεις κάτι στο καλάθι.", code))
        }
    }

    private fun inviteEuro(): String = euroShort(_state.value.invite?.reward_euro ?: 3.0)

    private fun inviteError(e: Throwable): String =
        e.message?.substringBefore("\n")?.trim()?.trimEnd('.')?.take(160)?.ifBlank { null }?.let { tr(it) } ?: tr("Ο κωδικός δεν έγινε δεκτός")

    /** A friend's invite code becomes this customer's own gift; the basket then switches it on by itself. */
    private suspend fun useInvite(code: String): Result<String> =
        runCatching { repo.applyInviteCode(code) }.onSuccess { mine ->
            val inv = runCatching { repo.fetchInvite() }.getOrNull() ?: _state.value.invite?.copy(can_apply = false, unused_code = mine)
            rewardTouched = false
            _state.value = _state.value.copy(invite = inv, promoCodeInput = "")
            syncBasketReward()
        }

    private fun applyFriendCode(code: String) {
        if (_state.value.userId == null) {
            _state.value = _state.value.copy(promoCodeMessage = tr("Συνδέσου πρώτα για να βάλεις κωδικό φίλου"))
            return
        }
        if (_state.value.applyingInvite) return
        _state.value = _state.value.copy(applyingInvite = true)
        viewModelScope.launch {
            val res = useInvite(code)
            val s = _state.value
            _state.value = s.copy(
                applyingInvite = false,
                promoCodeMessage = res.fold(
                    onSuccess = {
                        when {
                            cartHasOffer(s) -> trf("Έχεις %s από τον φίλο σου. Δεν συνδυάζεται με προσφορές.", inviteEuro())
                            s.cartSubtotal < (s.invite?.min_order ?: 10.0) ->
                                trf("Έχεις %s από τον φίλο σου. Μπαίνει μόνο του από %s φαγητό.", inviteEuro(), euroShort(s.invite?.min_order ?: 10.0))
                            else -> s.promoCodeMessage
                        }
                    },
                    onFailure = { inviteError(it) },
                ),
            )
        }
    }

    fun applyPromoCode() {
        val raw = _state.value.promoCodeInput.trim()
        if (INVITE_CODE.matches(raw)) { applyFriendCode(raw); return }
        if (raw.isEmpty()) {
            _state.value = _state.value.copy(promoCodeMessage = tr("Γράψε κωδικό κουπονιού"))
            return
        }
        viewModelScope.launch {
            runCatching { repo.lookupPromoCode(raw) }
                .onSuccess { promo ->
                    if (promo == null) {
                        _state.value = _state.value.copy(
                            promoCodeApplied = null,
                            promoPercentOff = 0.0,
                promoFixedOff = 0.0,
                            promoFreeDelivery = false,
                            promoCodeMessage = tr("Μη έγκυρος ή ανενεργός κωδικός"),
                        )
                    } else {
                        // One coupon per order: replace any previous code + clear game deal
                        val prev = _state.value.promoCodeApplied
                        val replaced = !prev.isNullOrBlank() && !prev.equals(promo.code, ignoreCase = true)
                        val msg = buildString {
                            append(promo.label)
                            append(" · Ένα κουπόνι ανά παραγγελία")
                            if (replaced) append(" (αντικατέστησε το $prev)")
                        }
                        _state.value = _state.value.copy(
                            promoCodeApplied = promo.code,
                            promoPercentOff = promo.percentOff,
                            promoFixedOff = promo.fixedOff,
                            promoMinOrder = promo.minOrder,
                            promoFreeDelivery = promo.freeDelivery,
                            promoCodeMessage = msg,
                            appliedDeal = null,
                        )
                    }
                }
                .onFailure { e ->
                    _state.value = _state.value.copy(
                        promoCodeMessage = e.message ?: "Αποτυχία ελέγχου κωδικού",
                    )
                }
        }
    }

    private fun tickHaptic() {
        runCatching {
            val app = getApplication<Application>()
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val vm = app.getSystemService(VibratorManager::class.java)
                vm?.defaultVibrator?.vibrate(
                    VibrationEffect.createOneShot(25, VibrationEffect.DEFAULT_AMPLITUDE),
                )
            } else {
                @Suppress("DEPRECATION")
                val v = app.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    v?.vibrate(VibrationEffect.createOneShot(25, VibrationEffect.DEFAULT_AMPLITUDE))
                } else {
                    @Suppress("DEPRECATION")
                    v?.vibrate(25)
                }
            }
        }
    }

    fun refreshNetworkStatus() {
        val cm = getApplication<Application>().getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
        val online = cm?.activeNetwork?.let { net ->
            val caps = cm.getNetworkCapabilities(net)
            caps != null && (
                caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) ||
                    caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) ||
                    caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)
                )
        } ?: false
        if (_state.value.isOffline == online) {
            // isOffline true means offline; online true means not offline
        }
        _state.value = _state.value.copy(isOffline = !online)
    }

    /** Live listener — banner updates as soon as Wi‑Fi/data drops or returns. */
    private fun startNetworkMonitor() {
        if (networkCallback != null) return
        val cm = getApplication<Application>().getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            ?: return
        val cb = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                val wasOffline = _state.value.isOffline
                _state.value = _state.value.copy(isOffline = false)
                if (wasOffline) onBackOnline()
            }
            override fun onLost(network: Network) {
                // Re-evaluate: may still have another network
                refreshNetworkStatus()
            }
            override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) {
                val online = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                val wasOffline = _state.value.isOffline
                _state.value = _state.value.copy(isOffline = !online)
                if (wasOffline && online) onBackOnline()
            }
        }
        networkCallback = cb
        runCatching {
            val req = NetworkRequest.Builder()
                .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                .build()
            cm.registerNetworkCallback(req, cb)
        }.onFailure {
            networkCallback = null
        }
        refreshNetworkStatus()
    }

    private fun stopNetworkMonitor() {
        val cb = networkCallback ?: return
        networkCallback = null
        val cm = getApplication<Application>().getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
        runCatching { cm?.unregisterNetworkCallback(cb) }
    }

    /** After reconnect: refresh catalogue + active orders so UI is not stale. */
    private fun onBackOnline() {
        viewModelScope.launch {
            if (_state.value.signedIn) {
                runCatching { refreshStores(force = true) }
                runCatching { refreshOrders() }
                _state.value = _state.value.copy(info = tr("Σύνδεση επανήλθε — ενημερώθηκαν τα δεδομένα"))
                scheduleBannerClear()
            } else {
                runCatching { refreshStores(force = true) }
            }
        }
    }

    /** Auto-dismiss error/info so sticky banners do not linger. */
    fun scheduleBannerClear(ms: Long = 4500) {
        viewModelScope.launch {
            delay(ms)
            val s = _state.value
            if (s.error != null || s.info != null) {
                _state.value = s.copy(error = null, info = null)
            }
        }
    }

    fun placeOrder() {
        val s = _state.value
        val storeId = s.cartStoreId ?: return
        if (s.cart.isEmpty()) return
        if (s.activeOrders.isNotEmpty()) {
            _state.value = s.copy(error = tr("Έχεις ήδη μία ενεργή παραγγελία. Ολοκλήρωσέ την πριν παραγγείλεις ξανά."))
            scheduleBannerClear()
            return
        }
        if (s.isOffline) {
            _state.value = s.copy(error = tr("Χωρίς σύνδεση — δεν μπορεί να σταλεί η παραγγελία"))
            scheduleBannerClear()
            return
        }
        val storeForMode = s.stores.find { it.id == storeId } ?: s.selectedStore
        val pickup = s.fulfilment == "pickup" && storeForMode?.pickup_enabled != false
        if (!pickup && s.deliveryAddress.isBlank()) {
            _state.value = s.copy(error = tr("Βάλε διεύθυνση παράδοσης"))
            return
        }
        if (!pickup && (s.deliveryLat == null || s.deliveryLng == null)) {
            _state.value = s.copy(error = tr("Πάτα «Εύρεση στον χάρτη» ή «Η τοποθεσία μου» για ακριβείς συντεταγμένες"))
            return
        }
        val schedAt = s.scheduledFor?.let { runCatching { java.time.OffsetDateTime.parse(it) }.getOrNull() }
        if (s.scheduledFor != null && (schedAt == null || schedAt.isBefore(java.time.OffsetDateTime.now().plusMinutes(20)))) {
            _state.value = s.copy(error = tr("Η ώρα που διάλεξες πέρασε — διάλεξε νέα ώρα"), scheduledFor = null)
            return
        }
        val store = s.stores.find { it.id == storeId } ?: s.selectedStore
        if (store == null) {
            _state.value = s.copy(error = tr("Δεν βρέθηκε το κατάστημα"))
            return
        }
        if (store.is_active == false) {
            _state.value = s.copy(error = tr("Το κατάστημα δεν δέχεται παραγγελίες αυτή τη στιγμή"))
            return
        }
        if (store.status_override == "closed") {
            _state.value = s.copy(error = tr("Το κατάστημα είναι προσωρινά κλειστό — δοκίμασε αργότερα"))
            return
        }
        if (!isStoreOpenNow(store)) {
            _state.value = s.copy(error = tr("Το κατάστημα φαίνεται κλειστό τώρα — δοκίμασε όταν ανοίξει"))
            return
        }
        // No hard km limit — Ioannina soft launch delivers city-wide.
        val minOrder = store.min_order_amount ?: 0.0
        val payable = s.grandTotal
        if (minOrder > 0 && payable < minOrder) {
            val need = minOrder - payable
            _state.value = s.copy(error = tr("Ελάχιστη παραγγελία €%.2f — πρόσθεσε ακόμα €%.2f").format(minOrder, need))
            return
        }
        viewModelScope.launch {
            _state.value = _state.value.copy(busy = true, error = null)
            runCatching {
                var distanceKm: Double? = null
                val dLat = s.deliveryLat
                val dLng = s.deliveryLng
                if (store?.latitude != null && store.longitude != null && dLat != null && dLng != null) {
                    distanceKm = haversineKm(store.latitude, store.longitude, dLat, dLng)
                }
                val payMethod = when (s.paymentMethod) {
                    "card" -> "card"
                    "viva" -> "viva"
                    else -> "cash"
                }
                repo.placeOrder(
                    storeId = storeId,
                    items = s.cart,
                    deliveryAddress = if (pickup) "Παραλαβή · ${store.name ?: s.cartStoreName ?: "κατάστημα"}" else s.deliveryAddress.trim(),
                    deliveryLat = if (pickup) null else s.deliveryLat,
                    deliveryLng = if (pickup) null else s.deliveryLng,
                    paymentMethod = payMethod,
                    tipAmount = s.tipAmount,
                    deliveryFee = s.effectiveDeliveryFee,
                    notes = listOfNotNull(s.doorbell.trim().takeIf { it.isNotEmpty() }?.let { "ΚΟΥΔΟΥΝΙ: $it" }, s.notes.trim().takeIf { it.isNotEmpty() }).joinToString("\n").ifBlank { null },
                    distanceKm = if (pickup) null else distanceKm,
                    promoCode = s.promoCodeApplied ?: s.appliedDeal?.code,
                    fulfilment = if (pickup) "pickup" else "delivery",
                    scheduledFor = s.scheduledFor,
                )
            }.onSuccess { placedId ->
                if (!pickup) {
                    persistLastAddress()
                    saveAddress()
                }
                val placed = placedId.trim().trim('"').takeIf { it.isNotBlank() }
                val storeName = s.cartStoreName ?: store?.name
                val wasCard = s.paymentMethod == "card"
                val wasViva = s.paymentMethod == "viva"
                val optimisticTrack = placed?.let { oid ->
                    OrderUi(
                        order = OrderRow(
                            id = oid,
                            store_id = storeId,
                            status = if (wasCard || wasViva) "pending" else "placed",
                            delivery_address = s.deliveryAddress,
                            delivery_latitude = s.deliveryLat,
                            delivery_longitude = s.deliveryLng,
                            total_amount = s.cart.sumOf { line -> line.price * line.quantity },
                            payment_method = if (wasCard) "card" else if (wasViva) "viva" else "cash",
                        ),
                        storeName = storeName,
                        storeLat = store?.latitude,
                        storeLng = store?.longitude,
                    )
                }
                _state.value = _state.value.copy(
                    busy = false,
                    cart = emptyList(),
                    cartStoreId = null,
                    cartStoreName = null,
                    showCart = false,
                    selectedStore = null,
                    menu = emptyList(),
                    tipAmount = 0.0,
                    notes = "",
                    doorbell = "",
                    scheduledFor = null,
                    addressSuggestions = emptyList(),
                    // Keep the customer's chosen method for the next order (one-tap reorder).
                    paymentMethod = if (wasCard) "card" else "cash",
                    info = if (wasCard) {
                        "Παραγγελία καταχωρίστηκε! Παρακολούθησε την παράδοση."
                    } else {
                        "Η παραγγελία καταχωρήθηκε! Παρακολούθησε την παράδοση."
                    },
                    appliedDeal = null,
                    promoCodeInput = "",
                    promoCodeApplied = null,
                    promoCodeMessage = null,
                    promoPercentOff = 0.0,
                promoFixedOff = 0.0,
                    promoFreeDelivery = false,
                    tab = CustomerTab.Track,
                    trackingOrder = optimisticTrack,
                )
                refreshLoyalty() // points or a code may have been spent
                scheduleBannerClear()
                if (placed != null) {
                    runCatching {
                        repo.logClientEvent(
                            "place_order",
                            mapOf(
                                "order_id" to placed,
                                "store_id" to storeId,
                                "payment" to if (wasCard) "card" else if (wasViva) "viva" else "cash",
                            ),
                        )
                    }
                    autoOpenTrack(
                        orderId = placed,
                        storeId = storeId,
                        storeName = storeName,
                        storeLat = store?.latitude,
                        storeLng = store?.longitude,
                        wasCard = wasCard,
                    )
                    if (wasCard) {
                        launchNativePaymentSheet(placed)
                    }
                } else {
                    // Keep user on tracking / orders — never leave them on cart
                    _state.value = _state.value.copy(tab = CustomerTab.Track, showCart = false)
                    refreshOrders()
                }
            }.onFailure { e ->
                val raw = e.message.orEmpty()
                val msg = when {
                    raw.contains("Menu item unavailable", ignoreCase = true) -> {
                        val item = raw.substringAfter("unavailable:", "").substringBefore("URL:").trim()
                        if (item.isNotEmpty())
                            "Το «$item» δεν είναι διαθέσιμο τώρα. Αφαίρεσέ το από το καλάθι και δοκίμασε ξανά."
                        else
                            "Κάποιο προϊόν δεν είναι διαθέσιμο τώρα. Έλεγξε το καλάθι και δοκίμασε ξανά."
                    }
                    raw.contains("Store is closed", ignoreCase = true) ->
                        "Το κατάστημα είναι κλειστό — δοκίμασε όταν ανοίξει"
                    raw.contains("ενεργή παραγγελία", ignoreCase = true) ->
                        "Έχεις ήδη μία ενεργή παραγγελία. Ολοκλήρωσέ την πρώτα."
                    raw.contains("Ελάχιστη", ignoreCase = true) -> raw.substringBefore("URL:").trim()
                    raw.contains("7 km", ignoreCase = true) ->
                        "Η διεύθυνση είναι πολύ μακριά από το κατάστημα."
                    raw.contains("ζώνη", ignoreCase = true) ->
                        "Η διεύθυνση είναι εκτός ζώνης παράδοσης."
                    else -> {
                        // Never show raw HTTP/JWT to the customer.
                        val clean = raw.substringBefore("URL:").substringBefore("Headers:").trim()
                        if (clean.length in 1..180 && !clean.contains("Bearer") && !clean.contains("eyJ"))
                            clean
                        else
                            "Αποτυχία παραγγελίας. Δοκίμασε ξανά."
                    }
                }
                _state.value = _state.value.copy(busy = false, error = msg)
                viewModelScope.launch {
                    runCatching { repo.reportPaymentTrace("place_order_failed", null, false, msg) }
                }
                scheduleBannerClear()
            }
        }
    }

    fun trackOrder(order: OrderUi?) {
        _state.value = _state.value.copy(trackingOrder = order, tab = CustomerTab.Track, showCart = false)
        refreshDriverLocation()
        ensureDeliveryCoordsOnTrack(order)
    }


    /** Pay or retry a pending card order (checkout + Track/Orders). */
    fun payForOrder(orderId: String) {
        launchNativePaymentSheet(orderId)
    }

    /** Unpaid card order → send it to the store as cash on delivery (no cart re-entry). */
    fun payCashInstead(orderId: String) = resolveUnpaid(orderId, "cash")

    /** Unpaid card order → cancel it so the customer can order again. */
    fun cancelUnpaidOrder(orderId: String) = resolveUnpaid(orderId, "cancel")

    private fun resolveUnpaid(orderId: String, action: String) {
        if (paymentSheetInFlight) return
        viewModelScope.launch {
            _state.value = _state.value.copy(busy = true, error = null)
            runCatching { repo.resolveUnpaidOrder(orderId, action) }
                .onSuccess { status ->
                    runCatching {
                        repo.logClientEvent(
                            "unpaid_order_resolved",
                            mapOf("order_id" to orderId.take(12), "action" to action, "status" to status),
                        )
                    }
                    val msg = when {
                        status == "cancelled" -> "Η παραγγελία ακυρώθηκε. Δεν έγινε χρέωση."
                        action == "cash" && status != "pending" -> "Η παραγγελία στάλθηκε στο κατάστημα · Πληρωμή με μετρητά στον διανομέα."
                        status != "pending" -> "Η πληρωμή είχε ήδη ολοκληρωθεί ✓ Η παραγγελία στάλθηκε."
                        else -> "Δοκίμασε ξανά σε λίγα δευτερόλεπτα."
                    }
                    if (action == "cash") setPaymentMethod("cash")
                    _state.value = _state.value.copy(busy = false, info = msg)
                    refreshOrders()
                }
                .onFailure { e ->
                    _state.value = _state.value.copy(busy = false, error = friendlyEdgeError(e.message))
                    refreshOrders()
                }
            scheduleBannerClear()
        }
    }


    /** User-facing edge/Stripe errors — never dump headers/JWT/raw IOException. */
    private fun friendlyEdgeError(raw: String?): String {
        val s = raw?.trim().orEmpty()
        if (s.isEmpty()) return "Αποτυχία σύνδεσης με πληρωμές"
        val lower = s.lowercase()
        if (lower.contains("unable to resolve host") ||
            lower.contains("no address associated") ||
            lower.contains("unknownhost") ||
            lower.contains("failed to connect") ||
            lower.contains("network is unreachable") ||
            lower.contains("software caused connection abort") ||
            lower.contains("timeout") && lower.contains("stripe")
        ) {
            return "Δεν υπάρχει σύνδεση στο Stripe. Έλεγξε Wi‑Fi/δεδομένα (ή VPN/ad-block) και δοκίμασε ξανά."
        }
        if (s.contains("NOT_FOUND") || s.contains("was not found")) {
            return "Η υπηρεσία κάρτας δεν είναι ενεργή ακόμα."
        }
        if (s.contains("Unauthorized") || s.contains("401")) {
            return "Συνδέσου ξανά για να αποθηκεύσεις κάρτα."
        }
        if (s.length > 180 || s.contains("Authorization") || s.contains("Bearer") || s.contains("IOException")) {
            return "Αποτυχία πληρωμής/κάρτας. Έλεγξε σύνδεση και Stripe."
        }
        return s.take(160)
    }

    fun startAddCard() {
        viewModelScope.launch {
            _state.value = _state.value.copy(busy = true, error = null)
            runCatching { repo.createSetupIntent() }
                .onSuccess { payload ->
                    if (payload.publishableKey.isBlank() || payload.paymentIntentClientSecret.isBlank()) {
                        _state.value = _state.value.copy(busy = false, error = tr("Stripe δεν είναι ρυθμισμένο."))
                        return@onSuccess
                    }
                    _state.value = _state.value.copy(
                        busy = false,
                        paymentSheetRequest = PaymentSheetRequest(
                            orderId = "setup",
                            clientSecret = payload.paymentIntentClientSecret,
                            publishableKey = payload.publishableKey,
                            ephemeralKey = payload.ephemeralKey,
                            customerId = payload.customerId,
                        ),
                        info = tr("Πρόσθεσε την κάρτα στο ασφαλές παράθυρο."),
                    )
                }
                .onFailure { e ->
                    _state.value = _state.value.copy(
                        busy = false,
                        error = friendlyEdgeError(e.message),
                    )
                }
        }
    }

    fun openFeedback() {
        _state.value = _state.value.copy(feedbackOpen = true, feedbackSent = false, feedbackSending = false, error = null)
    }

    fun closeFeedback() {
        _state.value = _state.value.copy(feedbackOpen = false, feedbackSent = false)
    }

    fun submitFeedback(rating: Int?, kind: String, message: String) {
        if (_state.value.feedbackSending) return
        if (rating == null && message.isBlank()) {
            _state.value = _state.value.copy(error = tr("Βάλε αστέρια ή γράψε λίγα λόγια"))
            return
        }
        _state.value = _state.value.copy(feedbackSending = true)
        viewModelScope.launch {
            runCatching { repo.submitFeedback(rating, kind, message.trim(), com.freshdelivery.nativecustomer.BuildConfig.VERSION_NAME) }
                .onSuccess { _state.value = _state.value.copy(feedbackSending = false, feedbackSent = true) }
                .onFailure { _state.value = _state.value.copy(feedbackSending = false, error = tr("Δεν στάλθηκε. Δοκίμασε ξανά.")) }
        }
    }

    /** Support opened from a specific order (tracking / orders screen). */
    fun openSupportForOrder(orderId: String) {
        openSupport()
        _state.value = _state.value.copy(supportOrderId = orderId)
    }

    fun setSupportOrder(orderId: String?) {
        _state.value = _state.value.copy(supportOrderId = orderId)
    }

    fun openPayments() {
        _state.value = _state.value.copy(
            paymentsOpen = true,
            error = null,
            supportOpen = false,
            showCart = false,
            adminOpen = false,
        )
        refreshSavedCards()
    }
    fun closePayments() {
        _state.value = _state.value.copy(paymentsOpen = false)
    }

    fun refreshSavedCards() {
        viewModelScope.launch {
            val cards = runCatching { repo.fetchSavedCards() }.getOrDefault(emptyList())
            _state.value = _state.value.copy(
                savedCards = cards,
                paymentMethod = if (_state.value.paymentMethod.isBlank()) "card" else _state.value.paymentMethod
            )
        }
    }

    private fun launchVivaCheckout(orderId: String) {
        viewModelScope.launch {
            _state.value = _state.value.copy(busy = true, error = null, info = tr("Άνοιγμα Viva Wallet…"))
            runCatching {
                val url = repo.createVivaCheckoutUrl(orderId)
                val context = getApplication<Application>().applicationContext
                val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                context.startActivity(intent)
            }.onSuccess {
                _state.value = _state.value.copy(
                    busy = false,
                    tab = CustomerTab.Track,
                    showCart = false,
                    info = tr("Άνοιξε η σελίδα πληρωμής Viva. Μετά την πληρωμή η παραγγελία θα ενημερωθεί."),
                )
                refreshOrders()
            }.onFailure { e ->
                _state.value = _state.value.copy(
                    busy = false,
                    error = friendlyEdgeError(e.message) ?: "Αποτυχία Viva Wallet",
                )
            }
        }
    }

    /** True while a PaymentIntent is being prepared or the sheet is on screen. */
    private var paymentSheetInFlight = false

    private fun launchNativePaymentSheet(orderId: String) {
        // One sheet at a time — a second launch used to open a duplicate sheet.
        if (paymentSheetInFlight || _state.value.paymentSheetRequest != null) return
        paymentSheetInFlight = true
        viewModelScope.launch {
            _state.value = _state.value.copy(busy = true, error = null, info = tr("Άνοιγμα πληρωμής…"))
            var lastErr: String? = null
            var payload: com.freshdelivery.nativecustomer.data.PaymentSheetPayload? = null
            // Up to 3 attempts, stop at the first success.
            for (attempt in 0 until 3) {
                val result = runCatching { repo.createPaymentSheet(orderId) }
                payload = result.getOrNull()
                if (payload != null) break
                lastErr = result.exceptionOrNull()?.message
                android.util.Log.w("PaySheet", "createPaymentSheet attempt ${attempt + 1}: $lastErr")
                if (attempt < 2) kotlinx.coroutines.delay(700L * (attempt + 1))
            }
            val p = payload
            if (p == null || p.publishableKey.isBlank() || p.paymentIntentClientSecret.isBlank()) {
                paymentSheetInFlight = false
                viewModelScope.launch {
                    repo.reportPaymentTrace("sheet_create_failed", orderId, false, lastErr)
                }
                _state.value = _state.value.copy(
                    busy = false,
                    error = friendlyEdgeError(lastErr),
                    info = tr("Η πληρωμή με κάρτα δεν άνοιξε. Δοκίμασε ξανά ή πλήρωσε με μετρητά."),
                )
                refreshOrders()
                return@launch
            }
            pendingPayOrderId = orderId
            viewModelScope.launch {
                repo.reportPaymentTrace("sheet_opened", orderId, true, null)
            }
            _state.value = _state.value.copy(
                busy = true,
                paymentSheetRequest = PaymentSheetRequest(
                    orderId = orderId,
                    clientSecret = p.paymentIntentClientSecret,
                    publishableKey = p.publishableKey,
                    ephemeralKey = p.ephemeralKey,
                    customerId = p.customerId,
                    googlePay = p.googlePay,
                ),
                info = tr("Ολοκλήρωσε την πληρωμή στο ασφαλές παράθυρο…"),
            )
        }
    }

    /** Technical failure detail from PaymentSheet (Google Pay / Stripe codes) for diagnostics. */
    fun reportPaymentErrorDetail(detail: String) {
        val orderId = _state.value.paymentSheetRequest?.orderId ?: pendingPayOrderId
        viewModelScope.launch {
            runCatching { repo.reportPaymentTrace("sheet_error_detail", orderId, false, detail) }
        }
    }

    fun clearPaymentSheetRequest() {
        _state.value = _state.value.copy(paymentSheetRequest = null)
    }

    fun onPaymentSheetResult(success: Boolean, message: String?) {
        paymentSheetInFlight = false
        // Capture order id BEFORE clearing the sheet request.
        val orderId = _state.value.paymentSheetRequest?.orderId
            ?: pendingPayOrderId
            ?: _state.value.trackingOrder?.order?.id
        clearPaymentSheetRequest()
        _state.value = _state.value.copy(busy = false)
        viewModelScope.launch {
            repo.reportPaymentTrace(
                if (success) "sheet_completed" else "sheet_failed",
                orderId,
                success,
                message,
            )
        }
        if (success) {
            refreshSavedCards()
            _state.value = _state.value.copy(
                info = tr("Πληρώθηκε ✓ — στέλνουμε την παραγγελία στο κατάστημα…"),
                busy = true,
            )
            viewModelScope.launch {
                if (!orderId.isNullOrBlank()) {
                    var confirmed = false
                    repeat(8) {
                        val ok = runCatching { repo.confirmCardPayment(orderId) }.getOrDefault(false)
                        refreshOrders()
                        val stillPending = _state.value.orders.any {
                            it.order.id == orderId && it.order.status == "pending"
                        }
                        if (ok && !stillPending) {
                            confirmed = true
                            pendingPayOrderId = null
                            return@launch
                        }
                        kotlinx.coroutines.delay(900)
                    }
                    if (!confirmed) {
                        android.util.Log.w("PaySheet", "confirm slow for $orderId")
                        repo.reportPaymentTrace("confirm_failed", orderId, false, "confirm retries exhausted")
                    } else {
                        repo.reportPaymentTrace("confirm_ok", orderId, true, null)
                    }
                }
                refreshSavedCards()
                refreshOrders()
                _state.value = _state.value.copy(
                    busy = false,
                    info = tr("Πληρώθηκε ✓ Η παραγγελία στάλθηκε στο κατάστημα."),
                )
            }
        } else if (!message.isNullOrBlank()) {
            val friendly = when {
                message.contains("cancel", ignoreCase = true) ||
                    message.contains("ακυρ", ignoreCase = true) ->
                    "Η πληρωμή ακυρώθηκε. Μπορείς να ξαναδοκιμάσεις ή να πληρώσεις με μετρητά."
                message.contains("card_declined", ignoreCase = true) ||
                    message.contains("insufficient_funds", ignoreCase = true) ->
                    "Η κάρτα απορρίφθηκε. Δοκίμασε άλλη κάρτα ή μετρητά."
                message.contains("expired_card", ignoreCase = true) ->
                    "Η κάρτα έχει λήξει. Πρόσθεσε νέα κάρτα."
                message.contains("incorrect_cvc", ignoreCase = true) ||
                    message.contains("invalid_cvc", ignoreCase = true) ->
                    "Λάθος CVC. Έλεγξε τον κωδικό και δοκίμασε ξανά."
                message.contains("Unable to resolve host", ignoreCase = true) ||
                    message.contains("No address associated", ignoreCase = true) ||
                    message.contains("UnknownHost", ignoreCase = true) ||
                    message.contains("IOException", ignoreCase = true) ||
                    message.contains("timeout", ignoreCase = true) ->
                    "Δεν υπάρχει σύνδεση στο Stripe. Έλεγξε Wi‑Fi/δεδομένα και δοκίμασε ξανά."
                else -> friendlyEdgeError(message)
            }
            _state.value = _state.value.copy(
                error = friendly,
                info = tr("Η παραγγελία δεν στάλθηκε ακόμα. Πλήρωσε με κάρτα ή άλλαξε σε μετρητά."),
            )
        }
    }

    fun submitReview(orderId: String, storeId: String, rating: Int, comment: String) {
        viewModelScope.launch {
            val ok = repo.submitReview(orderId, storeId, rating, comment.ifBlank { null })
            if (ok) {
                _state.value = _state.value.copy(
                    reviewedOrderIds = _state.value.reviewedOrderIds + orderId,
                    info = tr("Ευχαριστούμε για την κριτική!"),
                )
            } else {
                _state.value = _state.value.copy(error = tr("Αποτυχία υποβολής κριτικής"))
            }
        }
    }

    private fun autoOpenTrack(
        orderId: String,
        storeId: String,
        storeName: String?,
        storeLat: Double?,
        storeLng: Double?,
        wasCard: Boolean,
        wasViva: Boolean = false,
    ) {
        // Optimistically show the new order's map right away; the next
        // refreshOrders() replaces it with the authoritative server row.
        val s = _state.value
        val status = if (wasCard || wasViva) "pending" else "placed"
        val hint = OrderUi(
            order = OrderRow(
                id = orderId,
                store_id = storeId,
                status = status,
                delivery_address = s.deliveryAddress,
                delivery_latitude = s.deliveryLat,
                delivery_longitude = s.deliveryLng,
                total_amount = s.cart.sumOf { it.price * it.quantity },
            ),
            storeName = storeName,
            storeLat = storeLat,
            storeLng = storeLng,
        )
        _state.value = _state.value.copy(trackingOrder = hint, tab = CustomerTab.Track, showCart = false)
        ensureDeliveryCoordsOnTrack(hint)
        viewModelScope.launch {
            runCatching { repo.fetchOrders(s.userId.orEmpty()) }
                .onSuccess { orders ->
                    val authoritative = orders.firstOrNull { it.order.id == orderId }
                    // Prefer server row, but keep local delivery coords if server still null.
                    var tracked = authoritative ?: _state.value.trackingOrder
                    tracked = tracked?.let { t ->
                        if (t.order.delivery_latitude == null || t.order.delivery_longitude == null) {
                            val st = _state.value
                            if (st.deliveryLat != null && st.deliveryLng != null) {
                                t.copy(
                                    order = t.order.copy(
                                        delivery_latitude = st.deliveryLat,
                                        delivery_longitude = st.deliveryLng,
                                        delivery_address = t.order.delivery_address
                                            ?: st.deliveryAddress.takeIf { it.isNotBlank() },
                                    ),
                                )
                            } else t
                        } else t
                    }
                    // Keep store coords from optimistic hint if server join missed them
                    if (tracked != null && (tracked.storeLat == null || tracked.storeLng == null) &&
                        (storeLat != null && storeLng != null)
                    ) {
                        tracked = tracked.copy(storeLat = storeLat, storeLng = storeLng, storeName = tracked.storeName ?: storeName)
                    }
                    _state.value = _state.value.copy(
                        orders = orders,
                        trackingOrder = tracked,
                    )
                    refreshDriverLocation()
                    ensureDeliveryCoordsOnTrack(tracked)
                }
        }
    }

    /**
     * If tracking order has address text but no lat/lng, forward-geocode
     * so the green delivery pin appears on the map.
     */
    private fun ensureDeliveryCoordsOnTrack(order: OrderUi?) {
        if (order == null) return
        val hasCoords = order.order.delivery_latitude != null && order.order.delivery_longitude != null
        if (hasCoords) return
        val addr = order.order.delivery_address?.trim().orEmpty()
        if (addr.isBlank()) return
        viewModelScope.launch {
            val hit = runCatching { forwardGeocodeMany(addr) }.getOrNull()?.firstOrNull() ?: return@launch
            val cur = _state.value.trackingOrder ?: return@launch
            if (cur.order.id != order.order.id) return@launch
            _state.value = _state.value.copy(
                trackingOrder = cur.copy(
                    order = cur.order.copy(
                        delivery_latitude = hit.lat,
                        delivery_longitude = hit.lng,
                    ),
                ),
            )
        }
    }

    fun refreshAll() {
        runCatching { viewModelScope.launch { repo.logClientEvent("pull_refresh", emptyMap()) } }
        refreshStores()
        refreshOrders()
        refreshLoyalty()
    }

    fun refreshStores(force: Boolean = false) {
        viewModelScope.launch {
            runCatching {
                val now = System.currentTimeMillis()
                if (allStoresCache.isEmpty()) {
                    runCatching {
                        val prefs = getApplication<Application>().getSharedPreferences("fresh_customer", Context.MODE_PRIVATE)
                        val raw = prefs.getString("stores_disk_cache", null)
                        if (!raw.isNullOrBlank()) {
                            val disk = kotlinx.serialization.json.Json { ignoreUnknownKeys = true }
                                .decodeFromString(kotlinx.serialization.builtins.ListSerializer(com.freshdelivery.nativecustomer.data.StoreRow.serializer()), raw)
                            if (disk.isNotEmpty()) {
                                allStoresCache = disk
                                storesCacheAtMs = prefs.getLong("stores_disk_cache_at", 0L)
                                val q0 = _state.value.searchQuery.trim()
                                _state.value = _state.value.copy(stores = if (q0.isBlank()) disk else filterStoresLocal(disk, q0))
                            }
                        }
                    }
                }
                val cached = allStoresCache
                val list = if (!force && cached.isNotEmpty() && now - storesCacheAtMs < 45 * 1000L) {
                    cached
                } else {
                    val fetched = repo.fetchStores()
                    allStoresCache = fetched
                    storesCacheAtMs = now
                    runCatching {
                        getApplication<Application>().getSharedPreferences("fresh_customer", Context.MODE_PRIVATE)
                            .edit()
                            .putString("stores_disk_cache", kotlinx.serialization.json.Json.encodeToString(
                                kotlinx.serialization.builtins.ListSerializer(com.freshdelivery.nativecustomer.data.StoreRow.serializer()),
                                fetched,
                            ))
                            .putLong("stores_disk_cache_at", now)
                            .apply()
                    }
                    fetched
                }
                // Don't clobber an active search with the full catalogue.
                val q = _state.value.searchQuery.trim()
                val shown = if (q.isBlank()) list else filterStoresLocal(list, q)
                val ratings = runCatching { repo.fetchStoreRatings() }.getOrDefault(_state.value.storeRatings)
                val ads = runCatching { repo.fetchActiveAds() }.getOrDefault(_state.value.activeAds)
                val tags = runCatching { repo.fetchStoreTags().groupBy { it.store_id } }.getOrDefault(_state.value.storeTags)
                _state.value = _state.value.copy(
                    stores = shown,
                    storesLoading = false,
                    storeRatings = ratings,
                    activeAds = ads,
                    storeTags = tags,
                )
                loadSearchItems() // dishes also decide which food categories home shows
            }.onFailure { e ->
                // Background catalogue refresh — never spam Home with a snackbar.
                android.util.Log.w("CustomerVM", "refreshStores failed", e)
                _state.value = _state.value.copy(storesLoading = false)
                if (_state.value.stores.isEmpty() && allStoresCache.isEmpty()) {
                    _state.value = _state.value.copy(
                        error = tr("Δεν ήταν δυνατή η φόρτωση καταστημάτων. Δοκίμασε ξανά."),
                    )
                    scheduleBannerClear()
                }
            }
        }
    }

    fun refreshFavorites() {
        val uid = _state.value.userId ?: return
        viewModelScope.launch {
            runCatching { repo.fetchFavoriteStoreIds(uid) }
                .onSuccess { ids -> _state.value = _state.value.copy(favoriteStoreIds = ids.toSet()) }
        }
    }

    fun toggleFavorite(storeId: String) {
        // analytics below after toggle decision
        val uid = _state.value.userId ?: return
        val cur = _state.value.favoriteStoreIds
        val adding = storeId !in cur
        _state.value = _state.value.copy(
            favoriteStoreIds = if (adding) cur + storeId else cur - storeId,
        )
        viewModelScope.launch {
            runCatching {
                if (adding) repo.addFavoriteStore(uid, storeId) else repo.removeFavoriteStore(uid, storeId)
                runCatching {
                    repo.logClientEvent(
                        if (adding) "favorite_add" else "favorite_remove",
                        mapOf("store_id" to storeId),
                    )
                }
                _state.value = _state.value.copy(
                    info = if (adding) "Προστέθηκε στα αγαπημένα" else "Αφαιρέθηκε από τα αγαπημένα",
                )
                scheduleBannerClear()
            }.onFailure { e ->
                _state.value = _state.value.copy(favoriteStoreIds = cur, error = e.message)
            }
        }
    }

    fun refreshOrders() {
        val uid = _state.value.userId ?: return
        viewModelScope.launch {
            runCatching {
                val orders = repo.fetchOrders(uid)
                val active = orders.firstOrNull { it.order.status !in TERMINAL_STATUSES }
                val prev = _state.value.trackingOrder
                var tracked = prev
                    ?.let { cur -> orders.firstOrNull { it.order.id == cur.order.id } }
                    ?: active
                // Preserve delivery/store coords from previous tracking row if refresh lost them
                if (tracked != null && prev != null && tracked.order.id == prev.order.id) {
                    if (tracked.order.delivery_latitude == null && prev.order.delivery_latitude != null) {
                        tracked = tracked.copy(
                            order = tracked.order.copy(
                                delivery_latitude = prev.order.delivery_latitude,
                                delivery_longitude = prev.order.delivery_longitude,
                            ),
                        )
                    }
                    if (tracked.storeLat == null && prev.storeLat != null) {
                        tracked = tracked.copy(storeLat = prev.storeLat, storeLng = prev.storeLng)
                    }
                }
                _state.value = _state.value.copy(orders = orders, trackingOrder = tracked)
                refreshDriverLocation()
                ensureDeliveryCoordsOnTrack(tracked)
                refreshLoyalty()
            }.onFailure { e ->
                // Background refresh — keep existing orders, never banner Home.
                android.util.Log.w("CustomerVM", "refreshOrders failed", e)
                // Do not show a banner on the empty Orders screen.
                // The empty state already explains there are no orders.
                val tab = _state.value.tab
                if (
                    (tab == CustomerTab.Orders || tab == CustomerTab.Track) &&
                    _state.value.orders.isNotEmpty()
                ) {
                    _state.value = _state.value.copy(
                        error = tr("Δεν ήταν δυνατή η ανανέωση παραγγελιών. Δοκίμασε ξανά."),
                    )
                    scheduleBannerClear()
                }
            }
        }
    }

    fun refreshLoyalty() {
        val uid = _state.value.userId ?: return
        viewModelScope.launch {
            runCatching { repo.fetchLoyaltyStatus() }
                .onSuccess { loyalty -> _state.value = _state.value.copy(loyalty = loyalty) }
            runCatching { repo.fetchInvite() }
                .onSuccess { inv -> _state.value = _state.value.copy(invite = inv) }
        }
    }

    /** Pickup / order-for-later / invite-a-friend actions from the UI. */
    private val loggedAdViews = mutableSetOf<String>()
    private fun adViewerKey(): String {
        val prefs = getApplication<Application>().getSharedPreferences("fresh_customer", Context.MODE_PRIVATE)
        return prefs.getString("ad_viewer", null) ?: java.util.UUID.randomUUID().toString().also {
            prefs.edit().putString("ad_viewer", it).apply()
        }
    }

    fun onGrowth(action: GrowthAction) {
        when (action) {
            is GrowthAction.SetFulfilment ->
                _state.value = _state.value.copy(fulfilment = if (action.mode == "pickup") "pickup" else "delivery")
            is GrowthAction.SetSchedule ->
                _state.value = _state.value.copy(scheduledFor = action.iso)
            GrowthAction.RefreshInvite -> refreshLoyalty()
            is GrowthAction.AdEvent -> {
                val key = action.adId + ":" + action.kind
                if (action.kind == "view" && !loggedAdViews.add(key)) return
                viewModelScope.launch { runCatching { repo.logAdEvent(action.adId, action.kind, adViewerKey()) } }
            }
            is GrowthAction.UseCode -> usePointsCoupon(action.code)
            is GrowthAction.UseReward -> { rewardTouched = true; setReward(action.kind) }
            GrowthAction.LoadPoints -> viewModelScope.launch {
                refreshLoyalty()
                runCatching { repo.fetchPointsHistory() }
                    .onSuccess { _state.value = _state.value.copy(pointsHistory = it) }
                    .onFailure { _state.value = _state.value.copy(pointsHistory = _state.value.pointsHistory ?: emptyList()) }
            }
            is GrowthAction.ChangePassword -> viewModelScope.launch {
                runCatching { repo.changePassword(action.password) }
                    .onSuccess {
                        action.done(null)
                        _state.value = _state.value.copy(info = tr("Ο κωδικός άλλαξε"))
                    }
                    .onFailure { e ->
                        val m = e.message.orEmpty()
                        action.done(
                            when {
                                "different" in m || "same_password" in m -> tr("Βάλε έναν κωδικό διαφορετικό από τον παλιό")
                                "weak" in m -> tr("Ο κωδικός είναι εύκολος. Βάλε γράμματα και αριθμούς.")
                                "reauthentication" in m -> tr("Αποσυνδέσου, μπες ξανά και δοκίμασε πάλι")
                                else -> tr("Δεν άλλαξε. Έλεγξε τη σύνδεση και δοκίμασε ξανά.")
                            },
                        )
                    }
            }
            is GrowthAction.ApplyInvite -> {
                val code = action.code.trim()
                if (code.isEmpty() || _state.value.applyingInvite) return
                _state.value = _state.value.copy(applyingInvite = true)
                viewModelScope.launch {
                    useInvite(code)
                        .onSuccess {
                            _state.value = _state.value.copy(
                                applyingInvite = false,
                                info = trf("Τέλεια! Τα %s μπαίνουν μόνα τους στο καλάθι, από %s φαγητό.", inviteEuro(), euroShort(_state.value.invite?.min_order ?: 10.0)),
                            )
                        }
                        .onFailure { e ->
                            _state.value = _state.value.copy(
                                applyingInvite = false,
                                error = inviteError(e),
                            )
                            scheduleBannerClear()
                        }
                }
            }
        }
    }

    /**
     * Platform does not offer fleet delivery — customer tracking shows store +
     * customer pins only. Skip live driver location / phone.
     */
    private fun refreshDriverLocation() {
        stopWatchingDriver()
        if (_state.value.driverLocation != null || _state.value.driverName != null || _state.value.driverPhone != null) {
            _state.value = _state.value.copy(driverLocation = null, driverName = null, driverPhone = null)
        }
    }

    private fun startPolling() {
        pollJob?.cancel()
        pollJob = viewModelScope.launch {
            while (true) {
                // P0 perf: less frequent than efood-scale clients; only when active orders
                delay(45_000)
                if (_state.value.signedIn && _state.value.activeOrders.isNotEmpty()) {
                    refreshOrders()
                }
            }
        }
    }

    fun clearMessages() {
        _state.value = _state.value.copy(error = null, info = null)
    }

    /** Server-published games config overrides the local (prefs) state. */
    private fun CustomerUiState.applyGameConfig(g: GameConfig): CustomerUiState = copy(
        gameEnabled = g.enabled,
        gameActive = if (g.active == "cards") "cards" else "wheel",
        gameShow = if (g.enabled) gameShow else false,
        wheelSegments = g.wheelSegments,
        cards = g.cards,
    )

    // ---------- Emerald v2 games: lucky wheel + mystery cards ----------

    fun spinWheel() {
        val s = _state.value
        if (!s.gameEnabled || s.spinning || s.spinLocked || !s.gameShow || s.gameActive != "wheel") return
        if (!canSpinToday()) {
            _state.value = s.copy(info = tr("Η ρόδα είναι διαθέσιμη μία φορά την ημέρα"))
            return
        }
        val segs = s.wheelSegments.ifEmpty { WHEEL_SEGMENTS }
        val target = pickRareWheelIndex(segs.size)
        _state.value = s.copy(spinning = true, wheelPendingTarget = target, wheelResult = null)
        viewModelScope.launch {
            delay(4_200)
            val cur = _state.value
            val seg = segs[target]
            if (seg.pct == null && !seg.freeDelivery) {
                persistSpinDay()
                _state.value = cur.copy(
                    spinning = false,
                    wheelPendingTarget = null,
                    spinLocked = true,
                    wheelResult = GamePrize(label = "Δεν κέρδισες αυτή τη φορά. Δοκίμασε αύριο.", code = "", pct = null, freeDelivery = false),
                    info = tr("Καλή τύχη την επόμενη φορά"),
                )
                return@launch
            }
            val deal = GameDeal(
                code = seg.sub,
                pct = seg.pct,
                freeDelivery = seg.freeDelivery,
                label = if (seg.freeDelivery) "Δωρεάν παράδοση" else "${seg.label} έκπτωση",
            )
            val nRec = cur.appConfig.games.wheelRecommendCount.coerceIn(4, 24)
            val pool = cur.stores.filter { it.is_active != false && it.status_override != "closed" }
                .ifEmpty { cur.stores }
            val recommended = pool.shuffled().take(nRec)
            _state.value = cur.copy(
                spinning = false,
                wheelPendingTarget = null,
                spinLocked = true,
                wheelResult = GamePrize(
                    label = if (seg.freeDelivery) "ΔΩΡΕΑΝ ΠΑΡΑΔΟΣΗ!" else "Κέρδισες ${seg.label} έκπτωση! Ο κωδικός εφαρμόστηκε.",
                    code = seg.sub,
                    pct = seg.pct,
                    freeDelivery = seg.freeDelivery,
                ),
                appliedDeal = deal,
                // Auto-apply won code at checkout
                promoCodeInput = seg.sub,
                promoCodeApplied = seg.sub,
                promoCodeMessage = if (seg.freeDelivery) "Δωρεάν παράδοση ενεργή" else "${seg.label} έκπτωση ενεργή",
                wheelRecommendStores = recommended,
                info = null,
                error = null,
            )
            persistWonAt()
            persistSpinDay()
        }
    }

    fun openMysteryCard(index: Int) {
        val s = _state.value
        val card = s.cards.getOrNull(index) ?: return
        if (!s.gameEnabled || !card.enabled || s.cardClaimed || !s.gameShow || s.gameActive != "cards") return
        if (!canClaimCardToday()) {
            _state.value = s.copy(info = tr("Οι κάρτες ξαναεμφανίζονται αύριο"))
            return
        }
        _state.value = s.copy(
            cardClaimed = true,
            claimedCardIndex = index,
            openedCards = s.cards.indices.toSet(),
            appliedDeal = prizeToDeal(card.prize),
        )
        persistWonAt()
        persistCardClaimDay()
    }

    /** Turn a mystery-card prize string into a real checkout deal (code + pct/free delivery). */
    private fun prizeToDeal(prize: String): GameDeal? {
        val p = prize.trim()
        if (p.isEmpty()) return null
        val pct = Regex("(\\d+)\\s*%").find(p)?.groupValues?.get(1)?.toIntOrNull()
        val free = p.contains("δωρεάν", ignoreCase = true) || p.contains("free", ignoreCase = true)
        return if (free) {
            GameDeal(code = "ΠΑΡΑΔΟΣΗ", freeDelivery = true, label = "Δωρεάν παράδοση")
        } else if (pct != null) {
            val code = when (pct) {
                5 -> "FRESH5"
                10 -> "FRESH10"
                15 -> "FRESH15"
                20 -> "FRESH20"
                25 -> "FRESH25"
                else -> "FRESH$pct"
            }
            GameDeal(code = code, pct = pct, label = "$pct% έκπτωση")
        } else {
            null
        }
    }

    fun selectGame(game: String) {
        gameShowUntilMs = System.currentTimeMillis() + GAME_SHOW_WINDOW_MS
        _state.value = _state.value.copy(gameActive = game, gameShow = true)
        persistAdminState()
    }

    fun toggleCard(index: Int, on: Boolean) {
        _state.value = _state.value.copy(
            cards = _state.value.cards.mapIndexed { j, c -> c.copy(enabled = on && j == index) },
        )
        persistAdminState()
    }

    fun setCardPrize(index: Int, prize: String) {
        _state.value = _state.value.copy(
            cards = _state.value.cards.mapIndexed { j, c -> if (j == index) c.copy(prize = prize) else c },
        )
        persistAdminState()
    }

    fun toggleAdmin(open: Boolean) {
        _state.value = _state.value.copy(adminOpen = open)
    }

    // ── Live support chat ──

    fun openSupport() {
        if (_state.value.supportOpen) return
        // Always land on Topics — active open chats appear in the list under the intro.
        _state.value = _state.value.copy(
            supportOpen = true,
            supportView = SupportView.Topics,
            liveChatClosed = false,
            liveChatError = null,
            activeLiveSession = null,
        )
        viewModelScope.launch {
            val uid = _state.value.userId ?: return@launch
            runCatching { repo.fetchMyTickets(uid) }
                .onSuccess { list -> _state.value = _state.value.copy(tickets = list) }
            val session = repo.getMyLiveChatSession()
            val history = runCatching { repo.getMyLiveChatHistory() }.getOrDefault(emptyList())
            if (session != null && session.id != null && session.status != "closed") {
                _state.value = _state.value.copy(
                    activeLiveSession = session,
                    liveChatSessionId = session.id,
                    liveChatTopic = session.topic?.takeIf { it.isNotBlank() } ?: "Γενικό",
                    liveChatClosed = false,
                    liveChatHistory = history,
                )
            } else {
                _state.value = _state.value.copy(
                    activeLiveSession = null,
                    liveChatHistory = history,
                )
            }
        }
    }

    fun closeSupport() {
        closeLiveChat()
        cancelTicketSubscriptions()
        _state.value = _state.value.copy(
            supportOpen = false,
            supportView = SupportView.Topics,
            liveChatTopic = null,
            liveChatSessionId = null,
            liveChatClosed = false,
            supportOrderId = null,
            ticketTopic = null,
            tickets = emptyList(),
            activeTicket = null,
            ticketMessages = emptyList(),
            ticketError = null,
        )
    }

    /** Customer picks a problem first — all topics open live chat (no tickets). */
    fun selectSupportTopic(topic: String) {
        if (_state.value.userId == null) return
        selectLiveChatTopic(topic)
    }

    private fun selectLiveChatTopic(topic: String) {
        viewModelScope.launch {
            // Cancel any closed-session subscription before opening a new one
            liveChatJob?.cancel()
            liveChatJob = null
            liveChatSessionJob?.cancel()
            liveChatSessionJob = null

            // ensure_my_live_chat_session creates a NEW open row when the last one is closed
            val sessionId = repo.ensureMyLiveChatSession(topic)
            if (sessionId.isNullOrBlank()) {
                _state.value = _state.value.copy(
                    liveChatError = tr("Δεν άνοιξε νέα συνομιλία. Δοκίμασε ξανά."),
                    supportView = SupportView.Topics,
                    liveChatClosed = false,
                )
                return@launch
            }
            // Confirm server prefers an open session
            val session = runCatching { repo.getMyLiveChatSession() }.getOrNull()
            val closed = session?.status == "closed"
            if (closed) {
                _state.value = _state.value.copy(
                    liveChatError = tr("Η προηγούμενη συνομιλία είναι κλειστή. Δοκίμασε ξανά."),
                    supportView = SupportView.Topics,
                    liveChatClosed = true,
                )
                return@launch
            }
            _state.value = _state.value.copy(
                supportView = SupportView.Live,
                liveChatTopic = topic,
                liveChatSessionId = sessionId,
                liveChatClosed = false,
                liveChatError = null,
                liveChatMessages = emptyList(),
                liveChatLoading = false,
                activeLiveSession = com.freshdelivery.nativecustomer.data.LiveChatSessionRow(
                    id = sessionId,
                    status = "open",
                    topic = topic,
                ),
            )
            // New request: empty thread. Do NOT reload old closed-chat history.
            openLiveChat(loadHistory = false)
            // First message carries the order and the problem, so support doesn't have to ask.
            val uid = _state.value.userId
            val ord = _state.value.supportOrderId?.let { oid -> _state.value.orders.firstOrNull { it.order.id == oid } }
            if (uid != null) {
                val context = buildString {
                    append("Θέμα: ").append(supportTopicLabel(topic))
                    if (ord != null) {
                        append("\nΠαραγγελία ")
                        ord.order.store_order_number?.let { append("#%04d ".format(it)) }
                        append("· ").append(ord.storeName?.trim() ?: "κατάστημα")
                        val total = (ord.order.total_amount ?: 0.0) + (ord.order.delivery_fee ?: 0.0) + (ord.order.tip_amount ?: 0.0)
                        append(" · €%.2f".format(total))
                        append(" · ").append(if (ord.order.payment_method == "cash") "μετρητά" else "κάρτα")
                    }
                }
                runCatching { repo.sendLiveChatMessage(uid, uid, context, topic, ord?.order?.id) }
                    .onSuccess { refreshLiveChat(uid) }
            }
        }
    }

    /** Back to the topic picker — keep open session visible under "Ενεργές συνομιλίες". */
    fun clearSupportTopic() {
        liveChatJob?.cancel()
        liveChatJob = null
        liveChatSessionJob?.cancel()
        liveChatSessionJob = null
        cancelTicketSubscriptions()
        val s = _state.value
        val active = if (!s.liveChatClosed && !s.liveChatSessionId.isNullOrBlank()) {
            com.freshdelivery.nativecustomer.data.LiveChatSessionRow(
                id = s.liveChatSessionId,
                status = "open",
                topic = s.liveChatTopic,
            )
        } else {
            s.activeLiveSession?.takeIf { it.status != "closed" }
        }
        _state.value = s.copy(
            supportView = SupportView.Topics,
            liveChatMessages = emptyList(),
            liveChatLoading = false,
            liveChatSubscribed = false,
            liveChatError = null,
            activeLiveSession = active,
            activeTicket = null,
            ticketMessages = emptyList(),
            ticketError = null,
        )
    }

    /** Resume an open live chat from the active-chats list on Topics. */
    fun resumeActiveLiveChat() {
        val session = _state.value.activeLiveSession
        val sid = session?.id ?: _state.value.liveChatSessionId
        if (sid.isNullOrBlank()) return
        if (session?.status == "closed" || _state.value.liveChatClosed) return
        _state.value = _state.value.copy(
            supportView = SupportView.Live,
            liveChatSessionId = sid,
            liveChatTopic = session?.topic?.takeIf { it.isNotBlank() } ?: _state.value.liveChatTopic ?: "Γενικό",
            liveChatClosed = false,
            liveChatLoading = true,
            liveChatError = null,
        )
        openLiveChat(loadHistory = true)
    }


    /** Open a past session (including closed) in read-only mode. */
    fun openPastLiveChat(session: com.freshdelivery.nativecustomer.data.LiveChatSessionRow) {
        val sid = session.id ?: return
        val closed = session.status == "closed"
        liveChatJob?.cancel()
        liveChatJob = null
        liveChatSessionJob?.cancel()
        liveChatSessionJob = null
        _state.value = _state.value.copy(
            supportView = SupportView.Live,
            liveChatSessionId = sid,
            liveChatTopic = session.topic?.takeIf { it.isNotBlank() } ?: "Γενικό",
            liveChatClosed = closed,
            liveChatLoading = true,
            liveChatError = null,
            activeLiveSession = session,
            liveChatMessages = emptyList(),
        )
        openLiveChat(loadHistory = true)
    }

    /**
     * Support closed the session — fully reset local state so the customer can
     * pick a topic and open a brand-new open session (ensure_my_live_chat_session).
     */
    fun startNewLiveConversation() {
        liveChatJob?.cancel()
        liveChatJob = null
        liveChatSessionJob?.cancel()
        liveChatSessionJob = null
        liveChatSinceIso = java.time.Instant.now().toString()
        cancelTicketSubscriptions()
        _state.value = _state.value.copy(
            supportView = SupportView.Topics,
            liveChatTopic = null,
            liveChatSessionId = null,
            liveChatClosed = false,
            liveChatMessages = emptyList(),
            liveChatLoading = false,
            liveChatSubscribed = false,
            liveChatError = null,
            activeLiveSession = null,
            ticketTopic = null,
            activeTicket = null,
            ticketMessages = emptyList(),
            ticketError = null,
        )
    }

    // ── Async support tickets ──

    fun openMyTickets() {
        val uid = _state.value.userId ?: return
        _state.value = _state.value.copy(supportView = SupportView.MyTickets, ticketError = null)
        viewModelScope.launch {
            runCatching { repo.fetchMyTickets(uid) }
                .onSuccess { list -> _state.value = _state.value.copy(tickets = list) }
                .onFailure { e ->
                    _state.value = _state.value.copy(
                        ticketError = e.message ?: "Δεν φορτώθηκαν τα αιτήματα",
                    )
                }
        }
    }

    /** Create the ticket and jump straight into its thread. */
    fun submitTicket(description: String) {
        val uid = _state.value.userId ?: return
        val topic = _state.value.ticketTopic ?: return
        val trimmed = description.trim()
        if (trimmed.isEmpty() || _state.value.ticketPending) return
        viewModelScope.launch {
            _state.value = _state.value.copy(ticketPending = true, ticketError = null)
            runCatching {
                repo.createTicket(uid, topic, trimmed, _state.value.trackingOrder?.order?.id)
                repo.fetchMyTickets(uid)
            }.onSuccess { list ->
                val created = list.firstOrNull()
                _state.value = _state.value.copy(
                    ticketPending = false,
                    tickets = list,
                    activeTicket = created,
                    ticketTopic = null,
                    supportView = SupportView.Ticket,
                )
                if (created != null) openTicketThread(created)
            }.onFailure { e ->
                _state.value = _state.value.copy(
                    ticketPending = false,
                    ticketError = e.message ?: "Αποτυχία υποβολής",
                )
            }
        }
    }

    fun openTicket(ticket: SupportTicketRow) {
        _state.value = _state.value.copy(
            activeTicket = ticket,
            supportView = SupportView.Ticket,
            ticketError = null,
        )
        openTicketThread(ticket)
    }

    private fun openTicketThread(ticket: SupportTicketRow) {
        ticketJob?.cancel()
        _state.value = _state.value.copy(ticketLoading = true)
        viewModelScope.launch {
            runCatching { repo.fetchTicketMessages(ticket.id) }
                .onSuccess { msgs ->
                    _state.value = _state.value.copy(ticketMessages = msgs, ticketLoading = false)
                }
                .onFailure { e ->
                    _state.value = _state.value.copy(
                        ticketLoading = false,
                        ticketError = e.message ?: "Δεν φορτώθηκε το ticket",
                    )
                }
        }
        val uid = _state.value.userId ?: return
        ticketJob = viewModelScope.launch {
            runCatching { repo.subscribeTicketMessages(ticket.id) }
                .onSuccess { flow -> flow.collect { _ -> refreshTicketMessages(ticket.id) } }
        }
    }

    fun sendTicketMessage(text: String) {
        val uid = _state.value.userId ?: return
        val ticketId = _state.value.activeTicket?.id ?: return
        val trimmed = text.trim()
        if (trimmed.isEmpty()) return
        viewModelScope.launch {
            runCatching { repo.sendTicketMessage(ticketId, uid, trimmed) }
                .onSuccess { refreshTicketMessages(ticketId) }
                .onFailure { e ->
                    _state.value = _state.value.copy(
                        ticketError = e.message ?: "Αποτυχία αποστολής",
                    )
                }
        }
    }

    private fun refreshTicketMessages(ticketId: String) {
        val uid = _state.value.userId ?: return
        viewModelScope.launch {
            runCatching { repo.fetchTicketMessages(ticketId) }
                .onSuccess { msgs -> _state.value = _state.value.copy(ticketMessages = msgs) }
            runCatching { repo.fetchMyTickets(uid) }
                .onSuccess { list ->
                    val activeId = _state.value.activeTicket?.id
                    _state.value = _state.value.copy(
                        tickets = list,
                        activeTicket = list.firstOrNull { it.id == activeId } ?: _state.value.activeTicket,
                    )
                }
        }
    }

    private fun cancelTicketSubscriptions() {
        ticketJob?.cancel()
        ticketJob = null
        viewModelScope.launch {
            runCatching { repo.unsubscribeTickets() }
        }
    }


    private fun filterLiveChatMessages(msgs: List<LiveChatMessageRow>): List<LiveChatMessageRow> {
        val since = liveChatSinceIso ?: return msgs
        return msgs.filter { m ->
            val created = m.created_at ?: return@filter true
            created >= since
        }
    }

    private fun openLiveChat(loadHistory: Boolean = true) {
        val uid = _state.value.userId ?: return
        if (loadHistory) {
            liveChatSinceIso = null
        } else {
            // Cut off old messages from previous closed sessions
            liveChatSinceIso = java.time.Instant.now().toString()
        }
        val keepClosed = _state.value.liveChatClosed
        _state.value = _state.value.copy(
            liveChatLoading = loadHistory,
            liveChatError = null,
            liveChatClosed = keepClosed,
        )
        if (loadHistory) {
            fetchLiveChatHistory()
        } else {
            _state.value = _state.value.copy(liveChatMessages = emptyList(), liveChatLoading = false)
        }
        startLiveChatSubscription(uid)
    }

    /** Load the full past conversation so the customer keeps their history. */
    private fun fetchLiveChatHistory() {
        val uid = _state.value.userId ?: return
        viewModelScope.launch {
            runCatching { repo.fetchLiveChat(uid) }
                .onSuccess { msgs ->
                    _state.value = _state.value.copy(
                        liveChatMessages = filterLiveChatMessages(msgs),
                        liveChatLoading = false,
                        liveChatError = null,
                    )
                }
                .onFailure { e ->
                    _state.value = _state.value.copy(
                        liveChatLoading = false,
                        liveChatError = e.message ?: "Δεν συνδέθηκε το chat",
                    )
                }
        }
    }

    fun sendLiveChatMessage(text: String) {
        val uid = _state.value.userId ?: return
        val trimmed = text.trim()
        if (trimmed.isEmpty()) return
        if (_state.value.liveChatClosed) {
            _state.value = _state.value.copy(liveChatError = tr("Η συνομιλία έκλεισε από την υποστήριξη"))
            return
        }
        viewModelScope.launch {
            runCatching { repo.sendLiveChatMessage(uid, uid, trimmed, _state.value.liveChatTopic, _state.value.supportOrderId) }
                .onSuccess { refreshLiveChat(uid) }
                .onFailure { e ->
                    _state.value = _state.value.copy(
                        liveChatError = e.message ?: "Αποτυχία αποστολής",
                    )
                }
        }
    }

    private fun startLiveChatSubscription(customerId: String) {
        liveChatJob?.cancel()
        liveChatJob = viewModelScope.launch {
            runCatching {
                val flow = repo.subscribeLiveChat(customerId)
                _state.value = _state.value.copy(liveChatSubscribed = true, liveChatError = null)
                flow.collect { _ -> refreshLiveChat(customerId) }
            }.onFailure { e ->
                _state.value = _state.value.copy(
                    liveChatSubscribed = false,
                    liveChatError = e.message ?: "Δεν συνδέθηκε το chat",
                )
            }
        }
        liveChatSessionJob?.cancel()
        liveChatSessionJob = viewModelScope.launch {
            runCatching {
                val flow = repo.subscribeLiveChatSessions(customerId)
                flow.collect { _ ->
                    val session = runCatching { repo.getMyLiveChatSession() }.getOrNull()
                    if (session != null) {
                        // Prefer open; if server still reports closed while user is on Topics, ignore
                        val isClosed = session.status == "closed"
                        if (isClosed) {
                            // Support closed the chat — reset so next topic starts a NEW session
                            if (_state.value.supportView == SupportView.Live ||
                                _state.value.activeLiveSession?.id == session.id
                            ) {
                                startNewLiveConversation()
                                _state.value = _state.value.copy(
                                    liveChatClosed = true,
                                    supportView = SupportView.Topics,
                                    info = tr("Η υποστήριξη έκλεισε τη συνομιλία. Διάλεξε νέο θέμα για νέα συνομιλία."),
                                )
                            }
                            return@collect
                        }
                        _state.value = _state.value.copy(
                            liveChatSessionId = session.id,
                            liveChatClosed = false,
                            liveChatTopic = session.topic?.takeIf { it.isNotBlank() } ?: _state.value.liveChatTopic,
                            activeLiveSession = session,
                        )
                    }
                }
            }
        }
    }

    private fun refreshLiveChat(customerId: String) {
        viewModelScope.launch {
            runCatching { repo.fetchLiveChat(customerId) }
                .onSuccess { msgs -> _state.value = _state.value.copy(liveChatMessages = filterLiveChatMessages(msgs)) }
        }
    }

    private fun closeLiveChat() {
        liveChatJob?.cancel()
        liveChatJob = null
        liveChatSessionJob?.cancel()
        liveChatSessionJob = null
        viewModelScope.launch {
            _state.value = _state.value.copy(
                liveChatMessages = emptyList(),
                liveChatLoading = false,
                liveChatSubscribed = false,
                liveChatError = null,
            )
        }
    }

    private fun todayKey(): String = java.time.LocalDate.now().toString()

    /** Bias the wheel toward nothing / small prizes so a 7% cut is not eaten. */
    private fun pickRareWheelIndex(size: Int): Int {
        if (size <= 1) return 0
        val roll = Random.nextDouble()
        return when {
            roll < 0.55 -> 5.coerceAtMost(size - 1)          // 5% or last slice
            roll < 0.80 -> 0                                 // 10%
            roll < 0.93 -> 1.coerceAtMost(size - 1)          // 15%
            roll < 0.98 -> 2.coerceAtMost(size - 1)          // 20%
            else -> 3.coerceAtMost(size - 1)                 // rare free delivery
        }
    }


    private fun canSpinToday(): Boolean {
        val prefs = getApplication<Application>().getSharedPreferences("fresh_customer", Context.MODE_PRIVATE)
        return prefs.getString("wheel_last_spin_day", null) != todayKey()
    }

    private fun canClaimCardToday(): Boolean {
        val prefs = getApplication<Application>().getSharedPreferences("fresh_customer", Context.MODE_PRIVATE)
        return prefs.getString("card_claim_day", null) != todayKey()
    }

    private fun persistSpinDay() {
        getApplication<Application>().getSharedPreferences("fresh_customer", Context.MODE_PRIVATE)
            .edit().putString("wheel_last_spin_day", todayKey()).apply()
    }

    private fun persistCardClaimDay() {
        getApplication<Application>().getSharedPreferences("fresh_customer", Context.MODE_PRIVATE)
            .edit().putString("card_claim_day", todayKey()).apply()
    }

    /**
     * Once per calendar day, under the promo card, roll which game appears:
     *   - 30% lucky wheel (roulette)
     *   - 40% mystery cards
     *   - 30% nothing
     * Exactly one game at a time. If it appears, it stays for [GAME_SHOW_WINDOW_MS]
     * (15 minutes), then hides until the next day's roll.
     */
    private fun rollDailyGameShow(): Boolean {
        val prefs = getApplication<Application>().getSharedPreferences("fresh_customer", Context.MODE_PRIVATE)
        val day = todayKey()
        val key = "daily_game_show_$day"
        val untilKey = "daily_game_until_$day"
        if (prefs.contains(key)) {
            val until = prefs.getLong(untilKey, 0L)
            if (until > 0L && System.currentTimeMillis() > until) return false
            return prefs.getBoolean(key, false)
        }
        // 7% store cut: show the game on ~30% of days so prizes stay rare.
        val show = Random.nextDouble() < 0.30
        val until = if (show) System.currentTimeMillis() + GAME_SHOW_WINDOW_MS else 0L
        prefs.edit().putBoolean(key, show).putLong(untilKey, until).apply()
        if (show) gameShowUntilMs = until
        return show
    }

    /** Seconds until local midnight — drives the daily game-cycle countdown. */
    private fun secondsToMidnight(): Int =
        java.time.Duration.between(
            java.time.LocalDateTime.now(),
            java.time.LocalDate.now().plusDays(1).atStartOfDay(),
        ).seconds.toInt().coerceAtLeast(1)

    /** Deadline of the currently-won prize (10 minutes after it was claimed), or 0 if none. */
    private fun gameDealDeadlineMs(): Long {
        val prefs = getApplication<Application>().getSharedPreferences("fresh_customer", Context.MODE_PRIVATE)
        val wonAt = prefs.getLong("won_at", 0L)
        return if (wonAt > 0L) wonAt + GAME_DEAL_WINDOW_MS else 0L
    }

    private fun persistWonAt() {
        getApplication<Application>().getSharedPreferences("fresh_customer", Context.MODE_PRIVATE)
            .edit().putLong("won_at", System.currentTimeMillis()).apply()
    }

    private fun clearWonAt() {
        getApplication<Application>().getSharedPreferences("fresh_customer", Context.MODE_PRIVATE)
            .edit().remove("won_at").apply()
    }

    private fun startGameTicker() {
        gameTickerJob?.cancel()
        gameTickerJob = viewModelScope.launch {
            while (true) {
                delay(1_000)
                val s = _state.value
                if (!s.signedIn) continue
                val now = System.currentTimeMillis()
                if (secondsToMidnight() <= 1) {
                    clearWonAt()
                    _state.value = s.copy(
                        dealSeconds = secondsToMidnight(),
                        spinning = false,
                        wheelPendingTarget = null,
                        spinLocked = !canSpinToday(),
                        wheelResult = null,
                        cardClaimed = false,
                        claimedCardIndex = null,
                        openedCards = emptySet(),
                        appliedDeal = null,
                        gameShow = if (s.gameEnabled) rollDailyGameShow() else false,
                    )
                    continue
                }
                // Countdown shown to the customer: a won prize expires 10 minutes after
                // it was claimed; before that the games visibility window.
                val dealDeadline = gameDealDeadlineMs()
                val countdownDeadline = if (dealDeadline > 0L) dealDeadline else gameShowUntilMs
                val remaining = if (countdownDeadline <= 0L) 1
                else ((countdownDeadline - now) / 1000).toInt().coerceAtLeast(1)
                val showExpired = gameShowUntilMs > 0L && now >= gameShowUntilMs
                if (showExpired) gameShowUntilMs = 0L
                var updated = s.copy(
                    dealSeconds = remaining,
                    gameShow = if (showExpired) false else s.gameShow,
                )
                val dealExpired = dealDeadline > 0L && now >= dealDeadline
                if (dealExpired) {
                    clearWonAt()
                    updated = updated.copy(
                        appliedDeal = null,
                        spinning = false,
                        wheelPendingTarget = null,
                        wheelResult = null,
                        cardClaimed = false,
                        claimedCardIndex = null,
                        openedCards = emptySet(),
                    )
                }
                _state.value = updated
            }
        }
    }

    private fun persistAdminState() {
        val s = _state.value
        val sb = StringBuilder()
        s.cards.forEach { c ->
            sb.append(c.tag).append('|').append(c.name).append('|').append(c.prize).append('|').append(c.enabled).append('\n')
        }
        getApplication<Application>().getSharedPreferences("fresh_customer", Context.MODE_PRIVATE)
            .edit()
            .putString("game_active", s.gameActive)
            .putString("game_cards", sb.toString())
            .apply()
    }

    private fun loadAdminState() {
        val prefs = getApplication<Application>().getSharedPreferences("fresh_customer", Context.MODE_PRIVATE)
        val active = prefs.getString("game_active", null)
        val raw = prefs.getString("game_cards", null) ?: return
        val cards = raw.split('\n').mapNotNull { line ->
            val p = line.split('|')
            if (p.size < 4) return@mapNotNull null
            MysteryCardDef(tag = p[0], name = p[1], prize = p[2], enabled = p[3].toBoolean())
        }
        if (cards.isNotEmpty()) {
            _state.value = _state.value.copy(
                cards = cards,
                gameActive = active ?: _state.value.gameActive,
            )
        }
    }

    private fun haversineKm(lat1: Double, lon1: Double, lat2: Double, lon2: Double): Double {
        val r = 6371.0
        val dLat = Math.toRadians(lat2 - lat1)
        val dLon = Math.toRadians(lon2 - lon1)
        val a = sin(dLat / 2) * sin(dLat / 2) +
            cos(Math.toRadians(lat1)) * cos(Math.toRadians(lat2)) *
            sin(dLon / 2) * sin(dLon / 2)
        return r * 2 * atan2(sqrt(a), sqrt(1 - a))
    }

    override fun onCleared() {
        stopNetworkMonitor()
        PushTokenHolder.listener = null
        gameTickerJob?.cancel()
        liveChatJob?.cancel()
        liveChatSessionJob?.cancel()
        ticketJob?.cancel()
        searchJob?.cancel()
        super.onCleared()
    }
}


private fun userFacingError(e: Throwable, fallback: String): String {
    val m = e.message.orEmpty()
    val lower = m.lowercase()
    val dump = m.length > 180 || "headers:" in lower || "http method" in lower ||
        "authorization" in lower || "apikey" in lower || "bearer " in lower || "supabase.co" in lower
    return if (dump || m.isBlank()) fallback else m.take(160)
}


/** Greek label for a support topic key (used in the first chat message). */
internal fun supportTopicLabel(key: String?): String = when (key) {
    "late_delivery" -> "Αργεί η παραγγελία"
    "missing_items" -> "Λείπει προϊόν"
    "wrong_order" -> "Λάθος προϊόν"
    "quality" -> "Πρόβλημα με το φαγητό"
    "refund", "payment" -> "Χρέωση ή επιστροφή χρημάτων"
    "cancel_order" -> "Θέλω να ακυρώσω"
    "address_issue" -> "Διεύθυνση"
    "account" -> "Λογαριασμός"
    "app_issue" -> "Πρόβλημα στην εφαρμογή"
    else -> "Άλλο"
}
