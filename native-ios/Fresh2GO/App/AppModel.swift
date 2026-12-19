import Foundation
import CoreLocation
import Supabase

@MainActor
final class AppModel: ObservableObject {
    // Session
    @Published var userID: String?
    @Published var userEmail: String?
    @Published var authChecked = false

    // Catalogue
    @Published var stores: [Store] = []
    @Published var loadingStores = false
    @Published var platform: PlatformSettings?

    // Open store
    @Published var openStore: Store?
    @Published var menu: [MenuItem] = []
    @Published var modifiers: [String: [MenuModifier]] = [:]
    @Published var loadingMenu = false

    // Cart
    @Published var cartStore: Store?
    @Published var cart: [CartLine] = []

    // Delivery
    @Published var address: String = UserDefaults.standard.string(forKey: "f2g.address") ?? ""
    @Published var addressLat: Double? = UserDefaults.standard.object(forKey: "f2g.lat") as? Double
    @Published var addressLng: Double? = UserDefaults.standard.object(forKey: "f2g.lng") as? Double

    // Orders
    @Published var orders: [OrderRow] = []

    @Published var errorMessage: String?

    private var menuChannel: RealtimeChannelV2?
    private var menuTask: Task<Void, Never>?
    private var authTask: Task<Void, Never>?

    init() {
        authTask = Task { [weak self] in
            for await (_, session) in supabase.auth.authStateChanges {
                guard let self else { return }
                self.userID = session?.user.id.uuidString.lowercased()
                self.userEmail = session?.user.email
                self.authChecked = true
                if self.userID != nil { await self.refreshOrders() }
            }
        }
    }

    // MARK: Stores
    func refreshStores() async {
        loadingStores = true
        defer { loadingStores = false }
        async let p = Repository.fetchPlatformSettings()
        do {
            let list = try await Repository.fetchStores()
            stores = list.sorted { StoreHours.isOpenNow($0) && !StoreHours.isOpenNow($1) }
        } catch {
            errorMessage = Repository.friendly(error)
        }
        platform = await p
    }

    // MARK: Menu
    func open(_ store: Store) async {
        openStore = store
        menu = []
        modifiers = [:]
        loadingMenu = true
        await reloadMenu(storeID: store.id)
        if let fresh = try? await Repository.fetchStore(id: store.id), openStore?.id == fresh.id { openStore = fresh }
        loadingMenu = false
        await startLive(storeID: store.id)
    }

    func closeStore() {
        openStore = nil
        menuTask?.cancel()
        menuTask = nil
        if let ch = menuChannel { Task { await Repository.leave(ch) } }
        menuChannel = nil
    }

    private func reloadMenu(storeID: String) async {
        do {
            let items = try await Repository.fetchMenu(storeID: storeID)
            let mods = try await Repository.fetchModifiers(itemIDs: items.map(\.id))
            guard openStore?.id == storeID else { return }
            menu = items
            modifiers = Dictionary(grouping: mods, by: \.menuItemID)
        } catch {
            errorMessage = Repository.friendly(error)
        }
    }

    private func startLive(storeID: String) async {
        menuTask?.cancel()
        if let ch = menuChannel { await Repository.leave(ch) }
        let (channel, stream) = await Repository.menuChanges(storeID: storeID)
        menuChannel = channel
        menuTask = Task { [weak self] in
            for await _ in stream {
                try? await Task.sleep(nanoseconds: 600_000_000)
                await self?.reloadMenu(storeID: storeID)
            }
        }
    }

    /// Categories in the store's own order (Wolt order), offers first, the rest alphabetically.
    func groupedMenu() -> [(String, [MenuItem])] {
        let order = (openStore?.menuCategoryOrder ?? []).enumerated()
            .reduce(into: [String: Int]()) { $0[$1.element.trimmingCharacters(in: .whitespaces).lowercased()] = $1.offset }
        let groups = Dictionary(grouping: menu) { ($0.category ?? "Μενού").trimmingCharacters(in: .whitespaces) }
        func key(_ c: String) -> String {
            let l = c.lowercased()
            if l.contains("προσφορ") || l.contains("offer") { return "0" + c }
            if let r = order[l] { return "1" + String(format: "%03d", r) }
            return "2" + c
        }
        return groups.keys.sorted { key($0) < key($1) }.map { ($0, groups[$0] ?? []) }
    }

