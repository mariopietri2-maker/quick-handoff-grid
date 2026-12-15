#!/usr/bin/env python3
"""Stop double pizza choices on kitchen notes / thermal receipt."""
from pathlib import Path
import re

def main() -> None:
    p = Path(
        "native-customer/app/src/main/java/com/freshdelivery/nativecustomer/data/CustomerRepository.kt"
    )
    t = p.read_text(encoding="utf-8")
    if "Print base name + choices only once" in t:
        print("already_patched")
        return

    new = (
        "private fun buildOrderNotes(notes: String?, items: List<CartLine>): String? {\n"
        "    // Cart name embeds choices after an em-dash. Print base name + choices only once.\n"
        "    val modLines = items.mapNotNull { line ->\n"
        "        val baseName = Regex(\"\\\\s+[\\\\u2014\\\\u2013\\\\-]\\\\s+\").split(line.name, limit = 2).first().trim().ifBlank { line.name }\n"
        "        val parts = listOfNotNull(\n"
        "            line.modifierLabel.takeIf { it.isNotBlank() },\n"
        "            line.note.takeIf { it.isNotBlank() }?.let { \"Note: $it\" },\n"
        "        )\n"
        "        if (parts.isEmpty()) null else baseName + \": \" + parts.joinToString(\" | \")\n"
        "    }\n"
        "    val parts = listOfNotNull(notes?.takeIf { it.isNotBlank() }, modLines.takeIf { it.isNotEmpty() }?.joinToString(\"\\n\"))\n"
        "    return parts.takeIf { it.isNotEmpty() }?.joinToString(\"\\n\")\n"
        "}"
    )
    # Fix to proper Kotlin source:
    new = (
        "private fun buildOrderNotes(notes: String?, items: List<CartLine>): String? {\n"
        "    // Cart name embeds choices after an em-dash. Print base name + choices only once.\n"
        "    val modLines = items.mapNotNull { line ->\n"
        "        val baseName = Regex(\"\\\\s+[\\\\u2014\\\\u2013\\\\-]\\\\s+\").split(line.name, limit = 2).first().trim().ifBlank { line.name }\n"
        "        val parts = listOfNotNull(\n"
        "            line.modifierLabel.takeIf { it.isNotBlank() },\n"
        "            line.note.takeIf { it.isNotBlank() }?.let { \"Note: $it\" },\n"
        "        )\n"
        "        if (parts.isEmpty()) null else baseName + \": \" + parts.joinToString(\" | \")\n"
        "    }\n"
        '    val parts = listOfNotNull(notes?.takeIf { it.isNotBlank() }, modLines.takeIf { it.isNotEmpty() }?.joinToString("\\n"))\n'
        '    return parts.takeIf { it.isNotEmpty() }?.joinToString("\\n")\n'
        "}"
    )
    # Build with real characters carefully
    nl = "\n"
    new = nl.join([
        "private fun buildOrderNotes(notes: String?, items: List<CartLine>): String? {",
        "    // Cart name embeds choices after an em-dash. Print base name + choices only once.",
        "    val modLines = items.mapNotNull { line ->",
        '        val baseName = Regex("\\\\s+[\\\\u2014\\\\u2013\\\\-]\\\\s+").split(line.name, limit = 2).first().trim().ifBlank { line.name }',
        "        val parts = listOfNotNull(",
        "            line.modifierLabel.takeIf { it.isNotBlank() },",
        '            line.note.takeIf { it.isNotBlank() }?.let { "Note: $it" },',
        "        )",
        '        if (parts.isEmpty()) null else baseName + ": " + parts.joinToString(" | ")',
        "    }",
        '    val parts = listOfNotNull(notes?.takeIf { it.isNotBlank() }, modLines.takeIf { it.isNotEmpty() }?.joinToString("\\n"))',
        '    return parts.takeIf { it.isNotEmpty() }?.joinToString("\\n")',
        "}",
    ])
    # Correct backslashes for Kotlin Regex string: need \s in source as \\s in Python string to write \s
    new = nl.join([
        "private fun buildOrderNotes(notes: String?, items: List<CartLine>): String? {",
        "    // Cart name embeds choices after an em-dash. Print base name + choices only once.",
        "    val modLines = items.mapNotNull { line ->",
        r'        val baseName = Regex("\s+[\u2014\u2013\-]\s+").split(line.name, limit = 2).first().trim().ifBlank { line.name }',
        "        val parts = listOfNotNull(",
        "            line.modifierLabel.takeIf { it.isNotBlank() },",
        r'            line.note.takeIf { it.isNotBlank() }?.let { "Note: $it" },',
        "        )",
        r'        if (parts.isEmpty()) null else baseName + ": " + parts.joinToString(" | ")',
        "    }",
        r'    val parts = listOfNotNull(notes?.takeIf { it.isNotBlank() }, modLines.takeIf { it.isNotEmpty() }?.joinToString("\n"))',
        r'    return parts.takeIf { it.isNotEmpty() }?.joinToString("\n")',
        "}",
    ])

    m = re.search(
        r"private fun buildOrderNotes\(notes: String\?, items: List<CartLine>\): String\? \{\n(?:.*\n)*?\}\n",
        t,
    )
    if not m:
        m = re.search(
            r"private fun buildOrderNotes\(notes: String\?, items: List<CartLine>\): String\? \{.*?\n\}",
            t,
            re.S,
        )
    if not m:
        print("MISS")
        return
    p.write_text(t[: m.start()] + new + "\n" + t[m.end() :], encoding="utf-8")
    print("patched")

if __name__ == "__main__":
    main()
