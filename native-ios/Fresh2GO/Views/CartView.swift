import SwiftUI
import StripePaymentSheet

struct CartView: View {
    @EnvironmentObject var model: AppModel
    @Environment(\.dismiss) private var dismiss
    @State private var notes = ""
    @State private var placing = false
    @State private var showAddress = false
    @State private var placedID: String?
    @State private var placedByCard = false
    @State private var payByCard = false
    @State private var sheet: PaymentSheet?
    @State private var showSheet = false
    @State private var sheetOrderID: String?

    var body: some View {
        NavigationStack {
            Group {
                if let placedID {
                    VStack(spacing: 14) {
                        Image(systemName: "checkmark.circle.fill").font(.system(size: 72)).foregroundStyle(.green)
                        Text("Η παραγγελία στάλθηκε!").font(.title2.bold())
                        Text(placedByCard
                             ? "Η πληρωμή ολοκληρώθηκε. Θα δεις την πρόοδο στις Παραγγελίες."
                             : "Θα δεις την πρόοδο στις Παραγγελίες. Πληρωμή με μετρητά κατά την παράδοση.")
                            .multilineTextAlignment(.center).foregroundStyle(.secondary)
                        Text("#" + placedID.prefix(8).uppercased()).font(.footnote.monospaced()).foregroundStyle(.secondary)
                        Button("Τέλεια") { dismiss() }.buttonStyle(.borderedProminent).padding(.top, 8)
                    }
                    .padding(24)
                } else if let unpaid = model.unpaidOrder {
                    UnpaidOrderPanel(order: unpaid,
                                     retry: { Task { await startCardPayment(orderID: unpaid.id) } },
                                     resolved: { status in
                                         if status == "placed" || status == "paid" {
                                             placedByCard = status == "paid"
                                             placedID = unpaid.id
                                         }
                                     })
                } else if model.cart.isEmpty {
                    VStack(spacing: 10) {
                        Image(systemName: "cart").font(.system(size: 48)).foregroundStyle(.secondary)
                        Text("Το καλάθι είναι άδειο").foregroundStyle(.secondary)
                    }
                } else {
                    form
                }
            }
            .navigationTitle(placedID == nil ? (model.cartStore?.displayName ?? "Καλάθι") : "")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                if placedID == nil && model.unpaidOrder == nil {
                    ToolbarItem(placement: .cancellationAction) { Button("Κλείσιμο") { dismiss() } }
                }
            }
            .sheet(isPresented: $showAddress) { AddressSheet() }
            .modifier(OptionalPaymentSheet(sheet: sheet, isPresented: $showSheet, onCompletion: paymentFinished))
        }
        .interactiveDismissDisabled(placing || model.unpaidOrder != nil)
        .onAppear { if !model.cardAvailable { payByCard = false } }
    }

    private var form: some View {
        List {
            Section("Προϊόντα") {
                ForEach(model.cart) { line in
                    HStack(alignment: .top) {
                        VStack(alignment: .leading, spacing: 3) {
                            Text(line.item.name).font(.headline)
                            if !line.optionsLabel.isEmpty {
                                Text(line.optionsLabel).font(.caption).foregroundStyle(.secondary)
                            }
                            Text(line.total.euro).font(.subheadline.bold())
                        }
                        Spacer()
                        HStack(spacing: 12) {
                            Button { model.changeQuantity(line, by: -1) } label: { Image(systemName: "minus.circle.fill") }
                            Text("\(line.quantity)").monospacedDigit().frame(minWidth: 18)
                            Button { model.changeQuantity(line, by: 1) } label: { Image(systemName: "plus.circle.fill") }
                        }
                        .font(.title2)
                        .foregroundStyle(Brand.orange)
                        .buttonStyle(.borderless)
                    }
                }
            }

            Section("Παράδοση") {
                Button { showAddress = true } label: {
                    HStack {
                        Image(systemName: "mappin.and.ellipse").foregroundStyle(Brand.orange)
                        Text(model.address.isEmpty ? "Πρόσθεσε διεύθυνση" : model.address)
                            .foregroundStyle(model.address.isEmpty ? Brand.orange : Brand.ink)
                        Spacer()
                        Image(systemName: "chevron.right").foregroundStyle(.secondary)
                    }
                }
                TextField("Σημειώσεις (π.χ. κουδούνι, χωρίς κρεμμύδι)", text: $notes, axis: .vertical)
            }

            Section("Πληρωμή") {
                paymentOption(card: false, title: "Μετρητά στην παράδοση", icon: "banknote")
                if model.cardAvailable {
                    paymentOption(card: true,
                                  title: AppConfig.applePayMerchantID.isEmpty ? "Κάρτα" : "Κάρτα ή Apple Pay",
                                  icon: "creditcard")
                }
            }

            Section {
                row("Υποσύνολο", model.subtotal.euro)
                row("Διανομή", model.deliveryFee == 0 ? "Δωρεάν" : model.deliveryFee.euro)
                row("Σύνολο", (model.subtotal + model.deliveryFee).euro, bold: true)
                if model.minOrderShortfall > 0 {
                    Text("Ελάχιστη παραγγελία: λείπουν \(model.minOrderShortfall.euro)")
                        .font(.footnote.bold()).foregroundStyle(Brand.orangeDark)
                }
            }
        }
        .safeAreaInset(edge: .bottom) {
            Button {
                guard model.userID != nil else { model.showLogin = true; return }
                Task { await checkout() }
            } label: {
                HStack {
                    if placing { ProgressView().tint(.white) }
                    Text(model.userID == nil
                         ? "Σύνδεση για παραγγελία"
                         : (payByCard ? "Πληρωμή" : "Παραγγελία") + " · \((model.subtotal + model.deliveryFee).euro)").bold()
                }
                .frame(maxWidth: .infinity, minHeight: 54)
            }
            .background(canOrder ? Brand.orange : .gray, in: RoundedRectangle(cornerRadius: 16))
            .foregroundStyle(.white)
            .disabled(!canOrder || placing)
            .padding(16)
            .background(.ultraThinMaterial)
        }
    }

    private func paymentOption(card: Bool, title: String, icon: String) -> some View {
        Button { payByCard = card } label: {
            HStack {
                Label(title, systemImage: icon).foregroundStyle(Brand.ink)
                Spacer()
                Image(systemName: payByCard == card ? "checkmark.circle.fill" : "circle")
                    .foregroundStyle(payByCard == card ? Brand.orange : .secondary)
            }
        }
    }

    private func checkout() async {
        placing = true
        defer { placing = false }
        let card = payByCard && model.cardAvailable
        guard let placed = await model.placeOrder(payment: card ? "card" : "cash", notes: notes) else { return }
        if card {
            model.unpaidOrder = UnpaidOrder(id: placed.id, total: placed.total)
            await startCardPayment(orderID: placed.id)
        } else {
            placedID = placed.id
        }
    }

    private func startCardPayment(orderID: String) async {
        placing = true
        defer { placing = false }
        let key = model.platform?.stripePublishableKey ?? ""
        do {
            let p = try await Repository.createPaymentSheet(orderID: orderID, live: !key.hasPrefix("pk_test_"))
            STPAPIClient.shared.publishableKey = p.publishableKey ?? key
            var config = PaymentSheet.Configuration()
            config.merchantDisplayName = "Fresh2GO"
            config.returnURL = "fresh2go://stripe-redirect"
            config.allowsDelayedPaymentMethods = false
            config.defaultBillingDetails.email = model.userEmail
            if let c = p.customer, let k = p.ephemeralKey {
                config.customer = .init(id: c, ephemeralKeySecret: k)
            }
            if !AppConfig.applePayMerchantID.isEmpty {
                config.applePay = .init(merchantId: AppConfig.applePayMerchantID, merchantCountryCode: "GR")
            }
            sheetOrderID = orderID
            sheet = PaymentSheet(paymentIntentClientSecret: p.paymentIntent, configuration: config)
            showSheet = true
        } catch {
            model.errorMessage = "Δεν άνοιξε η πληρωμή με κάρτα. Δοκίμασε ξανά ή πλήρωσε με μετρητά."
        }
    }

    private func paymentFinished(_ result: PaymentSheetResult) {
        guard let id = sheetOrderID else { return }
        switch result {
        case .completed:
            Task {
                await model.cardPaid(orderID: id)
                placedByCard = true
                placedID = id
            }
        case .canceled:
            break // UnpaidOrderPanel shows: retry, cash or cancel
        case .failed(let error):
            model.errorMessage = "Η πληρωμή δεν ολοκληρώθηκε: \(error.localizedDescription)"
        }
    }

    private var canOrder: Bool {
        !model.cart.isEmpty && model.address.trimmingCharacters(in: .whitespaces).count >= 4 && model.minOrderShortfall == 0
    }

    private func row(_ title: String, _ value: String, bold: Bool = false) -> some View {
        HStack {
            Text(title)
            Spacer()
            Text(value).monospacedDigit()
        }
        .font(bold ? .headline : .body)
    }
}

