package com.freshdelivery.nativecustomer.ui

import com.freshdelivery.nativecustomer.i18n.tr
import com.freshdelivery.nativecustomer.i18n.trf
import com.freshdelivery.nativecustomer.ui.theme.FreshWarnBg
import com.freshdelivery.nativecustomer.ui.theme.FreshStone
import com.freshdelivery.nativecustomer.ui.theme.FreshGreenSoft
import com.freshdelivery.nativecustomer.ui.theme.FreshSurface
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.outlined.AccountCircle
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.MyLocation
import androidx.compose.material.icons.outlined.Restaurant
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.ShoppingBag
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.outlined.DarkMode
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.LocationOn
import androidx.compose.material.icons.outlined.PedalBike
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.TextButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.freshdelivery.nativecustomer.data.MenuItemRow
import com.freshdelivery.nativecustomer.data.StoreRow
import com.freshdelivery.nativecustomer.ui.theme.FreshDivider
import com.freshdelivery.nativecustomer.ui.theme.FreshGreen
import com.freshdelivery.nativecustomer.ui.theme.FreshGreenDark
import com.freshdelivery.nativecustomer.ui.theme.FreshInk
import com.freshdelivery.nativecustomer.ui.theme.FreshMuted
import com.freshdelivery.nativecustomer.ui.theme.FreshPlaceholder
import com.freshdelivery.nativecustomer.ui.theme.FreshPalette
import com.freshdelivery.nativecustomer.ui.theme.FreshBg
import com.freshdelivery.nativecustomer.ui.theme.FreshRose
import com.freshdelivery.nativecustomer.data.StoreRating
import kotlinx.coroutines.launch

// Same look as the iPhone app: cream home with big store cards, clean white menu page.

