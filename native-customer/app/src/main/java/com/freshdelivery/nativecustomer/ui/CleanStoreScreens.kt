package com.freshdelivery.nativecustomer.ui

import androidx.compose.foundation.background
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
import androidx.compose.material.icons.outlined.Add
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
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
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
import androidx.compose.ui.text.font.FontWeight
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
import com.freshdelivery.nativecustomer.ui.theme.FreshRose

// Same look as the iPhone app: cream home with big store cards, clean white menu page.

private val Cream = Color(0xFFFFF7EC)
private val Peach = Color(0xFFFFEDD5)

private fun storeClosedLabel(store: StoreRow): String =
    nextOpenHint(store)?.let { hint ->
        if (hint.startsWith("Ανοίγει") || hint.startsWith("Κλειστό")) hint else "Κλειστό · Ανοίγει $hint"
    } ?: "Κλειστό"

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun CleanHomeTab(
    state: CustomerUiState,
    onOpenStore: (StoreRow) -> Unit,
    onEditAddress: () -> Unit,
    onRefresh: () -> Unit,
    onOpenCart: () -> Unit,
) {
    val stores = remember(state.visibleStores) {
        state.visibleStores.sortedBy { if (isStoreOpenNow(it)) 0 else 1 }
    }
    var refreshing by remember { mutableStateOf(false) }
    LaunchedEffect(refreshing) {
        if (!refreshing) return@LaunchedEffect
        kotlinx.coroutines.delay(2500)
        refreshing = false
    }
    LaunchedEffect(state.busy) { if (refreshing && !state.busy) refreshing = false }

    Box(Modifier.fillMaxSize().background(Cream)) {
        PullToRefreshBox(
            isRefreshing = refreshing,
            onRefresh = { refreshing = true; onRefresh() },
            modifier = Modifier.fillMaxSize(),
        ) {
            LazyColumn(Modifier.fillMaxSize()) {
                item {
                    Text(
                        "Fresh2GO",
                        fontSize = 32.sp,
                        fontWeight = FontWeight.Bold,
                        color = FreshInk,
                        modifier = Modifier
                            .then(if (!state.isOffline) Modifier.statusBarsPadding() else Modifier)
                            .padding(start = 16.dp, end = 16.dp, top = 20.dp, bottom = 14.dp),
                    )
                }
                item {
                    Row(
                        Modifier
                            .padding(horizontal = 16.dp)
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(16.dp))
                            .background(Color.White)
                            .clickable(onClick = onEditAddress)
                            .padding(horizontal = 14.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(Icons.Outlined.LocationOn, null, tint = FreshGreen, modifier = Modifier.size(22.dp))
                        Spacer(Modifier.width(10.dp))
                        Column(Modifier.weight(1f)) {
                            Text("Παράδοση σε", color = FreshGreen, style = MaterialTheme.typography.labelMedium)
                            Text(
                                state.deliveryAddress.ifBlank { "Πρόσθεσε διεύθυνση" },
                                color = FreshInk,
                                fontWeight = FontWeight.SemiBold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                        Icon(Icons.Outlined.ExpandMore, null, tint = FreshGreen)
                    }
                }
                item {
                    Text(
                        "Καταστήματα",
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.Bold,
                        color = FreshInk,
                        modifier = Modifier.padding(start = 16.dp, end = 16.dp, top = 20.dp, bottom = 8.dp),
                    )
                }
                if (stores.isEmpty()) {
                    item {
                        Box(Modifier.fillMaxWidth().padding(40.dp), contentAlignment = Alignment.Center) {
                            if (state.busy) CircularProgressIndicator(color = FreshGreen)
                            else Text("Δεν υπάρχουν καταστήματα ακόμα.", color = FreshMuted)
                        }
                    }
                }
                items(stores, key = { it.id }) { store ->
                    CleanStoreCard(store, state.deliveryLat, state.deliveryLng) { onOpenStore(store) }
                }
                item { Spacer(Modifier.height(if (state.cartCount > 0) 110.dp else 24.dp)) }
            }
        }
        if (state.cartCount > 0) {
            Box(Modifier.align(Alignment.BottomCenter).padding(horizontal = 4.dp, vertical = 4.dp)) {
                FreshCartBar(
                    count = state.cartCount,
                    total = state.cartSubtotal,
                    minOrder = state.stores.find { it.id == state.cartStoreId }?.min_order_amount ?: 0.0,
                    onClick = onOpenCart,
                )
            }
        }
    }
}

@Composable
private fun CleanStoreCard(store: StoreRow, lat: Double?, lng: Double?, onClick: () -> Unit) {
    val open = store.is_active != false && isStoreOpenNow(store)
    val freeDelivery = store.covers_delivery_fee == true || (store.delivery_fee ?: 0.0) <= 0.0
    Column(
        Modifier
            .padding(horizontal = 16.dp, vertical = 7.dp)
            .fillMaxWidth()
            .clip(RoundedCornerShape(18.dp))
            .background(Color.White)
            .alpha(if (open) 1f else 0.6f)
            .clickable(onClick = onClick),
    ) {
        Box(Modifier.fillMaxWidth().height(150.dp).background(Peach)) {
            val url = store.cover_image_url?.takeIf { it.isNotBlank() } ?: store.image_url
            if (!url.isNullOrBlank()) {
                AsyncImage(url, null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
            }
            if (!open) {
                Surface(
                    color = Color.Black.copy(alpha = 0.7f),
                    shape = RoundedCornerShape(50),
                    modifier = Modifier.align(Alignment.TopStart).padding(10.dp),
                ) {
                    Text(
                        storeClosedLabel(store),
                        color = Color.White,
                        fontWeight = FontWeight.Bold,
                        style = MaterialTheme.typography.labelMedium,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                    )
                }
            }
        }
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(store.name ?: "Κατάστημα", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium, color = FreshInk)
            store.tagline?.takeIf { it.isNotBlank() }?.let {
                Text(it, color = FreshMuted, style = MaterialTheme.typography.bodyMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Outlined.Schedule, null, tint = FreshMuted, modifier = Modifier.size(14.dp))
                Spacer(Modifier.width(4.dp))
                Text(storeDeliveryEstimate(store, lat, lng), color = FreshMuted, style = MaterialTheme.typography.labelMedium)
                Spacer(Modifier.width(12.dp))
                Icon(Icons.Outlined.PedalBike, null, tint = FreshMuted, modifier = Modifier.size(14.dp))
                Spacer(Modifier.width(4.dp))
                Text(
                    if (freeDelivery) "Δωρεάν παράδοση" else "€%.2f".format(store.delivery_fee ?: 0.0),
                    color = FreshMuted,
                    style = MaterialTheme.typography.labelMedium,
                )
            }
        }
    }
}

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
    val store = state.selectedStore
    var showInfo by remember(store?.id) { mutableStateOf(false) }
    // Store's own category order; offers first; the rest alphabetically (same as iPhone and web).
    val groups = remember(state.menu, store?.menu_category_order) {
        val order = store?.menu_category_order.orEmpty().mapIndexed { i, c -> c.trim().lowercase() to i }.toMap()
        state.menu
            .groupBy { it.category?.trim()?.takeIf { c -> c.isNotEmpty() } ?: "Μενού" }
            .toList()
            .sortedBy { (cat, _) ->
                val l = cat.lowercase()
                when {
                    l.contains("προσφορ") || l.contains("offer") -> "0$cat"
                    order[l] != null -> "1" + order[l].toString().padStart(3, '0')
                    else -> "2$cat"
                }
            }
    }
    val listState = rememberLazyListState()
    LaunchedEffect(state.highlightMenuItemId, groups) {
        val hid = state.highlightMenuItemId ?: return@LaunchedEffect
        var idx = 2
        for ((_, items) in groups) {
            idx += 1
            val pos = items.indexOfFirst { it.id == hid }
            if (pos >= 0) { runCatching { listState.animateScrollToItem(idx + pos) }; break }
            idx += items.size
        }
    }

    Box(Modifier.fillMaxSize().background(Color.White)) {
        Column(Modifier.fillMaxSize().statusBarsPadding()) {
            Row(
                Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 2.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(
                    Modifier.clip(RoundedCornerShape(12.dp)).clickable(onClick = onBack).padding(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(Icons.AutoMirrored.Outlined.ArrowBack, "Πίσω", tint = FreshGreen, modifier = Modifier.size(20.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Fresh2GO", color = FreshGreen, fontWeight = FontWeight.SemiBold)
                }
                Spacer(Modifier.weight(1f))
                IconButton(onClick = onToggleFavorite) {
                    Icon(
                        if (isFavorite) Icons.Filled.Favorite else Icons.Outlined.FavoriteBorder,
                        "Αγαπημένο",
                        tint = if (isFavorite) FreshRose else FreshMuted,
                    )
                }
                IconButton(onClick = { showInfo = true }) {
                    Icon(Icons.Outlined.Info, "Πληροφορίες", tint = FreshMuted)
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
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(store?.name ?: "Μενού", fontSize = 28.sp, fontWeight = FontWeight.Bold, color = FreshInk)
                        store?.address?.takeIf { it.isNotBlank() }?.let {
                            Text(it, color = FreshMuted, style = MaterialTheme.typography.bodyMedium)
                        }
                        val minOrder = store?.min_order_amount ?: 0.0
                        if (minOrder > 0) {
                            Text("Ελάχιστη παραγγελία €%.2f".format(minOrder), color = FreshMuted, style = MaterialTheme.typography.bodyMedium)
                        }
                        if (store != null && !isStoreOpenNow(store)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Outlined.DarkMode, null, tint = FreshGreenDark, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(6.dp))
                                Text(
                                    "Κλειστό τώρα — μπορείς να δεις το μενού",
                                    color = FreshGreenDark,
                                    fontWeight = FontWeight.Bold,
                                    style = MaterialTheme.typography.bodyMedium,
                                )
                            }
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
                            category,
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold,
                            color = FreshInk,
                            modifier = Modifier.padding(start = 16.dp, end = 16.dp, top = 18.dp, bottom = 6.dp),
                        )
                    }
                    items(items, key = { it.id }) { item ->
                        CleanMenuRow(item, highlighted = item.id == state.highlightMenuItemId) {
                            if (item.is_available != false) {
                                haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                                onAdd(item)
                            }
                        }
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
    }
}

@Composable
private fun CleanMenuRow(item: MenuItemRow, highlighted: Boolean, onAdd: () -> Unit) {
    val available = item.is_available != false
    Row(
        Modifier
            .fillMaxWidth()
            .background(if (highlighted) Peach else Color.White)
            .clickable(enabled = available, onClick = onAdd)
            .padding(horizontal = 16.dp, vertical = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(
                item.name,
                fontWeight = FontWeight.Bold,
                style = MaterialTheme.typography.titleMedium,
                color = if (available) FreshInk else FreshMuted,
            )
            item.description?.takeIf { it.isNotBlank() }?.let {
                Text(it, color = FreshMuted, style = MaterialTheme.typography.bodyMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("€%.2f".format(item.price), fontWeight = FontWeight.Bold, color = FreshInk, style = MaterialTheme.typography.bodyMedium)
                if (!available) {
                    Spacer(Modifier.width(8.dp))
                    Text("· Μη διαθέσιμο", color = FreshMuted, style = MaterialTheme.typography.bodySmall)
                }
            }
        }
        Box(contentAlignment = Alignment.BottomEnd) {
            if (!item.image_url.isNullOrBlank()) {
                AsyncImage(
                    item.image_url,
                    null,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.size(96.dp).clip(RoundedCornerShape(14.dp)).background(Peach),
                )
            }
            if (available) {
                Box(
                    Modifier
                        .then(if (!item.image_url.isNullOrBlank()) Modifier.offset(6.dp, 6.dp) else Modifier)
                        .size(32.dp)
                        .shadow(3.dp, CircleShape)
                        .clip(CircleShape)
                        .background(FreshGreen)
                        .clickable(onClick = onAdd),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(Icons.Outlined.Add, "Προσθήκη", tint = Color.White, modifier = Modifier.size(20.dp))
                }
            }
        }
    }
}
