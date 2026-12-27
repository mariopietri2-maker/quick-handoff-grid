@file:OptIn(
    androidx.compose.foundation.ExperimentalFoundationApi::class,
    androidx.compose.material3.ExperimentalMaterial3Api::class,
)
package com.freshdelivery.nativecustomer.ui

import androidx.compose.foundation.Image
import androidx.compose.ui.res.painterResource
import com.freshdelivery.nativecustomer.R
import com.freshdelivery.nativecustomer.i18n.tr
import com.freshdelivery.nativecustomer.i18n.trf
import com.freshdelivery.nativecustomer.ui.theme.FreshWarnBg
import com.freshdelivery.nativecustomer.ui.theme.FreshCream
import com.freshdelivery.nativecustomer.ui.theme.FreshTealSoft
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.outlined.AccountCircle
import androidx.compose.material.icons.outlined.RateReview
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.ChevronRight
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.AccountBalanceWallet
import androidx.compose.material.icons.outlined.CreditCard
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.DirectionsBike
import androidx.compose.material.icons.outlined.Storefront
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.Headset
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.LocalOffer
import androidx.compose.material.icons.outlined.LocationOn
import androidx.compose.material.icons.outlined.Logout
import androidx.compose.material.icons.outlined.Map
import androidx.compose.material.icons.outlined.MyLocation
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material.icons.outlined.Receipt
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.Remove
import androidx.compose.material.icons.outlined.Restaurant
import androidx.compose.material.icons.outlined.RestaurantMenu
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.SearchOff
import androidx.compose.material.icons.outlined.History
import androidx.compose.material.icons.outlined.ShoppingBag
import androidx.compose.material.icons.outlined.Star
import androidx.compose.material.icons.outlined.Store
import androidx.compose.material.icons.outlined.Timer
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material.icons.outlined.Wallet
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.pulltorefresh.rememberPullToRefreshState
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.zIndex
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import coil.request.ImageRequest
import com.freshdelivery.nativecustomer.data.isCustomBuild
import com.freshdelivery.nativecustomer.data.modifierGroupNeeds
import com.freshdelivery.nativecustomer.data.modifierGroupTitle
import com.freshdelivery.nativecustomer.data.CustomerTab
import com.freshdelivery.nativecustomer.data.MenuItemRow
import com.freshdelivery.nativecustomer.data.OrderUi
import com.freshdelivery.nativecustomer.data.SavedAddressRow
import com.freshdelivery.nativecustomer.data.StoreRating
import com.freshdelivery.nativecustomer.data.StoreRow
import com.freshdelivery.nativecustomer.data.GrowthAction
import com.freshdelivery.nativecustomer.ui.map.MapMarker
import com.freshdelivery.nativecustomer.ui.map.MapboxView
import com.freshdelivery.nativecustomer.ui.theme.FreshAmber
import com.freshdelivery.nativecustomer.ui.theme.FreshBg
import com.freshdelivery.nativecustomer.ui.theme.FreshChip
import com.freshdelivery.nativecustomer.ui.theme.FreshDivider
import com.freshdelivery.nativecustomer.ui.theme.FreshGreen
import com.freshdelivery.nativecustomer.ui.theme.FreshGreenDark
import com.freshdelivery.nativecustomer.ui.theme.FreshGreenSoft
import com.freshdelivery.nativecustomer.ui.theme.FreshInk
import com.freshdelivery.nativecustomer.ui.theme.FreshMuted
import com.freshdelivery.nativecustomer.ui.theme.FreshRose
import com.freshdelivery.nativecustomer.ui.theme.FreshRoseSoft
import com.freshdelivery.nativecustomer.ui.theme.FreshSurface
import com.freshdelivery.nativecustomer.ui.theme.FreshGreenDark
import com.freshdelivery.nativecustomer.ui.theme.FreshViolet
import com.freshdelivery.nativecustomer.ui.theme.FreshVioletSoft
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.LocalDateTime
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

private val FreshGradient = Brush.horizontalGradient(listOf(FreshGreen, FreshViolet))
private val FreshChipGradient = Brush.horizontalGradient(listOf(FreshChip, FreshChip))


private fun userFacingMessage(raw: String): String {
    val lower = raw.lowercase()
    val looksLikeRequest = raw.length > 180 ||
        "headers:" in lower ||
        "http method" in lower ||
        "authorization" in lower ||
        "apikey" in lower ||
        "bearer " in lower ||
        "supabase.co" in lower ||
        "postgrest" in lower ||
        "jwt" in lower ||
        "row level security" in lower ||
        "rls" in lower ||
        raw.startsWith("http")
    if (looksLikeRequest) return tr("Προσωρινό πρόβλημα σύνδεσης. Δοκίμασε ξανά.")
    if ("refreshorders" in lower || "fetchorders" in lower || "orders" in lower && "fail" in lower) {
        return tr("Δεν ήταν δυνατή η ανανέωση παραγγελιών. Δοκίμασε ξανά.")
    }
    if ("fetchstores" in lower || "refreshstores" in lower) {
        return tr("Δεν ήταν δυνατή η φόρτωση καταστημάτων. Δοκίμασε ξανά.")
    }
    // Drop empty / noise
    val trimmed = raw.trim()
    if (trimmed.isEmpty() || trimmed.equals("null", ignoreCase = true)) return ""
    return trimmed.take(160)
}

@Composable
fun CustomerShell(
    state: CustomerUiState,
    onTab: (CustomerTab) -> Unit,
    onOpenStore: (StoreRow) -> Unit,
    onOpenStoreHighlight: (String, String?) -> Unit = { _, _ -> },
    onCloseStore: () -> Unit,
    onToggleFavorite: (String) -> Unit = {},
    onAddToCart: (MenuItemRow) -> Unit,
    onConfirmModifiers: (MenuItemRow, List<com.freshdelivery.nativecustomer.data.MenuModifierRow>) -> Unit = { _, _ -> },
    onDismissModifiers: () -> Unit = {},
    onSubmitReview: (String, String, Int, String) -> Unit = { _, _, _, _ -> },
    onReorderOrder: (String, String) -> Unit = { _, _ -> },
    onLoadTrackingItems: (String) -> Unit = {},
    onUpdateQty: (String, Int) -> Unit,
    onSetCartLineNote: (String, String) -> Unit = { _, _ -> },
    onToggleCart: (Boolean) -> Unit,
    onSetDelivery: (String, Double?, Double?) -> Unit,
    onSaveAddress: () -> Unit = {},
    onSetNotes: (String) -> Unit,
    onSetDoorbell: (String) -> Unit = {},
    onSetTip: (Double) -> Unit,
    onSetPayment: (String) -> Unit,
    onPromoCodeInput: (String) -> Unit = {},
    onApplyPromoCode: () -> Unit = {},
    onClearPromoCode: () -> Unit = {},
    onClearCart: () -> Unit = {},
    onRefreshSavedCards: () -> Unit = {},
    onOpenPayments: () -> Unit = {},
    onClosePayments: () -> Unit = {},
    onSelectSupportOrder: (String?) -> Unit = {},
    onRedeemPoints: () -> Unit = {},
    onUsePointsCoupon: (String) -> Unit = {},
    onHelpWithOrder: (String) -> Unit = {},
    onOpenFeedback: () -> Unit = {},
    onCloseFeedback: () -> Unit = {},
    onSubmitFeedback: (Int?, String, String) -> Unit = { _, _, _ -> },
    onAddCard: () -> Unit = {},
    onPlaceOrder: () -> Unit,
    onTrack: (OrderUi?) -> Unit,
    onPayOrder: (String) -> Unit = {},
    onPayCashInstead: (String) -> Unit = {},
    onCancelUnpaid: (String) -> Unit = {},
    onToggleOrderDetail: (String?) -> Unit = {},
    onRefresh: () -> Unit,
    onSignOut: () -> Unit,
    onDeleteAccount: () -> Unit = {},
    onSearch: (String) -> Unit = {},
    onUseLocation: () -> Unit = {},
    onGeocode: (String) -> Unit = {},
    onAddressQuery: (String) -> Unit = {},
    onPickSuggestion: (AddressSuggestion) -> Unit = {},
    onClearSuggestions: () -> Unit = {},
    onSelectSaved: (SavedAddressRow) -> Unit = {},
    onDeleteSaved: (String) -> Unit = {},
    onSetDefaultSaved: (String) -> Unit = {},
    onSetSaveLabel: (String) -> Unit = {},
    onSaveProfile: (String, String) -> Unit = { _, _ -> },
    onClearMessages: () -> Unit = {},
    onSpinWheel: () -> Unit = {},
    onOpenCard: (Int) -> Unit = {},
    onGameSelect: (String) -> Unit = {},
    onCardToggle: (Int, Boolean) -> Unit = { _, _ -> },
    onCardPrize: (Int, String) -> Unit = { _, _ -> },
    onToggleAdmin: (Boolean) -> Unit = {},
    onOpenSupport: () -> Unit = {},
    onCloseSupport: () -> Unit = {},
    onSelectSupportTopic: (String) -> Unit = {},
    onClearSupportTopic: () -> Unit = {},
    onResumeLive: () -> Unit = {},
    onOpenPastSession: (com.freshdelivery.nativecustomer.data.LiveChatSessionRow) -> Unit = {},
    onSendLiveChat: (String) -> Unit = {},
    onShowMyTickets: () -> Unit = {},
    onOpenTicket: (com.freshdelivery.nativecustomer.data.SupportTicketRow) -> Unit = {},
    onSubmitTicket: (String) -> Unit = {},
    onSendTicket: (String) -> Unit = {},
) {
    val snackbar = remember { SnackbarHostState() }
    var addressOpen by remember { mutableStateOf(false) }
    LaunchedEffect(state.info, state.error) {
        val raw = state.error ?: state.info
        val msg = raw?.let { userFacingMessage(it) }?.trim().orEmpty()
        if (msg.isNotBlank()) {
            snackbar.showSnackbar(
                msg,
                duration = if (msg.length > 60) {
                    androidx.compose.material3.SnackbarDuration.Long
                } else {
                    androidx.compose.material3.SnackbarDuration.Short
                },
            )
        }
        // Always clear so a failed background refresh cannot re-fire the banner.
        if (raw != null) onClearMessages()
    }
    // System back: close overlays / leave store / leave non-Home tabs — never exit until Home root.
    val onNonRootScreen = addressOpen ||
        state.showCart ||
        state.selectedStore != null ||
        state.adminOpen ||
        state.supportOpen ||
        state.feedbackOpen ||
        state.tab != CustomerTab.Home
    BackHandler(enabled = onNonRootScreen) {
        when {
            addressOpen -> addressOpen = false
            state.supportOpen -> onCloseSupport()
            state.feedbackOpen -> onCloseFeedback()
            state.adminOpen -> onToggleAdmin(false)
            state.showCart -> onToggleCart(false)
            state.selectedStore != null -> onCloseStore()
            state.tab == CustomerTab.Track -> onTab(CustomerTab.Orders)
            state.tab != CustomerTab.Home -> onTab(CustomerTab.Home)
        }
    }
    val exitCtx = androidx.compose.ui.platform.LocalContext.current
    var lastBackPress by remember { mutableStateOf(0L) }
    BackHandler(enabled = !onNonRootScreen) {
        val now = System.currentTimeMillis()
        if (now - lastBackPress < 2000L) {
            (exitCtx as? android.app.Activity)?.finish()
        } else {
            lastBackPress = now
            android.widget.Toast.makeText(exitCtx, tr("Πάτα ξανά για έξοδο"), android.widget.Toast.LENGTH_SHORT).show()
        }
    }
    if (addressOpen) {
        AddressPickerScreen(
            state = state,
            onBack = { addressOpen = false },
            onSetDelivery = onSetDelivery,
            onUseLocation = onUseLocation,
            onGeocode = onGeocode,
            onAddressQuery = onAddressQuery,
            onPickSuggestion = onPickSuggestion,
            onSaveAddress = onSaveAddress,
            onSelectSaved = onSelectSaved,
            onDeleteSaved = onDeleteSaved,
            onSetDefaultSaved = onSetDefaultSaved,
            onSetSaveLabel = onSetSaveLabel,
            snackbar = snackbar,
        )
        return
    }
    if (state.supportOpen) {
        SupportScreen(
            state = state,
            onBack = onCloseSupport,
            onSend = onSendLiveChat,
            onSelectTopic = onSelectSupportTopic,
            onClearTopic = onClearSupportTopic,
            onResumeLive = onResumeLive,
            onOpenPastSession = onOpenPastSession,
            onShowMyTickets = onShowMyTickets,
            onOpenTicket = onOpenTicket,
            onSubmitTicket = onSubmitTicket,
            onSendTicket = onSendTicket,
            onSelectOrder = onSelectSupportOrder,
            snackbar = snackbar,
        )
        return
    }
    if (state.feedbackOpen) {
        FeedbackScreen(state = state, onBack = onCloseFeedback, onSubmit = onSubmitFeedback)
        return
    }
    if (state.paymentsOpen) {
        PaymentMethodsScreen(
            state = state,
            onBack = onClosePayments,
            onAddCard = onAddCard,
        )
        return
    }
    if (state.showCart) {
        CartCheckoutScreen(
            state, snackbar, { onToggleCart(false) }, onUpdateQty, onSetCartLineNote, onSetDelivery,
            onSetNotes, onSetDoorbell, onSetTip, onSetPayment, onPlaceOrder, onUseLocation, onGeocode, onPickSuggestion,
            onPromoCodeInput, onApplyPromoCode, onClearPromoCode,
            onClearCart,
            onRefreshSavedCards,
        )
        return
    }

    // Modifier picker above store menu (was after early return → only showed after exit)
    state.modifierPickerItem?.let { item ->
        // A new window for every dish of an old order that needs a choice.
        androidx.compose.runtime.key(item.id, state.reorderPicks.size) {
            ModifierPickerDialog(
                item = item,
                modifiers = state.menuModifiers[item.id].orEmpty(),
                preselected = state.reorderPicks.firstOrNull()?.options.orEmpty(),
                quantity = state.reorderPicks.firstOrNull()?.quantity ?: 1,
                onDismiss = onDismissModifiers,
                onConfirm = { selected -> onConfirmModifiers(item, selected) },
            )
        }
    }

    if (state.adminOpen) {
        AdminPanel(
            state = state,
            onGameSelect = onGameSelect,
            onCardToggle = onCardToggle,
            onCardPrize = onCardPrize,
            onClose = { onToggleAdmin(false) },
            snackbar = snackbar,
        )
        return
    }

    val tabs = listOf(
        Triple(CustomerTab.Home, tr("Αρχική"), Icons.Outlined.Home),
        Triple(CustomerTab.Browse, tr("Αναζήτηση"), Icons.Outlined.Search),
        Triple(CustomerTab.Orders, tr("Παραγγελίες"), Icons.Outlined.Receipt),
        Triple(CustomerTab.Profile, tr("Λογαριασμός"), Icons.Outlined.AccountCircle),
    )

    Scaffold(
        containerColor = FreshBg,
        contentWindowInsets = WindowInsets(0, 0, 0, 0),
        snackbarHost = { SnackbarHost(snackbar) },
        bottomBar = {
            Column {
                if (state.cartCount > 0 && state.selectedStore == null && (state.tab == CustomerTab.Home || state.tab == CustomerTab.Browse)) {
                    FreshCartBar(
                        count = state.cartCount,
                        total = state.cartSubtotal,
                        minOrder = (state.stores.find { it.id == state.cartStoreId } ?: state.selectedStore)?.min_order_amount ?: 0.0,
                        onClick = { onToggleCart(true) },
                    )
                }
                NavigationBar(
                    containerColor = FreshSurface,
                    tonalElevation = 0.dp,
                    windowInsets = WindowInsets.navigationBars,
                    modifier = Modifier
                        .zIndex(20f)
                        .shadow(10.dp, RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp))
                        .border(
                            width = 0.5.dp,
                            color = FreshDivider,
                            shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp),
                        ),
                ) {
                    tabs.forEach { (tab, label, icon) ->
                        // Track is not a bottom tab — highlight Παραγγελίες while tracking
                        val selected = when {
                            state.tab == CustomerTab.Track && tab == CustomerTab.Orders -> true
                            state.tab == tab -> true
                            else -> false
                        }
                        NavigationBarItem(
                            selected = selected,
                            alwaysShowLabel = true,
                            onClick = {
                                // Always navigate (including re-tap Home to close store / leave Track)
                                onTab(tab)
                            },
                            icon = {
                                val activeOrders = state.activeOrders.size
                                Box {
                                    Icon(
                                        icon as ImageVector,
                                        contentDescription = label,
                                        modifier = Modifier.size(24.dp),
                                    )
                                    if (tab == CustomerTab.Orders && activeOrders > 0) {
                                        Surface(
                                            color = FreshGreen,
                                            shape = CircleShape,
                                            modifier = Modifier.align(Alignment.TopEnd).offset(x = 6.dp, y = (-4).dp),
                                        ) {
                                            Text(
                                                if (activeOrders > 9) "9+" else "$activeOrders",
                                                color = Color.White,
                                                fontSize = 9.sp,
                                                fontWeight = FontWeight.Bold,
                                                modifier = Modifier.padding(horizontal = 5.dp, vertical = 1.dp),
                                            )
                                        }
                                    }
                                }
                            },
                            label = {
                                Text(
                                    label,
                                    fontSize = 11.sp,
                                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal,
                                )
                            },
                            colors = NavigationBarItemDefaults.colors(
                                selectedIconColor = FreshGreen,
                                selectedTextColor = FreshInk,
                                unselectedIconColor = FreshMuted,
                                unselectedTextColor = FreshMuted,
                                indicatorColor = FreshGreenSoft,
                            ),
                        )
                    }
                }
            }
        },
    ) { padding ->
        Box(Modifier.padding(padding).fillMaxSize()) {
            if (state.selectedStore != null) {
                CleanMenuScreen(
                    state = state,
                    onBack = onCloseStore,
                    onAdd = onAddToCart,
                    onOpenCart = { onToggleCart(true) },
                    isFavorite = state.favoriteStoreIds.contains(state.selectedStore!!.id),
                    onToggleFavorite = { onToggleFavorite(state.selectedStore!!.id) },
                )
            } else when (state.tab) {
                CustomerTab.Home -> CleanHomeTab(
                    state = state,
                    onOpenStore = onOpenStore,
                    onEditAddress = { addressOpen = true; onClearSuggestions() },
                    onRefresh = onRefresh,
                    onOpenCart = { onToggleCart(true) },
                    onOpenStoreHighlight = onOpenStoreHighlight,
                    onSearch = onSearch,
                    onUseLocation = onUseLocation,
                    onTab = onTab,
                    onToggleFavorite = onToggleFavorite,
                )
                CustomerTab.Browse -> BrowseTab(
                    state = state,
                    onSearch = onSearch,
                    onOpenStore = onOpenStore,
                    onBackToHome = { onTab(CustomerTab.Home) },
                    onOpenCart = { onToggleCart(true) },
                    onToggleFavorite = onToggleFavorite,
                )
                CustomerTab.Orders -> OrdersTab(
                    state = state,
                    onTrack = onTrack,
                    onToggleOrderDetail = onToggleOrderDetail,
                    onRefresh = onRefresh,
                    onSubmitReview = onSubmitReview,
                    onBackToHome = { onTab(CustomerTab.Home) },
                    onReorderStore = { storeId ->
                        state.stores.firstOrNull { it.id == storeId }?.let { onOpenStore(it) }
                    },
                    onReorderOrder = onReorderOrder,
                    onPayOrder = onPayOrder,
                    onPayCashInstead = onPayCashInstead,
                    onCancelUnpaid = onCancelUnpaid,
                )
                CustomerTab.Track -> TrackTab(
                    state,
                    onRefresh = onRefresh,
                    onPay = onPayOrder,
                    onPayCashInstead = onPayCashInstead,
                    onCancelUnpaid = onCancelUnpaid,
                    onGoOrders = { onTab(CustomerTab.Orders) },
                    onGoHome = { onTab(CustomerTab.Home) },
                    onReorderOrder = onReorderOrder,
                    onLoadItems = onLoadTrackingItems,
                    onHelp = onHelpWithOrder,
                )
                CustomerTab.Profile -> ProfileTab(state, onSaveProfile, onSignOut, onOpenSupport, onOpenPayments = onOpenPayments, onBackToHome = { onTab(CustomerTab.Home) }, onDeleteAccount = onDeleteAccount, onOpenFeedback = onOpenFeedback, onGoOrders = { onTab(CustomerTab.Orders) }, onRedeemPoints = onRedeemPoints, onUsePointsCoupon = onUsePointsCoupon)
            }
        }
    }
}