private val Cream: Color get() = if (FreshPalette.dark) FreshBg else Color(0xFFFFF7EC)
private val Peach: Color get() = FreshGreenSoft

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun CleanHomeTab(
    state: CustomerUiState,
    onOpenStore: (StoreRow) -> Unit,
    onEditAddress: () -> Unit,
    onRefresh: () -> Unit,
    onOpenCart: () -> Unit,
    onOpenStoreHighlight: (String, String?) -> Unit = { _, _ -> },
    onSearch: (String) -> Unit = {},
    onUseLocation: () -> Unit = {},
    onTab: (com.freshdelivery.nativecustomer.data.CustomerTab) -> Unit = {},
    onToggleFavorite: (String) -> Unit = {},
) {
    val focus = LocalFocusManager.current
    var filter by remember { mutableStateOf(HomeFilter.All) }
    val base = state.visibleStores
    val hasLocation = state.deliveryLat != null && state.deliveryLng != null
    val searching = state.searchQuery.isNotBlank()
    val anyDeals = base.any { !it.promo_badge.isNullOrBlank() }
    val anyFree = base.any { isFreeDeliveryStore(it) } && !base.all { isFreeDeliveryStore(it) }
    val anyFav = base.any { state.favoriteStoreIds.contains(it.id) }
    // Fall back to "Όλα" if the chosen chip disappears (e.g. last favourite removed).
    LaunchedEffect(anyDeals, anyFree, anyFav, hasLocation) {
        if ((filter == HomeFilter.Deals && !anyDeals) || (filter == HomeFilter.FreeDelivery && !anyFree) ||
            (filter == HomeFilter.Fav && !anyFav) || (filter == HomeFilter.Near && !hasLocation)
        ) filter = HomeFilter.All
    }
    // Food categories (only the ones some store sells). Choosing one leaves just its stores on the page.
    var category by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(filter, searching) { if (filter != HomeFilter.All || searching) category = null }
    val itemsByStore = remember(state.searchItems) { state.searchItems.groupBy { it.store_id } }
    val categories = remember(base, itemsByStore) {
        BROWSE_CATEGORIES.filter { c -> base.any { storeMatchesCategory(it, c, itemsByStore[it.id]) } }
    }
    val chosen = categories.firstOrNull { it.id == category }
    val filtered = remember(base, filter, chosen, itemsByStore, state.favoriteStoreIds, state.deliveryLat, state.deliveryLng) {
        val list = when (filter) {
            HomeFilter.Open -> base.filter { isStoreOpenNow(it) }
            HomeFilter.Deals -> base.filter { !it.promo_badge.isNullOrBlank() }
            HomeFilter.FreeDelivery -> base.filter { isFreeDeliveryStore(it) }
            HomeFilter.Fav -> base.filter { state.favoriteStoreIds.contains(it.id) }
            else -> if (chosen == null) base else base.filter { storeMatchesCategory(it, chosen, itemsByStore[it.id]) }
        }
        if (filter == HomeFilter.Near && hasLocation) {
            list.sortedBy { storeDistanceKm(state.deliveryLat!!, state.deliveryLng!!, it) }
        } else {
            list.sortedWith(compareBy<StoreRow> { if (state.favoriteStoreIds.contains(it.id)) 0 else 1 }.thenBy { it.name ?: "" })
        }
    }
    val openStores = filtered.filter { it.is_active != false && isStoreOpenNow(it) }
    val closedStores = filtered.filter { !(it.is_active != false && isStoreOpenNow(it)) }
    val showDiscovery = filter == HomeFilter.All && !searching && chosen == null
    val promos = state.appConfig.promos.filter { it.enabled && it.title.isNotBlank() }
    val reorders = state.orders.distinctBy { it.order.store_id }
        .mapNotNull { o -> state.stores.firstOrNull { it.id == o.order.store_id }?.let { s -> s to o } }
        .take(6)

    var refreshing by remember { mutableStateOf(false) }
    LaunchedEffect(refreshing) {
        if (!refreshing) return@LaunchedEffect
        kotlinx.coroutines.delay(2500)
        refreshing = false
    }
    LaunchedEffect(state.busy) { if (refreshing && !state.busy) refreshing = false }

    Box(Modifier.fillMaxSize().background(Cream)) {
        Column(Modifier.fillMaxSize()) {
            // ── Fixed header: address · location · cart · profile, then search and filters
            Column(
                Modifier
                    .fillMaxWidth()
                    .background(FreshSurface)
                    .then(if (!state.isOffline) Modifier.statusBarsPadding() else Modifier)
                    .padding(top = 6.dp, bottom = 10.dp),
            ) {
                Row(
                    Modifier.fillMaxWidth().padding(start = 16.dp, end = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Fresh2GoBagMark(Modifier.launchLogoTarget(), size = 36.dp)
                    Spacer(Modifier.width(10.dp))
                    Column(
                        Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(10.dp))
                            .clickable(onClick = onEditAddress)
                            .padding(vertical = 4.dp, horizontal = 4.dp),
                    ) {
                        Text(tr("Παράδοση σε"), color = FreshGreenDark, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold)
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                state.deliveryAddress.ifBlank { tr("Πρόσθεσε διεύθυνση") },
                                color = FreshInk,
                                fontWeight = FontWeight.Bold,
                                style = MaterialTheme.typography.titleSmall,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f, fill = false),
                            )
                            Icon(Icons.Outlined.ExpandMore, null, tint = FreshInk, modifier = Modifier.size(20.dp))
                        }
                    }
                    IconButton(onClick = onUseLocation) {
                        Icon(Icons.Outlined.MyLocation, tr("Χρήση τρέχουσας τοποθεσίας"), tint = FreshInk)
                    }
                    Box {
                        IconButton(onClick = onOpenCart) {
                            Icon(Icons.Outlined.ShoppingBag, tr("Καλάθι"), tint = FreshInk)
                        }
                        if (state.cartCount > 0) {
                            Surface(color = FreshGreen, shape = CircleShape, modifier = Modifier.align(Alignment.TopEnd).padding(top = 6.dp, end = 6.dp)) {
                                Text(
                                    if (state.cartCount > 9) "9+" else "${state.cartCount}",
                                    color = Color.White,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 10.sp,
                                    modifier = Modifier.padding(horizontal = 5.dp, vertical = 1.dp),
                                )
                            }
                        }
                    }
                    IconButton(onClick = { onTab(com.freshdelivery.nativecustomer.data.CustomerTab.Profile) }) {
                        Icon(Icons.Outlined.AccountCircle, tr("Λογαριασμός"), tint = FreshInk)
                    }
                }
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(
                    value = state.searchQuery,
                    onValueChange = onSearch,
                    singleLine = true,
                    placeholder = { Text(tr("Κατάστημα ή πιάτο, π.χ. πίτσα"), color = FreshMuted, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                    leadingIcon = { Icon(Icons.Outlined.Search, null, tint = FreshMuted) },
                    trailingIcon = if (searching) {
                        { IconButton(onClick = { onSearch(""); focus.clearFocus() }) { Icon(Icons.Outlined.Close, tr("Καθαρισμός"), tint = FreshMuted) } }
                    } else null,
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                    keyboardActions = KeyboardActions(onSearch = { focus.clearFocus() }),
                    shape = RoundedCornerShape(16.dp),
                    colors = OutlinedTextFieldDefaults.colors(
                        unfocusedContainerColor = FreshStone,
                        focusedContainerColor = FreshSurface,
                        unfocusedBorderColor = Color.Transparent,
                        focusedBorderColor = FreshGreen,
                        cursorColor = FreshGreen,
                    ),
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp),
                )
                if (!searching && base.size > 1) {
                    Row(
                        Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp).padding(top = 10.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        FreshFilterChip(tr("Όλα"), filter == HomeFilter.All) { filter = HomeFilter.All }
                        FreshFilterChip(tr("Ανοιχτά τώρα"), filter == HomeFilter.Open) { filter = HomeFilter.Open }
                        if (anyDeals) FreshFilterChip(tr("Προσφορές"), filter == HomeFilter.Deals) { filter = HomeFilter.Deals }
                        if (anyFree) FreshFilterChip(tr("Δωρεάν παράδοση"), filter == HomeFilter.FreeDelivery) { filter = HomeFilter.FreeDelivery }
                        if (anyFav) FreshFilterChip(tr("Αγαπημένα"), filter == HomeFilter.Fav) { filter = HomeFilter.Fav }
                        if (hasLocation) FreshFilterChip(tr("Κοντά μου"), filter == HomeFilter.Near) { filter = HomeFilter.Near }
                    }
                }
            }
            HorizontalDivider(color = FreshDivider)

            PullToRefreshBox(
                isRefreshing = refreshing,
                onRefresh = { refreshing = true; onRefresh() },
                modifier = Modifier.fillMaxSize(),
            ) {
                LazyColumn(Modifier.fillMaxSize()) {
                    if (state.isOffline) {
                        item {
                            Surface(color = FreshWarnBg, modifier = Modifier.fillMaxWidth()) {
                                Text(
                                    tr("Χωρίς σύνδεση — τα δεδομένα μπορεί να μην είναι ενημερωμένα."),
                                    color = FreshGreenDark,
                                    fontWeight = FontWeight.SemiBold,
                                    style = MaterialTheme.typography.bodySmall,
                                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp),
                                )
                            }
                        }
                    }
                    // Search: matching dishes first
                    if (searching && state.dishHits.isNotEmpty()) {
                        item { SectionTitle(tr("Πιάτα")) }
                        item {
                            Column(
                                Modifier.padding(horizontal = 16.dp).fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(FreshSurface),
                            ) {
                                state.dishHits.take(12).forEachIndexed { i, dish ->
                                    if (i > 0) HorizontalDivider(Modifier.padding(start = 16.dp), color = FreshDivider)
                                    Row(
                                        Modifier
                                            .fillMaxWidth()
                                            .clickable { focus.clearFocus(); onOpenStoreHighlight(dish.store_id, dish.id) }
                                            .padding(horizontal = 16.dp, vertical = 12.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Column(Modifier.weight(1f)) {
                                            Text(dish.name, fontWeight = FontWeight.Bold, color = FreshInk, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                            Text(dish.store_name ?: tr("Κατάστημα"), color = FreshMuted, style = MaterialTheme.typography.bodySmall)
                                        }
                                        Text("€%.2f".format(dish.price), fontWeight = FontWeight.Bold, color = FreshInk)
                                    }
                                }
                            }
                        }
                    }
                    if (!searching && filter == HomeFilter.All && categories.size > 1) {
                        item(key = "categories") {
                            CategoryPhotoRow(
                                categories = categories,
                                selectedId = chosen?.id,
                                items = state.searchItems,
                                onSelect = { id -> category = if (category == id) null else id },
                            )
                        }
                    }
                    // Offers carousel (admin-managed)
                    if (showDiscovery && promos.isNotEmpty()) {
                        item(key = "promos") {
                            val act = LocalGrowth.current
                            Box(Modifier.padding(top = if (categories.size > 1) 2.dp else 12.dp)) {
                                PromoCarousel(
                                    promos = promos,
                                    onPromoClick = { promo ->
                                        if (promo.code.isNotBlank()) act(com.freshdelivery.nativecustomer.data.GrowthAction.UseCode(promo.code.trim()))
                                        val sid = promo.storeId?.trim().orEmpty()
                                        val q = sid.ifBlank { promo.title }.lowercase()
                                        val store = state.stores.firstOrNull { it.id == sid }
                                            ?: state.stores.firstOrNull { s -> val n = s.name?.lowercase().orEmpty(); n.isNotBlank() && (n.contains(q) || q.contains(n)) }
                                        if (store != null) onOpenStore(store)
                                    },
                                )
                            }
                        }
                    }
                    // Paid ads (store app → Προβολή)
                    if (showDiscovery && state.activeAds.isNotEmpty()) {
                        item(key = "ads") { SponsoredRow(state, onOpenStore) }
                    }
                    // Order again
                    if (showDiscovery && reorders.isNotEmpty()) {
                        item { SectionTitle(tr("Παράγγειλε ξανά"), action = tr("Ιστορικό")) { onTab(com.freshdelivery.nativecustomer.data.CustomerTab.Orders) } }
                        item {
                            Row(
                                Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp),
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                reorders.forEach { (store, o) ->
                                    Row(
                                        Modifier
                                            .width(220.dp)
                                            .clip(RoundedCornerShape(16.dp))
                                            .background(FreshSurface)
                                            .clickable { onOpenStore(store) }
                                            .padding(10.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        val url = store.cover_image_url?.takeIf { it.isNotBlank() } ?: store.image_url
                                        Box(Modifier.size(48.dp).clip(RoundedCornerShape(12.dp)).background(Peach)) {
                                            if (!url.isNullOrBlank()) AsyncImage(url, null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
                                        }
                                        Spacer(Modifier.width(10.dp))
                                        Column(Modifier.weight(1f)) {
                                            Text(store.name ?: o.storeName ?: tr("Κατάστημα"), fontWeight = FontWeight.Bold, color = FreshInk, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                            Text(tr("Τελευταία: €%.2f").format(o.order.total_amount ?: 0.0), color = FreshMuted, style = MaterialTheme.typography.bodySmall)
                                        }
                                    }
                                }
                            }
                        }
                    }
                    // Stores — open first, then closed (each store once)
                    if (!searching && filter != HomeFilter.Open && openStores.isEmpty() && closedStores.isNotEmpty()) {
                        item(key = "all-closed") { AllClosedNote(closedStores) }
                    }
                    if (openStores.isNotEmpty()) {
                        item { SectionTitle(if (searching) tr("Καταστήματα") else tr("Ανοιχτά τώρα"), count = openStores.size) }
                        items(openStores, key = { "o-${it.id}" }) { store ->
                            CleanStoreCard(store, state.deliveryLat, state.deliveryLng, state.storeRatings[store.id], state.storeTags[store.id].orEmpty(), state.favoriteStoreIds.contains(store.id), { onToggleFavorite(store.id) }) { onOpenStore(store) }
                        }
                    }
                    if (closedStores.isNotEmpty() && filter != HomeFilter.Open) {
                        item { SectionTitle(if (searching) tr("Κλειστά τώρα") else tr("Ανοίγουν αργότερα"), count = closedStores.size) }
                        items(closedStores, key = { "c-${it.id}" }) { store ->
                            CleanStoreCard(store, state.deliveryLat, state.deliveryLng, state.storeRatings[store.id], state.storeTags[store.id].orEmpty(), state.favoriteStoreIds.contains(store.id), { onToggleFavorite(store.id) }) { onOpenStore(store) }
                        }
                    }
                    if (filtered.isEmpty() || (filter == HomeFilter.Open && openStores.isEmpty())) {
                        item {
                            Column(Modifier.fillMaxWidth().padding(36.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                                if ((state.busy || state.storesLoading) && base.isEmpty()) {
                                    CircularProgressIndicator(color = FreshGreen)
                                } else {
                                    Icon(Icons.Outlined.Restaurant, null, tint = FreshMuted, modifier = Modifier.size(44.dp))
                                    Spacer(Modifier.height(10.dp))
                                    Text(
                                        when {
                                            searching -> trf("Κανένα κατάστημα για «%s»", state.searchQuery.trim())
                                            filter == HomeFilter.Open -> "Κανένα κατάστημα δεν είναι ανοιχτό τώρα."
                                            else -> tr("Δεν βρέθηκαν καταστήματα.")
                                        },
                                        color = FreshMuted,
                                        fontWeight = FontWeight.SemiBold,
                                    )
                                    if (searching || filter != HomeFilter.All) {
                                        TextButton(onClick = { onSearch(""); filter = HomeFilter.All }) {
                                            Text(tr("Δες όλα τα καταστήματα"), color = FreshGreen, fontWeight = FontWeight.Bold)
                                        }
                                    }
                                }
                            }
                        }
                    }
                    item { Spacer(Modifier.height(24.dp)) }
                }
            }
        }
        // The cart bar for this tab is drawn by the app shell, above the bottom tabs.
    }
}

@Composable
private fun SectionTitle(title: String, count: Int? = null, action: String? = null, onAction: () -> Unit = {}) {
    Row(
        Modifier.fillMaxWidth().padding(start = 16.dp, end = 8.dp, top = 20.dp, bottom = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(title, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = FreshInk)
        if (count != null) {
            Spacer(Modifier.width(8.dp))
            Text("$count", color = FreshMuted, style = MaterialTheme.typography.titleMedium)
        }
        Spacer(Modifier.weight(1f))
        if (action != null) TextButton(onClick = onAction) { Text(action, color = FreshGreenDark, fontWeight = FontWeight.Bold) }
    }
}

@Composable
private fun CleanStoreCard(
    store: StoreRow,
    lat: Double?,
    lng: Double?,
    rating: StoreRating?,
    tags: List<com.freshdelivery.nativecustomer.data.StoreTag>,
    isFavorite: Boolean,
    onToggleFavorite: () -> Unit,
    onClick: () -> Unit,
) {
    val open = store.is_active != false && isStoreOpenNow(store)
    val freeDelivery = isFreeDeliveryStore(store)
    val badge = store.promo_badge?.trim().orEmpty()
    Column(
        Modifier
            .padding(horizontal = 16.dp, vertical = 7.dp)
            .fillMaxWidth()
            .clip(RoundedCornerShape(20.dp))
            .background(FreshSurface)
            .alpha(if (open) 1f else 0.6f)
            .clickable(onClick = onClick),
    ) {
        Box(Modifier.fillMaxWidth().height(156.dp).background(if (open) Peach else FreshPlaceholder)) {
            val url = store.cover_image_url?.takeIf { it.isNotBlank() } ?: store.image_url
            if (!url.isNullOrBlank()) {
                AsyncImage(
                    url, null,
                    contentScale = ContentScale.Crop,
                    // Closed: black-and-white and faded, like the iPhone app.
                    colorFilter = if (open) null else androidx.compose.ui.graphics.ColorFilter.colorMatrix(
                        androidx.compose.ui.graphics.ColorMatrix().apply { setToSaturation(0f) },
                    ),
                    modifier = Modifier.fillMaxSize().alpha(if (open) 1f else 0.5f),
                )
            }
            val label = if (!open) storeClosedLabel(store) else badge.takeIf { it.isNotEmpty() }
            if (label != null) {
                Surface(
                    color = if (open) FreshGreen else Color.Black.copy(alpha = 0.72f),
                    shape = RoundedCornerShape(50),
                    modifier = Modifier.align(Alignment.TopStart).padding(10.dp),
                ) {
                    Text(label, color = Color.White, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelMedium, maxLines = 1,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp))
                }
            }
            // Store logo, with the admin's tags next to it
            val logo = store.image_url?.takeIf { it.isNotBlank() }
            if (logo != null) {
                Surface(
                    shape = CircleShape,
                    color = Color.White,
                    shadowElevation = 4.dp,
                    modifier = Modifier.align(Alignment.BottomStart).padding(10.dp).size(52.dp),
                ) {
                    AsyncImage(logo, null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize().padding(2.dp).clip(CircleShape))
                }
            }
            if (tags.isNotEmpty()) {
                StoreTagRow(tags, Modifier.align(Alignment.BottomStart).padding(start = if (logo != null) 70.dp else 10.dp, end = 10.dp, bottom = 14.dp))
            }
            Surface(
                onClick = onToggleFavorite,
                shape = CircleShape,
                color = FreshSurface,
                modifier = Modifier.align(Alignment.TopEnd).padding(8.dp).size(36.dp),
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        if (isFavorite) Icons.Filled.Favorite else Icons.Outlined.FavoriteBorder,
                        if (isFavorite) tr("Αφαίρεση από αγαπημένα") else tr("Προσθήκη στα αγαπημένα"),
                        tint = if (isFavorite) FreshRose else FreshInk,
                        modifier = Modifier.size(20.dp),
                    )
                }
            }
        }
        Column(Modifier.padding(horizontal = 14.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(store.name ?: tr("Κατάστημα"), fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium,
                    color = if (open) FreshInk else FreshMuted, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (rating != null && rating.count > 0) {
                    Icon(Icons.Filled.Star, null, tint = Color(0xFFF59E0B), modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(3.dp))
                    Text("%.1f".format(rating.avg), fontWeight = FontWeight.Bold, color = FreshInk, style = MaterialTheme.typography.labelLarge)
                    Text(" (${rating.count})", color = FreshMuted, style = MaterialTheme.typography.labelMedium)
                }
            }
            store.tagline?.takeIf { it.isNotBlank() }?.let {
                Text(it, color = FreshMuted, style = MaterialTheme.typography.bodyMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Outlined.Schedule, null, tint = FreshMuted, modifier = Modifier.size(14.dp))
                Spacer(Modifier.width(4.dp))
                Text(storeDeliveryEstimate(store, lat, lng), color = FreshMuted, style = MaterialTheme.typography.labelMedium)
                Spacer(Modifier.width(12.dp))
                Icon(Icons.Outlined.PedalBike, null, tint = if (freeDelivery) FreshGreenDark else FreshMuted, modifier = Modifier.size(14.dp))
                Spacer(Modifier.width(4.dp))
                Text(
                    if (freeDelivery) tr("Δωρεάν παράδοση") else "€%.2f".format(store.delivery_fee ?: 0.0),
                    color = if (freeDelivery) FreshGreenDark else FreshMuted,
                    fontWeight = if (freeDelivery) FontWeight.SemiBold else FontWeight.Normal,
                    style = MaterialTheme.typography.labelMedium,
                )
                val minOrder = store.min_order_amount ?: 0.0
                if (minOrder > 0) {
                    Spacer(Modifier.width(12.dp))
                    Text(tr("Ελάχ. €%.0f").format(minOrder), color = FreshMuted, style = MaterialTheme.typography.labelMedium)
                }
            }
        }
    }
}

private fun isOfferCategory(cat: String): Boolean {
    val c = cat.lowercase()
    return c.contains("προσφορ") || c.contains("offer") || c.contains("deal")
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
internal fun CleanMenuScreen(
    state: CustomerUiState,
    onBack: () -> Unit,
    onAdd: (MenuItemRow) -> Unit,
    onOpenCart: () -> Unit,
    isFavorite: Boolean,
    onToggleFavorite: () -> Unit,
) {
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    val store = state.selectedStore
    var showInfo by remember(store?.id) { mutableStateOf(false) }
    var openDish by remember(store?.id) { mutableStateOf<MenuItemRow?>(null) }
    val addDish: (MenuItemRow) -> Unit = { item ->
        if (item.is_available != false) {
            haptic.performHapticFeedback(HapticFeedbackType.LongPress)
            onAdd(item)
        }
    }
    // Store's own category order; offers first; the rest alphabetically (same as iPhone and web).
    val groups = remember(state.menu, store?.menu_category_order) {
        val order = store?.menu_category_order.orEmpty().mapIndexed { i, c -> c.trim().lowercase() to i }.toMap()
        state.menu
            .groupBy { it.category?.trim()?.takeIf { c -> c.isNotEmpty() } ?: tr("Μενού") }
            .toList()
            .sortedBy { (cat, _) ->
                val l = cat.lowercase()
                when {
                    isOfferCategory(cat) -> "0$cat"
                    order[l] != null -> "1" + order[l].toString().padStart(3, '0')
                    else -> "2$cat"
                }
            }
    }
    val showChips = groups.size > 1
    // LazyColumn indexes: 0 hero, 1 details, (2 chips), then per group a header + its items.
    val firstGroupIndex = if (showChips) 3 else 2
    val headerIndex = remember(groups, showChips) {
        var i = firstGroupIndex
        groups.associate { (cat, items) -> (cat to i).also { i += 1 + items.size } }
    }
    val listState = rememberLazyListState()
    val currentCategory by remember(headerIndex) {
        derivedStateOf {
            val first = listState.firstVisibleItemIndex + 1
            headerIndex.entries.lastOrNull { it.value <= first }?.key ?: groups.firstOrNull()?.first
        }
    }
    val collapsed by remember { derivedStateOf { listState.firstVisibleItemIndex >= 2 } }
    LaunchedEffect(state.highlightMenuItemId, groups) {
        val hid = state.highlightMenuItemId ?: return@LaunchedEffect
        for ((cat, items) in groups) {
            val pos = items.indexOfFirst { it.id == hid }
            if (pos >= 0) { runCatching { listState.animateScrollToItem((headerIndex[cat] ?: 0) + 1 + pos, -160) }; break }
        }
    }

    Box(Modifier.fillMaxSize().background(FreshSurface)) {
        Column(Modifier.fillMaxSize().statusBarsPadding()) {
            Row(
                Modifier.fillMaxWidth().background(FreshSurface).padding(horizontal = 4.dp, vertical = 2.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                IconButton(onClick = onBack) {
                    Icon(Icons.AutoMirrored.Outlined.ArrowBack, tr("Πίσω"), tint = FreshInk)
                }
                Text(
                    if (collapsed) store?.name ?: "" else "",
                    fontWeight = FontWeight.Bold,
                    style = MaterialTheme.typography.titleMedium,
                    color = FreshInk,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
                IconButton(onClick = onToggleFavorite) {
                    Icon(
                        if (isFavorite) Icons.Filled.Favorite else Icons.Outlined.FavoriteBorder,
                        if (isFavorite) tr("Αφαίρεση από αγαπημένα") else tr("Προσθήκη στα αγαπημένα"),
                        tint = if (isFavorite) FreshRose else FreshInk,
                    )
                }
                IconButton(onClick = { showInfo = true }) {
                    Icon(Icons.Outlined.Info, tr("Πληροφορίες καταστήματος"), tint = FreshInk)
                }
            }
            LazyColumn(state = listState, modifier = Modifier.fillMaxSize()) {
                item {
                    Box(Modifier.fillMaxWidth().height(190.dp).background(Peach)) {
                        val url = store?.cover_image_url?.takeIf { it.isNotBlank() } ?: store?.image_url
                        if (!url.isNullOrBlank()) {
                            AsyncImage(url, null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
                        }
                    }
                }
                item {
                    Column(Modifier.padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(store?.name ?: tr("Μενού"), fontSize = 28.sp, lineHeight = 32.sp, fontWeight = FontWeight.Bold, color = FreshInk)
                        store?.tagline?.takeIf { it.isNotBlank() }?.let {
                            Text(it, color = FreshMuted, style = MaterialTheme.typography.bodyMedium)
                        }
                        if (store != null) {
                            val rating = state.storeRatings[store.id]
                            val free = isFreeDeliveryStore(store)
                            Row(
                                Modifier.horizontalScroll(rememberScrollState()).padding(top = 4.dp),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                if (rating != null && rating.count > 0) InfoPill("★ %.1f (%d)".format(rating.avg, rating.count))
                                InfoPill(storeDeliveryEstimate(store, state.deliveryLat, state.deliveryLng))
                                InfoPill(if (free) tr("Δωρεάν παράδοση") else tr("Παράδοση €%.2f").format(store.delivery_fee ?: 0.0), strong = free)
                                val minOrder = store.min_order_amount ?: 0.0
                                if (minOrder > 0) InfoPill(tr("Ελάχ. παραγγελία €%.2f").format(minOrder))
                            }
                            if (!isStoreOpenNow(store)) {
                                Surface(color = FreshWarnBg, shape = RoundedCornerShape(12.dp), modifier = Modifier.padding(top = 6.dp)) {
                                    Row(Modifier.padding(horizontal = 12.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                                        Icon(Icons.Outlined.DarkMode, null, tint = FreshGreenDark, modifier = Modifier.size(16.dp))
                                        Spacer(Modifier.width(8.dp))
                                        Text(
                                            storeClosedLabel(store) + tr(" — μπορείς να δεις το μενού."),
                                            color = FreshGreenDark,
                                            fontWeight = FontWeight.SemiBold,
                                            style = MaterialTheme.typography.bodySmall,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
                if (showChips) {
                    stickyHeader(key = "chips") {
                        Column(Modifier.fillMaxWidth().background(FreshSurface)) {
                            Row(
                                Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 12.dp, vertical = 8.dp),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                groups.forEach { (cat, _) ->
                                    FreshFilterChip(cat.removePrefix("!").trim(), selected = currentCategory == cat) {
                                        scope.launch { listState.animateScrollToItem(headerIndex[cat] ?: 0, -56) }
                                    }
                                }
                            }
                            HorizontalDivider(color = FreshDivider)
                        }
                    }
                }
                if (state.busy && state.menu.isEmpty()) {
                    item {
                        Box(Modifier.fillMaxWidth().padding(40.dp), contentAlignment = Alignment.Center) {
                            CircularProgressIndicator(color = FreshGreen)
                        }
                    }
                }
                groups.forEach { (category, items) ->
                    item(key = "cat-$category") {
                        Text(
                            category.removePrefix("!").trim(),
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold,
                            color = FreshInk,
                            modifier = Modifier.padding(start = 16.dp, end = 16.dp, top = 20.dp, bottom = 4.dp),
                        )
                    }
                    items(items, key = { it.id }) { item ->
                        CleanMenuRow(
                            item,
                            highlighted = item.id == state.highlightMenuItemId,
                            offer = isOfferCategory(category),
                            onOpen = { openDish = item },
                            onAdd = { addDish(item) },
                        )
                        HorizontalDivider(Modifier.padding(start = 16.dp), color = FreshDivider)
                    }
                }
                item { Spacer(Modifier.height(if (state.cartCount > 0) 120.dp else 24.dp)) }
            }
        }
        if (state.cartCount > 0) {
            Box(Modifier.align(Alignment.BottomCenter).padding(horizontal = 4.dp, vertical = 4.dp)) {
                FreshCartBar(
                    count = state.cartCount,
                    total = state.cartSubtotal,
                    minOrder = (state.stores.find { it.id == state.cartStoreId } ?: store)?.min_order_amount ?: 0.0,
                    onClick = onOpenCart,
                )
            }
        }
        if (showInfo && store != null) {
            StoreInfoSheet(store = store, rating = state.storeRatings[store.id], onClose = { showInfo = false })
        }
        openDish?.let { dish ->
            ItemDetailSheet(item = dish, onClose = { openDish = null }, onAdd = { openDish = null; addDish(dish) })
        }
    }
}

@Composable
private fun InfoPill(text: String, strong: Boolean = false) {
    Surface(
        color = if (strong) FreshGreenSoft else FreshStone,
        shape = RoundedCornerShape(50),
    ) {
        Text(
            text,
            color = if (strong) FreshGreenDark else FreshInk,
            fontWeight = FontWeight.SemiBold,
            style = MaterialTheme.typography.labelMedium,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
        )
    }
}

@Composable
private fun CleanMenuRow(item: MenuItemRow, highlighted: Boolean, offer: Boolean = false, onOpen: () -> Unit, onAdd: () -> Unit) {
    val available = item.is_available != false
    Row(
        Modifier
            .fillMaxWidth()
            .background(if (highlighted) Peach else FreshSurface)
            .clickable(onClick = onOpen)
            .padding(horizontal = 16.dp, vertical = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            if (offer) {
                Surface(color = FreshGreenSoft, shape = RoundedCornerShape(6.dp)) {
                    Text(tr("Προσφορά"), color = FreshGreenDark, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelSmall,
                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp))
                }
            }
            Text(
                item.name,
                fontWeight = FontWeight.Bold,
                style = MaterialTheme.typography.titleMedium,
                color = if (available) FreshInk else FreshMuted,
            )
            item.description?.takeIf { it.isNotBlank() }?.let {
                Text(it, color = FreshMuted, style = MaterialTheme.typography.bodyMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
            DishTags(item) // vegan, spicy, allergens (shows nothing when the store hasn't filled them in)
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("€%.2f".format(item.price), fontWeight = FontWeight.Bold, color = FreshInk, style = MaterialTheme.typography.bodyMedium)
                if (!available) {
                    Spacer(Modifier.width(8.dp))
                    Text(tr("· Μη διαθέσιμο"), color = FreshMuted, style = MaterialTheme.typography.bodySmall)
                }
            }
        }
        Box(contentAlignment = Alignment.BottomEnd) {
            // Same 96dp tile for every item so rows and + buttons line up,
            // with or without a photo.
            if (!item.image_url.isNullOrBlank()) {
                AsyncImage(
                    item.image_url,
                    null,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.size(96.dp).clip(RoundedCornerShape(14.dp)).background(Peach),
                )
            } else {
                Box(
                    Modifier.size(96.dp).clip(RoundedCornerShape(14.dp)).background(Peach),
                    contentAlignment = Alignment.Center,
                ) {
                    Text("\uD83C\uDF7D\uFE0F", style = MaterialTheme.typography.headlineSmall, modifier = Modifier.alpha(0.45f))
                }
            }
            if (available) {
                Box(
                    Modifier
                        .offset(6.dp, 6.dp)
                        .size(32.dp)
                        .shadow(3.dp, CircleShape)
                        .clip(CircleShape)
                        .background(FreshGreen)
                        .clickable(onClick = onAdd),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(Icons.Outlined.Add, tr("Προσθήκη"), tint = Color.White, modifier = Modifier.size(20.dp))
                }
            }
        }
    }
}
