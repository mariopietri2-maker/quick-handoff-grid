import SwiftUI

/// Same rules as Android/web: required groups must be filled; a required group with a single
/// option is pre-selected; "build your own" items need at least one ingredient.
struct ModifierSheet: View {
    let item: MenuItem
    let options: [MenuModifier]
    let onAdd: ([MenuModifier]) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var selected: [String: MenuModifier] = [:]

    private var allGroups: [(String, [MenuModifier])] {
        let g = Dictionary(grouping: options, by: \.groupName)
        return g.keys
            .sorted { (g[$0]?.map(\.sortOrder).min() ?? 0) < (g[$1]?.map(\.sortOrder).min() ?? 0) }
            .map { ($0, (g[$0] ?? []).sorted { $0.sortOrder < $1.sortOrder }) }
    }
    /// A group named "… (με 30cm)" only shows once the option "30cm" is picked
    /// (the free drink comes with a 30cm pizza only).
    private var groups: [(String, [MenuModifier])] {
        let picked = Set(selected.values.map { $0.optionName.trimmingCharacters(in: .whitespaces).lowercased() })
        return allGroups.filter { g in Self.needs(g.0).map { picked.contains($0) } ?? true }
    }
    private var visibleSelection: [MenuModifier] {
        let names = Set(groups.map(\.0))
        return selected.values.filter { names.contains($0.groupName) }
    }
    static func needs(_ group: String) -> String? {
        guard let r = group.range(of: #"\(με\s+([^)]+)\)\s*$"#, options: [.regularExpression, .caseInsensitive]) else { return nil }
        let inner = group[r].dropFirst(3).trimmingCharacters(in: CharacterSet(charactersIn: " )"))
        return inner.lowercased()
    }
    static func title(_ group: String) -> String {
        let t = group.replacingOccurrences(of: #"\s*\(με\s+[^)]+\)\s*$"#, with: "", options: [.regularExpression, .caseInsensitive])
        return t.isEmpty ? group : t
    }
    private var autoGroups: Set<String> {
        Set(groups.filter { $0.1.contains(where: \.isRequired) && $0.1.count == 1 }.map(\.0))
    }
    private var isCustomBuild: Bool {
        let n = item.name.lowercased()
        return n.contains("φτιάξε") || n.contains("φτιαξε") || n.contains("δική σου") || n.contains("δικό σου")
    }
    private var needsIngredient: Bool {
        isCustomBuild && !selected.values.contains { !autoGroups.contains($0.groupName) }
    }
    private var missingRequired: Bool {
        groups.contains { g in g.1.contains(where: \.isRequired) && !g.1.contains { selected[$0.id] != nil } }
    }
    private var total: Double { item.price + visibleSelection.reduce(0) { $0 + $1.priceDelta } }

    var body: some View {
        NavigationStack {
            List {
                if let d = item.description, !d.isEmpty {
                    Section { Text(d).foregroundStyle(.secondary) }
                }
                ForEach(groups, id: \.0) { name, opts in
                    let required = opts.contains(where: \.isRequired)
                    Section {
                        ForEach(opts) { opt in
                            Button { toggle(opt, in: opts) } label: {
                                HStack {
                                    Image(systemName: selected[opt.id] != nil
                                          ? (opt.isMulti ? "checkmark.square.fill" : "largecircle.fill.circle")
                                          : (opt.isMulti ? "square" : "circle"))
                                        .foregroundStyle(selected[opt.id] != nil ? Brand.orange : .secondary)
                                    Text(opt.optionName).foregroundStyle(Brand.ink)
                                    Spacer()
                                    if opt.priceDelta > 0.001 {
                                        Text("+" + opt.priceDelta.euro).foregroundStyle(.secondary)
                                    }
                                }
                            }
                        }
                    } header: {
                        HStack {
                            Text(Self.title(name))
                            if required && !autoGroups.contains(name) {
                                Text("Υποχρεωτικό").font(.caption2.bold()).foregroundStyle(Brand.orangeDark)
                            }
                        }
                    }
                }
            }
            .navigationTitle(item.name)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Κλείσιμο") { dismiss() } }
            }
            .safeAreaInset(edge: .bottom) {
                Button {
                    onAdd(visibleSelection.sorted { $0.sortOrder < $1.sortOrder })
                    dismiss()
                } label: {
                    Text(needsIngredient ? "Διάλεξε τουλάχιστον 1 υλικό"
                         : missingRequired ? "Συμπλήρωσε τις υποχρεωτικές επιλογές"
                         : "Προσθήκη · \(total.euro)")
                        .bold()
                        .frame(maxWidth: .infinity, minHeight: 54)
                }
                .background((needsIngredient || missingRequired) ? Color.gray : Brand.orange, in: RoundedRectangle(cornerRadius: 16))
                .foregroundStyle(.white)
                .disabled(needsIngredient || missingRequired)
                .padding(16)
                .background(.ultraThinMaterial)
            }
            .onAppear {
                for g in groups where autoGroups.contains(g.0) { if let o = g.1.first { selected[o.id] = o } }
            }
        }
    }

    private func toggle(_ opt: MenuModifier, in group: [MenuModifier]) {
        if opt.isMulti {
            if selected[opt.id] != nil { selected[opt.id] = nil } else { selected[opt.id] = opt }
        } else {
            let wasOn = selected[opt.id] != nil
            group.forEach { selected[$0.id] = nil }
            if !wasOn || opt.isRequired { selected[opt.id] = opt }
        }
    }
}
