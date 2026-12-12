#!/usr/bin/env python3
"""Wolt-like pay: Google Pay default + clearer CTAs + pay button + fix MainActivity Stripe errors."""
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
        'else -> if (state.paymentMethod == "card") "\u03a0\u03bb\u03ae\u03c1\u03c9\u03c3\u03b5 \u03bc\u03b5 \u03ba\u03ac\u03c1\u03c4\u03b1 \u00b7 \u20ac" + "%.2f".format(state.grandTotal) else "\u03a0\u03b1\u03c1\u03ac\u03b3\u03b3\u03b5\u03b9\u03bb\u03b5 \u00b7 \u20ac" + "%.2f".format(state.grandTotal)',
        'else -> if (state.paymentMethod == "card") "\u03a0\u03bb\u03ae\u03c1\u03c9\u03c3\u03b5 \u03bc\u03b5 Google Pay \u00b7 \u20ac" + "%.2f".format(state.grandTotal) else "\u03a0\u03b1\u03c1\u03ac\u03b3\u03b3\u03b5\u03b9\u03bb\u03b5 \u00b7 \u20ac" + "%.2f".format(state.grandTotal)',
    )
    # plain greek without escapes in case file has real unicode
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

    # Fix MainActivity Stripe error API (compile break)
    ma = Path("native-customer/app/src/main/java/com/freshdelivery/nativecustomer/MainActivity.kt")
    mt = ma.read_text()
    old = '''is PaymentSheetResult.Failed -> {
                    val err = result.error
                    val code = err.stripeErrorCode ?: err.code
                    val decline = err.declineCode
                    buildString {
                        append(err.localizedMessage ?: "Αποτυχία πληρωμής")
                        if (!code.isNullOrBlank()) append(" [$code]")
                        if (!decline.isNullOrBlank()) append(" ($decline)")
                    }
                }'''
    new = '''is PaymentSheetResult.Failed -> {
                    val err = result.error
                    err.localizedMessage ?: err.message ?: "Αποτυχία πληρωμής"
                }'''
    if old in mt:
        mt = mt.replace(old, new)
        print("mainactivity_stripe_fix")
    else:
        # looser replace
        if 'stripeErrorCode' in mt:
            import re
            mt2 = re.sub(
                r'is PaymentSheetResult\.Failed -> \{.*?\n                \}',
                new,
                mt,
                count=1,
                flags=re.S,
            )
            if mt2 != mt:
                mt = mt2
                print("mainactivity_stripe_fix_re")
            else:
                print("mainactivity_fix_miss")
        else:
            print("mainactivity_already_ok")
    ma.write_text(mt)
    print("WOLT_GPAY_OK")

if __name__ == "__main__":
    main()
