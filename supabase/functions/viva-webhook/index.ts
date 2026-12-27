/**
 * Viva Wallet payment messages: closed.
 *
 * Viva is not in use (no order was ever paid with it). The old version marked an order as paid without
 * checking who sent the message, so anyone who knew an order number could have had it accepted unpaid.
 * If Viva is ever switched on, confirm each payment with Viva's own API (order code, amount, status)
 * before touching the order.
 */
Deno.serve(() =>
  new Response(JSON.stringify({ error: "viva_not_in_use" }), {
    status: 410,
    headers: { "Content-Type": "application/json" },
  })
);
