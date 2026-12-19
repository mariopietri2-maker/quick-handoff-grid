import SwiftUI

@main
struct Fresh2GOApp: App {
    @StateObject private var model = AppModel()
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(model)
                .tint(Brand.orange)
                .onChange(of: scenePhase) { phase in
                    // Back in the foreground: stores (open/closed, photos) and menus may have changed.
                    if phase == .active { Task { await model.appeared() } }
                }
        }
    }
}

enum Brand {
    static let orange = Color(red: 0.918, green: 0.345, blue: 0.047)
    static let orangeDark = Color(red: 0.761, green: 0.255, blue: 0.047)
    static let peach = Color(red: 1.0, green: 0.929, blue: 0.835)
    static let cream = Color(red: 1.0, green: 0.969, blue: 0.925)
    static let ink = Color(red: 0.11, green: 0.10, blue: 0.09)
}

struct RootView: View {
    @EnvironmentObject var model: AppModel

    var body: some View {
        Group {
            if !model.authChecked {
                ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity).background(Brand.cream)
            } else if model.userID == nil {
                LoginView()
            } else {
                MainTabs()
            }
        }
        .alert("Fresh2GO", isPresented: Binding(get: { model.errorMessage != nil }, set: { if !$0 { model.errorMessage = nil } })) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(model.errorMessage ?? "")
        }
    }
}

struct MainTabs: View {
    @EnvironmentObject var model: AppModel

    var body: some View {
        TabView {
            NavigationStack { HomeView() }
                .tabItem { Label("Αρχική", systemImage: "house.fill") }
            NavigationStack { OrdersView() }
                .tabItem { Label("Παραγγελίες", systemImage: "bag.fill") }
                .badge(model.orders.filter(\.isActive).count)
            NavigationStack { ProfileView() }
                .tabItem { Label("Προφίλ", systemImage: "person.crop.circle") }
        }
        .task { await model.appeared() }
    }
}
