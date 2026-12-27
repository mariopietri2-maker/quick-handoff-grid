import Foundation

struct DayHours: Decodable, Hashable {
    let open: String?
    let close: String?
    let enabled: Bool?
}

struct Store: Decodable, Identifiable, Hashable {
    let id: String
    let name: String?
    let address: String?
    let latitude: Double?
    let longitude: Double?
    let imageURL: String?
    let coverImageURL: String?
    let tagline: String?
    let promoBadge: String?
    let coversDeliveryFee: Bool?
    let deliveryFee: Double?
    let deliveryFreeMin: Double?
    let minOrderAmount: Double?
    let prepBufferMinutes: Int?
    let statusOverride: String?
    let pauseUntil: String?
    let openingHours: [String: DayHours]?
    let holidayDates: [String]?
    let menuCategoryOrder: [String]?

    enum CodingKeys: String, CodingKey {
        case id, name, address, latitude, longitude, tagline
        case imageURL = "image_url"
        case coverImageURL = "cover_image_url"
        case promoBadge = "promo_badge"
        case coversDeliveryFee = "covers_delivery_fee"
        case deliveryFee = "delivery_fee"
        case deliveryFreeMin = "delivery_free_min"
        case minOrderAmount = "min_order_amount"
        case prepBufferMinutes = "prep_buffer_minutes"
        case statusOverride = "status_override"
        case pauseUntil = "pause_until"
        case openingHours = "opening_hours"
        case holidayDates = "holiday_dates"
        case menuCategoryOrder = "menu_category_order"
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        name = try? c.decodeIfPresent(String.self, forKey: .name)
        address = try? c.decodeIfPresent(String.self, forKey: .address)
        latitude = try? c.decodeIfPresent(Double.self, forKey: .latitude)
        longitude = try? c.decodeIfPresent(Double.self, forKey: .longitude)
        imageURL = try? c.decodeIfPresent(String.self, forKey: .imageURL)
        coverImageURL = try? c.decodeIfPresent(String.self, forKey: .coverImageURL)
        tagline = try? c.decodeIfPresent(String.self, forKey: .tagline)
        promoBadge = try? c.decodeIfPresent(String.self, forKey: .promoBadge)
        coversDeliveryFee = try? c.decodeIfPresent(Bool.self, forKey: .coversDeliveryFee)
        deliveryFee = try? c.decodeIfPresent(Double.self, forKey: .deliveryFee)
        deliveryFreeMin = try? c.decodeIfPresent(Double.self, forKey: .deliveryFreeMin)
        minOrderAmount = try? c.decodeIfPresent(Double.self, forKey: .minOrderAmount)
        prepBufferMinutes = try? c.decodeIfPresent(Int.self, forKey: .prepBufferMinutes)
        statusOverride = try? c.decodeIfPresent(String.self, forKey: .statusOverride)
        pauseUntil = try? c.decodeIfPresent(String.self, forKey: .pauseUntil)
        // Tolerant: a malformed hours blob must not hide the store.
        openingHours = try? c.decodeIfPresent([String: DayHours].self, forKey: .openingHours)
        holidayDates = try? c.decodeIfPresent([String].self, forKey: .holidayDates)
        menuCategoryOrder = try? c.decodeIfPresent([String].self, forKey: .menuCategoryOrder)
    }

    var displayName: String { (name ?? "Κατάστημα").trimmingCharacters(in: .whitespaces) }
}

struct MenuItem: Decodable, Identifiable, Hashable {
    let id: String
    let storeID: String
    let name: String
    let price: Double
    let description: String?
    let category: String?
    let imageURL: String?

    enum CodingKeys: String, CodingKey {
        case id, name, price, description, category
        case storeID = "store_id"
        case imageURL = "image_url"
    }
}

struct MenuModifier: Decodable, Identifiable, Hashable {
    let id: String
    let menuItemID: String
    let groupName: String
    let optionName: String
    let priceDelta: Double
    let isRequired: Bool
    let isMulti: Bool
    let sortOrder: Int