/// Card order created but not paid yet: try again, switch to cash, or cancel.
struct UnpaidOrderPanel: View {
    @EnvironmentObject var model: AppModel
    let order: UnpaidOrder
    let retry: () -> Void
    let resolved: (String) -> Void
    @State private var busy = false

    var body: some View {
        VStack(spacing: 14) {
            Image(systemName: "creditcard.trianglebadge.exclamationmark")
                .font(.system(size: 56)).foregroundStyle(Brand.orange)
            Text("Η πληρωμή δεν ολοκληρώθηκε").font(.title3.bold())
            Text("Η παραγγελία σου (\(order.total.euro)) περιμένει. Τι θέλεις να κάνεις;")
                .multilineTextAlignment(.center).foregroundStyle(.secondary)
            Button(action: retry) {
                Label("Δοκίμασε ξανά με κάρτα", systemImage: "creditcard").bold().frame(maxWidth: .infinity, minHeight: 48)
            }
            .background(Brand.orange, in: RoundedRectangle(cornerRadius: 14))
            .foregroundStyle(.white)
            Button { act("cash") } label: {
                Label("Πληρωμή με μετρητά", systemImage: "banknote").frame(maxWidth: .infinity, minHeight: 44)
            }
            .buttonStyle(.bordered)
            Button(role: .destructive) { act("cancel") } label: {
                Text("Ακύρωση παραγγελίας").frame(maxWidth: .infinity, minHeight: 40)
            }
            if busy { ProgressView() }
        }
        .disabled(busy)
        .padding(24)
    }

    private func act(_ action: String) {
        Task {
            busy = true
            if let status = await model.resolveUnpaid(action: action) { resolved(status) }
            busy = false
        }
    }
}

/// `.paymentSheet` needs a non-optional sheet; attach it only once one exists.
struct OptionalPaymentSheet: ViewModifier {
    let sheet: PaymentSheet?
    @Binding var isPresented: Bool
    let onCompletion: (PaymentSheetResult) -> Void

    func body(content: Content) -> some View {
        if let sheet {
            content.paymentSheet(isPresented: $isPresented, paymentSheet: sheet, onCompletion: onCompletion)
        } else {
            content
        }
    }
}
