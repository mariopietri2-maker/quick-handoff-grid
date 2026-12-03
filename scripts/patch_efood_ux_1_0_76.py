#!/usr/bin/env python3
"""Efood-level UX polish: one cuisine rail, clearer store cards, stronger track status."""
from pathlib import Path

def main():
    p = Path("native-customer/app/src/main/java/com/freshdelivery/nativecustomer/ui/CustomerShell.kt")
    t = p.read_text()
    if 'listOf("Πίτσα", "Σουβλάκι", "Μπέργκερ"' in t:
        start = t.find('listOf("Πίτσα", "Σουβλάκι", "Μπέργκερ"')
        j = t.rfind('Row(', 0, start)
        end = t.find('            if (state.searchQuery.isNotBlank())', start)
        if end < 0:
            end = t.find('            if (state.searchQuery', start)
        if j > 0 and end > j:
            t = t[:j] + t[end:]
            print("removed text cuisine")
    old_emoji = (
        "                    cuisineHints.forEach { (label, emoji) ->\n"
        "                        Column(\n"
        "                            horizontalAlignment = Alignment.CenterHorizontally,\n"
        "                            modifier = Modifier.clickable { onSearch(label) },\n"
        "                        ) {\n"
    )
    new_emoji = (
        "                    cuisineHints.forEach { (label, emoji) ->\n"
        "                        val cuisineKey = when (label) {\n"
        '                            "Burger" -> "Μπέργκερ"\n'
        '                            "Γλυκό" -> "Γλυκά"\n'
        '                            "Σαλάτα" -> "Υγιεινό"\n'
        '                            "Ζυμαρικά" -> "Πίτσα"\n'
        "                            else -> label\n"
        "                        }\n"
        "                        val sel = cuisine == cuisineKey || cuisine == label\n"
        "                        Column(\n"
        "                            horizontalAlignment = Alignment.CenterHorizontally,\n"
        "                            modifier = Modifier.clickable {\n"
        "                                cuisine = if (sel) null else cuisineKey\n"
        "                                filter = HomeFilter.All\n"
        '                                onSearch("")\n'
        "                            },\n"
        "                        ) {\n"
    )
    if old_emoji in t:
        t = t.replace(old_emoji, new_emoji, 1)
        print("emoji filter")
    old_circle = (
        "                            Box(\n"
        "                                Modifier\n"
        "                                    .size(56.dp)\n"
        "                                    .shadow(3.dp, CircleShape)\n"
        "                                    .clip(CircleShape)\n"
        "                                    .background(Color.White),\n"
        "                                contentAlignment = Alignment.Center,\n"
        "                            ) { Text(emoji, fontSize = 26.sp) }\n"
    )
    new_circle = (
        "                            Box(\n"
        "                                Modifier\n"
        "                                    .size(56.dp)\n"
        "                                    .shadow(if (sel) 6.dp else 3.dp, CircleShape)\n"
        "                                    .clip(CircleShape)\n"
        "                                    .background(if (sel) FreshGreenSoft else Color.White),\n"
        "                                contentAlignment = Alignment.Center,\n"
        "                            ) { Text(emoji, fontSize = 26.sp) }\n"
    )
    if old_circle in t:
        t = t.replace(old_circle, new_circle, 1)
        print("emoji style")
    t = t.replace('!isPlatformFulfilment(store) -> "Κατάστημα"', '!isPlatformFulfilment(store) -> "Παράδοση μαγαζιού"')
    t = t.replace('"ελάχ. €%.0f".format(minOrd)', '"Ελάχ. €%.0f".format(minOrd)')
    t = t.replace(
        ".then(if (!active || !openNow) Modifier.graphicsLayer { alpha = 0.88f } else Modifier)",
        ".then(if (!active || !openNow) Modifier.graphicsLayer { alpha = 0.72f } else Modifier)",
    )
    t = t.replace(
        '                FreshFilterChip("Ανοίγουν σύντομα", selected = filter == HomeFilter.Soon) { applyFilter(HomeFilter.Soon) }\n',
        "",
    )
    old_h = (
        "                        Text(headline.first, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)\n"
        "                        Text(headline.second, color = FreshMuted, style = MaterialTheme.typography.bodySmall)\n"
    )
    new_h = (
        "                        Text(headline.first, fontWeight = FontWeight.ExtraBold, style = MaterialTheme.typography.titleLarge)\n"
        "                        Spacer(Modifier.height(2.dp))\n"
        "                        Text(headline.second, color = FreshMuted, style = MaterialTheme.typography.bodyMedium)\n"
    )
    if old_h in t:
        t = t.replace(old_h, new_h, 1)
        print("track")
    t = t.replace(
        'HomeFilter.All -> if (browseMode) "Όλα τα καταστήματα" else "Για σένα"',
        'HomeFilter.All -> if (browseMode) "Όλα τα καταστήματα" else "Καταστήματα κοντά σου"',
    )
    dup = (
        "                Surface(color = FreshChip, shape = RoundedCornerShape(8.dp)) {\n"
        "                    Text(\n"
        "                        eta,\n"
        "                        color = FreshInk,\n"
        "                        fontWeight = FontWeight.SemiBold,\n"
        "                        style = MaterialTheme.typography.labelSmall,\n"
        "                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),\n"
        "                    )\n"
        "                }\n"
    )
    if dup in t:
        idx = t.rfind(dup)
        t = t[:idx] + t[idx + len(dup) :]
        print("double eta")
    p.write_text(t)
    print("EFOOD_UX_OK")

if __name__ == "__main__":
    main()
