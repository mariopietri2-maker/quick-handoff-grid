#!/usr/bin/env python3
"""Fix: after Stripe success, confirm the correct order id (not lost trackingOrder)."""
from pathlib import Path
p = Path("native-customer/app/src/main/java/com/freshdelivery/nativecustomer/ui/CustomerViewModel.kt")
v = p.read_text(encoding="utf-8")
if "pendingPayOrderId" in v and "paymentSheetRequest?.orderId" in v:
    print("already_patched")
    raise SystemExit(0)

if "pendingPayOrderId" not in v:
    v = v.replace(
        "    private var storesCacheAtMs: Long = 0L",
        "    /** Last order waiting for Stripe PaymentSheet — never lose this when trackingOrder is null. */\n    private var pendingPayOrderId: String? = null\n    private var storesCacheAtMs: Long = 0L",
        1,
    )

if "pendingPayOrderId = orderId" not in v:
    v = v.replace(
        """            _state.value = _state.value.copy(
                busy = true,
                paymentSheetRequest = PaymentSheetRequest(
                    orderId = orderId,
                    clientSecret = p.paymentIntentClientSecret,
                    publishableKey = p.publishableKey,
                    ephemeralKey = p.ephemeralKey,
                    customerId = p.customerId,
                ),
                info = "Ολοκλήρωσε την πληρωμή στο παράθυρο Stripe…",
            )""",
        """            pendingPayOrderId = orderId
            _state.value = _state.value.copy(
                busy = true,
                paymentSheetRequest = PaymentSheetRequest(
                    orderId = orderId,
                    clientSecret = p.paymentIntentClientSecret,
                    publishableKey = p.publishableKey,
                    ephemeralKey = p.ephemeralKey,
                    customerId = p.customerId,
                ),
                info = "Ολοκλήρωσε την πληρωμή στο παράθυρο Stripe…",
            )""",
        1,
    )

old = """    fun onPaymentSheetResult(success: Boolean, message: String?) {
        clearPaymentSheetRequest()
        _state.value = _state.value.copy(busy = false)
        if (success) {
            refreshSavedCards()
            _state.value = _state.value.copy(
                info = "Πληρώθηκε ✓ — στέλνουμε την παραγγελία στο κατάστημα…",
                busy = true,
            )
            val orderId = _state.value.trackingOrder?.order?.id
            viewModelScope.launch {
                if (!orderId.isNullOrBlank()) {
                    repeat(4) {
                        val ok = runCatching { repo.confirmCardPayment(orderId) }.getOrDefault(false)
                        refreshOrders()
                        val stillPending = _state.value.orders.any {
                            it.order.id == orderId && it.order.status == "pending"
                        }
                        if (ok && !stillPending) return@launch
                        kotlinx.coroutines.delay(700)
                    }
                }
                refreshSavedCards()
                refreshOrders()
                _state.value = _state.value.copy(
                    busy = false,
                    info = "Πληρώθηκε ✓ Η παραγγελία στάλθηκε στο κατάστημα.",
                )
            }
        } else if (!message.isNullOrBlank()) {"""

new = """    fun onPaymentSheetResult(success: Boolean, message: String?) {
        // Capture order id BEFORE clearing the sheet request (main bug: trackingOrder can be null).
        val orderId = _state.value.paymentSheetRequest?.orderId
            ?: pendingPayOrderId
            ?: _state.value.trackingOrder?.order?.id
        clearPaymentSheetRequest()
        _state.value = _state.value.copy(busy = false)
        if (success) {
            refreshSavedCards()
            _state.value = _state.value.copy(
                info = "Πληρώθηκε ✓ — στέλνουμε την παραγγελία στο κατάστημα…",
                busy = true,
            )
            viewModelScope.launch {
                if (!orderId.isNullOrBlank()) {
                    var confirmed = false
                    repeat(8) {
                        val ok = runCatching { repo.confirmCardPayment(orderId) }.getOrDefault(false)
                        refreshOrders()
                        val stillPending = _state.value.orders.any {
                            it.order.id == orderId && it.order.status == "pending"
                        }
                        if (ok && !stillPending) {
                            confirmed = true
                            pendingPayOrderId = null
                            return@launch
                        }
                        kotlinx.coroutines.delay(900)
                    }
                    if (!confirmed) {
                        android.util.Log.w("PaySheet", "confirm slow for $orderId — left for webhook/retry")
                    }
                }
                refreshSavedCards()
                refreshOrders()
                _state.value = _state.value.copy(
                    busy = false,
                    info = "Πληρώθηκε ✓ Η παραγγελία στάλθηκε στο κατάστημα.",
                )
            }
        } else if (!message.isNullOrBlank()) {"""

if old not in v:
    print("MISS onPaymentSheetResult")
    raise SystemExit(1)
v = v.replace(old, new, 1)
p.write_text(v, encoding="utf-8")
print("patched_ok")
