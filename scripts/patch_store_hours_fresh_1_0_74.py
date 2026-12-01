#!/usr/bin/env python3
"""Refresh store hours from server when opening a store; shorten catalogue cache."""
from pathlib import Path

def main():
    repo = Path("native-customer/app/src/main/java/com/freshdelivery/nativecustomer/data/CustomerRepository.kt")
    rt = repo.read_text()
    if "fun fetchStoreById" not in rt:
        marker = "    suspend fun fetchStores(): List<StoreRow> {"
        inject = '''    suspend fun fetchStoreById(storeId: String): StoreRow? {
        val cols = listOf(
            "id", "name", "address", "latitude", "longitude", "is_active",
            "image_url", "cover_image_url", "tagline", "promo_badge", "highlight_color",
            "covers_delivery_fee", "delivery_fee", "delivery_free_min", "min_order_amount",
            "prep_buffer_minutes", "busy_mode", "opening_hours", "holiday_dates",
            "fulfilment_mode", "status_override", "created_at",
        )
        return runCatching {
            client.from("stores_public")
                .select(Columns.list(cols)) {
                    filter { eq("id", storeId) }
                    limit(1L)
                }.decodeList<StoreRow>().firstOrNull()
        }.getOrNull()
    }

    '''
        if marker not in rt:
            print("repo miss")
        else:
            repo.write_text(rt.replace(marker, inject + marker, 1))
            print("fetchStoreById ok")
    else:
        print("fetchStoreById already")

    vm = Path("native-customer/app/src/main/java/com/freshdelivery/nativecustomer/ui/CustomerViewModel.kt")
    vt = vm.read_text()
    old = '''    fun openStore(store: StoreRow) {
        viewModelScope.launch {
            val recent = (listOf(store.id) + _state.value.recentStoreIds).distinct().take(5)
            _state.value = _state.value.copy(selectedStore = store, busy = true, error = null, recentStoreIds = recent)
            runCatching {
                val menu = repo.fetchMenu(store.id)
'''
    new = '''    fun openStore(store: StoreRow) {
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
                val menu = repo.fetchMenu(fresh.id)
'''
    if old in vt:
        vt = vt.replace(old, new, 1)
        print("openStore ok")
    elif "repo.fetchStoreById" in vt:
        print("openStore already")
    else:
        print("openStore miss")

    vt2 = vt.replace(
        "now - storesCacheAtMs < 5 * 60 * 1000L",
        "now - storesCacheAtMs < 45 * 1000L",
    )
    if vt2 != vt:
        print("TTL ok")
        vt = vt2
    vm.write_text(vt)
    print("HOURS_FRESH_OK")

if __name__ == "__main__":
    main()
