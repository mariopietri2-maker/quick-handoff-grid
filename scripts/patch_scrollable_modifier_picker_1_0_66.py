#!/usr/bin/env python3
from pathlib import Path

NEW = r'''private fun ModifierPickerDialog(
    item: MenuItemRow,
    modifiers: List<com.freshdelivery.nativecustomer.data.MenuModifierRow>,
    onDismiss: () -> Unit,
    onConfirm: (List<com.freshdelivery.nativecustomer.data.MenuModifierRow>) -> Unit,
) {
    val groups = modifiers
        .groupBy { it.group_name }
        .toList()
        .sortedBy { (_, opts) -> opts.minOfOrNull { it.sort_order } ?: 0 }
    val selected = remember {
        mutableStateMapOf<String, com.freshdelivery.nativecustomer.data.MenuModifierRow>()
    }
    val listState = rememberScrollState()
    val isOffer = run {
        val blob = "${item.category.orEmpty()} ${item.name}".lowercase()
        blob.contains("προσφορ") || blob.contains("offer") || blob.contains("1+1") ||
            blob.contains("έκπτ") || blob.contains("promo") || blob.contains("deal")
    }
    val requiredGroups = groups.filter { (_, opts) -> opts.any { it.is_required } }
    val filledRequired = requiredGroups.count { (_, opts) -> opts.any { selected.containsKey(it.id) } }
    val missing = requiredGroups.any { (_, opts) -> opts.none { selected.containsKey(it.id) } }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Column {
                Text(item.name, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
                if (isOffer) {
                    Spacer(Modifier.height(4.dp))
                    Text(
                        "Διάλεξε πίτσα για κάθε θέση ($filledRequired/${requiredGroups.size}). Κάνε scroll για τις επόμενες.",
                        style = MaterialTheme.typography.bodySmall,
                        color = FreshMuted,
                    )
                }
            }
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 420.dp)
                    .verticalScroll(listState),
            ) {
                groups.forEach { (group, opts) ->
                    val required = opts.any { it.is_required }
                    val groupFilled = opts.any { selected.containsKey(it.id) }
                    Text(
                        buildString {
                            append(group)
                            if (required) append(if (groupFilled) " ✓" else " *")
                        },
                        fontWeight = FontWeight.SemiBold,
                        style = MaterialTheme.typography.labelLarge,
                        color = if (required && !groupFilled) FreshGreenDark else FreshInk,
                    )
                    Spacer(Modifier.height(6.dp))
                    opts.forEach { opt ->
                        val isOn = selected[opt.id] != null
                        Row(
                            Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (isOn) FreshGreenSoft else FreshChip)
                                .clickable {
                                    if (opt.is_multi) {
                                        if (isOn) selected.remove(opt.id) else selected[opt.id] = opt
                                    } else {
                                        opts.forEach { selected.remove(it.id) }
                                        selected[opt.id] = opt
                                    }
                                }
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(opt.option_name, style = MaterialTheme.typography.bodyMedium)
                            if (opt.price_delta > 0.001) {
                                Text("+€%.2f".format(opt.price_delta), color = FreshMuted, style = MaterialTheme.typography.bodySmall)
                            } else if (isOn) {
                                Text("✓", color = FreshGreenDark, fontWeight = FontWeight.Bold)
                            }
                        }
                        Spacer(Modifier.height(4.dp))
                    }
                    Spacer(Modifier.height(12.dp))
                }
            }
        },
        confirmButton = {
            TextButton(
                onClick = {
                    if (missing) return@TextButton
                    onConfirm(selected.values.toList())
                },
                enabled = !missing,
            ) {
                Text(if (missing) "Συμπλήρωσε όλες τις επιλογές" else "Προσθήκη")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Άκυρο") }
        },
    )
}

'''

def main():
    p = Path("native-customer/app/src/main/java/com/freshdelivery/nativecustomer/ui/CustomerShell.kt")
    t = p.read_text()
    if "heightIn(max = 420.dp)" in t and "Συμπλήρωσε όλες τις επιλογές" in t:
        print("already")
        return
    start = t.find("private fun ModifierPickerDialog(")
    end = t.find("@Composable\nprivate fun ReviewStarsRow", start)
    if start < 0 or end < 0:
        print("miss", start, end)
        return
    t = t[:start] + NEW + t[end:]
    if "import androidx.compose.foundation.layout.heightIn" not in t:
        t = t.replace(
            "import androidx.compose.foundation.layout.height\n",
            "import androidx.compose.foundation.layout.height\nimport androidx.compose.foundation.layout.heightIn\n",
        )
    p.write_text(t)
    print("picker scroll fixed")

if __name__ == "__main__":
    main()
    print("SCROLL_PICKER_OK")
