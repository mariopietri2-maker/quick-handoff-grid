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
  loyalty = LoyaltyStatus(points = 0, balance_euro = 0.0, enabled = true),
  invite = InviteStatus(enabled = true, code = "F2GAB12CD", can_apply = true, unused_code = null),
  pointsHistory = listOf(com.freshdelivery.nativecustomer.data.PointsEntry("2026-12-27T18:00:00+00:00", 44, "order_delivered", "Pizza Pan 1+1"), com.freshdelivery.nativecustomer.data.PointsEntry("2026-12-20T18:00:00+00:00", 22, "order_delivered", "MA MAMMA MIA")),
  favoriteStoreIds = setOf("6f1bd04b-5092-41a7-b68f-e3f40d63d904", "3712ed58-0b5a-45f9-b944-2ba9f4a39a9a"),
  deliveryAddress = "Πλατεία Πύρρου, Ιωάννινα", deliveryLat = 39.6643, deliveryLng = 20.8528,
  orders = listOf(
    com.freshdelivery.nativecustomer.data.OrderUi(com.freshdelivery.nativecustomer.data.OrderRow(id = "shot-1", store_id = "6f1bd04b-5092-41a7-b68f-e3f40d63d904", status = "picked_up", delivery_address = "Πλατεία Πύρρου, Ιωάννινα", delivery_latitude = 39.6643, delivery_longitude = 20.8528, total_amount = 24.0, created_at = "2026-12-30T17:35:00+00:00", accepted_at = "2026-12-30T17:42:00+00:00", estimated_prep_time = 30, store_order_number = 24, payment_method = "card", payment_status = "paid"), "Pizza Pan 1+1", itemCount = 3),
    com.freshdelivery.nativecustomer.data.OrderUi(com.freshdelivery.nativecustomer.data.OrderRow(id = "shot-2", store_id = "09d86fc1-e82c-4884-8c54-d13fe0701e9e", status = "delivered", delivery_address = "Πλατεία Πύρρου, Ιωάννινα", total_amount = 17.6, created_at = "2026-12-20T18:00:00+00:00", store_order_number = 11, payment_method = "cash", payment_status = "paid"), "MA MAMMA MIA", itemCount = 2)),
  savedAddresses = listOf(SavedAddressRow("1", "Σπίτι", "Πλατεία Πύρρου, Ιωάννινα", 39.6643, 20.8528, true), SavedAddressRow("2", "Δουλειά", "Πανεπιστήμιο Ιωαννίνων", 39.6185, 20.8388, false)))
                                        refreshStores(force = true)
                                    } else""")
b="""                                    kotlinx.coroutines.delay(1200)
                                    runCatching { safeRefresh() }
                                    kotlinx.coroutines.delay(2500)"""
assert s.count(b)==1; s=s.replace(b,""); open(f,'w').write(s)


sub('data/CustomerRepository.kt',[('    suspend fun lookupPromoCode(code: String): PromoLookup? {\n','    suspend fun lookupPromoCode(code: String): PromoLookup? {\n        if (code == "FILOS-TEST") return PromoLookup(code, 0.0, false, "FILOS-TEST", 3.0, 10.0)\n')])

f=B+'data/CustomerRepository.kt'; s=open(f).read(); a='    suspend fun fetchOrderItems(orderId: String): List<OrderItemRow> ='; assert s.count(a)==1
s=s.replace(a,'    suspend fun fetchOrderItems(orderId: String): List<OrderItemRow> = if (orderId.startsWith("shot")) listOf(OrderItemRow(name = "Σπέσιαλ 30cm", quantity = 1, unit_price = 10.5, price = 10.5), OrderItemRow(name = "Prosciutto", quantity = 1, unit_price = 7.5, price = 7.5), OrderItemRow(name = "Caprese", quantity = 1, unit_price = 6.0, price = 6.0)) else fetchOrderItemsReal(orderId)\n\n    suspend fun fetchOrderItemsReal(orderId: String): List<OrderItemRow> ='); open(f,'w').write(s)

sub('ui/CustomerShell.kt',[('isStoreOpenNow(it) && it.status_override != "closed" && it.is_active != false } ?: false','isStoreOpenNow(it) && it.is_active != false } ?: false')])

sub('ui/map/MapboxView.kt',[('            contentScale = ContentScale.Crop,\n','            contentScale = ContentScale.Crop,\n            onError = { android.util.Log.e("EMUMAP", "failed " + it.result.throwable.toString().replace(token, "<t>").take(300)) },\n            onSuccess = { android.util.Log.e("EMUMAP", "ok") },\n')])

f=B+'data/CustomerRepository.kt'; s=open(f).read()
a='    suspend fun applyInviteCode(code: String): String {\n'; assert s.count(a)==1
s=s.replace(a,'    private var emuUsed = false\n'+a+'        kotlinx.coroutines.delay(300); if (code.trim().uppercase() != "F2GFRND22") error("Ο κωδικός πρόσκλησης δεν υπάρχει\\nCode: P0001"); emuUsed = true; if (emuUsed) return "FILOS-TEST"\n')
a='    suspend fun fetchInvite(): InviteStatus =\n'; assert s.count(a)==1
s=s.replace(a,'    suspend fun fetchInvite(): InviteStatus = if (emuUsed) InviteStatus(enabled = true, code = "F2GAB12CD", can_apply = false, unused_code = "FILOS-TEST") else fetchInviteReal()\n\n    suspend fun fetchInviteReal(): InviteStatus =\n'); open(f,'w').write(s)
sub('ui/CustomerViewModel.kt',[('        if (_state.value.userId == null) {\n            _state.value = _state.value.copy(promoCodeMessage = tr("Συνδέσου','        if (!_state.value.signedIn) {\n            _state.value = _state.value.copy(promoCodeMessage = tr("Συνδέσου')])
