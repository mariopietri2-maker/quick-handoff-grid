#!/usr/bin/env python3
"""Competitor-parity UX: cuisine chips, checkout breakdown, clearer tracking labels."""
from pathlib import Path

def main():
    p = Path("native-customer/app/src/main/java/com/freshdelivery/nativecustomer/ui/CustomerShell.kt")
    t = p.read_text()
    if "storeMatchesCuisine" in t and "Ανάλυση χρέωσης" in t:
        print("already applied")
        return

    old = '''    var filter by remember { mutableStateOf(HomeFilter.All) }
    // While the user is searching, force "Όλα" so Open/Near/Deals don't hide matches.
    LaunchedEffect(state.searchQuery) {
        if (state.searchQuery.isNotBlank() && filter != HomeFilter.All) {
            filter = HomeFilter.All
        }
    }
    val base = state.visibleStores
    val hasLocation = state.deliveryLat != null && state.deliveryLng != null
    val closedStores = remember(base) { base.filter { !isStoreOpenNow(it) } }
    val nightMode = base.isNotEmpty() && closedStores.size * 2 >= base.size
    val stores = remember(filter, base, hasLocation, state.favoriteStoreIds) {
'''
    new = '''    var filter by remember { mutableStateOf(HomeFilter.All) }
    var cuisine by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(state.searchQuery) {
        if (state.searchQuery.isNotBlank() && filter != HomeFilter.All) {
            filter = HomeFilter.All
        }
        if (state.searchQuery.isNotBlank()) cuisine = null
    }
    val base = state.visibleStores
    val hasLocation = state.deliveryLat != null && state.deliveryLng != null
    val closedStores = remember(base) { base.filter { !isStoreOpenNow(it) } }
    val nightMode = base.isNotEmpty() && closedStores.size * 2 >= base.size
    fun storeMatchesCuisine(store: StoreRow, key: String?): Boolean {
        if (key.isNullOrBlank()) return true
        val blob = listOfNotNull(store.name, store.tagline, store.promo_badge, store.address)
            .joinToString(" ").lowercase()
        val keys = when (key) {
            "Πίτσα" -> listOf("πίτσ", "pizza", "pan")
            "Σουβλάκι" -> listOf("σουβλ", "γύρ", "kebab", "souvl")
            "Μπέργκερ" -> listOf("burger", "μπέργκ", "μπέργερ", "hamburger")
            "Καφές" -> listOf("καφέ", "cafe", "coffee", "espresso", "καφες")
            "Γλυκά" -> listOf("γλυκ", "crepe", "κρέπ", "donut", "πάστ", "ice")
            "Ασιατικό" -> listOf("sushi", "ασιατ", "κινέζ", "noodles", "thai")
            "Υγιεινό" -> listOf("salad", "σαλάτ", "healthy", "vegan", "υγιειν")
            else -> listOf(key.lowercase())
        }
        return keys.any { blob.contains(it) }
    }
    val stores = remember(filter, base, hasLocation, state.favoriteStoreIds, cuisine) {
'''
    if old not in t:
        print("block1 miss")
    else:
        t = t.replace(old, new)
        print("block1 ok")

    old2 = '''            HomeFilter.Deals -> base.filter {
                !it.promo_badge.isNullOrBlank() ||
                    it.covers_delivery_fee == true ||
                    (it.delivery_fee != null && it.delivery_fee <= 0.0)
            }
        }
    }
'''
    new2 = '''            HomeFilter.Deals -> base.filter {
                !it.promo_badge.isNullOrBlank() ||
                    it.covers_delivery_fee == true ||
                    (it.delivery_fee != null && it.delivery_fee <= 0.0)
            }
        }.let { list ->
            if (cuisine == null) list else list.filter { storeMatchesCuisine(it, cuisine) }
        }
    }
'''
    if old2 not in t:
        print("block2 miss")
    else:
        t = t.replace(old2, new2)
        print("block2 ok")

    old3 = '''                FreshFilterChip("Ανοίγουν σύντομα", selected = filter == HomeFilter.Soon) { applyFilter(HomeFilter.Soon) }
            }
'''
    new3 = '''                FreshFilterChip("Ανοίγουν σύντομα", selected = filter == HomeFilter.Soon) { applyFilter(HomeFilter.Soon) }
            }
            Row(
                Modifier
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp)
                    .padding(top = 2.dp, bottom = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                listOf("Πίτσα", "Σουβλάκι", "Μπέργκερ", "Καφές", "Γλυκά", "Ασιατικό", "Υγιεινό").forEach { c ->
                    val sel = cuisine == c
                    Surface(
                        shape = RoundedCornerShape(20.dp),
                        color = if (sel) FreshGreen else FreshChip,
                        modifier = Modifier.clickable {
                            cuisine = if (sel) null else c
                            filter = HomeFilter.All
                        },
                    ) {
                        Text(
                            c,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                            color = if (sel) Color.White else FreshInk,
                            style = MaterialTheme.typography.labelLarge,
                            fontWeight = if (sel) FontWeight.Bold else FontWeight.Medium,
                        )
                    }
                }
            }
'''
    if old3 not in t:
        print("block3 miss")
    else:
        t = t.replace(old3, new3)
        print("block3 ok")

    if "Ανάλυση χρέωσης" not in t:
        t = t.replace(
            'SummaryLine("Υποσύνολο", state.cartSubtotal)',
            '''Text(
                        "Ανάλυση χρέωσης",
                        fontWeight = FontWeight.Bold,
                        style = MaterialTheme.typography.titleSmall,
                        modifier = Modifier.padding(top = 8.dp, bottom = 4.dp),
                    )
                    SummaryLine("Υποσύνολο προϊόντων", state.cartSubtotal)''',
            1,
        )
        print("checkout ok")

    t = t.replace(
        '''private val TRACK_STEPS = listOf(
    "placed" to "Στάλθηκε",
    "accepted" to "Αποδοχή",
    "preparing" to "Ετοιμασία",
    "ready" to "Έτοιμη",
    "picked_up" to "Παράδοση",
    "delivered" to "Παραδόθηκε",
)''',
        '''private val TRACK_STEPS = listOf(
    "placed" to "Ελήφθη",
    "accepted" to "Αποδοχή",
    "preparing" to "Ετοιμασία",
    "ready" to "Έτοιμη",
    "picked_up" to "Σε διανομή",
    "delivered" to "Παραδόθηκε",
)''',
    )
    if "import androidx.compose.ui.graphics.Color" not in t:
        t = t.replace(
            "import androidx.compose.ui.graphics.",
            "import androidx.compose.ui.graphics.Color\nimport androidx.compose.ui.graphics.",
            1,
        )
    p.write_text(t)
    print("COMPETITOR_UX_OK")

if __name__ == "__main__":
    main()
