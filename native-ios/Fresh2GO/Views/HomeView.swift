import SwiftUI

struct HomeView: View {
    @EnvironmentObject var model: AppModel
    @State private var showAddress = false
    @State private var showCart = false
    @State private var autoStore: Store?   // CI screenshots only (-f2gScreen store)

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Button { showAddress = true } label: {
                    HStack(spacing: 10) {
                        Image(systemName: "mappin.circle.fill").font(.title2).foregroundStyle(Brand.orange)
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Παράδοση σε").font(.caption).foregroundStyle(.secondary)
                            Text(model.address.isEmpty ? "Πρόσθεσε διεύθυνση" : model.address)
                                .font(.headline).foregroundStyle(Brand.ink).lineLimit(1)
                        }
                        Spacer()
                        Image(systemName: "chevron.down").foregroundStyle(.secondary)
                    }
                    .padding(14)
                    .background(Color.white, in: RoundedRectangle(cornerRadius: 16))
                }

                Text("Καταστήματα").font(.title2.bold())

                if model.loadingStores && model.stores.isEmpty {
                    ProgressView().frame(maxWidth: .infinity).padding(.top, 40)
                } else if model.stores.isEmpty {
                    Text("Δεν υπάρχουν καταστήματα αυτή τη στιγμή.").foregroundStyle(.secondary)
                } else {
                    ForEach(model.stores) { store in
                        NavigationLink(value: store) { StoreCard(store: store) }
                            .buttonStyle(.plain)
                    }
                }
            }
            .padding(16)
            .padding(.bottom, model.cartCount > 0 ? 80 : 0)
        }
        .background(Brand.cream.ignoresSafeArea())
        .navigationTitle("Fresh2GO")
        .navigationDestination(for: Store.self) { StoreView(store: $0) }
        .navigationDestination(isPresented: Binding(get: { autoStore != nil }, set: { if !$0 { autoStore = nil } })) {
            if let s = autoStore { StoreView(store: s) }
        }
        .onChange(of: model.stores.count) { _ in
            if model.screenshotScreen == "store", autoStore == nil, let first = model.stores.first { autoStore = first }
        }
        .refreshable { await model.refreshStores() }
        .overlay(alignment: .bottom) {
            if model.cartCount > 0 { CartBar { showCart = true } }
        }
        .sheet(isPresented: $showAddress) { AddressSheet() }
        .sheet(isPresented: $showCart) { CartView() }
    }
}

struct StoreCard: View {
    let store: Store
    var open: Bool { StoreHours.isOpenNow(store) }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            RemoteImage(url: store.coverImageURL ?? store.imageURL)
                .frame(height: 140)
                .clipped()
                .overlay(alignment: .topLeading) {
                    if !open {
                        Text(StoreHours.todayLabel(store).map { "Κλειστό · \($0)" } ?? "Κλειστό")
                            .font(.caption.bold())
                            .padding(.horizontal, 10).padding(.vertical, 5)
                            .background(.black.opacity(0.7), in: Capsule())
                            .foregroundStyle(.white)
                            .padding(10)
                    }
                }
            VStack(alignment: .leading, spacing: 4) {
                Text(store.displayName).font(.headline)
                if let t = store.tagline, !t.isEmpty {
                    Text(t).font(.subheadline).foregroundStyle(.secondary).lineLimit(1)
                }
                HStack(spacing: 10) {
                    Label("\(max(store.prepBufferMinutes ?? 0, 15))-\(max(store.prepBufferMinutes ?? 0, 15) + 15)΄", systemImage: "clock")
                    if store.coversDeliveryFee == true || (store.deliveryFee ?? 0) == 0 {
                        Label("Δωρεάν παράδοση", systemImage: "bicycle")
                    } else if let fee = store.deliveryFee {
                        Label(fee.euro, systemImage: "bicycle")
                    }
                }
                .font(.caption)
                .foregroundStyle(.secondary)
            }
            .padding(12)
        }
        .background(Color.white)
        .clipShape(RoundedRectangle(cornerRadius: 18))
        .opacity(open ? 1 : 0.6)
    }
}

struct RemoteImage: View {
    let url: String?
    var body: some View {
        Group {
            if let s = url, let u = URL(string: s) {
                AsyncImage(url: u) { phase in
                    if let img = phase.image { img.resizable().scaledToFill() }
                    else { Brand.peach }
                }
            } else {
                Brand.peach.overlay(Image(systemName: "fork.knife").font(.largeTitle).foregroundStyle(Brand.orange.opacity(0.5)))
            }
        }
    }
}

struct CartBar: View {
    @EnvironmentObject var model: AppModel
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            HStack {
                Text("\(model.cartCount)").bold()
                    .frame(width: 28, height: 28)
                    .background(.white.opacity(0.25), in: Circle())
                Text("Καλάθι").bold()
                Spacer()
                Text((model.subtotal + model.deliveryFee).euro).bold()
            }
            .padding(.horizontal, 18)
            .frame(height: 56)
            .background(Brand.orange, in: RoundedRectangle(cornerRadius: 18))
            .foregroundStyle(.white)
            .padding(.horizontal, 16)
            .padding(.bottom, 8)
        }
    }
}

struct AddressSheet: View {
    @EnvironmentObject var model: AppModel
    @Environment(\.dismiss) private var dismiss
    @StateObject private var location = LocationHelper()
    @State private var text = ""
    @State private var lat: Double?
    @State private var lng: Double?
    @State private var locating = false

    var body: some View {
        NavigationStack {
            Form {
                Section("Διεύθυνση παράδοσης") {
                    TextField("Οδός, αριθμός, όροφος", text: $text, axis: .vertical)
                    Button {
                        Task {
                            locating = true
                            if let r = await location.currentAddress() { text = r.0; lat = r.1; lng = r.2 }
                            locating = false
                        }
                    } label: {
                        HStack {
                            if locating { ProgressView() } else { Image(systemName: "location.fill") }
                            Text("Χρήση της τοποθεσίας μου")
                        }
                    }
                }
                Section {
                    Text("Γράψε και κουδούνι/όροφο για να σε βρει εύκολα το κατάστημα.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
            }
            .navigationTitle("Διεύθυνση")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Άκυρο") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Αποθήκευση") {
                        // Typed by hand without GPS → keep no coordinates (fee falls back to base).
                        model.saveAddress(text.trimmingCharacters(in: .whitespacesAndNewlines),
                                          lat: text == model.address ? model.addressLat ?? lat : lat,
                                          lng: text == model.address ? model.addressLng ?? lng : lng)
                        dismiss()
                    }
                    .disabled(text.trimmingCharacters(in: .whitespaces).count < 4)
                }
            }
            .onAppear { text = model.address; lat = model.addressLat; lng = model.addressLng }
        }
    }
}
