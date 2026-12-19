import SwiftUI

struct CartView: View {
    @EnvironmentObject var model: AppModel
    @Environment(\.dismiss) private var dismiss
    @State private var notes = ""
    @State private var placing = false
    @State private var showAddress = false
    @State private var placedID: String?

    var body: some View {
        NavigationStack {
            Group {
                if let placedID {
                    VStack(spacing: 14) {
                        Image(systemName: "checkmark.circle.fill").font(.system(size: 72)).foregroundStyle(.green)
                        Text("Η παραγγελία στάλθηκε!").font(.title2.bold())
                        Text("Θα δεις την πρόοδο στις Παραγγελίες. Πληρωμή με μετρητά κατά την παράδοση.")
                            .multilineTextAlignment(.center).foregroundStyle(.secondary)
                        Text("#" + placedID.prefix(8).uppercased()).font(.footnote.monospaced()).foregroundStyle(.secondary)
                        Button("Τέλεια") { dismiss() }.buttonStyle(.borderedProminent).padding(.top, 8)
                    }
                    .padding(24)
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
                if placedID == nil {
                    ToolbarItem(placement: .cancellationAction) { Button("Κλείσιμο") { dismiss() } }
                }
            }
            .sheet(isPresented: $showAddress) { AddressSheet() }
        }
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
                Label("Μετρητά στην παράδοση", systemImage: "banknote")
                Text("Η πληρωμή με κάρτα έρχεται σύντομα στην εφαρμογή iPhone.")
                    .font(.caption).foregroundStyle(.secondary)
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
                Task {
                    placing = true
                    if let id = await model.placeCashOrder(notes: notes) { placedID = id }
                    placing = false
                }
            } label: {
                HStack {
                    if placing { ProgressView().tint(.white) }
                    Text("Παραγγελία · \((model.subtotal + model.deliveryFee).euro)").bold()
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
