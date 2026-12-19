import SwiftUI
import StripePaymentSheet

@main
struct Fresh2GOApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate
    @StateObject private var model = AppModel()
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(model)
                .tint(Brand.orange)
                .onAppear { PushManager.shared.model = model }
                .onOpenURL { url in
                    // Bank (3-D Secure) redirects come back to fresh2go://stripe-redirect
                    _ = StripeAPI.handleURLCallback(with: url)
                }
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
            } else {
                // Everyone can browse stores and menus; login is asked when needed.
                MainTabs()
            }
        }
        .sheet(isPresented: $model.showLogin) { LoginView(asSheet: true) }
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
        TabView(selection: $model.selectedTab) {
            NavigationStack { HomeView() }
                .tabItem { Label("Αρχική", systemImage: "house.fill") }
                .tag(AppTab.home)
            NavigationStack {
                if model.userID == nil { SignInPrompt(title: "Παραγγελίες", text: "Συνδέσου για να βλέπεις τις παραγγελίες σου.") }
                else { OrdersView() }
            }
            .tabItem { Label("Παραγγελίες", systemImage: "bag.fill") }
            .badge(model.orders.filter(\.isActive).count)
            .tag(AppTab.orders)
            NavigationStack {
                if model.userID == nil { SignInPrompt(title: "Προφίλ", text: "Συνδέσου ή φτιάξε λογαριασμό για να παραγγείλεις.", showLegal: true) }
                else { ProfileView() }
            }
            .tabItem { Label("Προφίλ", systemImage: "person.crop.circle") }
            .tag(AppTab.profile)
        }
        .task { await model.appeared() }
    }
}

struct SignInPrompt: View {
    @EnvironmentObject var model: AppModel
    let title: String
    let text: String
    var showLegal = false

    var body: some View {
        VStack(spacing: 16) {
            Image(systemName: "person.crop.circle.badge.plus").font(.system(size: 56)).foregroundStyle(Brand.orange)
            Text(text).multilineTextAlignment(.center).foregroundStyle(.secondary)
            Button { model.showLogin = true } label: {
                Text("Σύνδεση / Εγγραφή").bold().frame(maxWidth: 260, minHeight: 48)
            }
            .background(Brand.orange, in: RoundedRectangle(cornerRadius: 14))
            .foregroundStyle(.white)
            if showLegal {
                HStack(spacing: 18) {
                    Link("Απόρρητο", destination: AppConfig.privacyURL)
                    Link("Όροι", destination: AppConfig.termsURL)
                }
                .font(.footnote)
                .padding(.top, 8)
            }
        }
        .padding(24)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Brand.cream)
        .navigationTitle(title)
    }
}
