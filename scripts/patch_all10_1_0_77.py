#!/usr/bin/env python3
"""All-10 upgrades chain + Wolt-style payment rows."""
from pathlib import Path
import subprocess, sys

def run(s):
    p = Path(s)
    if p.exists():
        subprocess.run([sys.executable, str(p)], check=False)

def patch_payment():
    p = Path("native-customer/app/src/main/java/com/freshdelivery/nativecustomer/ui/CustomerShell.kt")
    t = p.read_text()
    for imp in [
        "import androidx.compose.material.icons.outlined.CheckCircle",
        "import androidx.compose.material.icons.outlined.Wallet",
    ]:
        if imp not in t:
            t = t.replace(
                "import androidx.compose.material.icons.outlined.ChevronRight\n",
                "import androidx.compose.material.icons.outlined.ChevronRight\n" + imp + "\n",
                1,
            )
    if "Google Pay / Κάρτα" in t:
        print("payment already")
    else:
        marker_start = '                    Text("Πληρωμή", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)\n                    Spacer(Modifier.height(8.dp))\n                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {'
        marker_end = '                    if (state.paymentMethod == "card") {'
        if marker_start in t and marker_end in t:
            i = t.find(marker_start)
            j = t.find(marker_end, i)
            new_block = (
                '                    Text("Πληρωμή", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)\n'
                '                    Spacer(Modifier.height(8.dp))\n'
                '                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {\n'
                '                        val amt = "€" + "%.2f".format(state.grandTotal).replace(\'.\', \',\')\n'
                '                        Surface(\n'
                '                            shape = RoundedCornerShape(14.dp),\n'
                '                            color = if (state.paymentMethod == "card") FreshGreenSoft else Color.White,\n'
                '                            border = androidx.compose.foundation.BorderStroke(\n'
                '                                1.5.dp,\n'
                '                                if (state.paymentMethod == "card") FreshGreen else FreshChip,\n'
                '                            ),\n'
                '                            modifier = Modifier\n'
                '                                .fillMaxWidth()\n'
                '                                .clickable { onSetPayment("card") },\n'
                '                        ) {\n'
                '                            Row(\n'
                '                                Modifier.padding(horizontal = 14.dp, vertical = 12.dp),\n'
                '                                verticalAlignment = Alignment.CenterVertically,\n'
                '                            ) {\n'
                '                                Icon(Icons.Outlined.CreditCard, contentDescription = null, tint = FreshInk)\n'
                '                                Spacer(Modifier.width(10.dp))\n'
                '                                Column(Modifier.weight(1f)) {\n'
                '                                    Text(\n'
                '                                        if (state.paymentMethod == "card") "Google Pay / Κάρτα ✓" else "Google Pay / Κάρτα",\n'
                '                                        fontWeight = FontWeight.Bold,\n'
                '                                        color = FreshInk,\n'
                '                                    )\n'
                '                                    Text(\n'
                '                                        if (state.paymentMethod == "card") "Θα χρεωθείτε " + amt else "Visa · Mastercard · Google Pay",\n'
                '                                        style = MaterialTheme.typography.labelSmall,\n'
                '                                        color = FreshMuted,\n'
                '                                    )\n'
                '                                }\n'
                '                                if (state.paymentMethod == "card") {\n'
                '                                    Icon(Icons.Outlined.CheckCircle, contentDescription = null, tint = FreshGreen, modifier = Modifier.size(22.dp))\n'
                '                                } else {\n'
                '                                    Icon(Icons.Outlined.ChevronRight, contentDescription = null, tint = FreshMuted)\n'
                '                                }\n'
                '                            }\n'
                '                        }\n'
                '                        Surface(\n'
                '                            shape = RoundedCornerShape(14.dp),\n'
                '                            color = if (state.paymentMethod == "cash") FreshGreenSoft else Color.White,\n'
                '                            border = androidx.compose.foundation.BorderStroke(\n'
                '                                1.5.dp,\n'
                '                                if (state.paymentMethod == "cash") FreshGreen else FreshChip,\n'
                '                            ),\n'
                '                            modifier = Modifier\n'
                '                                .fillMaxWidth()\n'
                '                                .clickable {\n'
                '                                    onSetPayment("cash")\n'
                '                                    onSetTip(0.0)\n'
                '                                    tipText = "0"\n'
                '                                },\n'
                '                        ) {\n'
                '                            Row(\n'
                '                                Modifier.padding(horizontal = 14.dp, vertical = 12.dp),\n'
                '                                verticalAlignment = Alignment.CenterVertically,\n'
                '                            ) {\n'
                '                                Icon(Icons.Outlined.Wallet, contentDescription = null, tint = FreshInk)\n'
                '                                Spacer(Modifier.width(10.dp))\n'
                '                                Column(Modifier.weight(1f)) {\n'
                '                                    Text(\n'
                '                                        if (state.paymentMethod == "cash") "Μετρητά ✓" else "Μετρητά",\n'
                '                                        fontWeight = FontWeight.Bold,\n'
                '                                        color = FreshInk,\n'
                '                                    )\n'
                '                                    Text("Πληρωμή στον διανομέα", style = MaterialTheme.typography.labelSmall, color = FreshMuted)\n'
                '                                }\n'
                '                                if (state.paymentMethod == "cash") {\n'
                '                                    Icon(Icons.Outlined.CheckCircle, contentDescription = null, tint = FreshGreen, modifier = Modifier.size(22.dp))\n'
                '                                }\n'
                '                            }\n'
                '                        }\n'
                '                    }\n'
            )
            t = t[:i] + new_block + t[j:]
            print("payment patched")
        else:
            print("payment markers miss")
    t = t.replace(
        'else -> if (state.paymentMethod == "card") "Πλήρωσε με κάρτα · €" + "%.2f".format(state.grandTotal) else "Παράγγειλε ${state.cartCount} · €" + "%.2f".format(state.grandTotal)',
        'else -> if (state.paymentMethod == "card") "Πλήρωσε · €" + "%.2f".format(state.grandTotal) else "Παράγγειλε · €" + "%.2f".format(state.grandTotal)',
    )
    p.write_text(t)
    print("PAYMENT_OK")

def main():
    for s in [
        "scripts/patch_efood_ux_1_0_76.py",
        "scripts/patch_remove_double_eta_1_0_75.py",
        "scripts/patch_no_pending_store_alert.py",
        "scripts/patch_store_hours_fresh_1_0_74.py",
        "scripts/patch_store_customer_link_ux.py",
        "scripts/patch_competitor_ux_1_0_73.py",
        "scripts/patch_scrollable_modifier_picker_1_0_66.py",
        "scripts/patch_offer_pizza_pick_1_0_65.py",
        "scripts/patch_payment_retry_1_0_64.py",
        "scripts/patch_remove_km_limit_1_0_63.py",
        "scripts/patch_session_persist_1_0_62.py",
        "scripts/patch_admin_customer_col.py",
    ]:
        run(s)
    patch_payment()
    print("ALL10_OK")

if __name__ == "__main__":
    main()
