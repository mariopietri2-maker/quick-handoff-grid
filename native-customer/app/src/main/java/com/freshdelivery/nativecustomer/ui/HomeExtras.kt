package com.freshdelivery.nativecustomer.ui

// Extra rows of the live home screen (CleanHomeTab in CleanStoreScreens.kt):
// food categories, paid ads, store tags and the "everything is closed" note.

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.freshdelivery.nativecustomer.data.ActiveAd
import com.freshdelivery.nativecustomer.data.GrowthAction
import com.freshdelivery.nativecustomer.data.MenuItemRow
import com.freshdelivery.nativecustomer.data.StoreRow
import com.freshdelivery.nativecustomer.data.StoreTag
import com.freshdelivery.nativecustomer.i18n.tr
import com.freshdelivery.nativecustomer.ui.theme.FreshInk
import com.freshdelivery.nativecustomer.ui.theme.FreshSurface

private const val CAT_IMG = "https://ojkesspghyqmjmupybva.supabase.co/storage/v1/object/public/item-images/menu/"
private val CATEGORY_PHOTOS = mapOf(
    "pizza" to CAT_IMG + "6f1bd04b-5092-41a7-b68f-e3f40d63d904/c95e9d66-835d-4dbc-b52d-d09550f30e02.jpg",
    "crepe" to CAT_IMG + "3712ed58-0b5a-45f9-b944-2ba9f4a39a9a/a4354457-2521-4de0-aa0e-853f5b1613f9.webp",
    "sweet" to CAT_IMG + "3712ed58-0b5a-45f9-b944-2ba9f4a39a9a/a72995e9-a026-4115-b7d6-84a473e72a6e.jpg",
    "healthy" to CAT_IMG + "6f1bd04b-5092-41a7-b68f-e3f40d63d904/5eeb49a8-06ba-4ac4-9aa2-5416f09788ab.webp",
)

/** Our chosen photo, otherwise a photo of a dish from that menu category, otherwise null (emoji). */
private fun categoryPhoto(cat: BrowseCategory, items: List<MenuItemRow>): String? =
    CATEGORY_PHOTOS[cat.id]
        ?: items.firstOrNull { !it.image_url.isNullOrBlank() && itemMatchesCategory(it.copy(name = ""), cat) }?.image_url
        ?: items.firstOrNull { !it.image_url.isNullOrBlank() && itemMatchesCategory(it, cat) }?.image_url

/** Row of round food photos at the top of home; tap one to see only its stores, tap again to clear. */
@Composable
internal fun CategoryPhotoRow(categories: List<BrowseCategory>, selectedId: String?, items: List<MenuItemRow>, onSelect: (String) -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        categories.forEach { cat ->
            val sel = cat.id == selectedId
            val scale by animateFloatAsState(if (sel) 1.08f else 1f, label = "cat")
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                modifier = Modifier
                    .width(70.dp)
                    .clickable { onSelect(cat.id) },
            ) {
                Box(
                    Modifier
                        .size(64.dp)
                        .graphicsLayer { scaleX = scale; scaleY = scale }
                        .shadow(if (sel) 6.dp else 3.dp, CircleShape)
                        .clip(CircleShape)
                        .background(FreshSurface)
                        .then(if (sel) Modifier.border(3.dp, Color(0xFFEA580C), CircleShape) else Modifier),
                    contentAlignment = Alignment.Center,
                ) {
                    val photo = remember(cat.id, items) { categoryPhoto(cat, items) }
                    if (photo != null) {
                        AsyncImage(
                            model = photo,
                            contentDescription = cat.label,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxSize().clip(CircleShape),
                        )
                    } else {
                        Text(cat.emoji, fontSize = 28.sp)
                    }
                }
                Spacer(Modifier.height(6.dp))
                Text(
                    cat.label,
                    style = MaterialTheme.typography.labelMedium,
                    color = if (sel) Color(0xFFEA580C) else FreshInk,
                    fontWeight = if (sel) FontWeight.ExtraBold else FontWeight.SemiBold,
                    maxLines = 1,
                )
            }
        }
    }
}

