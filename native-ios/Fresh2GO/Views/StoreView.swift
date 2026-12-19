import SwiftUI

struct StoreView: View {
    @EnvironmentObject var model: AppModel
    let store: Store
    @State private var picking: MenuItem?
    @State private var pendingAdd: (MenuItem, [MenuModifier])?
    @State private var askReplaceCart = false
    @State private var showCart = false

    private var current: Store { model.openStore?.id == store.id ? model.openStore! : store }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0, pinnedViews: []) {
                RemoteImage(url: current.coverImageURL ?? current.imageURL)
                    .frame(height: 180)
                    .clipped()
                VStack(alignment: .leading, spacing: 6) {
                    Text(current.displayName).font(.title.bold())
                    if let a = current.address { Text(a).font(.subheadline).foregroundStyle(.secondary) }
                    if !StoreHours.isOpenNow(current) {
                        Label("Κλειστό τώρα — μπορείς να δεις το μενού", systemImage: "moon.fill")
                            .font(.subheadline.bold()).foregroundStyle(Brand.orangeDark)
                    }
                }
                .padding(16)

                if model.loadingMenu && model.menu.isEmpty {
                    ProgressView().frame(maxWidth: .infinity).padding(40)
                }

                ForEach(model.groupedMenu(), id: \.0) { category, items in
                    Text(category.hasPrefix("! ") ? String(category.dropFirst(2)) : category)
                        .font(.title3.bold())
                        .padding(.horizontal, 16)
                        .padding(.top, 18)
                        .padding(.bottom, 6)
                    ForEach(items) { item in
                        MenuRow(item: item) { tapped(item) }
                        Divider().padding(.leading, 16)
                    }
                }
            }
            .padding(.bottom, model.cartCount > 0 ? 90 : 20)
        }
        .background(Color.white.ignoresSafeArea())
        .navigationBarTitleDisplayMode(.inline)
        .task(id: store.id) { await model.open(store) }
        .onDisappear { if model.openStore?.id == store.id { model.closeStore() } }
        .overlay(alignment: .bottom) {
            if model.cartCount > 0 { CartBar { showCart = true } }
        }
        .sheet(item: $picking) { item in
            ModifierSheet(item: item, options: model.modifiers[item.id] ?? []) { chosen in
                add(item, chosen)
            }
            .presentationDetents([.large])
        }
        .sheet(isPresented: $showCart) { CartView() }
        .confirmationDialog("Το καλάθι έχει προϊόντα από άλλο κατάστημα", isPresented: $askReplaceCart, titleVisibility: .visible) {
            Button("Άδειασμα και προσθήκη", role: .destructive) {
                if let p = pendingAdd { model.add(p.0, options: p.1, from: current, replacingOtherStore: true) }
                pendingAdd = nil
            }
            Button("Άκυρο", role: .cancel) { pendingAdd = nil }
        }
    }

    private func tapped(_ item: MenuItem) {
        if (model.modifiers[item.id] ?? []).isEmpty { add(item, []) } else { picking = item }
    }

    private func add(_ item: MenuItem, _ options: [MenuModifier]) {
        if !model.add(item, options: options, from: current) {
            pendingAdd = (item, options)
            askReplaceCart = true
        } else {
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
        }
    }
}

struct MenuRow: View {
    let item: MenuItem
    let onAdd: () -> Void

    var body: some View {
        Button(action: onAdd) {
            HStack(alignment: .top, spacing: 12) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(item.name).font(.headline).foregroundStyle(Brand.ink).multilineTextAlignment(.leading)
                    if let d = item.description, !d.isEmpty {
                        Text(d).font(.subheadline).foregroundStyle(.secondary).lineLimit(2).multilineTextAlignment(.leading)
                    }
                    Text(item.price.euro).font(.subheadline.bold()).foregroundStyle(Brand.ink)
                }
                Spacer(minLength: 0)
                ZStack(alignment: .bottomTrailing) {
                    if item.imageURL != nil {
                        RemoteImage(url: item.imageURL)
                            .frame(width: 96, height: 96)
                            .clipShape(RoundedRectangle(cornerRadius: 14))
                    }
                    Image(systemName: "plus")
                        .font(.headline)
                        .foregroundStyle(.white)
                        .frame(width: 32, height: 32)
                        .background(Brand.orange, in: Circle())
                        .offset(x: item.imageURL != nil ? 6 : 0, y: item.imageURL != nil ? 6 : 0)
                }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}
