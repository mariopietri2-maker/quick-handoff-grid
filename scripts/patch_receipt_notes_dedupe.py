#!/usr/bin/env python3
"""Stop double pizza choices on kitchen notes / thermal receipt."""
from pathlib import Path
import re

def main():
    p = Path("native-customer/app/src/main/java/com/freshdelivery/nativecustomer/data/CustomerRepository.kt")
    t = p.read_text()
    if "Do not append choices again" in t:
        print("already_patched")
        return
    new = (
        "private fun buildOrderNotes(notes: String?, items: List<CartLine>): String? {\n"
        "    // Cart name is often \"{offer} \u2014 {choices}\". Do not append choices again.\n"
        "    val modLines = items.mapNotNull { line ->\n"
        "        val baseName = line.name.substringBefore(\" \u2014 \").trim().ifBlank { line.name }\n"
        "        val parts = listOfNotNull(\n"
        "            line.modifierLabel.takeIf { it.isNotBlank() },\n"
        "            line.note.takeIf { it.isNotBlank() }?.let { \"\u03a3\u03b7\u03bc: $it\" },\n"
        "        )\n"
        "        if (parts.isEmpty()) null else \"$baseName: ${parts.joinToString(\" \u00b7 \")}\"\n"
        "    }\n"
        "    val parts = listOfNotNull(notes?.takeIf { it.isNotBlank() }, modLines.takeIf { it.isNotEmpty() }?.joinToString(\"\\n\"))\n"
        "    return parts.takeIf { it.isNotEmpty() }?.joinToString(\"\\n\")\n"
        "}"
    )
    # decode unicode escapes in new
    new = new.encode().decode("unicode_escape")
    m = re.search(
        r"private fun buildOrderNotes\(notes: String\?, items: List<CartLine>\): String\? \{.*?^\}",
        t,
        re.S | re.M,
    )
    if not m:
        print("MISS")
        return
    p.write_text(t[: m.start()] + new + t[m.end() :])
    print("patched")

if __name__ == "__main__":
    main()
