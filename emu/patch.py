# Test build only: guest view, test cards, nothing is written to the database.
import re
B='native-customer/app/src/main/java/com/freshdelivery/nativecustomer/'
def sub(path, pairs):
    s=open(B+path).read()
    for a,b in pairs:
        assert s.count(a)==1,(path,s.count(a),a[:80]); s=s.replace(a,b)
    open(B+path,'w').write(s)
open(B+'data/TestPromos.kt','w').write('package com.freshdelivery.nativecustomer.data\n\ninternal val TEST_PROMOS = """'+open('emu/promos.json').read()+'"""\n')
sub('data/CustomerRepository.kt',[
 ('val promosJson = cfg["promos"]?.jsonArray','val promosJson: kotlinx.serialization.json.JsonArray? = kotlinx.serialization.json.Json.parseToJsonElement(TEST_PROMOS).jsonArray'),
 ('    suspend fun logAdEvent(adId: String, kind: String, viewer: String) {','    suspend fun logAdEvent(adId: String, kind: String, viewer: String) {\n        if (true) { android.util.Log.i("EMU", "ad $kind $adId"); return }'),
 ('    suspend fun logClientEvent(name: String, props: Map<String, String> = emptyMap()) {','    suspend fun logClientEvent(name: String, props: Map<String, String> = emptyMap()) {\n        if (true) return'),
])


# 20:00-20:59 on the test phone = every store open
sub('ui/CustomerViewModel.kt',[('if (store.status_override == "closed" || !isStoreOpenNow(store)) {','if (!isStoreOpenNow(store)) { // week1')])
sub('ui/StoreGeo.kt',[('internal fun isStoreOpenNow(store: StoreRow): Boolean {\n','internal fun isStoreOpenNow(store: StoreRow): Boolean {\n    if (java.time.LocalTime.now().hour == 20) return store.is_active != false\n')])
f=B+'ui/CustomerViewModel.kt'; s=open(f).read()
a="_state.value = _state.value.copy(bootstrapping = false, signedIn = false)\n                                    } else"; assert s.count(a)==1
s=s.replace(a,"""_state.value = _state.value.copy(bootstrapping = false, signedIn = true, userEmail = "maria@example.com", appConfig = repo.fetchAppConfig(),
  profile = com.freshdelivery.nativecustomer.data.ProfileRow(id = "x", full_name = "Μαρία Παππά", phone = "6900000000"),
  loyalty = LoyaltyStatus(points = 66, balance_euro = 1.98, enabled = true),
  invite = InviteStatus(enabled = true, code = "F2GAB12CD", completed = 1, invited = 2, earned_euro = 3.0, unused_code = "FILOS-TEST"),
  pointsHistory = listOf(com.freshdelivery.nativecustomer.data.PointsEntry("2026-12-27T18:00:00+00:00", 44, "order_delivered", "Pizza Pan 1+1"), com.freshdelivery.nativecustomer.data.PointsEntry("2026-12-20T18:00:00+00:00", 22, "order_delivered", "MA MAMMA MIA")),
  favoriteStoreIds = setOf("6f1bd04b-5092-41a7-b68f-e3f40d63d904", "3712ed58-0b5a-45f9-b944-2ba9f4a39a9a"),
  savedAddresses = listOf(SavedAddressRow("1", "Σπίτι", "Δοκιμή 1, Ιωάννινα", 39.665, 20.8537, true), SavedAddressRow("2", "Δουλειά", "Δοκιμή 2, Ιωάννινα", 39.667, 20.85, false)))
                                        refreshStores(force = true)
                                    } else""")
b="""                                    kotlinx.coroutines.delay(1200)
                                    runCatching { safeRefresh() }
                                    kotlinx.coroutines.delay(2500)"""
assert s.count(b)==1; s=s.replace(b,""); open(f,'w').write(s)


sub('data/CustomerRepository.kt',[('    suspend fun lookupPromoCode(code: String): PromoLookup? {\n','    suspend fun lookupPromoCode(code: String): PromoLookup? {\n        if (code == "FILOS-TEST") return PromoLookup(code, 0.0, false, "FILOS-TEST", 3.0, 10.0)\n')])
