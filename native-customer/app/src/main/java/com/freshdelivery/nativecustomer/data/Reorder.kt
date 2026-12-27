package com.freshdelivery.nativecustomer.data

/*
 * Options of a dish (sizes, extras, the pizzas of an offer) and putting an old order back in
 * the basket against today's menu. The website has the same rules in src/lib/reorder.ts:
 * change both together.
 */

/** "Δώρο αναψυκτικό 330ml (με 30cm)" → "30cm": the option that must be picked first. */
internal fun modifierGroupNeeds(groupName: String): String? =
    Regex("""\(με\s+([^)]+)\)\s*$""", RegexOption.IGNORE_CASE).find(groupName)?.groupValues?.get(1)?.trim()?.lowercase()

/** Group title without the "(με …)" condition. */
internal fun modifierGroupTitle(groupName: String): String =
    groupName.replace(Regex("""\s*\(με\s+[^)]+\)\s*$""", RegexOption.IGNORE_CASE), "").trim().ifEmpty { groupName }

/** "Build your own" dishes: no group is mandatory, but the order needs at least one ingredient. */
internal fun isCustomBuild(itemName: String): Boolean {
    val n = itemName.lowercase()
    return listOf("φτιάξε", "φτιαξε", "δική σου", "δικό σου").any { it in n }
}

/** Basket line of a dish with its chosen options, named and priced the same way everywhere. */
internal fun cartLineOf(item: MenuItemRow, options: List<MenuModifierRow>, quantity: Int): CartLine = CartLine(
    menuItemId = item.id,
    name = item.name,
    price = item.price + options.sumOf { it.price_delta },
    quantity = quantity,
    modifierLabel = options.joinToString(" · ") { o ->
        val group = modifierGroupTitle(o.group_name.trim())
        if (group.isBlank()) o.option_name else "$group: ${o.option_name}"
    },
    selectedModifierIds = options.map { it.id }.sorted(),
    options = options.map { CartOption(it.group_name, it.option_name) },
)

data class PastOption(val group: String, val name: String)

data class PastItem(val menuItemId: String?, val name: String, val quantity: Int, val options: List<PastOption>)

data class ReorderLine(val item: MenuItemRow, val quantity: Int, val options: List<MenuModifierRow>)

data class ReorderResult(
    /** Ready for the basket. */
    val lines: List<ReorderLine>,
    /** Still on the menu, but a required choice is missing: the customer has to pick again. */
    val picks: List<ReorderLine>,
    /** Dishes that are no longer on the menu. */
    val missing: List<String>,
    /** Dishes that lost an optional extra which no longer exists. */
    val changed: List<String>,
)

data class MatchedOptions(val options: List<MenuModifierRow>, val complete: Boolean, val lost: Boolean)

private fun same(a: String, b: String) = a.trim().equals(b.trim(), ignoreCase = true)

/** Finds the options of a past order line among the options the dish has now. */
internal fun matchOptions(itemName: String, past: List<PastOption>, current: List<MenuModifierRow>): MatchedOptions {
    val all = current.sortedBy { it.sort_order }
    val chosen = mutableListOf<MenuModifierRow>()
    var lost = false
    fun free(o: MenuModifierRow) =
        chosen.none { it.id == o.id } && (o.is_multi || chosen.none { it.group_name == o.group_name })

    val rest = mutableListOf<PastOption>()
    for (p in past) {
        val hit = all.firstOrNull { same(it.group_name, p.group) && same(it.option_name, p.name) && free(it) }
        if (hit != null) chosen += hit else rest += p
    }
    // Older orders wrote every pizza of an offer under "1η Πίτσα": give each the next free group.
    for (p in rest) {
        val byName = all.filter { same(it.option_name, p.name) }
        val hit = byName.firstOrNull { free(it) }
        if (hit != null) chosen += hit else if (byName.isEmpty()) lost = true
    }

    // "… (με 30cm)" counts only together with 30cm.
    fun applies(o: MenuModifierRow): Boolean {
        val need = modifierGroupNeeds(o.group_name) ?: return true
        return chosen.any { it.option_name.trim().lowercase() == need }
    }
    val groups = all.filter { applies(it) }.map { it.group_name }.distinct()
    val options = chosen.filter { applies(it) }.toMutableList()
    var complete = true
    val auto = mutableSetOf<String>()
    for (g in groups) {
        val opts = all.filter { it.group_name == g }
        if (opts.none { it.is_required }) continue
        // A required group with one option (the crepe base) needs no choice.
        if (opts.size == 1) auto += g
        if (options.any { it.group_name == g }) continue
        if (opts.size == 1) options += opts.first() else complete = false
    }
    if (isCustomBuild(itemName) && options.none { it.group_name !in auto }) complete = false
    val sorted = options.sortedWith(compareBy({ groups.indexOf(it.group_name) }, { it.sort_order }))
    return MatchedOptions(sorted, complete, lost)
}

internal fun rebuildOrder(
    past: List<PastItem>,
    menu: List<MenuItemRow>,
    optionsByItem: Map<String, List<MenuModifierRow>>,
): ReorderResult {
    val lines = mutableListOf<ReorderLine>()
    val picks = mutableListOf<ReorderLine>()
    val missing = mutableListOf<String>()
    val changed = mutableListOf<String>()
    for (p in past) {
        val baseName = p.name.replace(Regex("""\s*\([^)]*\)\s*$"""), "")
        val item = menu.firstOrNull { it.id == p.menuItemId }
            ?: menu.firstOrNull { same(it.name, p.name) }
            ?: menu.firstOrNull { same(it.name, baseName) }
        if (item == null) {
            missing += baseName.ifBlank { p.name }
            continue
        }
        val quantity = p.quantity.coerceIn(1, 50)
        val match = matchOptions(item.name, p.options, optionsByItem[item.id].orEmpty())
        if (!match.complete) {
            picks += ReorderLine(item, quantity, match.options)
            continue
        }
        if (match.lost) changed += item.name
        val ids = match.options.map { it.id }.sorted()
        val twin = lines.indexOfFirst { l -> l.item.id == item.id && l.options.map { it.id }.sorted() == ids }
        if (twin >= 0) {
            lines[twin] = lines[twin].copy(quantity = lines[twin].quantity + quantity)
        } else {
            lines += ReorderLine(item, quantity, match.options)
        }
    }
    return ReorderResult(lines, picks, missing, changed)
}