/**
 * Paid placements (store app → Προβολή) in their own «Χορηγούμενα» row: first place, banners, then new
 * stores. Every store also keeps its normal card in the list. Closed stores show a «Κλειστό» label.
 */
@Composable
internal fun SponsoredRow(state: CustomerUiState, onOpenStore: (StoreRow) -> Unit) {
    // One card per store, even when it bought two placements: the banner with its own text or picture wins.
    val cards = remember(state.activeAds, state.stores) {
        val order = mapOf("top_list" to 0, "home_banner" to 1, "new_store" to 2)
        state.activeAds.groupBy { it.store_id }.values
            .sortedBy { ads -> ads.minOf { order[it.product] ?: 3 } }
            .mapNotNull { ads ->
                val store = state.stores.firstOrNull { it.id == ads.first().store_id } ?: return@mapNotNull null
                val paid = ads.filter { it.product != "new_store" }.ifEmpty { ads }
                val show = paid.firstOrNull { !it.headline.isNullOrBlank() || !it.image_url.isNullOrBlank() } ?: paid.minBy { order[it.product] ?: 3 }
                Triple(show, paid, store)
            }
    }
    if (cards.isEmpty()) return
    val act = LocalGrowth.current
    Column {
        Text(
            tr("Χορηγούμενα"),
            style = MaterialTheme.typography.titleLarge,
            fontWeight = FontWeight.Bold,
            color = FreshInk,
            modifier = Modifier.padding(start = 16.dp, end = 16.dp, top = 20.dp, bottom = 8.dp),
        )
        Row(
            Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            cards.forEach { (ad, paid, store) ->
                SponsoredBannerCard(
                    ad = ad,
                    store = store,
                    tags = state.storeTags[store.id].orEmpty(),
                    onShown = { paid.forEach { act(GrowthAction.AdEvent(it.id, "view")) } },
                    onClick = {
                        paid.forEach { act(GrowthAction.AdEvent(it.id, "click")) }
                        onOpenStore(store)
                    },
                )
            }
        }
    }
}

@Composable
private fun SponsoredBannerCard(
    ad: ActiveAd,
    store: StoreRow,
    tags: List<StoreTag> = emptyList(),
    onShown: () -> Unit,
    onClick: () -> Unit,
) {
    LaunchedEffect(ad.id) { onShown() }
    Box(
        Modifier
            .width(300.dp)
            .height(140.dp)
            .shadow(3.dp, RoundedCornerShape(20.dp))
            .clip(RoundedCornerShape(20.dp))
            .background(FreshSurface)
            .clickable(onClick = onClick),
    ) {
        StoreHeroImage(
            ad.image_url?.takeIf { it.isNotBlank() }
                ?: store.cover_image_url?.takeIf { it.isNotBlank() } ?: store.image_url,
            height = 140,
        )
        Box(
            Modifier
                .matchParentSize()
                .background(
                    androidx.compose.ui.graphics.Brush.verticalGradient(
                        listOf(Color.Transparent, Color.Black.copy(alpha = 0.78f)),
                    ),
                ),
        )
        Surface(
            color = Color.White.copy(alpha = 0.92f),
            shape = RoundedCornerShape(8.dp),
            modifier = Modifier.align(Alignment.TopStart).padding(10.dp),
        ) {
            Text(
                if (ad.product == "new_store") tr("Νέο στο Fresh2GO") else tr("Χορηγούμενο"),
                color = Color.Black,
                fontWeight = FontWeight.Bold,
                style = MaterialTheme.typography.labelSmall,
                modifier = Modifier.padding(horizontal = 7.dp, vertical = 3.dp),
            )
        }
        if (!isStoreOpenNow(store)) {
            Surface(
                color = Color.Black.copy(alpha = 0.72f),
                shape = RoundedCornerShape(8.dp),
                modifier = Modifier.align(Alignment.TopEnd).padding(10.dp),
            ) {
                Text(
                    storeClosedLabel(store),
                    color = Color.White,
                    fontWeight = FontWeight.Bold,
                    style = MaterialTheme.typography.labelSmall,
                    maxLines = 1,
                    modifier = Modifier.padding(horizontal = 7.dp, vertical = 3.dp),
                )
            }
        }
        Column(Modifier.align(Alignment.BottomStart).padding(12.dp)) {
            if (tags.isNotEmpty()) StoreTagRow(tags.take(2), Modifier.padding(bottom = 4.dp))
            val headline = ad.headline?.takeIf { ad.product == "home_banner" && it.isNotBlank() }
            Text(
                headline ?: store.name.orEmpty(),
                color = Color.White,
                fontWeight = FontWeight.ExtraBold,
                style = MaterialTheme.typography.titleMedium,
                maxLines = 2,
            )
            Text(
                if (headline != null) store.name.orEmpty()
                else store.tagline?.takeIf { it.isNotBlank() } ?: tr("Παράγγειλε τώρα"),
                color = Color.White.copy(alpha = 0.85f),
                style = MaterialTheme.typography.bodySmall,
                maxLines = 1,
            )
        }
    }
}

