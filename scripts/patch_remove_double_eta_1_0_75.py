#!/usr/bin/env python3
"""Remove duplicate bare ETA chip on store cards."""
from pathlib import Path

def main():
    p = Path("native-customer/app/src/main/java/com/freshdelivery/nativecustomer/ui/CustomerShell.kt")
    t = p.read_text()
    dup = """                Surface(color = FreshChip, shape = RoundedCornerShape(8.dp)) {
                    Text(
                        eta,
                        color = FreshInk,
                        fontWeight = FontWeight.SemiBold,
                        style = MaterialTheme.typography.labelSmall,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                    )
                }
"""
    if dup not in t:
        print("already removed or miss")
        return
    idx = t.rfind(dup)
    t = t[:idx] + t[idx+len(dup):]
    p.write_text(t)
    print("DOUBLE_ETA_REMOVED")

if __name__ == "__main__":
    main()
