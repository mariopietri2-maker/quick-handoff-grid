import SwiftUI

struct LoginView: View {
    var asSheet = false
    @Environment(\.dismiss) private var dismiss
    @State private var showReset = false
    @State private var signUp = false
    @State private var email = ""
    @State private var password = ""
    @State private var fullName = ""
    @State private var phone = ""
    @State private var busy = false
    @State private var error: String?
    @State private var info: String?

    var body: some View {
        NavigationStack {
            content
                .toolbar {
                    if asSheet {
                        ToolbarItem(placement: .cancellationAction) { Button("Κλείσιμο") { dismiss() } }
                    }
                }
                .navigationDestination(isPresented: $showReset) { ForgotPasswordView(email: email) }
        }
    }

    private var content: some View {
        ScrollView {
            VStack(spacing: 18) {
                VStack(spacing: 6) {
                    Text("Fresh2GO")
                        .font(.system(size: 38, weight: .heavy, design: .rounded))
                        .foregroundStyle(Brand.orange)
                    Text("Φαγητό από τα αγαπημένα σου μαγαζιά στα Ιωάννινα")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                }
                .padding(.top, asSheet ? 12 : 48)

                Picker("", selection: $signUp) {
                    Text("Σύνδεση").tag(false)
                    Text("Νέος λογαριασμός").tag(true)
                }
                .pickerStyle(.segmented)

                VStack(spacing: 12) {
                    if signUp {
                        field("Ονοματεπώνυμο", text: $fullName)
                        field("Κινητό", text: $phone, keyboard: .phonePad)
                    }
                    field("Email", text: $email, keyboard: .emailAddress)
                    SecureField("Κωδικός", text: $password)
                        .textContentType(signUp ? .newPassword : .password)
                        .padding(14)
                        .background(Color.white, in: RoundedRectangle(cornerRadius: 14))
                }

                if !signUp {
                    Button("Ξέχασες τον κωδικό;") { showReset = true }
                        .font(.footnote.bold())
                        .frame(maxWidth: .infinity, alignment: .trailing)
                }

                if let error { Text(error).foregroundStyle(.red).font(.footnote) }
                if let info { Text(info).foregroundStyle(Brand.orangeDark).font(.footnote) }

                Button {
                    Task { await submit() }
                } label: {
                    HStack {
                        if busy { ProgressView().tint(.white) }
                        Text(signUp ? "Δημιουργία λογαριασμού" : "Σύνδεση").bold()
                    }
                    .frame(maxWidth: .infinity, minHeight: 52)
                }
                .background(Brand.orange, in: RoundedRectangle(cornerRadius: 16))
                .foregroundStyle(.white)
                .disabled(busy || email.isEmpty || password.count < 6 || (signUp && (fullName.isEmpty || phone.isEmpty)))
                .opacity(busy ? 0.7 : 1)

                VStack(spacing: 6) {
                    Text("Συνεχίζοντας αποδέχεσαι τους όρους χρήσης και την πολιτική απορρήτου.")
                        .multilineTextAlignment(.center)
                    HStack(spacing: 18) {
                        Link("Όροι χρήσης", destination: AppConfig.termsURL)
                        Link("Απόρρητο", destination: AppConfig.privacyURL)
                    }
                }
                .font(.caption)
                .foregroundStyle(.secondary)
                .padding(.top, 6)
            }
            .padding(24)
        }
        .background(Brand.cream.ignoresSafeArea())
    }

    private func field(_ title: String, text: Binding<String>, keyboard: UIKeyboardType = .default) -> some View {
        TextField(title, text: text)
            .keyboardType(keyboard)
            .textInputAutocapitalization(keyboard == .default ? .words : .never)
            .autocorrectionDisabled()
            .padding(14)
            .background(Color.white, in: RoundedRectangle(cornerRadius: 14))
    }

    private func submit() async {
        busy = true
        error = nil
        info = nil
        defer { busy = false }
        let mail = email.trimmingCharacters(in: .whitespaces).lowercased()
        do {
            if signUp {
                try await Repository.signUp(email: mail, password: password, fullName: fullName, phone: phone)
                info = "Ο λογαριασμός δημιουργήθηκε. Αν σου ζητηθεί, επιβεβαίωσε το email σου και συνδέσου."
            } else {
                try await Repository.signIn(email: mail, password: password)
            }
        } catch {
            self.error = Repository.friendly(error)
        }
    }
}