    enum CodingKeys: String, CodingKey {
        case id
        case menuItemID = "menu_item_id"
        case groupName = "group_name"
        case optionName = "option_name"
        case priceDelta = "price_delta"
        case isRequired = "is_required"
        case isMulti = "is_multi"
        case sortOrder = "sort_order"
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        menuItemID = try c.decode(String.self, forKey: .menuItemID)
        groupName = (try? c.decode(String.self, forKey: .groupName)) ?? "Επιλογές"
        optionName = try c.decode(String.self, forKey: .optionName)
        priceDelta = (try? c.decode(Double.self, forKey: .priceDelta)) ?? 0
        isRequired = (try? c.decode(Bool.self, forKey: .isRequired)) ?? false
        isMulti = (try? c.decode(Bool.self, forKey: .isMulti)) ?? false
        sortOrder = (try? c.decode(Int.self, forKey: .sortOrder)) ?? 0
    }
}

struct CartLine: Identifiable, Hashable {
    let id = UUID()
    let item: MenuItem
    var quantity: Int
    let options: [MenuModifier]

    var unitPrice: Double { item.price + options.reduce(0) { $0 + $1.priceDelta } }
    var total: Double { unitPrice * Double(quantity) }
    /// "group: option · group: option", as in the other apps: receipts print it under the dish.
    var optionsLabel: String { options.map { "\($0.groupName): \($0.optionName)" }.joined(separator: " · ") }
}

struct PlatformSettings: Decodable {
    let deliveryEnabled: Bool?
    let customerBaseFee: Double?
    let customerPerKmFee: Double?
    let cardPaymentsEnabled: Bool?
    let stripePublishableKey: String?
    let maintenanceMode: Bool?
    let maintenanceMessage: String?

    enum CodingKeys: String, CodingKey {
        case deliveryEnabled = "delivery_enabled"
        case customerBaseFee = "customer_base_fee"
        case customerPerKmFee = "customer_per_km_fee"
        case cardPaymentsEnabled = "card_payments_enabled"
        case stripePublishableKey = "stripe_publishable_key"
        case maintenanceMode = "maintenance_mode"
        case maintenanceMessage = "maintenance_message"
    }

    var cardAvailable: Bool {
        cardPaymentsEnabled != false && (stripePublishableKey?.hasPrefix("pk_") ?? false)
    }
}

struct PaymentSheetPayload: Decodable {
    let paymentIntent: String
    let ephemeralKey: String?
    let customer: String?
    let publishableKey: String?
}

/// Card order waiting for payment (sheet closed or failed): retry, pay cash, or cancel.
struct UnpaidOrder: Identifiable, Equatable {
    let id: String
    let total: Double
}

struct OrderRow: Decodable, Identifiable, Hashable {
    let id: String
    let storeID: String
    let status: String
    let totalAmount: Double?
    let deliveryFee: Double?
    let tipAmount: Double?
    let createdAt: String?
    let storeOrderNumber: Int?
    let estimatedPrepTime: Int?
    let paymentMethod: String?
    let deliveryAddress: String?

    enum CodingKeys: String, CodingKey {
        case id, status
        case storeID = "store_id"
        case totalAmount = "total_amount"
        case deliveryFee = "delivery_fee"
        case tipAmount = "tip_amount"
        case createdAt = "created_at"
        case storeOrderNumber = "store_order_number"
        case estimatedPrepTime = "estimated_prep_time"
        case paymentMethod = "payment_method"
        case deliveryAddress = "delivery_address"
    }

    var grandTotal: Double { (totalAmount ?? 0) + (deliveryFee ?? 0) + (tipAmount ?? 0) }
    var isActive: Bool { ["placed", "pending", "accepted", "preparing", "ready", "picked_up"].contains(status) }
}

enum OrderStatusText {
    static func label(_ s: String) -> String {
        switch s {
        case "placed": return "Καταχωρήθηκε"
        case "pending": return "Σε αναμονή πληρωμής"
        case "accepted", "confirmed": return "Αποδεκτή"
        case "preparing": return "Ετοιμάζεται"
        case "ready": return "Έτοιμη"
        case "picked_up", "on_the_way", "in_transit": return "Καθ' οδόν"
        case "delivered": return "Παραδόθηκε"
        case "cancelled": return "Ακυρώθηκε"
        case "rejected": return "Απορρίφθηκε"
        default: return s
        }
    }
}

extension Double {
    var euro: String { String(format: "€%.2f", self) }
}
