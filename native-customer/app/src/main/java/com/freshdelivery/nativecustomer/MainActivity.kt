package com.freshdelivery.nativecustomer

import android.os.Build
import android.os.Bundle
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.CustomCredential
import androidx.credentials.exceptions.GetCredentialException
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.freshdelivery.nativecustomer.BuildConfig
import kotlinx.coroutines.launch
import androidx.lifecycle.lifecycleScope
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import com.stripe.android.PaymentConfiguration
import com.stripe.android.paymentsheet.PaymentSheet
import com.stripe.android.paymentsheet.PaymentSheetResult
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.ui.Modifier
import androidx.compose.runtime.setValue
import com.freshdelivery.nativecustomer.ui.CustomerShell
import com.freshdelivery.nativecustomer.ui.CustomerViewModel
import com.freshdelivery.nativecustomer.ui.LoginScreen
import com.freshdelivery.nativecustomer.ui.OpeningSplash
import com.freshdelivery.nativecustomer.ui.theme.FreshCustomerTheme
import com.freshdelivery.nativecustomer.update.AppUpdateChecker
import com.freshdelivery.nativecustomer.update.AppUpdateDialog
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private lateinit var paymentSheet: PaymentSheet
    private var paymentOrderId: String? = null

    private val vm: CustomerViewModel by viewModels()

    override fun onResume() {
        super.onResume()
        vm.onAppResumed()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        paymentSheet = PaymentSheet(this) { result ->
            val ok = result is PaymentSheetResult.Completed
            val msg = when (result) {
                is PaymentSheetResult.Failed -> {
                    val err = result.error
                    // Record the technical cause (e.g. Google Pay / Stripe error code) so
                    // failures can be diagnosed from app_errors instead of guessing.
                    val se = (err as? com.stripe.android.core.exception.StripeException)?.stripeError
                    vm.reportPaymentErrorDetail(
                        listOfNotNull(
                            err.javaClass.simpleName,
                            se?.type?.let { "type=$it" },
                            se?.code?.let { "code=$it" },
                            se?.declineCode?.let { "decline=$it" },
                            err.message,
                        ).joinToString(" | "),
                    )
                    err.localizedMessage ?: err.message ?: "Αποτυχία πληρωμής"
                }
                is PaymentSheetResult.Canceled -> "Η πληρωμή ακυρώθηκε"
                else -> null
            }
            PaymentSheetBridge.onResult(ok, msg)
        }
        // English when the phone isn't set to Greek.
        com.freshdelivery.nativecustomer.i18n.L.en = !java.util.Locale.getDefault().language.equals("el", ignoreCase = true)
        // Dark mode follows the phone setting (the activity restarts when it changes).
        com.freshdelivery.nativecustomer.ui.theme.FreshPalette.dark =
            (resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK) ==
                android.content.res.Configuration.UI_MODE_NIGHT_YES
        enableEdgeToEdge()
        setContent {
            FreshCustomerTheme {
                val state by vm.state.collectAsState()
                LaunchedEffect(Unit) {
                    PaymentSheetBridge.handler = { ok, msg -> vm.onPaymentSheetResult(ok, msg) }
                }
                LaunchedEffect(state.paymentSheetRequest?.orderId, state.paymentSheetRequest?.clientSecret) {
                    val req = state.paymentSheetRequest ?: return@LaunchedEffect
                    runCatching {
                        PaymentConfiguration.init(this@MainActivity, req.publishableKey)
                    }
                    val configBuilder = PaymentSheet.Configuration.Builder("Fresh2GO")
                    if (req.customerId != null && req.ephemeralKey != null) {
                        configBuilder.customer(
                            PaymentSheet.CustomerConfiguration(req.customerId, req.ephemeralKey),
                        )
                    }
                    // Google Pay only when switched on in admin (after Google approval).
                    // PaymentSheet also hides it on devices without Google Pay — then the
                    // customer just sees the card form.
                    if (req.googlePay) runCatching {
                        val gpEnv =
                            if (req.publishableKey.startsWith("pk_test"))
                                PaymentSheet.GooglePayConfiguration.Environment.Test
                            else
                                PaymentSheet.GooglePayConfiguration.Environment.Production
                        configBuilder.googlePay(
                            PaymentSheet.GooglePayConfiguration(
                                environment = gpEnv,
                                countryCode = "GR",
                                currencyCode = "EUR",
                            ),
                        )
                    }
                    // Keep the sheet focused: Google Pay + cards only (Wolt-style, fewer distractions).
                    // Delayed methods (Klarna, etc.) add extra steps and fail more often on Android.
                    val config = configBuilder.build()
                    if (req.orderId == "setup") {
                        paymentSheet.presentWithSetupIntent(req.clientSecret, config)
                    } else {
                        paymentSheet.presentWithPaymentIntent(req.clientSecret, config)
                    }
                }
                // Opening logo: plays once per start of the app (not again when the screen turns).
                var opened by rememberSaveable { mutableStateOf(false) }
                var introPlayed by remember { mutableStateOf(false) }
                val firstToday = remember { firstOpeningToday() }
                // The home screen arrives with its stores, but nobody waits more than a moment for a slow network.
                var waitedForStores by remember { mutableStateOf(false) }
                LaunchedEffect(state.bootstrapping) {
                    if (!state.bootstrapping) { delay(1_500); waitedForStores = true }
                }
                val permissionLauncher = rememberLauncherForActivityResult(
                    ActivityResultContracts.RequestMultiplePermissions(),
                ) {}
                // Asked after the opening, so the system question does not cover it.
                LaunchedEffect(opened) {
                    if (!opened) return@LaunchedEffect
                    val perms = buildList {
                        add(android.Manifest.permission.ACCESS_FINE_LOCATION)
                        add(android.Manifest.permission.ACCESS_COARSE_LOCATION)
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                            add(android.Manifest.permission.POST_NOTIFICATIONS)
                        }
                    }
                    permissionLauncher.launch(perms.toTypedArray())
                }
                // Play Store builds open Play Store. Sideload builds can still download.
                val updateScope = rememberCoroutineScope()
                val updateChecker = remember { AppUpdateChecker(applicationContext, "customerNative") }
                val updateState by updateChecker.state.collectAsState()
                LaunchedEffect(Unit) { updateChecker.check() }
                AppUpdateDialog(
                    state = updateState,
                    onOpenPlayStore = { updateChecker.openPlayStore() },
                    playStoreOnly = BuildConfig.PLAY_STORE_BUILD,
                    onDownload = { updateScope.launch { updateChecker.download() } },
                    onDismiss = { updateChecker.dismiss() },
                )
                Box(Modifier.fillMaxSize()) {
                when {
                    state.bootstrapping || !(opened || introPlayed) -> Unit // the opening covers the screen
                    !state.signedIn -> {
                        LoginScreen(
                            busy = state.busy,
                            error = state.error,
                            info = state.info,
                            signupMode = state.signupMode,
                            onToggleSignup = vm::toggleSignupMode,
                            onLogin = vm::signIn,
                            onSignUp = vm::signUp,
                            onRequestReset = vm::requestPasswordReset,
                            onConfirmReset = vm::confirmPasswordReset,
                            onGoogleSignIn = {
                                lifecycleScope.launch {
                                    try {
                                        val webClientId = BuildConfig.GOOGLE_WEB_CLIENT_ID
                                        if (webClientId.isBlank()) {
                                            // Fallback message — configure GOOGLE_WEB_CLIENT_ID in CI
                                            android.widget.Toast.makeText(
                                                this@MainActivity,
                                                "Ρύθμισε Google Sign-In (WEB client ID)",
                                                android.widget.Toast.LENGTH_LONG,
                                            ).show()
                                            return@launch
                                        }
                                        val googleIdOption = GetGoogleIdOption.Builder()
                                            .setFilterByAuthorizedAccounts(false)
                                            .setServerClientId(webClientId)
                                            .setAutoSelectEnabled(false)
                                            .build()
                                        val request = GetCredentialRequest.Builder()
                                            .addCredentialOption(googleIdOption)
                                            .build()
                                        val cm = CredentialManager.create(this@MainActivity)
                                        val result = cm.getCredential(this@MainActivity, request)
                                        val cred = result.credential
                                        if (cred is CustomCredential &&
                                            cred.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
                                        ) {
                                            val googleId = GoogleIdTokenCredential.createFrom(cred.data)
                                            vm.signInWithGoogle(googleId.idToken)
                                        }
                                    } catch (e: GetCredentialException) {
                                        android.widget.Toast.makeText(
                                            this@MainActivity,
                                            e.message ?: "Ακύρωση Google Sign-In",
                                            android.widget.Toast.LENGTH_SHORT,
                                        ).show()
                                    } catch (e: Exception) {
                                        android.widget.Toast.makeText(
                                            this@MainActivity,
                                            e.message ?: "Σφάλμα Google",
                                            android.widget.Toast.LENGTH_SHORT,
                                        ).show()
                                    }
                                }
                            },
                        )
                    }
                    else -> {
                        androidx.compose.runtime.CompositionLocalProvider(com.freshdelivery.nativecustomer.ui.LocalGrowth provides vm::onGrowth) {
                        CustomerShell(
                            state = state,
                            onTab = vm::selectTab,
                            onOpenStoreHighlight = { sid, mid -> vm.openStoreHighlightingItem(sid, mid) },
                            onOpenStore = vm::openStore,
                            onCloseStore = vm::closeStore,
                            onToggleFavorite = vm::toggleFavorite,
                            onAddToCart = vm::addToCart,
                            onConfirmModifiers = vm::confirmModifiers,
                            onDismissModifiers = vm::dismissModifierPicker,
                            onReorderOrder = { oid, sid -> vm.reorderOrder(oid, sid) },
                            onLoadTrackingItems = { vm.loadTrackingItems(it) },
                            onSubmitReview = vm::submitReview,
                            onAddressQuery = vm::onAddressQuery,
                            onUpdateQty = vm::updateQty,
                            onSetCartLineNote = vm::setCartLineNote,
                            onToggleCart = vm::toggleCart,
                            onSetDelivery = vm::setDelivery,
                            onSaveAddress = vm::saveAddress,
                            onSetNotes = vm::setNotes,
                            onSetDoorbell = vm::setDoorbell,
                            onSetTip = vm::setTip,
                            onSetPayment = vm::setPaymentMethod,
                            onPromoCodeInput = vm::setPromoCodeInput,
                            onApplyPromoCode = vm::applyPromoCode,
                            onClearPromoCode = vm::clearPromoCode,
                            onClearCart = vm::clearCart,
                            onRefreshSavedCards = vm::refreshSavedCards,
                            onOpenPayments = vm::openPayments,
                            onClosePayments = vm::closePayments,
                            onAddCard = vm::startAddCard,
                            onPlaceOrder = vm::placeOrder,
                            onToggleOrderDetail = vm::toggleOrderDetail,
                            onTrack = vm::trackOrder,
                            onPayOrder = vm::payForOrder,
                            onPayCashInstead = vm::payCashInstead,
                            onCancelUnpaid = vm::cancelUnpaidOrder,
                            onRefresh = vm::refreshAll,
                            onSignOut = vm::signOut,
                            onDeleteAccount = vm::deleteAccount,
                            onSearch = vm::setSearchQuery,
                            onUseLocation = vm::useCurrentLocation,
                            onGeocode = vm::geocodeAddress,
                            onPickSuggestion = vm::pickAddressSuggestion,
                            onClearSuggestions = vm::clearAddressSuggestions,
                            onSelectSaved = vm::selectSavedAddress,
                            onDeleteSaved = vm::deleteSavedAddress,
                            onSetDefaultSaved = vm::setDefaultSavedAddress,
                            onSetSaveLabel = vm::setSaveLabel,
                            onSaveProfile = vm::saveProfile,
                            onClearMessages = vm::clearMessages,
                            onSpinWheel = vm::spinWheel,
                            onOpenCard = vm::openMysteryCard,
                            onGameSelect = vm::selectGame,
                            onCardToggle = vm::toggleCard,
                            onCardPrize = vm::setCardPrize,
                            onToggleAdmin = vm::toggleAdmin,
                            onOpenSupport = vm::openSupport,
                            onCloseSupport = vm::closeSupport,
                            onSelectSupportTopic = vm::selectSupportTopic,
                            onSelectSupportOrder = vm::setSupportOrder,
                            onRedeemPoints = vm::redeemPoints,
                            onUsePointsCoupon = { vm.usePointsCoupon(it) },
                            onHelpWithOrder = vm::openSupportForOrder,
                            onOpenFeedback = vm::openFeedback,
                            onCloseFeedback = vm::closeFeedback,
                            onSubmitFeedback = vm::submitFeedback,
                            onClearSupportTopic = vm::clearSupportTopic,
                            onResumeLive = vm::resumeActiveLiveChat,
                            onOpenPastSession = vm::openPastLiveChat,
                            onSendLiveChat = vm::sendLiveChatMessage,
                            onShowMyTickets = vm::openMyTickets,
                            onOpenTicket = vm::openTicket,
                            onSubmitTicket = vm::submitTicket,
                            onSendTicket = vm::sendTicketMessage,
                        )
                        }
                    }
                }
                if (!opened) {
                    OpeningSplash(
                        full = firstToday,
                        ready = !state.bootstrapping && (!state.signedIn || state.stores.isNotEmpty() || waitedForStores),
                        onIntro = { introPlayed = true },
                        onDone = { opened = true },
                    )
                }
                }
            }
        }
    }

    /** The whole opening plays once a day; later openings show a short one. */
    private fun firstOpeningToday(): Boolean {
        val prefs = getSharedPreferences("opening", MODE_PRIVATE)
        val today = java.time.LocalDate.now().toString()
        if (prefs.getString("day", null) == today) return false
        prefs.edit().putString("day", today).apply()
        return true
    }
}

/** Bridges Activity PaymentSheet callbacks to the current ViewModel. */
object PaymentSheetBridge {
    @Volatile var handler: ((Boolean, String?) -> Unit)? = null
    fun onResult(success: Boolean, message: String?) {
        handler?.invoke(success, message)
    }
}