/** Admin-made labels; colors match the website (useStoreTags.tsx). */
private fun storeTagColors(key: String): Pair<Color, Color> = when (key) {
    "red" -> Color(0xFFDC2626) to Color.White
    "green" -> Color(0xFF16A34A) to Color.White
    "blue" -> Color(0xFF2563EB) to Color.White
    "purple" -> Color(0xFF7C3AED) to Color.White
    "pink" -> Color(0xFFDB2777) to Color.White
    "yellow" -> Color(0xFFFACC15) to Color(0xFF1C1917)
    "black" -> Color(0xFF1C1917) to Color.White
    else -> Color(0xFFEA580C) to Color.White
}

@Composable
internal fun StoreTagRow(tags: List<StoreTag>, modifier: Modifier = Modifier) {
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
        tags.take(3).forEach { t ->
            val (bg, fg) = storeTagColors(t.color)
            Surface(color = bg, shape = RoundedCornerShape(7.dp)) {
                Text(
                    t.label,
                    color = fg,
                    fontWeight = FontWeight.ExtraBold,
                    style = MaterialTheme.typography.labelSmall,
                    maxLines = 1,
                    modifier = Modifier.padding(horizontal = 7.dp, vertical = 3.dp),
                )
            }
        }
    }
}

/** Shown when no store is open: says so once and lists when they open. */
@Composable
internal fun AllClosedNote(stores: List<StoreRow>) {
    val hints = remember(stores) { stores.mapNotNull { st -> nextOpenHint(st)?.let { (st.name.orEmpty().trim()) to it } }.take(3) }
    Surface(
        color = Color(0xFF2A1A12),
        shape = RoundedCornerShape(20.dp),
        modifier = Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 16.dp),
    ) {
        Column(Modifier.padding(16.dp)) {
            Text(
                "🌙  " + tr("Όλα τα καταστήματα είναι κλειστά τώρα"),
                color = Color.White,
                fontWeight = FontWeight.ExtraBold,
                style = MaterialTheme.typography.titleMedium,
            )
            Spacer(Modifier.height(4.dp))
            Text(
                tr("Δες τα μενού και παράγγειλε μόλις ανοίξουν."),
                color = Color.White.copy(alpha = 0.8f),
                style = MaterialTheme.typography.bodyMedium,
            )
            hints.forEach { (name, hint) ->
                Spacer(Modifier.height(6.dp))
                Text("• $name — $hint", color = Color(0xFFFFD233), fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.bodyMedium)
            }
        }
    }
}
