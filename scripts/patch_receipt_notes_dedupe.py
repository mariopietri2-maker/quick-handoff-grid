#!/usr/bin/env python3
"""Stop double pizza choices on kitchen notes / thermal receipt."""
from pathlib import Path

def main() -> None:
    p = Path("native-customer/app/src/main/java/com/freshdelivery/nativecustomer/data/CustomerRepository.kt")
    t = p.read_text(encoding="utf-8")
    if "Print base name + choices only once" in t:
        print("already_patched")
        return
    marker = "private fun buildOrderNotes(notes: String?, items: List<CartLine>): String?"
    start = t.find(marker)
    if start < 0:
        print("MISS")
        return
    brace = 0
    started = False
    end = start
    for i, ch in enumerate(t[start:], start):
        if ch == "{":
            brace += 1
            started = True
        elif ch == "}":
            brace -= 1
            if started and brace == 0:
                end = i + 1
                break
    lines = [
        "private fun buildOrderNotes(notes: String?, items: List<CartLine>): String? {",
        "    // Cart name embeds choices after an em-dash. Print base name + choices only once.",
        "    val modLines = items.mapNotNull { line ->",
        '        val baseName = Regex("\\\\s+[\\\\u2014\\\\u2013\\\\-]\\\\s+").split(line.name, limit = 2).first().trim().ifBlank { line.name }',
        "        val parts = listOfNotNull(",
        "            line.modifierLabel.takeIf { it.isNotBlank() },",
        '            line.note.takeIf { it.isNotBlank() }?.let { "Note: $it" },',
        "        )",
        '        if (parts.isEmpty()) null else "$baseName: ${parts.joinToString(" | ")}"',
        "    }",
        '    val parts = listOfNotNull(notes?.takeIf { it.isNotBlank() }, modLines.takeIf { it.isNotEmpty() }?.joinToString("\\n"))',
        '    return parts.takeIf { it.isNotEmpty() }?.joinToString("\\n")',
        "}",
    ]
    new = "\n".join(lines)
    p.write_text(t[:start] + new + t[end:], encoding="utf-8")
    print("patched")

if __name__ == "__main__":
    main()