    func appeared() async {
        await refreshStores()
        if let s = openStore { await reloadMenu(storeID: s.id) }
        if userID != nil { await refreshOrders() }
    }

    // MARK: Cart
    var cartCount: Int { cart.reduce(0) { $0 + $1.quantity } }
    var subtotal: Double { cart.reduce(0) { $0 + $1.total } }

    /// Returns false when the cart holds another store's items (caller asks first).
    @discardableResult
    func add(_ item: MenuItem, options: [MenuModifier], from store: Store, replacingOtherStore: Bool = false) -> Bool {
        if let cs = cartStore, cs.id != store.id, !cart.isEmpty {
            guard replacingOtherStore else { return false }
            cart = []
        }
        cartStore = store
        let ids = Set(options.map(\.id))
        if let i = cart.firstIndex(where: { $0.item.id == item.id && Set($0.options.map(\.id)) == ids }) {
            cart[i].quantity += 1
        } else {
            cart.append(CartLine(item: item, quantity: 1, options: options))
        }
        return true
    }

    func changeQuantity(_ line: CartLine, by delta: Int) {
        guard let i = cart.firstIndex(where: { $0.id == line.id }) else { return }
        cart[i].quantity += delta
        if cart[i].quantity <= 0 { cart.remove(at: i) }
        if cart.isEmpty { cartStore = nil }
    }

    /// Same rules as place_order: store covers → 0; store fee (free above its threshold);
    /// otherwise the platform fee only while Fresh2GO delivery is on.
    var deliveryFee: Double {
        guard let s = cartStore else { return 0 }
        if s.coversDeliveryFee == true { return 0 }
        if let fee = s.deliveryFee {
            if let min = s.deliveryFreeMin, min > 0, subtotal >= min { return 0 }
            return max(0, fee)
        }
        guard platform?.deliveryEnabled == true else { return 0 }
        let base = platform?.customerBaseFee ?? 0
        let perKm = platform?.customerPerKmFee ?? 0
        guard let a = addressLat, let b = addressLng, let la = s.latitude, let lo = s.longitude else { return base }
        let km = CLLocation(latitude: a, longitude: b).distance(from: CLLocation(latitude: la, longitude: lo)) / 1000
        return max(base, ((base + perKm * km) * 100).rounded() / 100)
    }

    var minOrderShortfall: Double {
        guard let min = cartStore?.minOrderAmount, min > 0 else { return 0 }
        return max(0, min - subtotal)
    }

    func saveAddress(_ text: String, lat: Double?, lng: Double?) {
        address = text
        addressLat = lat
        addressLng = lng
        let d = UserDefaults.standard
        d.set(text, forKey: "f2g.address")
        if let lat, let lng { d.set(lat, forKey: "f2g.lat"); d.set(lng, forKey: "f2g.lng") }
        else { d.removeObject(forKey: "f2g.lat"); d.removeObject(forKey: "f2g.lng") }
    }

    // MARK: Checkout
    func placeCashOrder(notes: String) async -> String? {
        guard let store = cartStore, !cart.isEmpty else { return nil }
        do {
            let id = try await Repository.placeOrder(
                store: store, lines: cart, address: address, lat: addressLat, lng: addressLng,
                payment: "cash", deliveryFee: deliveryFee, notes: notes
            )
            cart = []
            cartStore = nil
            await refreshOrders()
            return id
        } catch {
            errorMessage = Repository.friendly(error)
            return nil
        }
    }

    func refreshOrders() async {
        guard let uid = userID else { orders = []; return }
        if let list = try? await Repository.fetchOrders(userID: uid) { orders = list }
    }

    func storeName(_ id: String) -> String {
        stores.first(where: { $0.id == id })?.displayName ?? "Κατάστημα"
    }

    func signOut() async {
        await Repository.signOut()
        cart = []
        cartStore = nil
        orders = []
    }
}
