// Customer escape hatch for a card order that was never paid.
//
//   action = "cash"   → cancel the open Stripe PaymentIntent and send the order
//                       to the store as cash-on-delivery (no re-entry of the cart).
//   action = "cancel" → cancel the open PaymentIntent and cancel the order, so the
//                       customer is not blocked by an unpaid "pending" order.
//
// Safety: if Stripe says the PaymentIntent already succeeded (webhook not yet
// processed), we place the order as PAID instead — never switch a charged order
// to cash, never cancel it here.
import { createClient } from "npm:@supabase/supabase-js@2";
import { type StripeEnv, createStripeClient, resolveStripeEnv } from "../_shared/stripe.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const CANCELLABLE_PI = new Set([
  "requires_payment_method",
  "requires_confirmation",
  "requires_action",
]);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData?.user?.id) return json({ error: "Unauthorized" }, 401);
    const userId = userData.user.id;

    const body = await req.json().catch(() => ({}));
    const orderId = String(body?.orderId ?? "").trim();
    const action = String(body?.action ?? "").trim();
    if (!orderId) return json({ error: "Missing orderId" }, 400);
    if (action !== "cash" && action !== "cancel") return json({ error: "Invalid action" }, 400);

    const { data: order, error: loadErr } = await admin
      .from("orders")
      .select("id, customer_id, status, payment_method, payment_status, expected_charge_cents, total_amount, delivery_fee, tip_amount, stripe_payment_intent_id, stripe_environment")
      .eq("id", orderId)
      .maybeSingle();
    if (loadErr || !order) return json({ error: "Order not found" }, 404);
    if (order.customer_id !== userId) return json({ error: "Forbidden" }, 403);
    if (order.status !== "pending") {
      return json({ ok: true, status: order.status, skipped: "not pending" });
    }
    if (order.payment_method !== "card") {
      return json({ error: "Only unpaid card orders can be changed here" }, 400);
    }

    // 1) Make sure the customer was not charged, and close the PaymentIntent.
    if (order.stripe_payment_intent_id) {
      const env = resolveStripeEnv((order.stripe_environment as StripeEnv) || "live");
      const stripe = createStripeClient(env);
      const intent = await stripe.paymentIntents.retrieve(order.stripe_payment_intent_id);

      if (intent.status === "succeeded") {
        // Paid after all — place it as a paid card order.
        const paid = typeof intent.amount_received === "number" ? intent.amount_received : intent.amount;
        await admin
          .from("orders")
          .update({ status: "placed", payment_status: "paid", paid_amount_cents: paid })
          .eq("id", orderId)
          .eq("status", "pending");
        return json({ ok: true, status: "placed", payment_status: "paid", alreadyPaid: true });
      }
      if (intent.status === "processing" || intent.status === "requires_capture") {
        return json({ error: "Η πληρωμή με κάρτα βρίσκεται σε εξέλιξη. Περίμενε λίγα δευτερόλεπτα." }, 409);
      }
      if (CANCELLABLE_PI.has(intent.status)) {
        try {
          await stripe.paymentIntents.cancel(intent.id, { cancellation_reason: "abandoned" });
        } catch (e) {
          // Re-check: if it got paid in the meantime, stop.
          const again = await stripe.paymentIntents.retrieve(intent.id);
          if (again.status !== "canceled") {
            console.error("resolve-unpaid-order: cancel PI failed", e);
            return json({ error: "Δεν ήταν δυνατή η ακύρωση της πληρωμής κάρτας. Δοκίμασε ξανά." }, 409);
          }
        }
      }
      // status "canceled" → nothing to do.
    }

    // 2) Apply the customer's choice. Guarded by status='pending' so a racing
    //    webhook that already placed the order wins.
    if (action === "cash") {
      const { data: updated, error: updErr } = await admin
        .from("orders")
        .update({
          payment_method: "cash",
          payment_status: "cash",
          status: "placed",
        })
        .eq("id", orderId)
        .eq("status", "pending")
        .select("id, status")
        .maybeSingle();
      if (updErr) return json({ error: updErr.message }, 500);
      if (!updated) {
        const { data: now } = await admin.from("orders").select("status").eq("id", orderId).maybeSingle();
        return json({ ok: true, status: now?.status ?? "unknown", skipped: "changed meanwhile" });
      }
      try {
        await admin.rpc("enqueue_alert", {
          p_event_type: "new_order",
          p_severity: "info",
          p_title: "Νέα παραγγελία (μετρητά, από κάρτα)",
          p_body: `Order ${orderId.slice(0, 8)} · άλλαξε σε μετρητά`,
          p_data: { order_id: orderId },
          p_dedupe_key: `new_order_cash_switch:${orderId}`,
        });
      } catch {
        /* optional */
      }
      return json({ ok: true, status: updated.status, payment_method: "cash" });
    }

    const { data: cancelled, error: cancelErr } = await admin
      .from("orders")
      .update({ status: "cancelled" })
      .eq("id", orderId)
      .eq("status", "pending")
      .select("id, status")
      .maybeSingle();
    if (cancelErr) return json({ error: cancelErr.message }, 500);
    return json({ ok: true, status: cancelled?.status ?? "unknown" });
  } catch (e) {
    console.error("resolve-unpaid-order", e);
    return json({ error: e instanceof Error ? e.message : "Unknown error" }, 500);
  }
});
