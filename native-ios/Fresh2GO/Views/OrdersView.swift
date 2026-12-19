import SwiftUI

struct OrdersView: View {
    @EnvironmentObject var model: AppModel
    private let timer = Timer.publish(every: 15, on: .main, in: .common).autoconnect()

    var body: some View {
        List {
            let active = model.orders.filter(\.isActive)
            let past = model.orders.filter { !$0.isActive }
            if model.orders.isEmpty {
                Text("Δεν έχεις παραγγελίες ακόμα.").foregroundStyle(.secondary)
            }
            if !active.isEmpty {
                Section("Σε εξέλιξη") { ForEach(active) { OrderCard(order: $0, live: true) } }
            }
            if !past.isEmpty {
                Section("Προηγούμενες") { ForEach(past) { OrderCard(order: $0, live: false) } }
            }
        }
        .navigationTitle("Παραγγελίες")
        .refreshable { await model.refreshOrders() }
        .onReceive(timer) { _ in
            if model.orders.contains(where: \.isActive) { Task { await model.refreshOrders() } }
        }
    }
}

struct OrderCard: View {
    @EnvironmentObject var model: AppModel
    let order: OrderRow
    let live: Bool

    private let steps = ["placed", "accepted", "preparing", "ready", "picked_up", "delivered"]

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(model.storeName(order.storeID)).font(.headline)
                Spacer()
                Text(order.grandTotal.euro).font(.headline).monospacedDigit()
            }
            HStack(spacing: 6) {
                Circle().fill(color).frame(width: 8, height: 8)
                Text(OrderStatusText.label(order.status)).font(.subheadline.bold()).foregroundStyle(color)
                if let n = order.storeOrderNumber { Text("· #\(n)").font(.subheadline).foregroundStyle(.secondary) }
                if live, let m = order.estimatedPrepTime, ["accepted", "preparing"].contains(order.status) {
                    Text("· ~\(m)΄").font(.subheadline).foregroundStyle(.secondary)
                }
            }
            if live, let idx = steps.firstIndex(of: order.status) {
                ProgressView(value: Double(idx + 1), total: Double(steps.count)).tint(Brand.orange)
            }
            if let d = order.createdAt?.prefix(16) {
                Text(String(d).replacingOccurrences(of: "T", with: " ")).font(.caption).foregroundStyle(.secondary)
            }
        }
        .padding(.vertical, 4)
    }

    private var color: Color {
        switch order.status {
        case "delivered": return .green
        case "cancelled", "rejected": return .red
        default: return Brand.orange
        }
    }
}

struct ProfileView: View {
    @EnvironmentObject var model: AppModel
    @State private var confirmSignOut = false

    var body: some View {
        List {
            Section("Λογαριασμός") {
                Label(model.userEmail ?? "—", systemImage: "envelope")
            }
            Section("Παράδοση") {
                Label(model.address.isEmpty ? "Χωρίς διεύθυνση" : model.address, systemImage: "mappin")
            }
            Section("Βοήθεια") {
                Link(destination: URL(string: "https://fresh2go.gr")!) {
                    Label("fresh2go.gr", systemImage: "safari")
                }
            }
            Section {
                Button("Αποσύνδεση", role: .destructive) { confirmSignOut = true }
            }
        }
        .navigationTitle("Προφίλ")
        .confirmationDialog("Αποσύνδεση;", isPresented: $confirmSignOut, titleVisibility: .visible) {
            Button("Αποσύνδεση", role: .destructive) { Task { await model.signOut() } }
        }
    }
}
