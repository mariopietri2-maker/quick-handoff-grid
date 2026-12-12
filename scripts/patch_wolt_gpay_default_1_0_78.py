#!/usr/bin/env python3
"""Wolt-like pay: Google Pay default + clearer CTAs + always show unpaid pay button."""
from pathlib import Path

def main():
    vm = Path("native-customer/app/src/main/java/com/freshdelivery/nativecustomer/ui/CustomerViewModel.kt")
    t = vm.read_text()
    t = t.replace('val paymentMethod: String = "cash",', 'val paymentMethod: String = "card",')
    vm.write_text(t)
    print("default_card")

    p = Path("native-customer/app/src/main/java/com/freshdelivery/nativecustomer/ui/CustomerShell.kt")
    s = p.read_text()
    s = s.replace(
        'else -> if (state.paymentMethod == "card") "Πλήρωσε με κάρτα · €" + "%.2f".format(state.grandTotal) else "Παράγγειλε · €" + "%.2f".format(state.grandTotal)',
        'else -> if (state.paymentMethod == "card") "Πλήρωσε με Google Pay · €" + "%.2f".format(state.grandTotal) else "Παράγγειλε · €" + "%.2f".format(state.grandTotal)',
    )
    s = s.replace(
        'Text("Πλήρωσε τώρα με κάρτα", fontWeight = FontWeight.Bold)',
        'Text("Πλήρωσε τώρα · Google Pay", fontWeight = FontWeight.Bold)',
    )
    s = s.replace(
        'Text("Πλήρωσε με κάρτα για να πάει στο κατάστημα.", color = FreshMuted, style = MaterialTheme.typography.bodySmall)',
        'Text("Πλήρωσε με Google Pay ή κάρτα για να πάει στο κατάστημα.", color = FreshMuted, style = MaterialTheme.typography.bodySmall)',
    )
    old_cond = 'if (order.order.status == "pending" && (order.order.payment_method == "card" || order.order.payment_status.isNullOrBlank())) {'
    new_cond = (
        'val needsPay = !isOrderPaid(order.order.payment_method, order.order.payment_status, order.order.status) &&\n'
        '                    (order.order.payment_method == "card" || order.order.status == "pending")\n'
        '                if (needsPay) {'
    )
    if old_cond in s:
        s = s.replace(old_cond, new_cond, 1)
        print("needsPay")
    s = s.replace("Πλήρωσε με κάρτα", "Πλήρωσε · Google Pay")
    p.write_text(s)
    print("WOLT_GPAY_OK")

if __name__ == "__main__":
    main()
