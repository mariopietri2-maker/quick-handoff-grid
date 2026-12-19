import Foundation
import Supabase

/// Every backend call the app makes. Same tables/RPCs as the Android app.
enum Repository {
    private static let storeColumns = """
    id, name, address, latitude, longitude, image_url, cover_image_url, tagline, promo_badge, \
    covers_delivery_fee, delivery_fee, delivery_free_min, min_order_amount, prep_buffer_minutes, \
    status_override, pause_until, opening_hours, holiday_dates, menu_category_order
    """

    // MARK: Auth
    static func signIn(email: String, password: String) async throws {
        try await supabase.auth.signIn(email: email, password: password)
    }

    static func signUp(email: String, password: String, fullName: String, phone: String) async throws {
        try await supabase.auth.signUp(
            email: email,
            password: password,
            data: ["full_name": .string(fullName), "phone": .string(phone)]
        )
    }

    static func signOut() async {
        try? await supabase.auth.signOut()
    }

    // MARK: Catalogue
    static func fetchStores() async throws -> [Store] {
        try await supabase.from("stores_public")
            .select(storeColumns)
            .eq("is_active", value: true)
            .order("name")
            .execute()
            .value
    }

    static func fetchStore(id: String) async throws -> Store? {
        let rows: [Store] = try await supabase.from("stores_public")
            .select(storeColumns)
            .eq("id", value: id)
            .limit(1)
            .execute()
            .value
        return rows.first
    }

    /// Only items a customer can actually order (available and not snoozed).
    static func fetchMenu(storeID: String) async throws -> [MenuItem] {
        try await supabase.from("menu_items")
            .select("id, store_id, name, price, description, category, image_url")
            .eq("store_id", value: storeID)
            .eq("is_available", value: true)
            .eq("is_snoozed", value: false)
            .order("name")
            .limit(500)
            .execute()
            .value
    }

    static func fetchModifiers(itemIDs: [String]) async throws -> [MenuModifier] {
        guard !itemIDs.isEmpty else { return [] }
        return try await supabase.from("menu_item_modifiers")
            .select("id, menu_item_id, group_name, option_name, price_delta, is_required, is_multi, sort_order")
            .in("menu_item_id", values: itemIDs)
            .order("sort_order")
            .execute()
            .value
    }

    static func fetchPlatformSettings() async -> PlatformSettings? {
        if let rows: [PlatformSettings] = try? await supabase.rpc("get_platform_settings_public").execute().value {
            return rows.first
        }
        return try? await supabase.rpc("get_platform_settings_public").execute().value
    }

    // MARK: Orders
    struct PlaceOrderItem: Encodable {
        struct Mod: Encodable { let option_name: String }
        let menu_item_id: String
        let quantity: Int
        let modifiers: [Mod]?
    }

    struct PlaceOrderParams: Encodable {
        let p_store_id: String
        let p_items: [PlaceOrderItem]
        let p_delivery_address: String
        let p_delivery_latitude: Double?
        let p_delivery_longitude: Double?
        let p_payment_method: String
        let p_tip_amount: Double
        let p_delivery_fee: Double
        let p_notes: String?
        let p_scheduled_for: String?
        let p_distance_km: Double?
        let p_promo_code: String?
    }

    /// Server recalculates every price and fee; returns the new order id.
    static func placeOrder(store: Store, lines: [CartLine], address: String, lat: Double?, lng: Double?,
                           payment: String, deliveryFee: Double, notes: String?) async throws -> String {
        let items = lines.map { l in
            PlaceOrderItem(
                menu_item_id: l.item.id,
                quantity: l.quantity,
                modifiers: l.options.isEmpty ? nil : l.options.map { .init(option_name: $0.optionName) }
            )
        }
        var noteParts: [String] = []
        if let n = notes?.trimmingCharacters(in: .whitespacesAndNewlines), !n.isEmpty { noteParts.append(n) }
        for l in lines where !l.options.isEmpty { noteParts.append("\(l.item.name): \(l.optionsLabel)") }
        let params = PlaceOrderParams(
            p_store_id: store.id,
            p_items: items,
            p_delivery_address: address,
            p_delivery_latitude: lat,
            p_delivery_longitude: lng,
            p_payment_method: payment,
            p_tip_amount: 0,
            p_delivery_fee: deliveryFee,
            p_notes: noteParts.isEmpty ? nil : noteParts.joined(separator: "\n"),
            p_scheduled_for: nil,
            p_distance_km: nil,
            p_promo_code: nil
        )
        let id: String = try await supabase.rpc("place_order", params: params).execute().value
        return id
    }

    static func fetchOrders(userID: String) async throws -> [OrderRow] {
        try await supabase.from("orders")
            .select("id, store_id, status, total_amount, delivery_fee, tip_amount, created_at, store_order_number, estimated_prep_time, payment_method, delivery_address")
            .eq("customer_id", value: userID)
            .order("created_at", ascending: false)
            .limit(50)
            .execute()
            .value
    }

    // MARK: Live menu
    /// Emits whenever the open store's items or any option change.
    static func menuChanges(storeID: String) async -> (RealtimeChannelV2, AsyncStream<Void>) {
        let channel = supabase.channel("ios-menu-\(storeID)")
        let items = channel.postgresChange(AnyAction.self, schema: "public", table: "menu_items", filter: "store_id=eq.\(storeID)")
        let mods = channel.postgresChange(AnyAction.self, schema: "public", table: "menu_item_modifiers")
        await channel.subscribe()
        let stream = AsyncStream<Void> { cont in
            let t1 = Task { for await _ in items { cont.yield(()) } }
            let t2 = Task { for await _ in mods { cont.yield(()) } }
            cont.onTermination = { _ in t1.cancel(); t2.cancel() }
        }
        return (channel, stream)
    }

    static func leave(_ channel: RealtimeChannelV2) async {
        await supabase.removeChannel(channel)
    }

    /// Turns server errors into short Greek messages.
    static func friendly(_ error: Error) -> String {
        let raw = String(describing: error)
        if raw.contains("Store is closed") { return "Το κατάστημα είναι κλειστό — δοκίμασε όταν ανοίξει." }
        if raw.contains("Menu item unavailable") { return "Κάποιο προϊόν δεν είναι διαθέσιμο τώρα. Έλεγξε το καλάθι." }
        if raw.contains("ενεργή παραγγελία") { return "Έχεις ήδη μία ενεργή παραγγελία." }
        if raw.contains("Invalid login credentials") { return "Λάθος email ή κωδικός." }
        if raw.contains("User already registered") { return "Υπάρχει ήδη λογαριασμός με αυτό το email." }
        if raw.contains("Email not confirmed") { return "Επιβεβαίωσε πρώτα το email σου." }
        if let r = raw.range(of: "Ελάχιστη") { return String(raw[r.lowerBound...]).components(separatedBy: "\"").first ?? "Ελάχιστη παραγγελία." }
        if raw.localizedCaseInsensitiveContains("network") || raw.contains("offline") {
            return "Δεν υπάρχει σύνδεση. Έλεγξε το internet και δοκίμασε ξανά."
        }
        return "Κάτι πήγε στραβά. Δοκίμασε ξανά."
    }
}
