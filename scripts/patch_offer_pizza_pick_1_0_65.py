#!/usr/bin/env python3
from pathlib import Path

def fix_vm():
    p = Path("native-customer/app/src/main/java/com/freshdelivery/nativecustomer/ui/CustomerViewModel.kt")
    t = p.read_text()
    if 'group_name.contains("\u03a0\u03af\u03c4\u03c3\u03b1"' in t or "group_name.contains(\"\u03a0\u03af\u03c4\u03c3\u03b1\"" in t or 'contains("Πίτσα"' in t:
        print("vm pizza filter already")
    else:
        old = """        val mods = _state.value.menuModifiers[item.id].orEmpty()
        val offer = isOfferItem(item)
        val usable = if (offer) mods.filterNot { isSizeGroup(it.group_name) } else mods
        if (usable.isNotEmpty()) {
            _state.value = _state.value.copy(modifierPickerItem = item)
            return
        }
        addToCartWithModifiers(item, emptyList())
"""
        new = """        val mods = _state.value.menuModifiers[item.id].orEmpty()
        val offer = isOfferItem(item)
        val usable = if (offer) {
            val pizza = mods.filter { it.group_name.contains("Πίτσα", ignoreCase = true) }
            if (pizza.isNotEmpty()) {
                pizza + mods.filterNot { isSizeGroup(it.group_name) || it.group_name.contains("Πίτσα", ignoreCase = true) }
            } else {
                mods.filterNot { isSizeGroup(it.group_name) }
            }
        } else mods
        if (usable.isNotEmpty()) {
            _state.value = _state.value.copy(modifierPickerItem = item)
            return
        }
        addToCartWithModifiers(item, emptyList())
"""
        if old in t:
            t = t.replace(old, new)
            print("vm usable ok")
        else:
            print("vm usable miss")
    old3 = '''        val label = selected.joinToString(", ") { it.option_name }
        val name = if (label.isBlank()) item.name else "${item.name} ($label)"
'''
    new3 = '''        val label = selected.joinToString(" · ") { sel ->
            val g = sel.group_name.trim()
            if (g.isNotEmpty()) "$g: ${sel.option_name}" else sel.option_name
        }
        val name = if (label.isBlank()) item.name else "${item.name} — $label"
'''
    if "sel.group_name.trim()" in t:
        print("label already")
    elif old3 in t:
        t = t.replace(old3, new3)
        print("label ok")
    else:
        print("label miss")
    p.write_text(t)

def fix_shell():
    p = Path("native-customer/app/src/main/java/com/freshdelivery/nativecustomer/ui/CustomerShell.kt")
    t = p.read_text()
    if "Διάλεξε ποια πίτσα" in t:
        print("shell already")
        return
    old = """    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(item.name, fontWeight = FontWeight.Bold) },
        text = {
            Column(modifier = Modifier.fillMaxWidth()) {
                groups.forEach { (group, opts) ->
                    Text(group, fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.labelLarge)
"""
    new = """    val isOffer = run {
        val blob = "${item.category.orEmpty()} ${item.name}".lowercase()
        blob.contains("προσφορ") || blob.contains("offer") || blob.contains("1+1") ||
            blob.contains("έκπτ") || blob.contains("promo") || blob.contains("deal")
    }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Column {
                Text(item.name, fontWeight = FontWeight.Bold)
                if (isOffer) {
                    Text(
                        "Διάλεξε ποια πίτσα θέλεις σε κάθε θέση — το κατάστημα θα το δει στην παραγγελία.",
                        style = MaterialTheme.typography.bodySmall,
                        color = FreshMuted,
                    )
                }
            }
        },
        text = {
            Column(modifier = Modifier.fillMaxWidth()) {
                groups.forEach { (group, opts) ->
                    val required = opts.any { it.is_required }
                    Text(
                        if (required) "$group *" else group,
                        fontWeight = FontWeight.SemiBold,
                        style = MaterialTheme.typography.labelLarge,
                    )
"""
    if old in t:
        p.write_text(t.replace(old, new))
        print("shell ok")
    else:
        print("shell miss")

if __name__ == "__main__":
    fix_vm()
    fix_shell()
    print("OFFER_PIZZA_OK")
