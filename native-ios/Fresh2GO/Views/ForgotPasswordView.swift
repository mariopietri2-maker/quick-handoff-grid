import SwiftUI

/// Same flow as the website: a 6-digit code goes to the email, then a new password.
struct ForgotPasswordView: View {
    @Environment(\.dismiss) private var dismiss
    @State var email: String
    @State private var codeSent = false
    @State private var code = ""
    @State private var password = ""
    @State private var busy = false
    @State private var message: String?
    @State private var error: String?
    @State private var done = false

    var body: some View {
        Form {
            Section {
                TextField("Email", text: $email)
                    .keyboardType(.emailAddress)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .disabled(codeSent)
            } footer: {
                Text(codeSent ? "Βάλε τον κωδικό που λάβαμε στο email σου." : "Θα σου στείλουμε κωδικό επαναφοράς.")
            }

            if codeSent {
                Section {
                    TextField("Κωδικός από το email", text: $code)
                        .keyboardType(.numberPad)
                        .textContentType(.oneTimeCode)
                    SecureField("Νέος κωδικός (τουλάχιστον 6)", text: $password)
                        .textContentType(.newPassword)
                }
            }

            if let message { Text(message).foregroundStyle(Brand.orangeDark) }
            if let error { Text(error).foregroundStyle(.red) }

            Section {
                Button {
                    Task { await go() }
                } label: {
                    HStack {
                        if busy { ProgressView() }
                        Text(done ? "Επιστροφή στη σύνδεση" : (codeSent ? "Αλλαγή κωδικού" : "Αποστολή κωδικού")).bold()
                    }
                }
                .disabled(busy || !valid)
                if codeSent && !done {
                    Button("Στείλε νέο κωδικό") { Task { codeSent = false; await go() } }.disabled(busy)
                }
            }
        }
        .navigationTitle("Επαναφορά κωδικού")
        .navigationBarTitleDisplayMode(.inline)
    }

    private var mail: String { email.trimmingCharacters(in: .whitespaces).lowercased() }
    private var valid: Bool {
        if done { return true }
        if !mail.contains("@") { return false }
        return !codeSent || (code.count >= 4 && password.count >= 6)
    }

    private func go() async {
        if done { dismiss(); return }
        busy = true
        error = nil
        defer { busy = false }
        if !codeSent {
            message = await Repository.requestPasswordReset(email: mail)
            codeSent = true
        } else if let e = await Repository.confirmPasswordReset(email: mail, code: code, password: password) {
            error = e
        } else {
            message = "Ο κωδικός άλλαξε. Συνδέσου με τον νέο κωδικό."
            done = true
        }
    }
}