// FreshCartBar extracted to FreshCartBar.kt

// StoreHeroImage extracted to StoreHeroImage.kt


// FreshFilterChip extracted


@Composable
private fun FreshStoreCard(
    store: StoreRow,
    onClick: () -> Unit,
    rating: StoreRating? = null,
    isFavorite: Boolean = false,
    deliveryLat: Double? = null,
    deliveryLng: Double? = null,
    onToggleFavorite: (() -> Unit)? = null,
    sponsoredLabel: String? = null,
    tags: List<com.freshdelivery.nativecustomer.data.StoreTag> = emptyList(),
) {
    val openNow = isStoreOpenNow(store)
    val active = store.is_active != false
    val badge = store.promo_badge?.trim().orEmpty()
    val avg = rating?.avg ?: 0.0
    val count = rating?.count ?: 0
    val ratingLabel = storeRatingOrNewLabel(avg, count, store)
    val eta = storeDeliveryEstimate(store, deliveryLat, deliveryLng)
    val dist = storeDistanceLabel(store, deliveryLat, deliveryLng)
    val feeLabel = storeDeliveryFeeLabel(store)
    val freeDelivery = store.covers_delivery_fee == true

    Column(
        Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 6.dp)
            .shadow(3.dp, RoundedCornerShape(20.dp))
            .clip(RoundedCornerShape(20.dp))
            .background(FreshSurface)
            .then(if (!active || !openNow) Modifier.graphicsLayer { alpha = 0.72f } else Modifier)
            .clickable(onClick = onClick),
    ) {
        Box(Modifier.fillMaxWidth().height(148.dp).clip(RoundedCornerShape(topStart = 16.dp, topEnd = 16.dp))) {
            StoreHeroImage(
                store.cover_image_url?.takeIf { it.isNotBlank() } ?: store.image_url,
                height = 148,
            )
            Surface(
                color = if (!active || !openNow) Color.Black.copy(alpha = 0.72f) else FreshGreen,
                shape = RoundedCornerShape(9.dp),
                modifier = Modifier.align(Alignment.TopStart).padding(10.dp),
            ) {
                Row(
                    Modifier.padding(horizontal = 9.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (active && openNow) {
                        Box(Modifier.size(6.dp).clip(CircleShape).background(FreshSurface))
                        Spacer(Modifier.width(5.dp))
                    }
                    Text(
                        when {
                            !active || !openNow -> storeClosedLabel(store)
                            else -> tr("Ανοιχτό")
                        },
                        color = Color.White,
                        fontWeight = FontWeight.Bold,
                        style = MaterialTheme.typography.labelSmall,
                        maxLines = 1,
                    )
                }
            }
            Surface(
                color = FreshSurface.copy(alpha = 0.92f),
                shape = CircleShape,
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .padding(10.dp)
                    .then(
                        if (onToggleFavorite != null) Modifier.clickable { onToggleFavorite.invoke() }
                        else Modifier,
                    ),
            ) {
                Icon(
                    if (isFavorite) Icons.Filled.Favorite else Icons.Outlined.FavoriteBorder,
                    contentDescription = null,
                    tint = if (isFavorite) FreshRose else FreshMuted,
                    modifier = Modifier.padding(7.dp).size(18.dp),
                )
            }
            if (tags.isNotEmpty()) {
                StoreTagRow(tags, Modifier.align(Alignment.TopStart).padding(start = 10.dp, top = 40.dp, end = 56.dp))
            }
            if (!sponsoredLabel.isNullOrBlank()) {
                Surface(
                    color = FreshSurface.copy(alpha = 0.94f),
                    shape = RoundedCornerShape(9.dp),
                    modifier = Modifier.align(Alignment.TopStart).padding(start = 10.dp, top = 40.dp),
                ) {
                    Text(
                        sponsoredLabel,
                        color = FreshInk,
                        fontWeight = FontWeight.Bold,
                        style = MaterialTheme.typography.labelSmall,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                        maxLines = 1,
                    )
                }
            }
            if (badge.isNotEmpty()) {
                Surface(
                    color = Color(0xFFEA580C),
                    shape = RoundedCornerShape(9.dp),
                    modifier = Modifier.align(Alignment.BottomStart).padding(start = 68.dp, bottom = 14.dp, end = 10.dp),
                ) {
                    Text(
                        "🔥 $badge",
                        color = Color.White,
                        fontWeight = FontWeight.Bold,
                        style = MaterialTheme.typography.labelSmall,
                        modifier = Modifier.padding(horizontal = 9.dp, vertical = 4.dp),
                        maxLines = 1,
                    )
                }
            }
            // Rating, or «Νέο» only for stores created in the last 30 days — more prominent
            if (ratingLabel != null) {
                Surface(
                    color = FreshSurface,
                    shape = RoundedCornerShape(10.dp),
                    shadowElevation = 2.dp,
                    modifier = Modifier.align(Alignment.BottomEnd).padding(10.dp),
                ) {
                    Row(
                        Modifier.padding(horizontal = 8.dp, vertical = 5.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(Icons.Filled.Star, contentDescription = null, tint = FreshAmber, modifier = Modifier.size(14.dp))
                        Spacer(Modifier.width(4.dp))
                        Text(
                            ratingLabel,
                            color = FreshInk,
                            fontWeight = FontWeight.ExtraBold,
                            style = MaterialTheme.typography.labelMedium,
                        )
                        if (count > 0) {
                            Text(
                                " ($count)",
                                color = FreshMuted,
                                fontWeight = FontWeight.Medium,
                                style = MaterialTheme.typography.labelSmall,
                            )
                        }
                    }
                }
            }
            store.image_url?.takeIf { it.isNotBlank() }?.let { logo ->
                Surface(
                    shape = CircleShape,
                    color = FreshSurface,
                    shadowElevation = 4.dp,
                    modifier = Modifier.align(Alignment.BottomStart).padding(10.dp).size(48.dp),
                ) {
                    AsyncImage(
                        model = logo,
                        contentDescription = store.name,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize().padding(2.dp).clip(CircleShape),
                    )
                }
            }
        }
        Column(Modifier.padding(horizontal = 12.dp, vertical = 10.dp)) {
            Text(
                store.name ?: tr("Κατάστημα"),
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            store.tagline?.takeIf { it.isNotBlank() }?.let { tagline ->
                Text(
                    tagline,
                    style = MaterialTheme.typography.bodySmall,
                    color = FreshMuted,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(top = 2.dp),
                )
            }
            Spacer(Modifier.height(6.dp))
            Row(
                Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Surface(color = FreshGreenSoft, shape = RoundedCornerShape(8.dp)) {
                    Row(
                        Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(Icons.Outlined.Timer, contentDescription = null, tint = FreshGreenDark, modifier = Modifier.size(12.dp))
                        Spacer(Modifier.width(4.dp))
                        Text(eta, color = FreshGreenDark, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelMedium)
                    }
                }
                // One delivery chip only
                Surface(
                    color = if (freeDelivery) FreshGreenSoft else FreshChip,
                    shape = RoundedCornerShape(8.dp),
                ) {
                    Row(
                        Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        val deliveryChip = when {
                            freeDelivery -> tr("Δωρεάν")
                            !isPlatformFulfilment(store) -> tr("Παράδοση μαγαζιού")
                            else -> if (feeLabel.startsWith("€")) feeLabel else "Fresh2GO"
                        }
                        Text(
                            deliveryChip,
                            color = if (freeDelivery) FreshGreenDark else FreshInk,
                            fontWeight = FontWeight.Bold,
                            style = MaterialTheme.typography.labelSmall,
                            maxLines = 1,
                        )
                    }
                }
                if (dist != null) {
                    Surface(color = FreshChip, shape = RoundedCornerShape(12.dp)) {
                        Text(
                            dist,
                            color = FreshMuted,
                            fontWeight = FontWeight.SemiBold,
                            style = MaterialTheme.typography.labelMedium,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                        )
                    }
                }
                val minOrd = store.min_order_amount ?: 0.0
                if (minOrd > 0) {
                    Surface(color = FreshChip, shape = RoundedCornerShape(8.dp)) {
                        Text(
                            tr("Ελάχ. €%.0f").format(minOrd),
                            color = FreshInk,
                            fontWeight = FontWeight.SemiBold,
                            style = MaterialTheme.typography.labelSmall,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                        )
                    }
                }
            }
        }
    }
}



@Composable
private fun PaymentMethodsScreen(
    state: CustomerUiState,
    onBack: () -> Unit,
    onAddCard: () -> Unit,
) {
    Column(
        Modifier
            .fillMaxSize()
            .background(FreshBg)
            .statusBarsPadding()
            .navigationBarsPadding(),
    ) {
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(onClick = onBack) {
                Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = "Back", tint = FreshInk)
            }
            Text(tr("Τρόποι πληρωμής"), style = MaterialTheme.typography.titleLarge)
        }
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            if (!state.error.isNullOrBlank()) {
                Text(state.error!!, color = FreshRose, fontWeight = FontWeight.SemiBold)
            }
            if (!state.info.isNullOrBlank()) {
                Text(state.info!!, color = FreshGreenDark, fontWeight = FontWeight.Medium)
            }
            Text(
                tr("Μετρητά στο checkout. Εδώ αποθηκεύεις κάρτα για πιο γρήγορη πληρωμή."),
                color = FreshMuted,
                style = MaterialTheme.typography.bodySmall,
            )
            Text(
                tr("Αποθηκευμένες κάρτες"),
                fontWeight = FontWeight.Bold,
                style = MaterialTheme.typography.titleMedium,
            )
            if (state.savedCards.isEmpty()) {
                Text(tr("Δεν έχεις αποθηκευμένη κάρτα ακόμα."), color = FreshMuted)
            } else {
                state.savedCards.forEach { card ->
                    Surface(
                        color = FreshSurface,
                        shape = RoundedCornerShape(16.dp),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(
                            "${card.brand?.uppercase() ?: "Κάρτα"} ···· ${card.last4 ?: "••••"}" +
                                if (card.is_default == true) "  · προεπιλογή" else "",
                            modifier = Modifier.padding(16.dp),
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                }
            }
            Spacer(Modifier.height(8.dp))
            Button(
                onClick = onAddCard,
                enabled = !state.busy,
                modifier = Modifier.fillMaxWidth().height(52.dp),
                shape = RoundedCornerShape(26.dp),
                colors = ButtonDefaults.buttonColors(containerColor = FreshGreen),
            ) {
                if (state.busy) {
                    CircularProgressIndicator(color = Color.White, modifier = Modifier.size(22.dp))
                } else {
                    Icon(Icons.Outlined.CreditCard, contentDescription = null)
                    Spacer(Modifier.width(8.dp))
                    Text(tr("Προσθήκη κάρτας"), fontWeight = FontWeight.Bold)
                }
            }
            Text(
                tr("Η κάρτα αποθηκεύεται με ασφάλεια στη Stripe και χρησιμοποιείται στην επόμενη πληρωμή."),
                color = FreshMuted,
                style = MaterialTheme.typography.bodySmall,
            )
        }
    }
}

/** "Επίλεξε 1η πίτσα 30cm: BBQ · Πρόσθεσε τυριά: φέτα" → "1η πίτσα 30cm: BBQ · τυριά: φέτα". */
private fun shortOptions(label: String): String =
    label.replace(Regex("(^|· )(Επίλεξε|Διάλεξε|Πρόσθεσε)\\s+"), "$1")

@Composable
private fun CartCheckoutScreen(
    state: CustomerUiState,
    snackbar: SnackbarHostState,
    onBack: () -> Unit,
    onUpdateQty: (String, Int) -> Unit,
    onSetCartLineNote: (String, String) -> Unit = { _, _ -> },
    onSetDelivery: (String, Double?, Double?) -> Unit,
    onSetNotes: (String) -> Unit,
    onSetDoorbell: (String) -> Unit = {},
    onSetTip: (Double) -> Unit,
    onSetPayment: (String) -> Unit,
    onPlaceOrder: () -> Unit,
    onUseLocation: () -> Unit,
    onGeocode: (String) -> Unit,
    onPickSuggestion: (AddressSuggestion) -> Unit,
    onPromoCodeInput: (String) -> Unit = {},
    onApplyPromoCode: () -> Unit = {},
    onClearPromoCode: () -> Unit = {},
    onClearCart: () -> Unit = {},
    onRefreshSavedCards: () -> Unit = {},
) {
    var address by remember(state.deliveryAddress) { mutableStateOf(state.deliveryAddress) }
    var tipText by remember { mutableStateOf(state.tipAmount.toString()) }
    LaunchedEffect(Unit) { onRefreshSavedCards() }
    val fieldColors = OutlinedTextFieldDefaults.colors(
        focusedBorderColor = FreshGreen,
        focusedLabelColor = FreshGreen,
        cursorColor = FreshGreen,
        focusedContainerColor = FreshSurface,
        unfocusedContainerColor = FreshSurface,
    )
    Column(
        Modifier
            .fillMaxSize()
            .background(FreshBg)
            .statusBarsPadding()
            .navigationBarsPadding(),
    ) {
        Row(
            Modifier
                .fillMaxWidth()
                .padding(horizontal = 8.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(onClick = onBack) {
                Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = "Back", tint = FreshInk)
            }
            Column(Modifier.weight(1f)) {
                Text(tr("Καλάθι"), style = MaterialTheme.typography.titleLarge)
                Text(
                    trf("%s προϊόντα", state.cartCount),
                    color = FreshMuted,
                    style = MaterialTheme.typography.labelSmall,
                )
            }
            Surface(
                color = FreshGreenSoft,
                shape = RoundedCornerShape(10.dp),
            ) {
                Text(
                    state.cartStoreName ?: "",
                    color = FreshGreenDark,
                    fontWeight = FontWeight.SemiBold,
                    style = MaterialTheme.typography.labelMedium,
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                )
            }
        }
        LazyColumn(
            Modifier
                .weight(1f)
                .padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            if (state.cart.isEmpty()) {
                item {
                    Column(
                        Modifier
                            .fillMaxWidth()
                            .padding(vertical = 40.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Box(
                            Modifier
                                .size(88.dp)
                                .clip(CircleShape)
                                .background(FreshGreenSoft),
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(
                                Icons.Outlined.ShoppingBag,
                                contentDescription = null,
                                tint = FreshGreenDark,
                                modifier = Modifier.size(40.dp),
                            )
                        }
                        Spacer(Modifier.height(16.dp))
                        Text(
                            tr("Το καλάθι είναι άδειο"),
                            fontWeight = FontWeight.Bold,
                            style = MaterialTheme.typography.titleLarge,
                            color = FreshInk,
                        )
                        Spacer(Modifier.height(6.dp))
                        Text(
                            tr("Πρόσθεσε πιάτα από ένα κατάστημα για να συνεχίσεις."),
                            color = FreshMuted,
                            style = MaterialTheme.typography.bodyMedium,
                            textAlign = TextAlign.Center,
                            modifier = Modifier.padding(horizontal = 24.dp),
                        )
                        Spacer(Modifier.height(20.dp))
                        Button(
                            onClick = onBack,
                            colors = ButtonDefaults.buttonColors(containerColor = FreshGreen, contentColor = Color.White),
                            shape = RoundedCornerShape(16.dp),
                        ) {
                            Text(tr("Δες καταστήματα"), fontWeight = FontWeight.Bold)
                        }
                    }
                }
            } else {
            item {
                Row(Modifier.fillMaxWidth().padding(top = 8.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text(tr("Τα αντικείμενά σου"), fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
                    TextButton(onClick = onClearCart) { Text(tr("Άδειασμα"), color = FreshMuted) }
                }
            }
            // The key must be unique: the same pizza in two sizes used to crash the basket.
            items(state.cart, key = { it.key }) { line ->
                Row(
                    Modifier
                        .fillMaxWidth()
                        .shadow(3.dp, RoundedCornerShape(18.dp))
                        .clip(RoundedCornerShape(18.dp))
                        .background(FreshSurface)
                        .padding(horizontal = 14.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(Modifier.weight(1f)) {
                        Text(line.name, fontWeight = FontWeight.SemiBold)
                        if (line.modifierLabel.isNotBlank()) {
                            Text(
                                shortOptions(line.modifierLabel),
                                style = MaterialTheme.typography.bodySmall,
                                color = FreshMuted,
                                modifier = Modifier.padding(vertical = 2.dp),
                            )
                        }
                        Text(
                            "€" + "%.2f".format(line.price * line.quantity),
                            color = FreshGreenDark,
                            fontWeight = FontWeight.Bold,
                            style = MaterialTheme.typography.bodySmall,
                        )
                        Spacer(Modifier.height(6.dp))
                        OutlinedTextField(
                            value = line.note,
                            onValueChange = { onSetCartLineNote(line.key, it) },
                            placeholder = { Text(tr("Σημείωση (π.χ. χωρίς κρεμμύδι)"), style = MaterialTheme.typography.labelSmall) },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            textStyle = MaterialTheme.typography.labelSmall,
                        )
                    }
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier
                            .clip(RoundedCornerShape(20.dp))
                            .background(FreshChip)
                            .padding(horizontal = 4.dp),
                    ) {
                        IconButton(
                            onClick = { onUpdateQty(line.key, line.quantity - 1) },
                            modifier = Modifier.size(34.dp),
                        ) {
                            Icon(Icons.Outlined.Remove, contentDescription = "-", tint = FreshGreen)
                        }
                        Text("${line.quantity}", fontWeight = FontWeight.Bold, modifier = Modifier.width(22.dp), textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                        IconButton(
                            onClick = { onUpdateQty(line.key, line.quantity + 1) },
                            modifier = Modifier.size(34.dp),
                        ) {
                            Icon(Icons.Outlined.Add, contentDescription = "+", tint = FreshGreen)
                        }
                    }
                }
            }
            item {
                FulfilmentAndTimeSection(
                    fulfilment = state.fulfilment,
                    scheduledFor = state.scheduledFor,
                    store = state.stores.find { it.id == state.cartStoreId } ?: state.selectedStore,
                    deliveryFee = state.deliveryFee,
                )
            }
            item {
                val cartStoreForMode = state.stores.find { it.id == state.cartStoreId } ?: state.selectedStore
                if (state.fulfilment == "pickup" && cartStoreForMode?.pickup_enabled != false) return@item
                Column(
                    Modifier
                        .fillMaxWidth()
                        .padding(vertical = 6.dp),
                ) {
                    val pinnedAddr = state.deliveryLat != null && state.deliveryLng != null
                    if (!pinnedAddr || state.deliveryAddress.isBlank()) {
                        Surface(
                            color = FreshWarnBg,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.fillMaxWidth().padding(bottom = 10.dp),
                        ) {
                            Text(
                                tr("Όρισε διεύθυνση και σημείο στον χάρτη για ολοκλήρωση παραγγελίας."),
                                color = Color(0xFFE65100),
                                style = MaterialTheme.typography.bodySmall,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier.padding(12.dp),
                            )
                        }
                    }
                    state.cartStoreName?.let { csn ->
                        val cs = state.stores.find { it.id == state.cartStoreId }
                        Surface(
                            color = FreshChip,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.fillMaxWidth().padding(bottom = 10.dp),
                        ) {
                            Column(Modifier.padding(12.dp)) {
                                Text(trf("Καλάθι · %s", csn), fontWeight = FontWeight.Bold)
                                if (cs != null) {
                                    Text(
                                        storeFulfilmentLabel(cs) +
                                            ((cs.min_order_amount ?: 0.0).takeIf { it > 0 }?.let { tr(" · Ελάχ. €") + "%.0f".format(it) } ?: ""),
                                        style = MaterialTheme.typography.bodySmall,
                                        color = FreshMuted,
                                    )
                                }
                            }
                        }
                    }
                    Text(tr("Διεύθυνση παράδοσης"), fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
                    Spacer(Modifier.height(8.dp))
                    OutlinedTextField(
                        value = address,
                        onValueChange = {
                            address = it
                            onSetDelivery(it, null, null)
                        },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true,
                        label = { Text(tr("Οδός, αριθμός, πόλη")) },
                        leadingIcon = { Icon(Icons.Outlined.LocationOn, contentDescription = null, tint = FreshMuted) },
                        shape = RoundedCornerShape(16.dp),
                        colors = fieldColors,
                    )
                    Spacer(Modifier.height(10.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = onUseLocation,
                            enabled = !state.locating,
                            modifier = Modifier.weight(1f),
                            colors = ButtonDefaults.buttonColors(containerColor = FreshGreen),
                            shape = RoundedCornerShape(16.dp),
                        ) {
                            Icon(Icons.Outlined.MyLocation, contentDescription = null)
                            Spacer(Modifier.width(6.dp))
                            Text(tr("Η τοποθεσία μου"))
                        }
                        OutlinedButton(
                            onClick = { onGeocode(address) },
                            enabled = !state.locating && address.isNotBlank(),
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(16.dp),
                        ) {
                            Text(tr("Εύρεση"))
                        }
                    }
                    if (state.locating) {
                        Spacer(Modifier.height(6.dp))
                        LinearProgressIndicator(
                            modifier = Modifier.fillMaxWidth(),
                            color = FreshGreen,
                        )
                    }
                    val pinned = state.deliveryLat != null && state.deliveryLng != null
                    Spacer(Modifier.height(6.dp))
                    Text(
                        if (pinned) {
                            tr("Σημείο: %.5f, %.5f").format(state.deliveryLat, state.deliveryLng)
                        } else {
                            tr("Χωρίς σημείο στον χάρτη — πάτα τοποθεσία ή εύρεση.")
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = if (pinned) FreshGreen else MaterialTheme.colorScheme.error,
                    )
                    if (state.addressSuggestions.isNotEmpty()) {
                        Spacer(Modifier.height(8.dp))
                        Text(tr("Προτάσεις"), fontWeight = FontWeight.SemiBold)
                        state.addressSuggestions.forEach { s ->
                            Surface(
                                onClick = { onPickSuggestion(s) },
                                color = FreshChip,
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(top = 6.dp),
                            ) {
                                Text(s.label, modifier = Modifier.padding(12.dp))
                            }
                        }
                    }
                }
            }
            
            item {
                Text(tr("Κωδικός κουπονιού"), fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(8.dp))
                val pointsCode = state.loyalty?.coupon_code
                if (pointsCode != null && state.promoCodeApplied == null) {
                    Surface(
                        onClick = { onPromoCodeInput(pointsCode); onApplyPromoCode() },
                        color = FreshWarnBg,
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp),
                    ) {
                        Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text("🎁", fontSize = 20.sp)
                            Spacer(Modifier.width(10.dp))
                            Column(Modifier.weight(1f)) {
                                Text(tr("Έχεις κουπόνι πόντων −€%.0f").format(state.loyalty?.coupon_euro ?: 3.0), fontWeight = FontWeight.Bold, color = FreshInk)
                                Text(tr("Για παραγγελία από €%.0f · πάτα για χρήση").format(state.loyalty?.coupon_min_order ?: 10.0), color = FreshMuted, style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                }
                val friendCode = state.invite?.unused_code
                if (friendCode != null && state.promoCodeApplied == null) {
                    Surface(
                        onClick = { onPromoCodeInput(friendCode); onApplyPromoCode() },
                        color = FreshWarnBg,
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp),
                    ) {
                        Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text("🤝", fontSize = 20.sp)
                            Spacer(Modifier.width(10.dp))
                            Column(Modifier.weight(1f)) {
                                Text(tr("Κωδικός φίλου −€%.0f").format(state.invite?.reward_euro ?: 3.0), fontWeight = FontWeight.Bold, color = FreshInk)
                                Text(tr("Για παραγγελία από €%.0f · πάτα για χρήση").format(state.invite?.min_order ?: 10.0), color = FreshMuted, style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                }
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(
                        value = state.promoCodeInput,
                        onValueChange = onPromoCodeInput,
                        modifier = Modifier.weight(1f),
                        singleLine = true,
                        placeholder = { Text(tr("π.χ. WELCOME")) },
                        shape = RoundedCornerShape(14.dp),
                    )
                    Spacer(Modifier.width(8.dp))
                    Button(
                        onClick = onApplyPromoCode,
                        colors = ButtonDefaults.buttonColors(containerColor = FreshGreen, contentColor = Color.White),
                        shape = RoundedCornerShape(14.dp),
                    ) {
                        Text("OK")
                    }
                }
                if (state.promoCodeApplied != null) {
                    TextButton(onClick = onClearPromoCode) {
                        Text(trf("Αφαίρεση %s", state.promoCodeApplied), color = FreshMuted, style = MaterialTheme.typography.bodySmall)
                    }
                }
                state.promoCodeMessage?.let {
                    Text(it, color = if (state.promoCodeApplied != null) FreshGreenDark else FreshMuted, style = MaterialTheme.typography.bodySmall)
                }
                Spacer(Modifier.height(12.dp))
            }
item {
                val cartStoreForNotes = state.stores.find { it.id == state.cartStoreId } ?: state.selectedStore
                val ownDelivery = cartStoreForNotes != null && !isPlatformFulfilment(cartStoreForNotes)
                Column(
                    Modifier
                        .fillMaxWidth()
                        .shadow(3.dp, RoundedCornerShape(18.dp))
                        .clip(RoundedCornerShape(18.dp))
                        .background(FreshSurface)
                        .padding(14.dp),
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Outlined.Notifications, contentDescription = null, tint = FreshViolet, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text(if (ownDelivery) tr("Σημειώσεις για το κατάστημα") else tr("Σημειώσεις για τον οδηγό"), fontWeight = FontWeight.SemiBold)
                    }
                    Spacer(Modifier.height(8.dp))
                    OutlinedTextField(
                        value = state.doorbell,
                        onValueChange = onSetDoorbell,
                        label = { Text(tr("Κουδούνι")) },
                        placeholder = { Text(tr("Όνομα στο κουδούνι")) },
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(14.dp),
                        colors = fieldColors,
                    )
                    Spacer(Modifier.height(8.dp))
                    OutlinedTextField(
                        value = state.notes,
                        onValueChange = onSetNotes,
                        placeholder = { Text(tr("π.χ. 2ος όροφος, αριστερά")) },
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(14.dp),
                        colors = fieldColors,
                    )
                    Spacer(Modifier.height(10.dp))
                    if (state.paymentMethod != "card") {
                        Text(tr("Φιλοδώρημα μόνο με κάρτα."), color = FreshMuted, style = MaterialTheme.typography.bodySmall)
                    } else {
                    OutlinedTextField(
                        value = tipText,
                        onValueChange = {
                            tipText = it
                            onSetTip(it.toDoubleOrNull() ?: 0.0)
                        },
                        label = { Text(tr("Φιλοδώρημα (€)")) },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(14.dp),
                        colors = fieldColors,
                    )
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(0.0, 0.5, 1.0, 2.0, 5.0).forEach { tip ->
                            val sel = kotlin.math.abs(state.tipAmount - tip) < 0.01
                            Surface(
                                onClick = {
                                    tipText = if (tip == 0.0) "0" else if (tip == 0.5) "0.50" else tip.toInt().toString()
                                    onSetTip(tip)
                                },
                                color = if (sel) FreshGreen else FreshChip,
                                shape = RoundedCornerShape(12.dp),
                            ) {
                                Text(
                                    if (tip == 0.0) "Χωρίς" else if (tip == 0.5) "€0,50" else "€${tip.toInt()}",
                                    color = if (sel) Color.White else FreshInk,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                                    fontWeight = FontWeight.SemiBold,
                                    style = MaterialTheme.typography.labelMedium,
                                )
                            }
                        }
                    }
                    }
                }
            }
            item {
                Column(Modifier.fillMaxWidth()) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(tr("1 · Στοιχεία"), tr("2 · Πληρωμή"), tr("3 · Επιβεβαίωση")).forEachIndexed { i, label ->
                            val active = when {
                                state.paymentMethod == "card" && i >= 1 -> true
                                else -> i <= 1
                            }
                            Surface(
                                color = if (active) FreshGreenSoft else FreshChip,
                                shape = RoundedCornerShape(999.dp),
                            ) {
                                Text(
                                    label,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = if (active) FontWeight.Bold else FontWeight.Normal,
                                    color = if (active) FreshGreenDark else FreshMuted,
                                )
                            }
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                    Text(tr("Πληρωμή"), fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
                    Spacer(Modifier.height(8.dp))
                    val amt = "€" + "%.2f".format(state.grandTotal).replace('.', ',')
                    // Both methods visible at once — one tap to choose (was hidden behind a sheet,
                    // and offered Viva, which the native app never opened).
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                        PaymentChoice(
                            selected = state.paymentMethod == "card",
                            icon = Icons.Outlined.CreditCard,
                            title = tr("Κάρτα"),
                            subtitle = trf("Πληρωμή τώρα · %s", amt),
                            modifier = Modifier.weight(1f),
                            onClick = { onSetPayment("card") },
                            // Google Pay is shown only with Google's official acceptance mark
                            // (brand guidelines), never as text next to a generic card icon.
                            badge = if (state.appConfig.googlePay) {
                                { GooglePayMark() }
                            } else null,
                        )
                        PaymentChoice(
                            selected = state.paymentMethod != "card",
                            icon = Icons.Outlined.Wallet,
                            title = tr("Μετρητά"),
                            subtitle = tr("Στον διανομέα"),
                            modifier = Modifier.weight(1f),
                            onClick = {
                                onSetPayment("cash")
                                onSetTip(0.0)
                                tipText = "0"
                            },
                        )
                    }
                    if (state.paymentMethod == "card") {
                        Spacer(Modifier.height(10.dp))
                        Surface(
                            color = FreshTealSoft,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Column(Modifier.padding(12.dp)) {
                                Text(tr("Αποθήκευση κάρτας"), fontWeight = FontWeight.SemiBold, color = FreshInk)
                                Spacer(Modifier.height(4.dp))
                                Text(
                                    if (state.appConfig.googlePay)
                                        tr("Πληρώνεις με κάρτα Visa / Mastercard ή Google Pay. Η κάρτα αποθηκεύεται με ασφάλεια (Stripe) για την επόμενη φορά.")
                                    else
                                        tr("Πληρώνεις με κάρτα Visa / Mastercard. Η κάρτα αποθηκεύεται με ασφάλεια (Stripe) για την επόμενη φορά."),
                                    color = FreshMuted,
                                    style = MaterialTheme.typography.bodySmall,
                                )
                                if (state.savedCards.isNotEmpty()) {
                                    Spacer(Modifier.height(10.dp))
                                    state.savedCards.take(3).forEach { card ->
                                        Text(
                                            "${card.brand?.uppercase() ?: "Κάρτα"} ···· ${card.last4 ?: "••••"}" +
                                                if (card.is_default == true) "  · προεπιλογή" else "",
                                            fontWeight = FontWeight.SemiBold,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = FreshInk,
                                        )
                                    }
                                    Text(
                                        tr("Η προεπιλεγμένη κάρτα θα χρησιμοποιηθεί αυτόματα. Πάτα Πλήρωσε για να ολοκληρώσεις."),
                                        color = FreshMuted,
                                        style = MaterialTheme.typography.labelSmall,
                                        modifier = Modifier.padding(top = 4.dp),
                                    )
                                }
                            }
                        }
                    }
                }
            }
            item {
                Column(
                    Modifier
                        .fillMaxWidth()
                        .padding(vertical = 6.dp),
                ) {
                    Text(
                        tr("Ανάλυση χρέωσης"),
                        fontWeight = FontWeight.Bold,
                        style = MaterialTheme.typography.titleSmall,
                        modifier = Modifier.padding(top = 8.dp, bottom = 4.dp),
                    )
                    SummaryLine(tr("Υποσύνολο προϊόντων"), state.cartSubtotal)
                    val feeNote = if (state.feePerKm > 0 && state.deliveryLat != null) {
                        tr("βάση €") + "%.2f".format(state.feeBase) + " + €" + "%.2f".format(state.feePerKm) + "/km"
                    } else null
                    SummaryLine(
                        "Παράδοση" + (if (feeNote != null) " ($feeNote)" else ""),
                        state.effectiveDeliveryFee,
                    )
                    run {
                    val cartStore = state.stores.find { it.id == state.cartStoreId } ?: state.selectedStore
                    if (cartStore != null) {
                        Row(
                            Modifier.fillMaxWidth().padding(vertical = 3.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Text(tr("Τρόπος παράδοσης"), color = FreshMuted)
                            Text(
                                storeFulfilmentLabel(cartStore),
                                fontWeight = FontWeight.SemiBold,
                                color = if (isPlatformFulfilment(cartStore)) FreshGreenDark else FreshInk,
                            )
                        }
                    }
                    val eta = if (cartStore != null) storeDeliveryEstimate(cartStore, state.deliveryLat, state.deliveryLng) else "10–15'"
                    Row(
                        Modifier.fillMaxWidth().padding(vertical = 3.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text(tr("Εκτ. παράδοση"), color = FreshMuted)
                        Text(eta, fontWeight = FontWeight.SemiBold, color = FreshGreenDark)
                    }
                }
                SummaryLine(tr("Φιλοδώρημα"), state.tipAmount)
                    state.appliedDeal?.let { deal ->
                        Row(
                            Modifier
                                .fillMaxWidth()
                                .padding(vertical = 3.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Text(
                                trf("Καλή τύχη · %s", deal.label),
                                color = FreshGreenDark,
                                fontWeight = FontWeight.Bold,
                                fontSize = 13.sp,
                            )
                            Text(
                                "−€" + "%.2f".format(state.gameDiscount),
                                color = FreshRose,
                                fontWeight = FontWeight.Bold,
                                fontSize = 13.sp,
                            )
                        }
                    }
                    HorizontalDivider(
                        Modifier.padding(vertical = 8.dp),
                        color = FreshDivider,
                    )
                    Row(
                        Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text(tr("Σύνολο"), fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleLarge)
                        Text(
                            "€" + "%.2f".format(state.grandTotal),
                            fontWeight = FontWeight.Bold,
                            style = MaterialTheme.typography.titleLarge,
                            color = FreshGreenDark,
                        )
                    }
                    if (!state.error.isNullOrBlank()) {
                        Text(state.error!!, color = MaterialTheme.colorScheme.error)
                    }
                    val cartMin = (state.stores.find { it.id == state.cartStoreId } ?: state.selectedStore)?.min_order_amount ?: 0.0
                    if (cartMin > 0 && state.cartSubtotal < cartMin) {
                        Spacer(Modifier.height(12.dp))
                        Surface(
                            color = FreshGreenSoft,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Column(Modifier.padding(14.dp)) {
                                Text(
                                    tr("Ελάχιστη παραγγελία €%.2f — ακόμα €%.2f").format(cartMin, cartMin - state.cartSubtotal),
                                    color = FreshGreenDark,
                                    fontWeight = FontWeight.SemiBold,
                                    style = MaterialTheme.typography.bodyMedium,
                                )
                                Spacer(Modifier.height(8.dp))
                                Box(
                                    Modifier
                                        .fillMaxWidth()
                                        .height(8.dp)
                                        .clip(RoundedCornerShape(4.dp))
                                        .background(Color.White.copy(alpha = 0.7f)),
                                ) {
                                    Box(
                                        Modifier
                                            .fillMaxWidth((state.cartSubtotal / cartMin).toFloat().coerceIn(0f, 1f))
                                            .height(8.dp)
                                            .clip(RoundedCornerShape(4.dp))
                                            .background(FreshGreen),
                                    )
                                }
                            }
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                }
            }
            } // end else non-empty cart
        }

        // Messages right above the button: without this a refused order looked like nothing happened.
        SnackbarHost(snackbar)
        // Sticky place-order bar — sits above system nav (gesture / 3-button)
        if (state.cart.isNotEmpty()) {
            val cartStoreSticky = state.stores.find { it.id == state.cartStoreId } ?: state.selectedStore
            val cartMinSticky = cartStoreSticky?.min_order_amount ?: 0.0
            val pickupMode = state.fulfilment == "pickup" && cartStoreSticky?.pickup_enabled != false
            val pinned = pickupMode || (state.deliveryLat != null && state.deliveryLng != null)
            val minOk = cartMinSticky <= 0 || state.cartSubtotal >= cartMinSticky
            val storeOpen = cartStoreSticky?.let { isStoreOpenNow(it) && it.status_override != "closed" && it.is_active != false } ?: false
            val canPlace = !state.busy &&
                state.cart.isNotEmpty() &&
                (pickupMode || address.isNotBlank()) &&
                pinned &&
                minOk &&
                storeOpen
            val amtLabel = "€" + "%.2f".format(state.grandTotal)
            val placeLabel = when {
                state.cart.isEmpty() -> tr("Το καλάθι είναι άδειο")
                state.isOffline -> tr("Χωρίς σύνδεση — δοκίμασε ξανά")
                !pickupMode && address.isBlank() -> tr("Πρόσθεσε διεύθυνση παράδοσης")
                !pinned -> tr("Επίλεξε σημείο στον χάρτη / εύρεση")
                !minOk -> tr("Ακόμα €") + "%.2f".format(cartMinSticky - state.cartSubtotal) + tr(" για ελάχιστη")
                !storeOpen -> tr("Το κατάστημα είναι κλειστό")
                else -> if (state.paymentMethod == "card") trf("Πλήρωσε %s", amtLabel) else trf("Παράγγειλε %s", amtLabel)
            }
            Column(
                Modifier
                    .fillMaxWidth()
                    .background(FreshSurface)
                    .padding(horizontal = 16.dp, vertical = 10.dp),
            ) {
                if (!canPlace && !state.busy) {
                    Text(
                        placeLabel,
                        color = FreshMuted,
                        style = MaterialTheme.typography.bodySmall,
                        modifier = Modifier.padding(bottom = 8.dp),
                    )
                }
                Box(
                    Modifier
                        .fillMaxWidth()
                        .height(56.dp)
                        .shadow(if (canPlace) 10.dp else 2.dp, RoundedCornerShape(28.dp))
                        .clip(RoundedCornerShape(28.dp))
                        .then(if (canPlace) Modifier.background(FreshGradient) else Modifier.background(FreshChip))
                        .clickable(
                            enabled = canPlace,
                            onClick = onPlaceOrder,
                        ),
                    contentAlignment = Alignment.Center,
                ) {
                    if (state.busy) {
                        CircularProgressIndicator(color = Color.White, modifier = Modifier.size(24.dp))
                    } else {
                        Text(
                            if (canPlace) placeLabel else tr("Συμπλήρωσε τα στοιχεία πάνω"),
                            fontWeight = FontWeight.Bold,
                            color = if (!canPlace) FreshMuted else Color.White,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun AddressPickerScreen(
    state: CustomerUiState,
    onBack: () -> Unit,
    onSetDelivery: (String, Double?, Double?) -> Unit,
    onUseLocation: () -> Unit,
    onGeocode: (String) -> Unit,
    onAddressQuery: (String) -> Unit = {},
    onPickSuggestion: (AddressSuggestion) -> Unit = {},
    onSaveAddress: () -> Unit,
    onSelectSaved: (SavedAddressRow) -> Unit = {},
    onDeleteSaved: (String) -> Unit = {},
    onSetDefaultSaved: (String) -> Unit = {},
    onSetSaveLabel: (String) -> Unit = {},
    snackbar: SnackbarHostState? = null,
) {
    var address by remember(state.deliveryAddress) { mutableStateOf(state.deliveryAddress) }
    val fieldColors = OutlinedTextFieldDefaults.colors(
        focusedBorderColor = FreshGreen,
        focusedLabelColor = FreshGreen,
        cursorColor = FreshGreen,
        focusedContainerColor = FreshSurface,
        unfocusedContainerColor = FreshSurface,
    )
    Column(
        Modifier
            .fillMaxSize()
            .background(FreshBg)
            .statusBarsPadding(),
    ) {
        if (snackbar != null) {
            SnackbarHost(snackbar)
        }
        Row(
            Modifier
                .fillMaxWidth()
                .padding(horizontal = 8.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(onClick = onBack) {
                Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = "Back", tint = FreshInk)
            }
            Text(
                tr("Διεύθυνση παράδοσης"),
                style = MaterialTheme.typography.titleLarge,
                modifier = Modifier.weight(1f),
            )
        }
        Column(
            Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 8.dp),
        ) {
            if (state.savedAddresses.isNotEmpty()) {
                Text(tr("Γρήγορη επιλογή"), fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(8.dp))
                state.savedAddresses.forEach { sa ->
                    Surface(
                        onClick = { onSelectSaved(sa); onBack() },
                        color = if (sa.is_default == true) FreshGreenSoft else FreshSurface,
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp).shadow(2.dp, RoundedCornerShape(14.dp)),
                    ) {
                        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Outlined.LocationOn, contentDescription = null, tint = FreshGreen, modifier = Modifier.size(20.dp))
                            Spacer(Modifier.width(10.dp))
                            Column(Modifier.weight(1f)) {
                                Text(tr((sa.label ?: "Σπίτι").ifBlank { "Σπίτι" }), fontWeight = FontWeight.Bold)
                                Text(sa.address, color = FreshMuted, style = MaterialTheme.typography.bodySmall, maxLines = 2)
                            }
                        }
                    }
                }
                Spacer(Modifier.height(10.dp))
                Text(tr("Ή νέα διεύθυνση"), color = FreshMuted, style = MaterialTheme.typography.bodySmall)
                Spacer(Modifier.height(8.dp))
            }
            OutlinedTextField(
                value = address,
                onValueChange = {
                    address = it
                    onAddressQuery(it)
                },
                modifier = Modifier.fillMaxWidth(),
                singleLine = true,
                label = { Text(tr("Οδός, αριθμός (Ιωάννινα)")) },
                leadingIcon = { Icon(Icons.Outlined.LocationOn, contentDescription = null, tint = FreshMuted) },
                shape = RoundedCornerShape(16.dp),
                colors = fieldColors,
            )
            if (state.addressSuggestions.isNotEmpty()) {
                Spacer(Modifier.height(8.dp))
                Text(tr("Προτάσεις"), fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleSmall)
                state.addressSuggestions.forEach { s ->
                    Surface(
                        onClick = {
                            address = s.label
                            onPickSuggestion(s)
                        },
                        shape = RoundedCornerShape(12.dp),
                        color = FreshSurface,
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 4.dp),
                    ) {
                        Row(
                            Modifier.padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(Icons.Outlined.LocationOn, contentDescription = null, tint = FreshGreen, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text(s.label, style = MaterialTheme.typography.bodyMedium, color = FreshInk)
                        }
                    }
                }
            }
            if (state.savedAddresses.isNotEmpty()) {
                Spacer(Modifier.height(12.dp))
                Text(tr("Αποθηκευμένες διευθύνσεις"), fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleSmall)
                state.savedAddresses.forEach { sa ->
                    Surface(
                        onClick = {
                            onSelectSaved(sa)
                            onBack()
                        },
                        color = if (sa.is_default == true) FreshGreenSoft else FreshChip,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(top = 6.dp),
                    ) {
                        Row(
                            Modifier.padding(start = 12.dp, top = 4.dp, bottom = 4.dp, end = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(
                                Icons.Outlined.LocationOn,
                                contentDescription = null,
                                tint = FreshGreen,
                                modifier = Modifier.size(18.dp),
                            )
                            Spacer(Modifier.width(8.dp))
                            Column(Modifier.weight(1f)) {
                                Text(
                                    tr((sa.label ?: "Σπίτι").ifBlank { "Σπίτι" }),
                                    fontWeight = FontWeight.SemiBold,
                                    style = MaterialTheme.typography.bodySmall,
                                )
                                Text(
                                    sa.address,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = FreshMuted,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                            IconButton(onClick = { if (sa.is_default != true) onSetDefaultSaved(sa.id) }) {
                                Icon(
                                    imageVector = if (sa.is_default == true) Icons.Filled.Star else Icons.Outlined.Star,
                                    contentDescription = if (sa.is_default == true) "Προεπιλεγμένη" else "Ορισμός προεπιλογής",
                                    tint = if (sa.is_default == true) FreshAmber else FreshMuted,
                                )
                            }
                            IconButton(onClick = { onDeleteSaved(sa.id) }) {
                                Icon(Icons.Outlined.Delete, contentDescription = tr("Διαγραφή"), tint = FreshRose)
                            }
                        }
                    }
                }
            }
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(
                    onClick = onUseLocation,
                    enabled = !state.locating,
                    modifier = Modifier.weight(1f),
                    colors = ButtonDefaults.buttonColors(containerColor = FreshGreen),
                    shape = RoundedCornerShape(16.dp),
                ) {
                    Icon(Icons.Outlined.MyLocation, contentDescription = null)
                    Spacer(Modifier.width(6.dp))
                    Text(tr("Η τοποθεσία μου"))
                }
                OutlinedButton(
                    onClick = { onGeocode(address) },
                    enabled = !state.locating && address.isNotBlank(),
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(16.dp),
                ) {
                    Text(tr("Εύρεση"))
                }
            }
            if (state.locating) {
                Spacer(Modifier.height(6.dp))
                LinearProgressIndicator(
                    modifier = Modifier.fillMaxWidth(),
                    color = FreshGreen,
                )
            }
            val pinned = state.deliveryLat != null && state.deliveryLng != null
            Spacer(Modifier.height(6.dp))
            Text(
                if (pinned) {
                    tr("Σημείο: %.5f, %.5f").format(state.deliveryLat, state.deliveryLng)
                } else {
                    tr("Χωρίς σημείο στον χάρτη — πάτα τοποθεσία ή εύρεση.")
                },
                style = MaterialTheme.typography.bodySmall,
                color = if (pinned) FreshGreen else MaterialTheme.colorScheme.error,
            )
            Spacer(Modifier.height(16.dp))
            Text(tr("Ετικέτα αποθήκευσης"), fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleSmall)
            Spacer(Modifier.height(6.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                // Saved in Greek (shared with the website); shown in the app's language.
                listOf("Σπίτι", "Δουλειά", "Άλλο").forEach { lbl ->
                    FilterChip(
                        selected = state.saveLabel == lbl,
                        onClick = { onSetSaveLabel(lbl) },
                        label = { Text(tr(lbl)) },
                        shape = RoundedCornerShape(16.dp),
                    )
                }
            }
            Spacer(Modifier.height(16.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (state.deliveryAddress.isNotBlank()) {
                    OutlinedButton(
                        onClick = {
                            onSetDelivery("", null, null)
                            onSaveAddress()
                            onBack()
                        },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(16.dp),
                    ) {
                        Text(tr("Καθαρισμός"))
                    }
                }
                Button(
                    onClick = {
                        val committed = address.trim()
                        val keepCoords = committed == state.deliveryAddress
                        onSetDelivery(
                            committed,
                            if (keepCoords) state.deliveryLat else null,
                            if (keepCoords) state.deliveryLng else null,
                        )
                        onSaveAddress()
                        onBack()
                    },
                    enabled = address.isNotBlank(),
                    modifier = Modifier.weight(1f),
                    colors = ButtonDefaults.buttonColors(containerColor = FreshGreen),
                    shape = RoundedCornerShape(16.dp),
                ) {
                    Text(tr("Αποθήκευση"))
                }
            }
            Spacer(Modifier.height(32.dp))
        }
    }
}


/** True when store was created within the last [days] days (default 30). Auto «Νέο» badge. */
private fun isStoreNew(store: StoreRow, days: Int = 30): Boolean {
    val iso = store.created_at ?: return false
    val createdMs = runCatching { java.time.Instant.parse(iso).toEpochMilli() }.getOrNull()
        ?: runCatching { java.time.OffsetDateTime.parse(iso).toInstant().toEpochMilli() }.getOrNull()
        ?: return false
    if (createdMs > System.currentTimeMillis()) return true
    val ageMs = System.currentTimeMillis() - createdMs
    return ageMs <= days * 24L * 60L * 60L * 1000L
}

/** Rating score, or «Νέο» only while the store is under 30 days old. Null = hide pill. */
private fun storeRatingOrNewLabel(avg: Double, count: Int, store: StoreRow): String? {
    if (count > 0) return "%.1f".format(avg)
    return if (isStoreNew(store)) tr("Νέο") else null
}

// SummaryLine/status helpers → OrderStatusUi.kt


internal data class BrowseCategory(
    val id: String,
    val label: String,
    val emoji: String,
    val keywords: List<String>,
)

internal val BROWSE_CATEGORIES = listOf(
    BrowseCategory("pizza", tr("Πίτσα"), "🍕", listOf("πίτσα", "πιτσα", "pizza", "pan")),
    BrowseCategory("souvlaki", tr("Σουβλάκι"), "🥙", listOf("σουβλ", "souvl", "γύρο", "gyro", "kebab")),
    BrowseCategory("burger", "Burger", "🍔", listOf("burger", "μπέργκερ", "μπεργκερ", "hamburger")),
    BrowseCategory("crepe", tr("Κρέπες"), "🥞", listOf("κρέπ", "κρεπ", "crepe", "crêpe")),
    BrowseCategory("coffee", tr("Καφές"), "☕", listOf("καφέ", "καφε", "coffee", "espresso", "freddo")),
    BrowseCategory("sweet", tr("Γλυκά"), "🍰", listOf("γλυκ", "sweet", "dessert", "παγωτ", "cake")),
    BrowseCategory("healthy", tr("Υγιεινά"), "🥗", listOf("υγιειν", "salad", "σαλάτ", "healthy", "bowl")),
    BrowseCategory("asian", tr("Ασιατικό"), "🍜", listOf("ασιατ", "sushi", "σουσι", "noodles", "wok", "asian")),
    BrowseCategory("italian", tr("Ιταλικό"), "🍝", listOf("ιταλικ", "pasta", "pasta", "italian", "risotto")),
    BrowseCategory("chicken", tr("Κοτόπουλο"), "🍗", listOf("κοτόπ", "κοτοπ", "chicken", "σχάρας")),
)

/** Searched in Greek (menus are Greek); only the label on the chip is translated. */
private val POPULAR_SEARCH_TERMS = listOf(
    "Πίτσα", "Μαργαρίτα", "Σουβλάκι", "Burger", "Κρέπα", "Nutella", "Καφές", "Γλυκά", "Σαλάτα", "Μακαρόνια", "Αναψυκτικό",
)

/** Lowercase without Greek accents, so "κρέπα" matches "Κρεπα". */
private fun normSearch(s: String?): String =
    java.text.Normalizer.normalize(s.orEmpty().lowercase(), java.text.Normalizer.Form.NFD)
        .replace(Regex("\\p{Mn}+"), "")

private fun storeHay(store: StoreRow, items: List<MenuItemRow>?): String =
    normSearch(
        (listOfNotNull(store.name, store.tagline, store.promo_badge) +
            (items ?: emptyList()).flatMap { listOfNotNull(it.name, it.category) }).joinToString(" "),
    )

private fun storeMatchesBrowseQuery(store: StoreRow, query: String, items: List<MenuItemRow>? = null): Boolean {
    if (query.isBlank()) return true
    val hay = storeHay(store, items) + " " + normSearch(store.address)
    return normSearch(query).split(Regex("\\s+")).filter { it.isNotBlank() }.all { hay.contains(it) }
}

internal fun storeMatchesCategory(store: StoreRow, cat: BrowseCategory, items: List<MenuItemRow>? = null): Boolean {
    val hay = storeHay(store, items)
    return cat.keywords.any { hay.contains(normSearch(it)) }
}

private fun itemMatches(item: MenuItemRow, query: String): Boolean {
    val hay = normSearch(item.name + " " + item.category.orEmpty())
    return normSearch(query).split(Regex("\\s+")).filter { it.isNotBlank() }.all { hay.contains(it) }
}

internal fun itemMatchesCategory(item: MenuItemRow, cat: BrowseCategory): Boolean {
    val hay = normSearch(item.name + " " + item.category.orEmpty())
    return cat.keywords.any { hay.contains(normSearch(it)) }
}

@Composable
private fun DishSearchRow(dish: MenuItemRow, storeName: String?, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        color = FreshSurface,
        shape = RoundedCornerShape(16.dp),
        shadowElevation = 2.dp,
        modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp),
    ) {
        Row(Modifier.padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier.size(52.dp).clip(RoundedCornerShape(12.dp)).background(FreshGreenSoft),
                contentAlignment = Alignment.Center,
            ) {
                if (!dish.image_url.isNullOrBlank()) {
                    coil.compose.AsyncImage(
                        model = dish.image_url,
                        contentDescription = null,
                        contentScale = androidx.compose.ui.layout.ContentScale.Crop,
                        modifier = Modifier.fillMaxSize(),
                    )
                } else {
                    Text("🍽️", fontSize = 22.sp)
                }
            }
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(dish.name, fontWeight = FontWeight.SemiBold, color = FreshInk, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (!storeName.isNullOrBlank()) {
                    Text(storeName, color = FreshMuted, style = MaterialTheme.typography.bodySmall, maxLines = 1)
                }
            }
            Spacer(Modifier.width(8.dp))
            Text("€%.2f".format(dish.price), fontWeight = FontWeight.Bold, color = FreshInk)
        }
    }
}

@Composable
private fun BrowseTab(
    state: CustomerUiState,
    onSearch: (String) -> Unit,
    onOpenStore: (StoreRow) -> Unit,
    onBackToHome: () -> Unit,
    onOpenCart: () -> Unit,
    onToggleFavorite: (String) -> Unit = {},
) {
    val context = androidx.compose.ui.platform.LocalContext.current
    val prefs = remember {
        context.getSharedPreferences("fresh_customer", android.content.Context.MODE_PRIVATE)
    }
    var recent by remember {
        mutableStateOf(
            prefs.getString("recent_searches", "")
                ?.split("|")
                ?.map { it.trim() }
                ?.filter { it.isNotEmpty() }
                ?.take(8)
                ?: emptyList(),
        )
    }
    var selectedCategoryId by remember { mutableStateOf<String?>(null) }
    val selectedCategory = BROWSE_CATEGORIES.firstOrNull { it.id == selectedCategoryId }
    val query = state.searchQuery
    val showingResults = query.isNotBlank() || selectedCategory != null

    fun pushRecent(term: String) {
        val t = term.trim()
        if (t.isEmpty()) return
        val next = (listOf(t) + recent.filter { !it.equals(t, ignoreCase = true) }).take(8)
        recent = next
        prefs.edit().putString("recent_searches", next.joinToString("|")).apply()
    }

    fun applySearch(term: String) {
        selectedCategoryId = null
        onSearch(term)
        if (term.isNotBlank()) pushRecent(term)
    }

    val allStores = state.visibleStores.ifEmpty { state.stores }
    val itemsByStore = remember(state.searchItems) { state.searchItems.groupBy { it.store_id } }
    val storeById = remember(allStores) { allStores.associateBy { it.id } }
    val results = remember(allStores, itemsByStore, query, selectedCategoryId) {
        when {
            selectedCategory != null -> allStores.filter { storeMatchesCategory(it, selectedCategory, itemsByStore[it.id]) }
            query.isNotBlank() -> allStores.filter { storeMatchesBrowseQuery(it, query, itemsByStore[it.id]) }
            else -> emptyList()
        }
    }
    // Matching dishes (only from stores customers can see), cheapest first within each name.
    val dishResults = remember(state.searchItems, storeById, query, selectedCategoryId) {
        val pool = state.searchItems.filter { storeById.containsKey(it.store_id) && !it.category.orEmpty().startsWith("!") }
        when {
            selectedCategory != null -> pool.filter { itemMatchesCategory(it, selectedCategory) }
            query.isNotBlank() && query.trim().length >= 2 -> pool.filter { itemMatches(it, query) }
            else -> emptyList()
        }.take(40)
    }
    // Only offer categories / quick searches that actually find something.
    val liveCategories = remember(allStores, itemsByStore) {
        BROWSE_CATEGORIES.filter { cat -> allStores.any { storeMatchesCategory(it, cat, itemsByStore[it.id]) } }
    }
    val livePopular = remember(allStores, itemsByStore) {
        POPULAR_SEARCH_TERMS.filter { t -> allStores.any { storeMatchesBrowseQuery(it, t, itemsByStore[it.id]) } }
    }

    LazyColumn(
        Modifier
            .fillMaxSize()
            .background(FreshBg),
        contentPadding = PaddingValues(bottom = 28.dp),
    ) {
        item {
            Column(
                Modifier
                    .fillMaxWidth()
                    .statusBarsPadding()
                    .padding(horizontal = 16.dp)
                    .padding(top = 2.dp, bottom = 4.dp),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    IconButton(
                        onClick = onBackToHome,
                        modifier = Modifier
                            .size(40.dp)
                            .shadow(3.dp, RoundedCornerShape(14.dp))
                            .clip(RoundedCornerShape(14.dp))
                            .background(FreshSurface),
                    ) {
                        Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = tr("Αρχική"), tint = FreshInk)
                    }
                    Spacer(Modifier.width(10.dp))
                    Column(Modifier.weight(1f)) {
                        Text(
                            tr("Αναζήτηση"),
                            style = MaterialTheme.typography.headlineMedium,
                        )
                        Text(
                            tr("Καταστήματα & προϊόντα"),
                            style = MaterialTheme.typography.labelMedium,
                            color = FreshMuted,
                        )
                    }
                    if (state.cartCount > 0) {
                        IconButton(onClick = onOpenCart) {
                            Icon(Icons.Outlined.ShoppingBag, contentDescription = tr("Καλάθι"), tint = FreshInk)
                        }
                    }
                }
                Spacer(Modifier.height(12.dp))
                Box(
                    Modifier
                        .fillMaxWidth()
                        .shadow(4.dp, RoundedCornerShape(18.dp))
                        .clip(RoundedCornerShape(18.dp))
                        .background(FreshSurface),
                ) {
                    OutlinedTextField(
                        value = state.searchQuery,
                        onValueChange = {
                            selectedCategoryId = null
                            onSearch(it)
                        },
                        singleLine = true,
                        placeholder = { Text(tr("Κατάστημα, πίτσα, σουβλάκι…"), color = FreshMuted) },
                        leadingIcon = {
                            Icon(Icons.Outlined.Search, contentDescription = null, tint = FreshMuted)
                        },
                        trailingIcon = if (state.searchQuery.isNotEmpty() || selectedCategory != null) {
                            {
                                IconButton(onClick = {
                                    selectedCategoryId = null
                                    onSearch("")
                                }) {
                                    Icon(Icons.Outlined.Close, contentDescription = "Clear", tint = FreshMuted)
                                }
                            }
                        } else null,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(18.dp),
                        colors = OutlinedTextFieldDefaults.colors(
                            unfocusedContainerColor = Color.Transparent,
                            focusedContainerColor = Color.Transparent,
                            unfocusedBorderColor = Color.Transparent,
                            focusedBorderColor = Color.Transparent,
                            cursorColor = FreshGreen,
                            focusedTextColor = FreshInk,
                            unfocusedTextColor = FreshInk,
                            focusedPlaceholderColor = FreshMuted,
                            unfocusedPlaceholderColor = FreshMuted,
                        ),
                    )
                }
            }
        }

        if (!showingResults) {
            if (recent.isNotEmpty()) {
                item {
                    Row(
                        Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            tr("Πρόσφατες"),
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                        )
                        TextButton(onClick = {
                            recent = emptyList()
                            prefs.edit().remove("recent_searches").apply()
                        }) {
                            Text(tr("Καθαρισμός"), color = FreshMuted, style = MaterialTheme.typography.labelMedium)
                        }
                    }
                }
                item {
                    Row(
                        Modifier
                            .horizontalScroll(rememberScrollState())
                            .padding(horizontal = 16.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        recent.forEach { term ->
                            FilterChip(
                                selected = false,
                                onClick = { applySearch(term) },
                                label = { Text(term) },
                                leadingIcon = {
                                    Icon(Icons.Outlined.History, contentDescription = null, modifier = Modifier.size(16.dp))
                                },
                                shape = RoundedCornerShape(14.dp),
                            )
                        }
                    }
                }
            }
            if (livePopular.isNotEmpty()) item {
                Text(
                    tr("Δημοφιλή"),
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier.padding(start = 16.dp).padding(top = 14.dp, end = 16.dp).padding(top = 14.dp, bottom = 8.dp),
                )
            }
            item {
                Row(
                    Modifier
                        .horizontalScroll(rememberScrollState())
                        .padding(horizontal = 16.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    livePopular.forEach { term ->
                        FilterChip(
                            selected = false,
                            onClick = { applySearch(term) },
                            label = { Text(tr(term), fontWeight = FontWeight.Medium) },
                            shape = RoundedCornerShape(14.dp),
                            colors = FilterChipDefaults.filterChipColors(
                                containerColor = FreshGreenSoft.copy(alpha = 0.55f),
                            ),
                        )
                    }
                }
            }
            if (liveCategories.isNotEmpty()) item {
                Text(
                    tr("Κατηγορίες"),
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier.padding(start = 16.dp).padding(top = 18.dp, end = 16.dp).padding(top = 18.dp, bottom = 10.dp),
                )
            }
            item {
                val rows = liveCategories.chunked(2)
                Column(
                    Modifier.padding(horizontal = 16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    rows.forEach { row ->
                        Row(
                            Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            row.forEach { cat ->
                                Surface(
                                    onClick = {
                                        onSearch("")
                                        selectedCategoryId = cat.id
                                    },
                                    color = FreshSurface,
                                    shape = RoundedCornerShape(18.dp),
                                    shadowElevation = 3.dp,
                                    modifier = Modifier.weight(1f),
                                ) {
                                    Row(
                                        Modifier.padding(horizontal = 14.dp, vertical = 16.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Text(cat.emoji, style = MaterialTheme.typography.titleLarge)
                                        Spacer(Modifier.width(10.dp))
                                        Text(cat.label, fontWeight = FontWeight.SemiBold, color = FreshInk)
                                    }
                                }
                            }
                            if (row.size == 1) Spacer(Modifier.weight(1f))
                        }
                    }
                }
            }
            if (allStores.isNotEmpty()) {
                item {
                    Text(
                        tr("Όλα τα καταστήματα"),
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(start = 16.dp, end = 16.dp, top = 22.dp, bottom = 4.dp),
                    )
                }
                items(allStores, key = { "all-" + it.id }) { store ->
                    FreshStoreCard(
                        store = store,
                        rating = state.storeRatings[store.id],
                        isFavorite = state.favoriteStoreIds.contains(store.id),
                        deliveryLat = state.deliveryLat,
                        deliveryLng = state.deliveryLng,
                        onClick = { onOpenStore(store) },
                        onToggleFavorite = { onToggleFavorite(store.id) },
                        tags = state.storeTags[store.id].orEmpty(),
                    )
                }
            }
        } else {
            item {
                Row(
                    Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        when {
                            selectedCategory != null -> "${selectedCategory.emoji} ${selectedCategory.label}"
                            else -> tr("Αποτελέσματα")
                        },
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.weight(1f),
                    )
                    Text(
                        "${results.size + dishResults.size}",
                        color = FreshMuted,
                        style = MaterialTheme.typography.labelLarge,
                    )
                }
            }
            if (results.isEmpty() && dishResults.isEmpty()) {
                item {
                    Column(
                        Modifier
                            .fillMaxWidth()
                            .padding(32.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Icon(Icons.Outlined.SearchOff, contentDescription = null, tint = FreshMuted, modifier = Modifier.size(40.dp))
                        Spacer(Modifier.height(10.dp))
Text(
                            if (query.isNotBlank()) trf("Κανένα αποτέλεσμα για «%s»", query) else tr("Δεν βρέθηκαν καταστήματα."),
                            color = FreshMuted,
                            fontWeight = FontWeight.SemiBold,
                        )
                        if (query.isNotBlank()) {
                            Text(
                                tr("Δοκίμασε κατάστημα ή πιάτο — π.χ. πίτσα, κρέπα."),
                                color = FreshMuted,
                                style = MaterialTheme.typography.bodySmall,
                            )
                        }
                    }
                }
            } else {
                if (results.isNotEmpty()) item {
                    Text(
                        tr("Καταστήματα"),
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 2.dp),
                    )
                }
                items(results, key = { it.id }) { store ->
                    FreshStoreCard(
                        store = store,
                        rating = state.storeRatings[store.id],
                        isFavorite = state.favoriteStoreIds.contains(store.id),
                        deliveryLat = state.deliveryLat,
                        deliveryLng = state.deliveryLng,
                        onClick = {
                            if (query.isNotBlank()) pushRecent(query)
                            onOpenStore(store)
                        },
                        onToggleFavorite = { onToggleFavorite(store.id) },
                    )
                }
                if (dishResults.isNotEmpty()) {
                    item {
                        Text(
                            tr("Πιάτα"),
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(start = 16.dp, end = 16.dp, top = 14.dp, bottom = 6.dp),
                        )
                    }
                    items(dishResults, key = { "dish-" + it.id }) { dish ->
                        val store = storeById[dish.store_id]
                        DishSearchRow(
                            dish = dish,
                            storeName = store?.name?.trim(),
                            onClick = {
                                if (query.isNotBlank()) pushRecent(query)
                                store?.let(onOpenStore)
                            },
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun OrdersTab(
    state: CustomerUiState,
    onTrack: (OrderUi?) -> Unit,
    onToggleOrderDetail: (String?) -> Unit = {},
    onRefresh: () -> Unit = {},
    onSubmitReview: (String, String, Int, String) -> Unit = { _, _, _, _ -> },
    onBackToHome: () -> Unit = {},
    onReorderStore: (String) -> Unit = {},
    onReorderOrder: (String, String) -> Unit = { _, _ -> },
    onPayOrder: (String) -> Unit = {},
    onPayCashInstead: (String) -> Unit = {},
    onCancelUnpaid: (String) -> Unit = {},
) {
    var refreshing by remember { mutableStateOf(false) }
    val pullState = rememberPullToRefreshState()
    LaunchedEffect(state.orders) { refreshing = false }
    PullToRefreshBox(
        isRefreshing = refreshing,
        onRefresh = { refreshing = true; onRefresh() },
        state = pullState,
        modifier = Modifier.fillMaxSize(),
    ) {
    LazyColumn(
        Modifier
            .fillMaxSize()
            .background(FreshBg)
            .padding(horizontal = 16.dp),
        contentPadding = PaddingValues(bottom = 24.dp),
    ) {
        item {
            Row(
                Modifier
                    .fillMaxWidth()
                    .statusBarsPadding()
                    .padding(vertical = 12.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                    IconButton(
                        onClick = onBackToHome,
                        modifier = Modifier
                            .size(40.dp)
                            .shadow(3.dp, RoundedCornerShape(14.dp))
                            .clip(RoundedCornerShape(14.dp))
                            .background(FreshSurface),
                    ) {
                        Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = tr("Αρχική"), tint = FreshInk)
                    }
                    Spacer(Modifier.width(8.dp))
                    Text(tr("Παραγγελίες"), style = MaterialTheme.typography.headlineMedium)
                }
                IconButton(
                    onClick = onRefresh,
                    modifier = Modifier
                        .size(40.dp)
                        .shadow(3.dp, RoundedCornerShape(14.dp))
                        .clip(RoundedCornerShape(14.dp))
                        .background(FreshSurface),
                ) {
                    Icon(Icons.Outlined.Receipt, contentDescription = tr("Ανανέωση"), tint = FreshGreen)
                }
            }
        }
        if (state.orders.isEmpty()) {
            item {
                Column(
                    Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 28.dp, vertical = 48.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Box(
                        Modifier
                            .size(72.dp)
                            .clip(RoundedCornerShape(24.dp))
                            .background(FreshGreenSoft),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(Icons.Outlined.Receipt, contentDescription = null, tint = FreshGreen, modifier = Modifier.size(36.dp))
                    }
                    Spacer(Modifier.height(16.dp))
                    Text(
                        tr("Καμία παραγγελία ακόμα"),
                        fontWeight = FontWeight.Bold,
                        style = MaterialTheme.typography.titleMedium,
                        color = FreshInk,
                    )
                    Spacer(Modifier.height(8.dp))
                    Text(
                        tr("Διάλεξε κατάστημα από την Αρχική. Τα δημοφιλή καταστήματα είναι στην πρώτη οθόνη."),
                        color = FreshMuted,
                        style = MaterialTheme.typography.bodyMedium,
                        modifier = Modifier.padding(horizontal = 8.dp),
                    )
                    Spacer(Modifier.height(20.dp))
                    Surface(
                        onClick = onBackToHome,
                        color = FreshGreen,
                        shape = RoundedCornerShape(16.dp),
                    ) {
                        Text(
                            tr("Δες καταστήματα"),
                            color = Color.White,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 22.dp, vertical = 12.dp),
                        )
                    }
                }
            }
        }
        items(state.orders, key = { it.order.id }) { item ->
            Column(
                Modifier
                    .fillMaxWidth()
                    .padding(vertical = 6.dp)
                    .shadow(4.dp, RoundedCornerShape(20.dp))
                    .clip(RoundedCornerShape(20.dp))
                    .background(FreshSurface)
                    .clickable { onToggleOrderDetail(item.order.id) }
                    .padding(16.dp),
            ) {
                Row(
                    Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically) {
                        Box(
                            Modifier
                                .size(40.dp)
                                .clip(RoundedCornerShape(12.dp))
                                .background(FreshGreenSoft),
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(Icons.Outlined.Restaurant, contentDescription = null, tint = FreshGreen, modifier = Modifier.size(20.dp))
                        }
                        Spacer(Modifier.width(10.dp))
                        Column {
                            Text(
                                item.storeName ?: tr("Κατάστημα"),
                                fontWeight = FontWeight.Bold,
                            )
                            Text(
                                buildString {
                                    if (item.itemCount > 0) append(trf("%s είδη", item.itemCount))
                                    item.order.delivery_address?.let {
                                        if (isNotEmpty()) append(" · ")
                                        append(it)
                                    }
                                },
                                style = MaterialTheme.typography.bodySmall,
                                color = FreshMuted,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                    item.order.store_order_number?.let {
                        Text("#%04d".format(it), color = FreshGreen, fontWeight = FontWeight.Bold)
                    }
                }
                Spacer(Modifier.height(12.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    StatusPill(item.order.status)
                    Spacer(Modifier.width(10.dp))
                    item.order.total_amount?.let {
                        Text("€" + "%.2f".format(it), fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
                    }
                }
                if (state.orderDetailId == item.order.id) {
                    Spacer(Modifier.height(10.dp))
                    HorizontalDivider(color = FreshChip)
                    Spacer(Modifier.height(8.dp))
                    Text(tr("Λεπτομέρειες"), fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleSmall)
                    Spacer(Modifier.height(4.dp))
                    item.order.delivery_address?.takeIf { it.isNotBlank() }?.let {
                        Text(trf("Διεύθυνση: %s", it), style = MaterialTheme.typography.bodySmall, color = FreshMuted)
                    }
                    Text(
                        tr("Σύνολο €") + "%.2f".format(item.order.total_amount ?: 0.0),
                        fontWeight = FontWeight.Bold,
                        color = FreshGreenDark,
                    )
                    Spacer(Modifier.height(8.dp))
                    Surface(onClick = { onTrack(item) }, color = FreshGreen, shape = RoundedCornerShape(12.dp)) {
                        Text(
                            tr("Παρακολούθηση"),
                            color = Color.White,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp),
                        )
                    }
                }
                    if (item.order.status == "delivered" && item.order.id !in state.reviewedOrderIds) {
                        Spacer(Modifier.height(8.dp))
                        Text(tr("Βαθμολόγησε την παραγγελία"), fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleSmall)
                        Spacer(Modifier.height(4.dp))
                        ReviewStarsRow(
                            onSubmit = { rating, comment ->
                                onSubmitReview(item.order.id, item.order.store_id, rating, comment)
                            },
                        )
                    }

                if (item.order.status == "delivered") {
                    Spacer(Modifier.height(10.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = { onReorderOrder(item.order.id, item.order.store_id) },
                            shape = RoundedCornerShape(14.dp),
                        ) {
                            Text(tr("Ξαναπαράγγειλε"), fontWeight = FontWeight.Bold, color = FreshGreenDark)
                        }
                    }
                }
                HorizontalDivider(Modifier.padding(vertical = 12.dp), color = FreshDivider)
                if (item.order.status == "pending" && item.order.payment_method == "card") {
                    UnpaidOrderActions(
                        busy = state.busy,
                        onPayCard = { onPayOrder(item.order.id) },
                        onPayCash = { onPayCashInstead(item.order.id) },
                        onCancel = { onCancelUnpaid(item.order.id) },
                    )
                    Spacer(Modifier.height(8.dp))
                }
                Row {
                    Button(
                        onClick = { onTrack(item) },
                        colors = ButtonDefaults.buttonColors(containerColor = FreshGreen),
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.weight(1f),
                    ) {
                        Icon(Icons.Outlined.Map, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text(tr("Παρακολούθηση"), fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }
    } // PullToRefreshBox
}

@Composable
private fun TrackTab(state: CustomerUiState, onRefresh: () -> Unit = {}, onPay: (String) -> Unit = {}, onPayCashInstead: (String) -> Unit = {}, onCancelUnpaid: (String) -> Unit = {}, onGoOrders: () -> Unit = {}, onGoHome: () -> Unit = {}, onReorderOrder: (String, String) -> Unit = { _, _ -> }, onLoadItems: (String) -> Unit = {}, onHelp: (String) -> Unit = {}) {
    val order = state.trackingOrder
    LaunchedEffect(order?.order?.id) { order?.order?.id?.let(onLoadItems) }
    val isCancelled = order?.order?.status in setOf("cancelled", "canceled", "rejected", "refunded")

    // Platform does not operate delivery fleet — map shows store + customer only.
    val deliveryPinLat = order?.order?.delivery_latitude ?: state.deliveryLat
    val deliveryPinLng = order?.order?.delivery_longitude ?: state.deliveryLng
    val storePinLat = order?.storeLat
        ?: state.stores.firstOrNull { it.id == order?.order?.store_id }?.latitude
    val storePinLng = order?.storeLng
        ?: state.stores.firstOrNull { it.id == order?.order?.store_id }?.longitude
    val markers = buildList {
        if (storePinLat != null && storePinLng != null) {
            add(MapMarker(storePinLat, storePinLng, order?.storeName ?: tr("Κατάστημα"), "#F97316"))
        }
        if (deliveryPinLat != null && deliveryPinLng != null) {
            add(MapMarker(deliveryPinLat, deliveryPinLng, tr("Εσύ"), "#10B981"))
        }
    }
    val centerLat = deliveryPinLat ?: storePinLat ?: markers.firstOrNull()?.lat ?: 39.6650
    val centerLng = deliveryPinLng ?: storePinLng ?: markers.firstOrNull()?.lng ?: 20.8537
    Column(Modifier.fillMaxSize().background(FreshBg)) {
        Row(
            Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 12.dp, vertical = 4.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(tr("Παρακολούθηση"), fontWeight = FontWeight.Bold)
            TextButton(onClick = onRefresh) {
                Text(tr("Ανανέωση"), color = FreshGreen, fontWeight = FontWeight.Bold)
            }
        }
        val needsPayEarly = order != null &&
            !isOrderPaid(order.order.payment_method, order.order.payment_status, order.order.status) &&
            (order.order.payment_method == "card" || order.order.status == "pending")
        val payInHero = needsPayEarly && !isCancelled && order?.order?.payment_method == "card" && order.order.status == "pending"
        Box(
            Modifier
                .fillMaxWidth()
                .then(if (payInHero) Modifier else Modifier.weight(if (isCancelled) 0.42f else 1f))
                .clip(RoundedCornerShape(bottomStart = 28.dp, bottomEnd = 28.dp)),
        ) {
            if (isCancelled && order != null) {
                CancelledHero(order.order)
            } else if (payInHero && order != null) {
                // Pay actions first: if the card sheet lagged or was closed, the customer sees them right away.
                Column(
                    Modifier.fillMaxWidth().background(FreshTealSoft).padding(horizontal = 20.dp, vertical = 18.dp),
                ) {
                    Text(tr("Αναμονή πληρωμής"), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = FreshInk)
                    Spacer(Modifier.height(4.dp))
                    Text(
                        tr("Η παραγγελία δεν στάλθηκε ακόμα. Πλήρωσε για να πάει στο κατάστημα."),
                        color = FreshMuted,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                    Spacer(Modifier.height(14.dp))
                    UnpaidOrderActions(
                        busy = state.busy,
                        onPayCard = { onPay(order.order.id) },
                        onPayCash = { onPayCashInstead(order.order.id) },
                        onCancel = { onCancelUnpaid(order.order.id) },
                    )
                }
            } else if (needsPayEarly) {
                Column(
                    Modifier.fillMaxSize().background(FreshTealSoft).padding(24.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.Center,
                ) {
                    Text(tr("Αναμονή πληρωμής"), style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = FreshInk)
                    Spacer(Modifier.height(8.dp))
                    Text(tr("Η παραγγελία δεν στάλθηκε στο κατάστημα ακόμα.\nΟλοκλήρωσε την πληρωμή για να συνεχίσεις."), color = FreshMuted, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                }
            } else {
                MapboxView(
                    modifier = Modifier.fillMaxSize(),
                    centerLat = centerLat,
                    centerLng = centerLng,
                    markers = markers,
                )
            }
        }
        Column(
            Modifier
                .fillMaxWidth()
                .weight(1f, fill = false)
                .verticalScroll(rememberScrollState())
                .navigationBarsPadding()
                .padding(16.dp),
        ) {
            if (order == null) {
                Column(
                    Modifier.fillMaxWidth().padding(vertical = 24.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Text(tr("Δεν παρακολουθείς παραγγελία"), fontWeight = FontWeight.Bold, color = FreshInk)
                    Spacer(Modifier.height(6.dp))
                    Text(
                        tr("Άνοιξε τις παραγγελίες σου ή γύρνα στην αρχική για να παραγγείλεις."),
                        color = FreshMuted,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                    Spacer(Modifier.height(16.dp))
                    Button(
                        onClick = onGoOrders,
                        colors = ButtonDefaults.buttonColors(containerColor = FreshGreen),
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(tr("Οι παραγγελίες μου"), fontWeight = FontWeight.Bold)
                    }
                    Spacer(Modifier.height(8.dp))
                    OutlinedButton(
                        onClick = onGoHome,
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(tr("Αρχική"), fontWeight = FontWeight.SemiBold, color = FreshInk)
                    }
                }
            } else {
                val etaMin = estimateEtaMinutes(order.order)
                val headline = run {
                    val store = state.stores.firstOrNull { it.id == order.order.store_id }
                    val platform = store == null || isPlatformFulfilment(store)
                    val paid = isOrderPaid(order.order.payment_method, order.order.payment_status, order.order.status)
                    val base = trackHeadline(
                        order.order.status,
                        state.driverLocation != null,
                        platformDelivery = platform,
                        paid = paid,
                        paymentMethod = order.order.payment_method,
                    )
                    val isPickup = order.order.delivery_address?.trim()?.startsWith("Παραλαβή") == true
                    val sched = scheduledLabel(order.order.scheduled_for)
                    when {
                        isPickup && order.order.status == "ready" -> "Έτοιμη για παραλαβή!" to "Πέρνα από το κατάστημα και πες το όνομά σου"
                        isPickup && order.order.status in listOf("picked_up", "on_the_way", "in_transit", "arrived") -> "Έτοιμη για παραλαβή!" to "Σε περιμένει στο κατάστημα"
                        isPickup && order.order.status == "delivered" -> "Παραλήφθηκε" to "Καλή όρεξη!"
                        sched != null && order.order.status in listOf("placed", "accepted", "confirmed") ->
                            base.first to (if (isPickup) trf("Προγραμματισμένη παραλαβή για τις %s", sched) else trf("Προγραμματισμένη για τις %s", sched))
                        else -> base
                    }
                }
                // Store + order number on the left, status on the right; payment chips below.
                Row(verticalAlignment = Alignment.Top) {
                    Column(Modifier.weight(1f)) {
                        Text(
                            order.storeName?.trim() ?: tr("Παραγγελία"),
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold,
                            color = FreshInk,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        val meta = listOfNotNull(
                            order.order.store_order_number?.let { "#%04d".format(it) },
                            formatOrderTime(order.order.created_at),
                        ).joinToString(" · ")
                        if (meta.isNotBlank()) {
                            Text(meta, color = FreshMuted, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                    Spacer(Modifier.width(8.dp))
                    StatusPill(order.order.status)
                }
                val payLabel = paymentStatusLabel(order.order.payment_method, order.order.payment_status, order.order.status)
                val refundLabel = refundStatusLabel(order.order.status, order.order.payment_method, order.order.refunded_amount, order.order.payment_status)
                if (!isCancelled && (payLabel != null || order.order.status == "delivered")) {
                    Spacer(Modifier.height(8.dp))
                    Row(
                        Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        payLabel?.let { TrackChip(it, positive = it.contains("Πληρώθηκε")) }
                        refundLabel?.let { TrackChip(it, positive = false) }
                        if (order.order.status == "delivered") {
                            Surface(
                                onClick = { onReorderOrder(order.order.id, order.order.store_id) },
                                color = FreshGreenSoft,
                                shape = RoundedCornerShape(999.dp),
                            ) {
                                Text(
                                    tr("Παράγγειλε ξανά"),
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.SemiBold,
                                    color = FreshGreenDark,
                                )
                            }
                        }
                    }
                }
                if (isCancelled) {
                    Spacer(Modifier.height(14.dp))
                    CancelledDetails(
                        order = order.order,
                        onReorder = { onReorderOrder(order.order.id, order.order.store_id) },
                        onGoOrders = onGoOrders,
                    )
                } else {
                Spacer(Modifier.height(10.dp))
                // ETA + headline
                Row(
                    Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(Modifier.weight(1f)) {
                        Text(headline.first, fontWeight = FontWeight.ExtraBold, style = MaterialTheme.typography.titleLarge)
                        Spacer(Modifier.height(2.dp))
                        Text(headline.second, color = FreshMuted, style = MaterialTheme.typography.bodyMedium)
                    }
                    if (etaMin != null) {
                        val prepLabel = storePrepMinutes(order.order)
                        Surface(color = FreshGreenSoft, shape = RoundedCornerShape(14.dp)) {
                            Column(
                                Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                            ) {
                                Text(
                                    if (order.order.status in listOf("ready", "picked_up", "on_the_way", "in_transit", "arrived"))
                                        tr("Παράδοση")
                                    else
                                        tr("Ετοιμασία"),
                                    color = FreshMuted,
                                    style = MaterialTheme.typography.labelSmall,
                                )
                                Text(
                                    trf("~%s΄", etaMin),
                                    color = FreshGreen,
                                    fontWeight = FontWeight.Bold,
                                    style = MaterialTheme.typography.titleMedium,
                                )
                                if (prepLabel != null && order.order.status in listOf("accepted", "confirmed", "preparing")) {
                                    Text(
                                        trf("από %s΄", prepLabel),
                                        color = FreshMuted,
                                        style = MaterialTheme.typography.labelSmall,
                                    )
                                }
                            }
                        }
                    }
                }
                Spacer(Modifier.height(12.dp))
                OrderStatusTimeline(status = order.order.status)
                Spacer(Modifier.height(12.dp))
                Surface(
                    color = FreshGreenSoft,
                    shape = RoundedCornerShape(18.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            Icons.Outlined.Storefront,
                            contentDescription = null,
                            tint = FreshGreen,
                        )
                        Spacer(Modifier.width(10.dp))
                        Text(
                            run {
                                val prep = storePrepMinutes(order.order)
                                when {
                                    order.order.status == "pending" && order.order.payment_method == "card" ->
                                        tr("Ολοκλήρωσε την πληρωμή με κάρτα για να σταλεί στο κατάστημα.")
                                    order.order.status == "pending" ->
                                        tr("Η παραγγελία στάλθηκε. Περιμένουμε αποδοχή από το κατάστημα.")
                                    order.order.status == "delivered" ->
                                        tr("Καλή όρεξη!")
                                    order.order.status in listOf("accepted", "confirmed", "preparing") ->
                                        if (prep != null)
                                            run {
                                                val ready = java.time.LocalTime.now().plusMinutes(prep.toLong())
                                                tr("Έτοιμο περίπου στις %02d:%02d · παράδοση από το κατάστημα.").format(ready.hour, ready.minute)
                                            }
                                        else
                                            tr("Το κατάστημα ετοιμάζει την παραγγελία. Η παράδοση γίνεται από το κατάστημα.")
                                    order.order.status in listOf("ready", "picked_up", "on_the_way", "in_transit", "arrived") -> {
                                        val store = state.stores.firstOrNull { it.id == order.order.store_id }
                                        if (store != null && !isPlatformFulfilment(store))
                                            tr("Το κατάστημα παραδίδει με τον δικό του διανομέα — δεν περιμένεις οδηγό συστήματος.")
                                        else if (order.order.status == "ready")
                                            tr("Έτοιμη — αναζητούμε οδηγό Fresh2GO.")
                                        else
                                            tr("Ο οδηγός Fresh2GO είναι καθ' οδόν.")
                                    }
                                    else ->
                                        tr("Το κατάστημα διαχειρίζεται την ετοιμασία και την παράδοση.")
                                }
                            },
                            color = FreshInk,
                            fontWeight = FontWeight.SemiBold,
                            style = MaterialTheme.typography.bodyMedium,
                        )
                    }
                }
                } // end !isCancelled
                if (state.trackingItemsFor == order.order.id && state.trackingItems.isNotEmpty() || (order.order.total_amount ?: 0.0) > 0) {
                    Spacer(Modifier.height(12.dp))
                    OrderSummaryCard(
                        order = order.order,
                        items = if (state.trackingItemsFor == order.order.id) state.trackingItems else emptyList(),
                    )
                }
                Spacer(Modifier.height(6.dp))
                TextButton(onClick = { onHelp(order.order.id) }, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.Outlined.Headset, contentDescription = null, tint = FreshMuted, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(tr("Βοήθεια με αυτή την παραγγελία"), color = FreshMuted, fontWeight = FontWeight.SemiBold)
                }
                // Unpaid card order: card retry, switch to cash, or cancel. The sheet is opened
                // once by placeOrder(); it is NOT auto-reopened here (that caused a duplicate
                // sheet and re-opened it every time the customer came back to this screen).
                val needsPay = order.order.payment_method == "card" &&
                    order.order.status == "pending" &&
                    !isOrderPaid(order.order.payment_method, order.order.payment_status, order.order.status)
                if (needsPay && !payInHero) {
                    Spacer(Modifier.height(12.dp))
                    Surface(
                        color = FreshGreen.copy(alpha = 0.08f),
                        shape = RoundedCornerShape(16.dp),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(Modifier.padding(14.dp)) {
                            Text(tr("Η παραγγελία δεν στάλθηκε ακόμα"), fontWeight = FontWeight.Bold, color = FreshInk)
                            Text(
                                tr("Ολοκλήρωσε την πληρωμή ή πλήρωσε με μετρητά στον διανομέα."),
                                color = FreshMuted,
                                style = MaterialTheme.typography.bodySmall,
                            )
                            Spacer(Modifier.height(10.dp))
                            UnpaidOrderActions(
                                busy = state.busy,
                                onPayCard = { onPay(order.order.id) },
                                onPayCash = { onPayCashInstead(order.order.id) },
                                onCancel = { onCancelUnpaid(order.order.id) },
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PaymentChoice(
    selected: Boolean,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    title: String,
    subtitle: String,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
    badge: (@Composable () -> Unit)? = null,
) {
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = if (selected) FreshGreenSoft else FreshSurface,
        border = androidx.compose.foundation.BorderStroke(
            if (selected) 2.dp else 1.5.dp,
            if (selected) FreshGreen else FreshChip,
        ),
        modifier = modifier.clickable(onClick = onClick),
    ) {
        Column(Modifier.padding(horizontal = 12.dp, vertical = 12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(icon, contentDescription = null, tint = FreshInk)
                Spacer(Modifier.weight(1f))
                if (selected) Text("✓", color = FreshGreen, fontWeight = FontWeight.Bold)
            }
            Spacer(Modifier.height(6.dp))
            Text(title, fontWeight = FontWeight.Bold, color = FreshInk, style = MaterialTheme.typography.bodyMedium)
            Text(subtitle, style = MaterialTheme.typography.labelSmall, color = FreshMuted)
            if (badge != null) {
                Spacer(Modifier.height(8.dp))
                badge()
            }
        }
    }
}

/**
 * Google's official Google Pay acceptance mark, unmodified (res/drawable/google_pay_mark, from
 * Google-Pay-Acceptance.zip on the Google Pay brand guidelines page). Clear space of at least half
 * the super-G height is kept by the padding; the mark is never recoloured, cropped or translated.
 */
@Composable
private fun GooglePayMark() {
    Image(
        painter = painterResource(R.drawable.google_pay_mark),
        contentDescription = "Google Pay",
        // 28dp tall; 6dp around it ≥ half the super-G height (Google's minimum clear space).
        modifier = Modifier.padding(6.dp).height(28.dp),
    )
}

/** Card retry · switch to cash · cancel — for a card order that was never paid. */
@Composable
private fun UnpaidOrderActions(
    busy: Boolean,
    onPayCard: () -> Unit,
    onPayCash: () -> Unit,
    onCancel: () -> Unit,
) {
    var confirmCancel by remember { mutableStateOf(false) }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Button(
            onClick = onPayCard,
            enabled = !busy,
            colors = ButtonDefaults.buttonColors(containerColor = FreshGreen),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth().height(52.dp),
        ) {
            Icon(Icons.Outlined.CreditCard, contentDescription = null)
            Spacer(Modifier.width(8.dp))
            Text(tr("Πλήρωσε με κάρτα"), fontWeight = FontWeight.Bold)
        }
        OutlinedButton(
            onClick = onPayCash,
            enabled = !busy,
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth().height(52.dp),
        ) {
            Icon(Icons.Outlined.Wallet, contentDescription = null, tint = FreshInk)
            Spacer(Modifier.width(8.dp))
            Text(tr("Πληρωμή με μετρητά στον διανομέα"), fontWeight = FontWeight.Bold, color = FreshInk)
        }
        TextButton(
            onClick = { confirmCancel = true },
            enabled = !busy,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Text(tr("Ακύρωση παραγγελίας"), color = FreshMuted)
        }
    }
    if (confirmCancel) {
        AlertDialog(
            onDismissRequest = { confirmCancel = false },
            title = { Text(tr("Ακύρωση παραγγελίας;")) },
            text = { Text(tr("Η παραγγελία δεν έχει πληρωθεί, οπότε δεν θα γίνει καμία χρέωση.")) },
            confirmButton = {
                TextButton(onClick = { confirmCancel = false; onCancel() }) { Text(tr("Ακύρωση παραγγελίας")) }
            },
            dismissButton = {
                TextButton(onClick = { confirmCancel = false }) { Text(tr("Πίσω")) }
            },
        )
    }
}

// Five short steps so every label fits on a phone (accepted + preparing are one step).
private val TRACK_STEPS = listOf(
    "placed" to tr("Στάλθηκε"),
    "preparing" to tr("Ετοιμασία"),
    "ready" to tr("Έτοιμη"),
    "picked_up" to tr("Έρχεται"),
    "delivered" to tr("Παραδόθηκε"),
)

@Composable
private fun OrderStatusTimeline(status: String) {
    val normalized = when (status) {
        "pending" -> "placed"
        "accepted", "confirmed" -> "preparing"
        "on_the_way", "in_transit", "arrived" -> "picked_up"
        else -> status
    }
    val idx = TRACK_STEPS.indexOfFirst { it.first == normalized }.coerceAtLeast(0)
    val pulseT = androidx.compose.animation.core.rememberInfiniteTransition(label = "track")
    val pulse by pulseT.animateFloat(
        initialValue = 1f, targetValue = 1.9f,
        animationSpec = androidx.compose.animation.core.infiniteRepeatable(
            androidx.compose.animation.core.tween(1100), androidx.compose.animation.core.RepeatMode.Restart,
        ),
        label = "pulse",
    )
    val isFinal = normalized == "delivered" || normalized == "cancelled"
    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
        TRACK_STEPS.forEachIndexed { i, (_, label) ->
            val done = i <= idx
            val active = i == idx
            Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.weight(1f)) {
                // Connector halves sit behind the dot, so the line runs dot to dot.
                Box(Modifier.fillMaxWidth().height(18.dp), contentAlignment = Alignment.Center) {
                    Row(Modifier.fillMaxWidth()) {
                        Box(
                            Modifier.weight(1f).height(3.dp)
                                .background(if (i == 0) Color.Transparent else if (i <= idx) FreshGreen else FreshChip),
                        )
                        Box(
                            Modifier.weight(1f).height(3.dp)
                                .background(if (i == TRACK_STEPS.lastIndex) Color.Transparent else if (i < idx) FreshGreen else FreshChip),
                        )
                    }
                    if (active && !isFinal) {
                        Box(
                            Modifier
                                .size(18.dp)
                                .graphicsLayer { scaleX = pulse; scaleY = pulse; alpha = (1.9f - pulse) / 0.9f * 0.45f }
                                .clip(CircleShape)
                                .background(FreshGreen),
                        )
                    }
                    Box(
                        Modifier
                            .size(if (active) 18.dp else 12.dp)
                            .clip(CircleShape)
                            .background(if (done) FreshGreen else FreshChip),
                        contentAlignment = Alignment.Center,
                    ) {
                        if (done && !active) Text("✓", color = Color.White, fontSize = 8.sp, fontWeight = FontWeight.Bold)
                    }
                }
                Spacer(Modifier.height(4.dp))
                Text(
                    label,
                    color = if (done) FreshInk else FreshMuted,
                    fontWeight = if (active) FontWeight.Bold else FontWeight.Normal,
                    fontSize = 11.sp,
                    maxLines = 1,
                    softWrap = false,
                    textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                )
            }
        }
    }
}

@Composable
private fun TrackChip(text: String, positive: Boolean) {
    Surface(color = if (positive) FreshGreenSoft else FreshChip, shape = RoundedCornerShape(999.dp)) {
        Text(
            text,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
            style = MaterialTheme.typography.labelMedium,
            fontWeight = FontWeight.SemiBold,
            color = if (positive) FreshGreenDark else FreshInk,
            maxLines = 1,
        )
    }
}

/** "18/12 20:43" in the phone's time zone. */
private fun formatOrderTime(iso: String?): String? = runCatching {
    val t = java.time.OffsetDateTime.parse(iso!!).atZoneSameInstant(java.time.ZoneId.systemDefault())
    "%02d/%02d %02d:%02d".format(t.dayOfMonth, t.monthValue, t.hour, t.minute)
}.getOrNull()

/** Customer-friendly reason; the raw internal note is never shown. */
private fun cancelReason(notes: String?): String {
    val n = notes.orEmpty()
    return when {
        n.contains("Αυτόματη ακύρωση") -> "Το κατάστημα δεν απάντησε εγκαίρως, οπότε την ακυρώσαμε για να μην περιμένεις."
        n.contains("support", ignoreCase = true) || n.contains("υποστήριξ", ignoreCase = true) -> "Ακυρώθηκε από την υποστήριξη Fresh2GO."
        n.contains("customer", ignoreCase = true) || n.contains("πελάτ", ignoreCase = true) -> "Την ακύρωσες εσύ."
        else -> tr("Η παραγγελία δεν θα ετοιμαστεί.")
    }
}

private fun cancelMoneyLine(o: com.freshdelivery.nativecustomer.data.OrderRow): Pair<String, Boolean> {
    val method = o.payment_method?.lowercase().orEmpty()
    if (method != "card" && method != "stripe") return "Δεν χρεώθηκες τίποτα." to false
    val ps = o.payment_status?.lowercase().orEmpty()
    val refunded = o.refunded_amount ?: 0.0
    val charged = refunded > 0 || ps in setOf("paid", "succeeded", "complete", "completed", "refunded")
    return when {
        !charged -> tr("Η κάρτα σου δεν χρεώθηκε.") to false
        refunded > 0 -> tr("Επιστρέψαμε €%.2f στην κάρτα σου. Εμφανίζεται στον λογαριασμό σου σε 5–10 εργάσιμες.").format(refunded) to true
        else -> tr("Η επιστροφή στην κάρτα σου έχει ξεκινήσει. Εμφανίζεται σε 5–10 εργάσιμες.") to true
    }
}

@Composable
private fun CancelledHero(o: com.freshdelivery.nativecustomer.data.OrderRow) {
    Column(
        Modifier.fillMaxSize().background(FreshRoseSoft).padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Box(
            Modifier.size(56.dp).clip(CircleShape).background(FreshSurface),
            contentAlignment = Alignment.Center,
        ) {
            Text("✕", color = FreshRose, fontSize = 26.sp, fontWeight = FontWeight.Bold)
        }
        Spacer(Modifier.height(10.dp))
        Text(tr("Η παραγγελία ακυρώθηκε"), fontWeight = FontWeight.ExtraBold, color = FreshInk, style = MaterialTheme.typography.titleLarge)
        Spacer(Modifier.height(4.dp))
        Text(
            cancelReason(o.notes),
            color = FreshMuted,
            style = MaterialTheme.typography.bodyMedium,
            textAlign = androidx.compose.ui.text.style.TextAlign.Center,
        )
    }
}

@Composable
private fun CancelledDetails(
    order: com.freshdelivery.nativecustomer.data.OrderRow,
    onReorder: () -> Unit,
    onGoOrders: () -> Unit,
) {
    val (money, isRefund) = cancelMoneyLine(order)
    Surface(
        color = if (isRefund) FreshGreenSoft else FreshSurface,
        shape = RoundedCornerShape(16.dp),
        border = if (isRefund) null else androidx.compose.foundation.BorderStroke(1.dp, FreshChip),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(
                if (order.payment_method == "cash") Icons.Outlined.Wallet else Icons.Outlined.CreditCard,
                contentDescription = null,
                tint = if (isRefund) FreshGreenDark else FreshInk,
            )
            Spacer(Modifier.width(10.dp))
            Text(money, color = FreshInk, fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.bodyMedium)
        }
    }
    Spacer(Modifier.height(12.dp))
    Button(
        onClick = onReorder,
        colors = ButtonDefaults.buttonColors(containerColor = FreshGreen),
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier.fillMaxWidth().height(52.dp),
    ) {
        Text(tr("Παράγγειλε ξανά"), fontWeight = FontWeight.Bold)
    }
    Spacer(Modifier.height(4.dp))
    TextButton(onClick = onGoOrders, modifier = Modifier.fillMaxWidth()) {
        Text(tr("Οι παραγγελίες μου"), color = FreshMuted, fontWeight = FontWeight.SemiBold)
    }
}

/** Collapsible "what you ordered + what you pay" card. */
@Composable
private fun OrderSummaryCard(
    order: com.freshdelivery.nativecustomer.data.OrderRow,
    items: List<com.freshdelivery.nativecustomer.data.OrderItemRow>,
) {
    var open by remember(order.id) { mutableStateOf(false) }
    val food = order.total_amount ?: 0.0
    val fee = order.delivery_fee ?: 0.0
    val tip = order.tip_amount ?: 0.0
    val total = food + fee + tip
    val count = items.sumOf { it.quantity.coerceAtLeast(1) }
    Surface(
        color = FreshSurface,
        shape = RoundedCornerShape(16.dp),
        border = androidx.compose.foundation.BorderStroke(1.dp, FreshChip),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(Modifier.clickable { open = !open }.padding(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    if (count > 0) "Η παραγγελία σου · $count ${if (count == 1) "προϊόν" else "προϊόντα"}" else "Η παραγγελία σου",
                    fontWeight = FontWeight.Bold,
                    color = FreshInk,
                    modifier = Modifier.weight(1f),
                )
                Text("€%.2f".format(total), fontWeight = FontWeight.Bold, color = FreshInk)
                Spacer(Modifier.width(6.dp))
                Text(if (open) "▴" else "▾", color = FreshMuted)
            }
            if (open) {
                Spacer(Modifier.height(10.dp))
                items.forEach { it ->
                    Row(Modifier.fillMaxWidth().padding(vertical = 3.dp)) {
                        Text("${it.quantity.coerceAtLeast(1)}×", color = FreshMuted, modifier = Modifier.width(30.dp))
                        Text(it.name ?: tr("Προϊόν"), color = FreshInk, modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
                        val line = it.price ?: ((it.unit_price ?: 0.0) * it.quantity.coerceAtLeast(1))
                        Text("€%.2f".format(line), color = FreshInk, style = MaterialTheme.typography.bodyMedium)
                    }
                }
                if (items.isNotEmpty()) {
                    Spacer(Modifier.height(8.dp))
                    Box(Modifier.fillMaxWidth().height(1.dp).background(FreshChip))
                    Spacer(Modifier.height(8.dp))
                }
                SummaryLine(tr("Προϊόντα"), food)
                SummaryLine(tr("Παράδοση"), fee, freeWhenZero = true)
                if (tip > 0) SummaryLine(tr("Φιλοδώρημα"), tip)
                Spacer(Modifier.height(4.dp))
                Row(Modifier.fillMaxWidth()) {
                    Text(tr("Σύνολο"), fontWeight = FontWeight.Bold, color = FreshInk, modifier = Modifier.weight(1f))
                    Text("€%.2f".format(total), fontWeight = FontWeight.Bold, color = FreshInk)
                }
                Text(
                    if (order.payment_method == "cash") "Πληρωμή με μετρητά στην παράδοση" else "Πληρωμή με κάρτα",
                    color = FreshMuted,
                    style = MaterialTheme.typography.labelSmall,
                )
            }
        }
    }
}

@Composable
private fun SummaryLine(label: String, amount: Double, freeWhenZero: Boolean = false) {
    Row(Modifier.fillMaxWidth().padding(vertical = 2.dp)) {
        Text(label, color = FreshMuted, modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
        Text(
            if (freeWhenZero && amount <= 0.0) tr("Δωρεάν") else "€%.2f".format(amount),
            color = if (freeWhenZero && amount <= 0.0) FreshGreenDark else FreshInk,
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}

private fun trackHeadline(
    status: String,
    hasDriverLoc: Boolean,
    platformDelivery: Boolean = true,
    paid: Boolean = true,
    paymentMethod: String? = null,
): Pair<String, String> = when (status) {
    "pending" -> {
        if (!paid && paymentMethod?.lowercase() == "card")
            tr("Ολοκλήρωσε την πληρωμή") to tr("Με κάρτα — μόλις πληρωθεί, η παραγγελία πάει στο κατάστημα")
        else
            tr("Σε επεξεργασία") to tr("Επιβεβαιώνουμε την παραγγελία")
    }
    "placed" -> tr("Στάλθηκε στο κατάστημα") to (if (paid) tr("Πληρωμή OK · περιμένουμε αποδοχή") else tr("Περιμένουμε επιβεβαίωση από το κατάστημα"))
    "accepted", "confirmed" -> tr("Το κατάστημα αποδέχτηκε") to tr("Ετοιμάζουν την παραγγελία σου")
    "preparing" -> tr("Ετοιμάζεται") to tr("Το κατάστημα μαγειρεύει / ετοιμάζει")
    "ready" -> {
        if (platformDelivery)
            tr("Έτοιμη από το κατάστημα") to (if (hasDriverLoc) tr("Ο οδηγός Fresh2GO πλησιάζει") else tr("Αναζητούμε οδηγό Fresh2GO"))
        else
            tr("Έτοιμη") to tr("Το κατάστημα θα την παραδώσει · δεν περιμένεις οδηγό πλατφόρμας")
    }
    "picked_up", "on_the_way", "in_transit", "arrived" -> {
        if (platformDelivery)
            tr("Καθ' οδόν") to (if (hasDriverLoc) tr("Ο οδηγός είναι στο δρόμο") else tr("Παράδοση Fresh2GO"))
        else
            tr("Καθ' οδόν από το κατάστημα") to tr("Παράδοση από το κατάστημα — ολοκληρώνεται χωρίς οδηγό συστήματος")
    }
    "delivered" -> tr("Παραδόθηκε") to tr("Καλή όρεξη!")
    "cancelled" -> tr("Ακυρώθηκε") to tr("Η παραγγελία ακυρώθηκε")
    else -> statusLabel(status) to ""
}

/** Minutes left until store says order is ready (store prep time, not fleet ETA). */
private fun estimateEtaMinutes(order: com.freshdelivery.nativecustomer.data.OrderRow): Int? {
    if (order.status in listOf("delivered", "cancelled", "rejected", "refunded")) return null
    if (order.status == "pending" || order.status == "placed") return null

    fun parseMs(iso: String?): Long? {
        if (iso.isNullOrBlank()) return null
        return runCatching { java.time.Instant.parse(iso).toEpochMilli() }.getOrNull()
            ?: runCatching { java.time.OffsetDateTime.parse(iso).toInstant().toEpochMilli() }.getOrNull()
    }

    // Prefer explicit ready-at from store / system
    parseMs(order.predicted_ready_at)?.let { readyMs ->
        val remaining = ((readyMs - System.currentTimeMillis()) / 60_000.0).toInt()
        return remaining.coerceAtLeast(0)
    }

    val prepMin = order.estimated_prep_time?.takeIf { it > 0 }
    val startMs = parseMs(order.accepted_at) ?: parseMs(order.created_at)

    if (prepMin != null && startMs != null) {
        val endMs = startMs + prepMin * 60_000L
        val remaining = ((endMs - System.currentTimeMillis()) / 60_000.0).toInt()
        // During kitchen statuses show remaining prep; once ready/out show small buffer for store delivery
        return when (order.status) {
            "ready", "picked_up", "on_the_way", "in_transit", "arrived" ->
                remaining.coerceIn(0, (prepMin / 2).coerceAtLeast(5) + 10)
            else -> remaining.coerceIn(0, prepMin + 10)
        }
    }

    // Fallback if store has not set prep yet
    return when (order.status) {
        "accepted", "confirmed", "preparing" -> prepMin ?: 20
        "ready" -> 15
        "picked_up", "on_the_way", "in_transit", "arrived" -> 12
        else -> prepMin
    }
}

/** Total prep minutes the store set (for labels). */
private fun storePrepMinutes(order: com.freshdelivery.nativecustomer.data.OrderRow): Int? =
    order.estimated_prep_time?.takeIf { it > 0 }


@Composable
private fun ProfileTab(
    state: CustomerUiState,
    onSaveProfile: (String, String) -> Unit,
    onSignOut: () -> Unit,
    onOpenSupport: () -> Unit = {},
    onOpenPayments: () -> Unit = {},
    onBackToHome: () -> Unit = {},
    onDeleteAccount: () -> Unit = {},
    onOpenFeedback: () -> Unit = {},
    onGoOrders: () -> Unit = {},
    onRedeemPoints: () -> Unit = {},
    onUsePointsCoupon: (String) -> Unit = {},
) {
    var confirmDelete by remember { mutableStateOf(false) }
    var editing by remember { mutableStateOf(false) }
    val ctx = androidx.compose.ui.platform.LocalContext.current
    if (confirmDelete) {
        AlertDialog(
            onDismissRequest = { confirmDelete = false },
            title = { Text(tr("Οριστική διαγραφή λογαριασμού;")) },
            text = { Text(tr("Διαγράφονται μόνιμα ο λογαριασμός και τα προσωπικά σου στοιχεία. Οι παλιές παραγγελίες κρατούνται ανώνυμα για λογιστικούς λόγους. Αυτό δεν αναιρείται.")) },
            confirmButton = {
                TextButton(onClick = { confirmDelete = false; onDeleteAccount() }) {
                    Text(tr("Διαγραφή"), color = FreshRose, fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text(tr("Άκυρο")) } },
        )
    }
    var fullName by remember(state.profile?.full_name) {
        mutableStateOf(state.profile?.full_name ?: "")
    }
    var phone by remember(state.profile?.phone) {
        mutableStateOf(state.profile?.phone ?: "")
    }
    val fieldColors = OutlinedTextFieldDefaults.colors(
        focusedBorderColor = FreshGreen,
        focusedLabelColor = FreshGreen,
        cursorColor = FreshGreen,
        focusedContainerColor = FreshSurface,
        unfocusedContainerColor = FreshSurface,
    )
    val displayName = fullName.trim().ifBlank { state.userEmail?.substringBefore("@") ?: tr("Φίλε του Fresh2GO") }
    val initials = displayName.split(Regex("\\s+")).filter { it.isNotBlank() }.take(2)
        .joinToString("") { it.first().uppercase() }.ifBlank { "F" }
    val phoneOk = (state.profile?.phone?.filter { it.isDigit() }?.length ?: 0) >= 10
    val delivered = state.orders.count { it.order.status == "delivered" }
    Column(
        Modifier
            .fillMaxSize()
            .background(FreshBg)
            .statusBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp)
            .navigationBarsPadding()
            .padding(bottom = 24.dp),
    ) {
        Row(
            Modifier.fillMaxWidth().padding(vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(
                onClick = onBackToHome,
                modifier = Modifier
                    .size(40.dp)
                    .shadow(3.dp, RoundedCornerShape(14.dp))
                    .clip(RoundedCornerShape(14.dp))
                    .background(FreshSurface),
            ) {
                Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = tr("Αρχική"), tint = FreshInk)
            }
            Spacer(Modifier.width(10.dp))
            Text(tr("Λογαριασμός"), style = MaterialTheme.typography.headlineMedium)
        }

        // Who you are
        Column(
            Modifier
                .fillMaxWidth()
                .shadow(4.dp, RoundedCornerShape(22.dp))
                .clip(RoundedCornerShape(22.dp))
                .background(FreshSurface)
                .padding(16.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                    Modifier.size(56.dp).clip(CircleShape).background(FreshGradient),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(initials, color = Color.White, fontWeight = FontWeight.ExtraBold, fontSize = 20.sp)
                }
                Spacer(Modifier.width(14.dp))
                Column(Modifier.weight(1f)) {
                    Text(displayName, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    state.userEmail?.let { Text(it, color = FreshMuted, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis) }
                    if (phoneOk) Text(state.profile?.phone.orEmpty(), color = FreshMuted, style = MaterialTheme.typography.bodySmall)
                }
                TextButton(onClick = { editing = !editing }) {
                    Text(if (editing) tr("Κλείσιμο") else tr("Επεξεργασία"), color = FreshGreen, fontWeight = FontWeight.Bold)
                }
            }
            if (!phoneOk && !editing) {
                Spacer(Modifier.height(8.dp))
                Surface(onClick = { editing = true }, color = FreshTealSoft, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth()) {
                    Text(
                        tr("Πρόσθεσε το κινητό σου, για να σε βρίσκει το κατάστημα στην παράδοση →"),
                        modifier = Modifier.padding(10.dp),
                        color = FreshInk,
                        style = MaterialTheme.typography.bodySmall,
                        fontWeight = FontWeight.SemiBold,
                    )
                }
            }
            if (editing) {
                Spacer(Modifier.height(12.dp))
                OutlinedTextField(
                    value = fullName,
                    onValueChange = { fullName = it },
                    label = { Text(tr("Ονοματεπώνυμο")) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp),
                    colors = fieldColors,
                )
                Spacer(Modifier.height(10.dp))
                OutlinedTextField(
                    value = phone,
                    onValueChange = { phone = it },
                    label = { Text(tr("Κινητό τηλέφωνο")) },
                    placeholder = { Text("69xxxxxxxx") },
                    singleLine = true,
                    isError = phone.isNotBlank() && phone.filter { it.isDigit() }.length < 10,
                    supportingText = if (phone.isNotBlank() && phone.filter { it.isDigit() }.length < 10) {
                        { Text(tr("Γράψε όλο το κινητό (10 ψηφία)")) }
                    } else null,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp),
                    colors = fieldColors,
                )
                Spacer(Modifier.height(12.dp))
                Button(
                    onClick = { onSaveProfile(fullName.trim(), phone.trim()); editing = false },
                    enabled = !state.savingProfile && fullName.isNotBlank() &&
                        (phone.isBlank() || phone.filter { it.isDigit() }.length >= 10),
                    modifier = Modifier.fillMaxWidth().height(48.dp),
                    shape = RoundedCornerShape(24.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = FreshGreen),
                ) {
                    if (state.savingProfile) CircularProgressIndicator(color = Color.White, modifier = Modifier.size(20.dp))
                    else Text(tr("Αποθήκευση"), fontWeight = FontWeight.Bold)
                }
            }
            Spacer(Modifier.height(14.dp))
            HorizontalDivider(color = FreshDivider)
            Spacer(Modifier.height(12.dp))
            Row(Modifier.fillMaxWidth()) {
                ProfileStat("$delivered", if (delivered == 1) "παραγγελία" else "παραγγελίες", Modifier.weight(1f))
                ProfileStat("${state.loyalty?.points ?: 0}", tr("πόντοι"), Modifier.weight(1f))
                ProfileStat("${state.favoriteStoreIds.size}", tr("αγαπημένα"), Modifier.weight(1f))
            }
        }

        Spacer(Modifier.height(8.dp))
        ProfileSectionTitle(tr("Ανταμοιβές"))
        val loyalty = state.loyalty?.takeIf { it.enabled }
        val invite = state.invite?.takeIf { it.enabled }
        var showPoints by remember { mutableStateOf(false) }
        var showInvite by remember { mutableStateOf(false) }
        ProfileGroup {
            if (loyalty != null) {
                val sub = when {
                    loyalty.coupon_code != null -> trf("Έχεις κουπόνι −€%s · πάτα για χρήση", "%.0f".format(loyalty.coupon_euro ?: loyalty.redeem_euro))
                    loyalty.points >= loyalty.redeem_points -> trf("%s πόντοι · εξαργύρωσε για €%s", loyalty.points, "%.0f".format(loyalty.redeem_euro))
                    else -> trf("%s πόντοι · %s = €%s", loyalty.points, loyalty.redeem_points, "%.0f".format(loyalty.redeem_euro))
                }
                ProfileRow(Icons.Outlined.Star, tr("Πόντοι Fresh2GO"), sub) { showPoints = true }
            }
            if (invite != null) {
                if (loyalty != null) HorizontalDivider(color = FreshDivider, modifier = Modifier.padding(start = 68.dp))
                val sub = if (invite.unused_code != null)
                    trf("Έχεις κωδικό φίλου −€%s · πάτα για χρήση", "%.0f".format(invite.reward_euro))
                else trf("Εσύ και ο φίλος σου παίρνετε €%s", "%.0f".format(invite.reward_euro))
                ProfileRow(Icons.Outlined.LocalOffer, tr("Κάλεσε φίλους"), sub) { showInvite = true }
            }
        }

        // Friend's code: only for new customers who can still use one.
        if (invite != null && invite.can_apply) {
            val act = LocalGrowth.current
            var friend by remember { mutableStateOf("") }
            Spacer(Modifier.height(10.dp))
            Surface(color = FreshSurface, shape = RoundedCornerShape(16.dp), modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp)) {
                    Text(tr("Σε κάλεσε φίλος; Βάλε τον κωδικό του"), fontWeight = FontWeight.SemiBold, color = FreshInk)
                    Text(
                        trf("Παίρνεις €%s έκπτωση στην πρώτη σου παραγγελία", "%.0f".format(invite.reward_euro)),
                        color = FreshMuted,
                        style = MaterialTheme.typography.bodySmall,
                    )
                    Spacer(Modifier.height(8.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        OutlinedTextField(
                            value = friend,
                            onValueChange = { friend = it.uppercase().filter { ch -> ch.isLetterOrDigit() || ch == '-' }.take(16) },
                            singleLine = true,
                            placeholder = { Text(tr("π.χ. F2GAB12CD")) },
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(12.dp),
                        )
                        Spacer(Modifier.width(8.dp))
                        Button(
                            onClick = { act(com.freshdelivery.nativecustomer.data.GrowthAction.ApplyInvite(friend)) },
                            enabled = !state.applyingInvite && friend.length >= 5,
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = FreshGreen),
                        ) {
                            if (state.applyingInvite) CircularProgressIndicator(color = Color.White, strokeWidth = 2.dp, modifier = Modifier.size(18.dp))
                            else Text("OK")
                        }
                    }
                }
            }
        }

        if (showPoints && loyalty != null) {
            ModalBottomSheet(onDismissRequest = { showPoints = false }, containerColor = FreshBg) {
                Column(Modifier.padding(horizontal = 16.dp).padding(bottom = 28.dp)) {
                    PointsCard(
                        loyalty,
                        redeeming = state.redeemingPoints,
                        onRedeem = onRedeemPoints,
                        onUse = { code -> showPoints = false; onUsePointsCoupon(code) },
                    )
                    Spacer(Modifier.height(10.dp))
                    Text(
                        trf("Κερδίζεις 1 πόντο για κάθε €1 που πληρώνεις. %s πόντοι = κωδικός €%s για παραγγελία από €%s.", loyalty.redeem_points, "%.0f".format(loyalty.redeem_euro), "%.0f".format(loyalty.redeem_min_order)),
                        color = FreshMuted,
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
            }
        }
        if (showInvite && invite != null) {
            ModalBottomSheet(onDismissRequest = { showInvite = false }, containerColor = FreshBg) {
                Column(Modifier.padding(horizontal = 16.dp).padding(bottom = 28.dp)) {
                    InviteCard(
                        invite.copy(can_apply = false),
                        applying = state.applyingInvite,
                        onUseCode = { code -> showInvite = false; onUsePointsCoupon(code) },
                    )
                }
            }
        }

        Spacer(Modifier.height(18.dp))
        ProfileSectionTitle(tr("Βοήθεια"))
        ProfileGroup {
            ProfileRow(Icons.Outlined.Headset, tr("Βοήθεια με παραγγελία"), tr("Γράψε μας — σου απαντάμε εδώ, με ειδοποίηση"), onOpenSupport)
            HorizontalDivider(color = FreshDivider, modifier = Modifier.padding(start = 68.dp))
            ProfileRow(Icons.Outlined.RateReview, tr("Πες μας τη γνώμη σου"), tr("Ιδέες, προβλήματα, μαγαζιά που θες να δεις"), onOpenFeedback)
        }

        Spacer(Modifier.height(18.dp))
        ProfileSectionTitle(tr("Ο λογαριασμός μου"))
        ProfileGroup {
            ProfileRow(Icons.Outlined.Receipt, tr("Οι παραγγελίες μου"), tr("Ιστορικό και παρακολούθηση"), onGoOrders)
            HorizontalDivider(color = FreshDivider, modifier = Modifier.padding(start = 68.dp))
            ProfileRow(Icons.Outlined.CreditCard, tr("Τρόποι πληρωμής"), tr("Αποθηκευμένες κάρτες"), onOpenPayments)
            HorizontalDivider(color = FreshDivider, modifier = Modifier.padding(start = 68.dp))
            ProfileRow(Icons.Outlined.Description, tr("Όροι & απόρρητο"), tr("Όροι χρήσης, απόρρητο, επιστροφές")) {
                runCatching {
                    ctx.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse("https://fresh2go.gr/legal/terms")))
                }
            }
        }

        Spacer(Modifier.height(22.dp))
        OutlinedButton(
            onClick = onSignOut,
            modifier = Modifier.fillMaxWidth().height(52.dp),
            shape = RoundedCornerShape(24.dp),
            colors = ButtonDefaults.outlinedButtonColors(contentColor = FreshRose),
            border = androidx.compose.foundation.BorderStroke(1.5.dp, FreshRose),
        ) {
            Icon(Icons.Outlined.Logout, contentDescription = null, modifier = Modifier.size(20.dp))
            Spacer(Modifier.width(8.dp))
            Text(tr("Αποσύνδεση"), fontWeight = FontWeight.Bold)
        }
        Spacer(Modifier.height(6.dp))
        TextButton(onClick = { confirmDelete = true }, enabled = !state.busy, modifier = Modifier.fillMaxWidth()) {
            Text(tr("Διαγραφή λογαριασμού"), color = FreshMuted)
        }
        Spacer(Modifier.height(8.dp))
        Text(
            "Fresh2GO · v${com.freshdelivery.nativecustomer.BuildConfig.VERSION_NAME}",
            color = FreshMuted,
            style = MaterialTheme.typography.labelMedium,
            modifier = Modifier.fillMaxWidth(),
            textAlign = androidx.compose.ui.text.style.TextAlign.Center,
        )
    }
}

@Composable
private fun ProfileStat(value: String, label: String, modifier: Modifier = Modifier) {
    Column(modifier, horizontalAlignment = Alignment.CenterHorizontally) {
        Text(value, fontWeight = FontWeight.ExtraBold, color = FreshInk, style = MaterialTheme.typography.titleLarge)
        Text(label, color = FreshMuted, style = MaterialTheme.typography.labelMedium)
    }
}

@Composable
private fun ProfileSectionTitle(text: String) {
    Text(
        text,
        color = FreshMuted,
        fontWeight = FontWeight.Bold,
        style = MaterialTheme.typography.labelLarge,
        modifier = Modifier.padding(start = 4.dp, bottom = 8.dp),
    )
}

@Composable
private fun ProfileGroup(content: @Composable androidx.compose.foundation.layout.ColumnScope.() -> Unit) {
    Column(
        Modifier
            .fillMaxWidth()
            .shadow(3.dp, RoundedCornerShape(20.dp))
            .clip(RoundedCornerShape(20.dp))
            .background(FreshSurface),
        content = content,
    )
}

@Composable
private fun ProfileRow(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    title: String,
    subtitle: String,
    onClick: () -> Unit,
) {
    Row(
        Modifier.fillMaxWidth().clickable(onClick = onClick).padding(horizontal = 14.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(40.dp).background(FreshGreenSoft, RoundedCornerShape(13.dp)), contentAlignment = Alignment.Center) {
            Icon(icon, contentDescription = null, tint = FreshGreen, modifier = Modifier.size(20.dp))
        }
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) {
            Text(title, fontWeight = FontWeight.Bold, color = FreshInk)
            Text(subtitle, color = FreshMuted, style = MaterialTheme.typography.bodySmall)
        }
        Icon(Icons.Outlined.ChevronRight, contentDescription = null, tint = FreshMuted)
    }
}

/** Points → €3 codes. 1 point per €1 of food; 100 points = €3. */
@Composable
private fun PointsCard(
    loyalty: com.freshdelivery.nativecustomer.data.LoyaltyStatus,
    redeeming: Boolean,
    onRedeem: () -> Unit,
    onUse: (String) -> Unit,
) {
    val need = loyalty.redeem_points.coerceAtLeast(1)
    val euro = loyalty.redeem_euro
    val pts = loyalty.points
    val progress = (pts.toFloat() / need).coerceIn(0f, 1f)
    val ctx = androidx.compose.ui.platform.LocalContext.current
    Column(
        Modifier
            .fillMaxWidth()
            .shadow(4.dp, RoundedCornerShape(22.dp))
            .clip(RoundedCornerShape(22.dp))
            .background(Brush.linearGradient(listOf(Color(0xFFEA580C), Color(0xFFF97316))))
            .padding(16.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(tr("Πόντοι Fresh2GO"), color = Color(0xFFF0C9A5), style = MaterialTheme.typography.labelMedium)
                Text(
                    "1 πόντος για κάθε €1 · $need πόντοι = €%.0f".format(euro),
                    color = Color.White,
                    fontWeight = FontWeight.SemiBold,
                    style = MaterialTheme.typography.bodySmall,
                )
            }
            Text("$pts", color = Color(0xFFF7B955), fontWeight = FontWeight.ExtraBold, style = MaterialTheme.typography.headlineMedium)
        }

        val coupon = loyalty.coupon_code
        if (coupon != null) {
            Spacer(Modifier.height(12.dp))
            Surface(color = FreshSurface.copy(alpha = 0.12f), shape = RoundedCornerShape(14.dp), modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(12.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(coupon, color = Color.White, fontWeight = FontWeight.ExtraBold, letterSpacing = 1.sp, modifier = Modifier.weight(1f))
                        Text("−€%.0f".format(loyalty.coupon_euro ?: euro), color = Color(0xFFF7B955), fontWeight = FontWeight.ExtraBold)
                    }
                    val exp = loyalty.coupon_expires_at?.let { iso ->
                        runCatching {
                            val t = java.time.OffsetDateTime.parse(iso)
                            "%02d/%02d".format(t.dayOfMonth, t.monthValue)
                        }.getOrNull()
                    }
                    Text(
                        listOfNotNull(
                            tr("Για παραγγελία από €%.0f").format(loyalty.coupon_min_order ?: loyalty.redeem_min_order),
                            exp?.let { trf("λήγει %s", it) },
                            tr("δεν συνδυάζεται με άλλες προσφορές"),
                        ).joinToString(" · "),
                        color = Color(0xFFF0C9A5),
                        style = MaterialTheme.typography.labelSmall,
                    )
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = { onUse(coupon) },
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFF7B955), contentColor = Color(0xFF3B1A0B)),
                            shape = RoundedCornerShape(12.dp),
                        ) { Text(tr("Χρήση στο καλάθι"), fontWeight = FontWeight.Bold) }
                        TextButton(onClick = {
                            runCatching {
                                val cm = ctx.getSystemService(android.content.ClipboardManager::class.java)
                                cm.setPrimaryClip(android.content.ClipData.newPlainText("Fresh2GO", coupon))
                            }
                        }) { Text(tr("Αντιγραφή"), color = Color.White) }
                    }
                }
            }
        } else {
            Spacer(Modifier.height(12.dp))
            Box(Modifier.fillMaxWidth().height(8.dp).clip(RoundedCornerShape(99.dp)).background(Color.White.copy(alpha = 0.15f))) {
                Box(Modifier.fillMaxWidth(progress).height(8.dp).clip(RoundedCornerShape(99.dp)).background(Color(0xFFF7B955)))
            }
            Spacer(Modifier.height(8.dp))
            if (pts >= need) {
                Button(
                    onClick = onRedeem,
                    enabled = !redeeming,
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFF7B955), contentColor = Color(0xFF3B1A0B)),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(if (redeeming) "…" else "Εξαργύρωσε $need πόντους → €%.0f έκπτωση".format(euro), fontWeight = FontWeight.Bold)
                }
            } else {
                Text(
                    "${need - pts} πόντοι ακόμα για κουπόνι €%.0f".format(euro),
                    color = Color(0xFFF0C9A5),
                    style = MaterialTheme.typography.bodySmall,
                )
            }
        }
    }
}


@Composable
private fun ModifierPickerDialog(
    item: MenuItemRow,
    modifiers: List<com.freshdelivery.nativecustomer.data.MenuModifierRow>,
    /** Choices of an old order that still exist. */
    preselected: List<com.freshdelivery.nativecustomer.data.MenuModifierRow> = emptyList(),
    quantity: Int = 1,
    onDismiss: () -> Unit,
    onConfirm: (List<com.freshdelivery.nativecustomer.data.MenuModifierRow>) -> Unit,
) {
    val allGroups = modifiers
        .groupBy { it.group_name }
        .toList()
        .sortedBy { (_, opts) -> opts.minOfOrNull { it.sort_order } ?: 0 }
    val selected = remember {
        mutableStateMapOf<String, com.freshdelivery.nativecustomer.data.MenuModifierRow>()
            .apply { preselected.forEach { put(it.id, it) } }
    }
    // A group named "… (με 30cm)" only shows once the option "30cm" is picked
    // (the free drink comes with a 30cm pizza only).
    val pickedNames = selected.values.map { it.option_name.trim().lowercase() }.toSet()
    val groups = allGroups.filter { (g, _) -> modifierGroupNeeds(g)?.let { it in pickedNames } ?: true }
    val visibleNames = groups.map { it.first }.toSet()
    LaunchedEffect(visibleNames) {
        selected.values.filter { it.group_name !in visibleNames }.forEach { selected.remove(it.id) }
    }
    val listState = rememberScrollState()
    val isOffer = run {
        val blob = "${item.category.orEmpty()} ${item.name}".lowercase()
        blob.contains("προσφορ") || blob.contains("offer") || blob.contains("1+1") ||
            blob.contains("έκπτ") || blob.contains("promo") || blob.contains("deal")
    }
    val requiredGroups = groups.filter { (_, opts) -> opts.any { it.is_required } }
    // A required group with a single option (e.g. the crepe base) needs no tap: pre-select it.
    val autoGroups = requiredGroups.filter { (_, opts) -> opts.size == 1 }.map { it.first }.toSet()
    LaunchedEffect(item.id) {
        groups.filter { it.first in autoGroups }.forEach { (_, opts) -> selected[opts.first().id] = opts.first() }
    }
    val filledRequired = requiredGroups.count { (_, opts) -> opts.any { selected.containsKey(it.id) } }
    // "Build your own" items: no category is mandatory, but the order needs at least one ingredient.
    val ingredientCount = selected.values.count { it.group_name !in autoGroups }
    val needsIngredient = isCustomBuild(item.name) && ingredientCount == 0
    val missing = requiredGroups.any { (_, opts) -> opts.none { selected.containsKey(it.id) } } || needsIngredient

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Column {
                Text(
                    if (quantity > 1) "$quantity× ${item.name}" else item.name,
                    fontWeight = FontWeight.Bold,
                    style = MaterialTheme.typography.titleMedium,
                )
                if (isOffer) {
                    Spacer(Modifier.height(4.dp))
                    Text(
                        trf("Διάλεξε πίτσα για κάθε θέση (%s/%s). Κάνε scroll για τις επόμενες.", filledRequired, requiredGroups.size),
                        style = MaterialTheme.typography.bodySmall,
                        color = FreshMuted,
                    )
                }
            }
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 420.dp)
                    .verticalScroll(listState),
            ) {
                groups.forEach { (group, opts) ->
                    val required = opts.any { it.is_required }
                    val groupFilled = opts.any { selected.containsKey(it.id) }
                    Text(
                        buildString {
                            append(modifierGroupTitle(group))
                            if (required) append(if (groupFilled) " ✓" else " *")
                        },
                        fontWeight = FontWeight.SemiBold,
                        style = MaterialTheme.typography.labelLarge,
                        color = if (required && !groupFilled) FreshGreenDark else FreshInk,
                    )
                    Spacer(Modifier.height(6.dp))
                    opts.forEach { opt ->
                        val isOn = selected[opt.id] != null
                        Row(
                            Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (isOn) FreshGreenSoft else FreshChip)
                                .clickable {
                                    if (opt.is_multi) {
                                        if (isOn) selected.remove(opt.id) else selected[opt.id] = opt
                                    } else {
                                        opts.forEach { selected.remove(it.id) }
                                        selected[opt.id] = opt
                                    }
                                }
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(opt.option_name, style = MaterialTheme.typography.bodyMedium)
                            if (opt.price_delta > 0.001) {
                                Text("+€%.2f".format(opt.price_delta), color = FreshMuted, style = MaterialTheme.typography.bodySmall)
                            } else if (isOn) {
                                Text("✓", color = FreshGreenDark, fontWeight = FontWeight.Bold)
                            }
                        }
                        Spacer(Modifier.height(4.dp))
                    }
                    Spacer(Modifier.height(12.dp))
                }
            }
        },
        confirmButton = {
            TextButton(
                onClick = {
                    if (missing) return@TextButton
                    // In the order they are shown: 1st pizza, 2nd pizza, extras (the kitchen reads them like that).
                    onConfirm(groups.flatMap { (_, opts) -> opts.filter { selected.containsKey(it.id) } })
                },
                enabled = !missing,
            ) {
                Text(
                    when {
                        needsIngredient -> tr("Διάλεξε τουλάχιστον 1 υλικό")
                        missing -> tr("Συμπλήρωσε τις υποχρεωτικές επιλογές")
                        else -> tr("Προσθήκη") + " · €" +
                            "%.2f".format((item.price + selected.values.sumOf { it.price_delta }) * quantity)
                    },
                )
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text(tr("Άκυρο")) }
        },
    )
}

@Composable
private fun ReviewStarsRow(onSubmit: (Int, String) -> Unit) {
    var rating by remember { mutableIntStateOf(0) }
    var comment by remember { mutableStateOf("") }
    Column(Modifier.fillMaxWidth()) {
        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            (1..5).forEach { star ->
                Icon(
                    imageVector = if (star <= rating) Icons.Outlined.Star else Icons.Outlined.Star,
                    contentDescription = null,
                    tint = if (star <= rating) FreshAmber else FreshMuted,
                    modifier = Modifier
                        .size(28.dp)
                        .clickable { rating = star },
                )
            }
        }
        if (rating > 0) {
            OutlinedTextField(
                value = comment,
                onValueChange = { if (it.length <= 200) comment = it },
                placeholder = { Text(tr("Σχόλιο (προαιρετικό)")) },
                modifier = Modifier.fillMaxWidth(),
                singleLine = true,
            )
            Button(
                onClick = { onSubmit(rating, comment) },
                colors = ButtonDefaults.buttonColors(containerColor = FreshGreen),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth(),
            ) { Text(tr("Υποβολή")) }
        }
    }
}


// PromoCarousel extracted to PromoCarousel.kt


@Composable
internal fun StoreInfoSheet(
    store: com.freshdelivery.nativecustomer.data.StoreRow,
    rating: StoreRating?,
    onClose: () -> Unit,
) {
    val hours = storeHoursLines(store.opening_hours)
    val min = store.min_order_amount ?: 5.0
    val avg = rating?.avg ?: 0.0
    val count = rating?.count ?: 0
    val context = androidx.compose.ui.platform.LocalContext.current
    var section by remember { mutableStateOf("menu") }
    Box(
        Modifier
            .fillMaxSize()
            .zIndex(40f)
            .background(Color.Black.copy(alpha = 0.5f))
            .clickable { onClose() },
    ) {
        Surface(
            shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp),
            color = FreshSurface,
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .clickable(enabled = false) {},
        ) {
            Column(
                Modifier
                    .verticalScroll(rememberScrollState())
                    .padding(20.dp)
                    .navigationBarsPadding(),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    if (section != "menu") {
                        IconButton(onClick = { section = "menu" }) {
                            Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = tr("Πίσω"))
                        }
                    }
                    Text(
                        if (section == "info") "Πληροφορίες καταστήματος" else if (section == "reviews") "Αξιολογήσεις" else "Περισσότερα",
                        fontWeight = FontWeight.Bold,
                        style = MaterialTheme.typography.titleLarge,
                        modifier = Modifier.weight(1f),
                    )
                    IconButton(onClick = onClose) { Icon(Icons.Outlined.Close, contentDescription = tr("Κλείσιμο")) }
                }
                if (section == "menu") {
                    StoreMoreRow(Icons.Outlined.Star, tr("Αξιολογήσεις"), if (count > 0) "%.1f · %d".format(avg, count) else tr("Δεν υπάρχουν ακόμα")) { section = "reviews" }
                    StoreMoreRow(Icons.Outlined.Storefront, tr("Πληροφορίες καταστήματος"), store.address ?: tr("Διεύθυνση, ωράριο, ελάχιστη")) { section = "info" }
                    StoreMoreRow(Icons.Outlined.LocationOn, tr("Κοινοποίηση καταστήματος"), tr("Στείλε το κατάστημα")) {
                        val share = android.content.Intent(android.content.Intent.ACTION_SEND).apply {
                            type = "text/plain"
                            putExtra(android.content.Intent.EXTRA_TEXT, "${store.name ?: "Κατάστημα"} · Fresh2GO\n${store.address ?: ""}")
                        }
                        context.startActivity(android.content.Intent.createChooser(share, tr("Κοινοποίηση")))
                    }
                } else if (section == "reviews") {
                    Text(if (count > 0) tr("%.1f / 5 από %d αξιολογήσεις").format(avg, count) else tr("Δεν υπάρχουν αξιολογήσεις ακόμα"), fontWeight = FontWeight.SemiBold)
                } else {
                    InfoLine(tr("Διεύθυνση"), store.address ?: "—")
                    store.legal_name?.takeIf { it.isNotBlank() }?.let { InfoLine(tr("Επωνυμία"), it) }
                    store.afm?.takeIf { it.isNotBlank() }?.let { InfoLine(tr("ΑΦΜ"), it) }
                    InfoLine(tr("Ελάχιστη παραγγελία"), "€%.0f".format(min))
                    InfoLine("Παράδοση", if (store.covers_delivery_fee == true) "Δωρεάν παράδοση" else storeFulfilmentLabel(store))
                    InfoLine(tr("Κατάσταση"), if (isStoreOpenNow(store)) tr("Ανοιχτό") else storeClosedLabel(store))
                    Spacer(Modifier.height(12.dp))
                    Text(tr("Ωράριο"), fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(6.dp))
                    if (hours.isEmpty()) Text(tr("Δεν έχει οριστεί ωράριο"), color = FreshMuted)
                    else hours.forEach { (day, value) ->
                        Row(Modifier.fillMaxWidth().padding(vertical = 2.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(day)
                            Text(value, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
                Spacer(Modifier.height(16.dp))
            }
        }
    }
}

@Composable
private fun StoreMoreRow(icon: androidx.compose.ui.graphics.vector.ImageVector, title: String, subtitle: String, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().clickable(onClick = onClick).padding(vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Icon(icon, contentDescription = null, tint = FreshGreen)
        Column(Modifier.weight(1f)) {
            Text(title, fontWeight = FontWeight.SemiBold)
            Text(subtitle, color = FreshMuted, style = MaterialTheme.typography.bodySmall)
        }
        Icon(Icons.Outlined.ChevronRight, contentDescription = null, tint = FreshMuted)
    }
}

@Composable
private fun InfoLine(label: String, value: String) {
    Column(Modifier.padding(vertical = 6.dp)) {
        Text(label, color = FreshMuted, style = MaterialTheme.typography.labelMedium)
        Text(value, fontWeight = FontWeight.SemiBold)
    }
}

private fun storeHoursLines(raw: kotlinx.serialization.json.JsonElement?): List<Pair<String, String>> {
    val obj = raw?.let { runCatching { it.jsonObject }.getOrNull() } ?: return emptyList()
    val days = listOf(
        "mon" to tr("Δευτέρα"),
        "tue" to tr("Τρίτη"),
        "wed" to tr("Τετάρτη"),
        "thu" to tr("Πέμπτη"),
        "fri" to tr("Παρασκευή"),
        "sat" to tr("Σάββατο"),
        "sun" to tr("Κυριακή"),
    )
    return days.mapNotNull { (key, label) ->
        val day = obj[key]?.let { runCatching { it.jsonObject }.getOrNull() } ?: return@mapNotNull null
        val enabled = day["enabled"]?.let { runCatching { it.jsonPrimitive.content }.getOrNull() } != "false"
        val open = day["open"]?.let { runCatching { it.jsonPrimitive.content }.getOrNull() }.orEmpty()
        val close = day["close"]?.let { runCatching { it.jsonPrimitive.content }.getOrNull() }.orEmpty()
        label to if (!enabled || open.isBlank()) tr("Κλειστά") else "$open–$close"
    }
}


