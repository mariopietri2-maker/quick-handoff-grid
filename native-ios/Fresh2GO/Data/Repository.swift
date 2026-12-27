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

    /// Every option of these dishes. The database sends at most 1000 rows per request and one menu
    /// can have more (Mama Mia: 1700), so read on until all are here.
    static func fetchModifiers(itemIDs: [String]) async throws -> [MenuModifier] {
        guard !itemIDs.isEmpty else { return [] }
        var all: [MenuModifier] = []
        while true {
            let page: [MenuModifier] = try await supabase.from("menu_item_modifiers")
                .select("id, menu_item_id, group_name, option_name, price_delta, is_required, is_multi, sort_order")
                .in("menu_item_id", values: itemIDs)
                .order("sort_order")
                .order("id")
                .range(from: all.count, to: all.count + 999)
                .execute()
                .value
            all.append(contentsOf: page)
            if page.count < 1000 { return all }
        }
    }

    static func fetchPlatformSettings() async -> PlatformSettings? {
        if let rows: [PlatformSettings] = try? await supabase.rpc("get_platform_settings_public").execute().value {
            return rows.first
        }
        return try? await supabase.rpc("get_platform_settings_public").execute().value
    }

    // MARK: Orders
    struct PlaceOrderItem: Encodable {
        struct Mod: Encodable { let group_name: String; let option_name: String }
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
        precondition(payment == "cash" || payment == "card")
        let items = lines.map { l in
            PlaceOrderItem(
                menu_item_id: l.item.id,
                quantity: l.quantity,
                modifiers: l.options.isEmpty ? nil : l.options.map { .init(group_name: $0.groupName, option_name: $0.optionName) }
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

    // MARK: Card payments (same edge functions as Android)
    private struct OrderBody: Encodable { let orderId: String; var environment: String? = nil; var action: String? = nil }
    private struct StatusReply: Decodable { let status: String?; let ok: Bool?; let error: String? }

    static func createPaymentSheet(orderID: String, live: Bool) async throws -> PaymentSheetPayload {
        try await supabase.functions.invoke(
            "create-payment-sheet",
            options: FunctionInvokeOptions(body: OrderBody(orderId: orderID, environment: live ? "live" : "sandbox"))
        )
    }

    /// Webhook is the source of truth; this just nudges the order to "placed" right away.
    static func confirmCardPayment(orderID: String) async {
        let _: StatusReply? = try? await supabase.functions.invoke(
            "confirm-card-payment", options: FunctionInvokeOptions(body: OrderBody(orderId: orderID))
        )
    }

    /// action "cash" (send to store as cash) or "cancel". If the card was actually charged,
    /// the server places the order as paid instead.
    static func resolveUnpaid(orderID: String, action: String) async throws -> String {
        let r: StatusReply = try await supabase.functions.invoke(
            "resolve-unpaid-order", options: FunctionInvokeOptions(body: OrderBody(orderId: orderID, action: action))
        )
        if let e = r.error { throw NSError(domain: "Fresh2GO", code: 1, userInfo: [NSLocalizedDescriptionKey: e]) }
        return r.status ?? "unknown"
    }

    // MARK: Account
    private struct Empty: Encodable {}
    private struct DeleteReply: Decodable { let ok: Bool?; let message: String?; let error: String? }

    /// Returns nil on success, or a message to show (e.g. order in progress).
    static func deleteAccount() async -> String? {
        do {
            let r: DeleteReply = try await supabase.functions.invoke("delete-account", options: FunctionInvokeOptions(body: Empty()))
            return r.ok == true ? nil : (r.message ?? "Δεν ήταν δυνατή η διαγραφή.")
        } catch let FunctionsError.httpError(_, data) {
            let r = try? JSONDecoder().decode(DeleteReply.self, from: data)
            return r?.message ?? "Δεν ήταν δυνατή η διαγραφή. Δοκίμασε ξανά."
        } catch {
            return friendly(error)
        }
    }

    private struct ResetRequest: Encodable { let email: String }
    private struct ResetConfirm: Encodable { let email: String; let otp: String; let password: String }
    private struct ResetReply: Decodable { let ok: Bool?; let message: String?; let error: String? }

    static func requestPasswordReset(email: String) async -> String {
        let r: ResetReply? = try? await supabase.functions.invoke(
            "request-password-reset", options: FunctionInvokeOptions(body: ResetRequest(email: email))
        )
        return r?.message ?? "Αν υπάρχει λογαριασμός, στάλθηκε κωδικός στο email σου."
    }

    static func confirmPasswordReset(email: String, code: String, password: String) async -> String? {
        do {
            let r: ResetReply = try await supabase.functions.invoke(
                "confirm-password-reset",
                options: FunctionInvokeOptions(body: ResetConfirm(email: email, otp: code, password: password))
            )
            return r.ok == true ? nil : (r.error ?? r.message ?? "Λάθος ή ληγμένος κωδικός.")
        } catch let FunctionsError.httpError(_, data) {
            let r = try? JSONDecoder().decode(ResetReply.self, from: data)
            return r?.error ?? r?.message ?? "Λάθος ή ληγμένος κωδικός."
        } catch {
            return friendly(error)
        }
    }

    // MARK: Push
    private struct PushTokenRow: Encodable {
        let user_id: String
        let token: String
        let platform: String
        let app: String
        let updated_at: String
    }

    static func savePushToken(_ token: String, userID: String) async {
        let row = PushTokenRow(user_id: userID, token: token, platform: "ios", app: "customer",
                               updated_at: ISO8601DateFormatter().string(from: Date()))
        _ = try? await supabase.from("push_tokens").upsert(row, onConflict: "token").execute()
    }

    static func deletePushToken(_ token: String) async {
        _ = try? await supabase.from("push_tokens").delete().eq("token", value: token).execute()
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
