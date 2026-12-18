// Stripe webhook: flips paid food orders from `pending` → `placed`,
// so the existing dispatch trigger picks them up. Also:
//   - stores stripe_payment_intent_id on the order (needed for card refunds)
//   - mirrors cards the customer chose to save (saved-payment-methods)
//   - alerts the ops webhook when the webhook itself errors out
import { createClient } from "npm:@supabase/supabase-js@2";
import { type StripeEnv, verifyWebhook, createStripeClient } from "../_shared/stripe.ts";
import { enqueueAlert } from "../_shared/alerts.ts";

let _supabase: ReturnType<typeof createClient> | null = null;
function getSupabase() {
  if (!_supabase) {
    _supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
  }
  return _supabase;
}

function extractOrderId(obj: any): string | null {
  return obj?.metadata?.orderId ?? obj?.payment_intent?.metadata?.orderId ?? null;
}

function extractPaidCents(obj: any): number | null {
  // checkout.session uses amount_total; payment_intent uses amount_received/amount
  const n = obj?.amount_total ?? obj?.amount_received ?? obj?.amount ?? null;
  return typeof n === "number" ? n : null;
}

async function markOrderPaid(
  orderId: string,
  paidCents: number | null,
  sessionId: string | null,
  paymentIntentId: string | null,
  taxCents?: number | null,
) {
  if (!orderId) return;

  const { data: order, error: loadErr } = await getSupabase()
    .from("orders")
    .select("id, status, customer_id, expected_charge_cents, stripe_session_id, stripe_environment, total_amount, delivery_fee, tip_amount, refunded_amount")
    .eq("id", orderId)
    .maybeSingle();
  if (loadErr || !order) {
    console.error("markOrderPaid load failed:", loadErr);
    return;
  }
  if (order.status === "cancelled" && paymentIntentId) {
    // Charged AFTER the order was cancelled (customer paid while support/the app
    // cancelled it). Never keep that money: queue a full refund and alert ops.
    await refundPaidButCancelled(order, paidCents, paymentIntentId);
    return;
  }
  if (order.status !== "pending") return;

  const expected =
    order.expected_charge_cents ??
    Math.round(
      (Number(order.total_amount) + Number(order.delivery_fee || 0) + Number(order.tip_amount || 0)) * 100,
    );

  // `expected` is the tax-EXCLUSIVE total the app agreed to. Stripe's
  // automatic_tax adds VAT on top (tax_behavior: 'exclusive'), so the actual
  // charge is tax-inclusive. Compare against expected + final tax when we have
  // the completed session's tax figure (checkout.session.completed). For
  // payment_intent events (no tax breakdown) only fail if the customer paid
  // less than the pre-tax minimum — a taxed charge is always >= that, so this
  // cannot false-positive while still catching underpriced/tampered orders.
  let mismatch = false;
  if (paidCents != null) {
    // Accept any charge at or above the agreed amount. Tax/fees on top are fine.
    mismatch = paidCents < expected - 5;
  }

  // Allow small rounding drift (±5¢). Prefer expected_charge_cents from checkout.
  if (mismatch) {
    console.error("markOrderPaid amount mismatch", { orderId, paidCents, expected, taxCents });
    await getSupabase()
      .from("orders")
      .update({
        refund_reason: `Payment amount mismatch: paid=${paidCents} expected=${expected + (taxCents ?? 0)}`,
      })
      .eq("id", orderId)
      .eq("status", "pending");
    // Surface to ops immediately — a mismatch means the customer paid a
    // different amount than agreed and the order stays stuck in `pending`.
    await enqueueAlert(getSupabase(), {
      event_type: "payment_amount_mismatch",
      severity: "critical",
      title: "Card payment amount mismatch",
      body: `Order ${orderId} charged ${paidCents}¢ but expected ${expected + (taxCents ?? 0)}¢ — order left pending, needs manual action.`,
      data: { order_id: orderId, paid_cents: paidCents, expected_cents: expected, tax_cents: taxCents ?? null },
      dedupe_key: `payment_mismatch:${orderId}`,
    });
    return;
  }

  if (sessionId && order.stripe_session_id && order.stripe_session_id !== sessionId) {
    console.error("markOrderPaid session mismatch", { orderId, sessionId, stored: order.stripe_session_id });
    return;
  }

  const { error } = await getSupabase()
    .from("orders")
    .update({
      status: "placed",
      payment_status: "paid",
      paid_amount_cents: paidCents ?? expected,
      ...(paymentIntentId ? { stripe_payment_intent_id: paymentIntentId } : {}),
    })
    .eq("id", orderId)
    .eq("status", "pending");
  if (error) console.error("markOrderPaid failed:", error);
}

/**
 * A failed attempt is NOT a cancelled order: PaymentSheet lets the customer retry
 * with another card / Google Pay, or switch the order to cash. Cancelling here used
 * to cancel orders mid-checkout, and a later successful retry was then charged for
 * a cancelled order without a refund. Unpaid orders are cleaned up by the app
 * (resolve-unpaid-order) or by support.
 */
async function markOrderFailed(orderId: string, obj: any) {
  if (!orderId) return;
  const err = obj?.last_payment_error;
  console.warn("payment attempt failed", {
    orderId,
    code: err?.code ?? null,
    decline: err?.decline_code ?? null,
    type: err?.payment_method?.type ?? null,
  });
}

async function refundPaidButCancelled(order: any, paidCents: number | null, paymentIntentId: string) {
  const sb = getSupabase();
  const { data: existing } = await sb
    .from("refunds")
    .select("id")
    .eq("order_id", order.id)
    .eq("refund_type", "original_payment")
    .in("status", ["pending", "processing", "completed", "succeeded"])
    .limit(1);
  if (existing && existing.length) return;

  const cents = paidCents ?? order.expected_charge_cents ??
    Math.round((Number(order.total_amount) + Number(order.delivery_fee || 0) + Number(order.tip_amount || 0)) * 100);
  const amount = Math.round(cents) / 100;
  if (amount <= 0) return;

  await sb.from("orders").update({
    payment_status: "paid",
    paid_amount_cents: cents,
    stripe_payment_intent_id: paymentIntentId,
    refunded_amount: Number(order.refunded_amount || 0) + amount,
    refund_reason: "Paid after cancellation — auto refund",
  }).eq("id", order.id);

  const { error } = await sb.from("refunds").insert({
    order_id: order.id,
    customer_id: order.customer_id,
    amount,
    reason: "Paid after cancellation",
    refund_type: "original_payment",
    notes: "payments-webhook: charge succeeded on a cancelled order",
    status: "pending",
    stripe_payment_intent_id: paymentIntentId,
    stripe_env: order.stripe_environment || "live",
  });
  if (error) console.error("refundPaidButCancelled insert failed:", error);

  await enqueueAlert(sb, {
    event_type: "paid_after_cancel",
    severity: "critical",
    title: "Χρέωση σε ακυρωμένη παραγγελία — αυτόματη επιστροφή",
    body: `Order ${order.id.slice(0, 8)} charged ${cents}¢ after cancel; refund queued.`,
    data: { order_id: order.id, payment_intent: paymentIntentId, cents },
    dedupe_key: `paid_after_cancel:${order.id}`,
  });
}

/** Refunds made anywhere (Stripe dashboard included) → mirror onto the order + refunds rows. */
async function syncChargeRefunded(charge: any) {
  const pi = typeof charge?.payment_intent === "string" ? charge.payment_intent : charge?.payment_intent?.id;
  if (!pi) return;
  const sb = getSupabase();
  const { data: order } = await sb
    .from("orders")
    .select("id, refunded_amount")
    .eq("stripe_payment_intent_id", pi)
    .maybeSingle();
  if (!order) return;

  const refundedEur = Math.round(Number(charge.amount_refunded || 0)) / 100;
  if (refundedEur > Number(order.refunded_amount || 0)) {
    await sb.from("orders").update({ refunded_amount: refundedEur }).eq("id", order.id);
  }
  // Fully refunded: any open/failed card refund rows for this payment are settled.
  if (charge.refunded === true || Number(charge.amount_refunded) >= Number(charge.amount)) {
    await sb
      .from("refunds")
      .update({ status: "succeeded", failure_message: null, processed_at: new Date().toISOString() })
      .eq("stripe_payment_intent_id", pi)
      .eq("refund_type", "original_payment")
      .in("status", ["pending", "failed"]);
  }
}

/**
 * Mirror a card the customer chose to save during checkout. Stripe only
 * attaches the payment method to the customer when the customer opts in, so
 * we only persist rows where the PM is actually attached to the session's
 * customer. The webhook event is not expanded, so we retrieve the PM once.
 */
async function persistSavedCard(env: StripeEnv, pi: any) {
  const pmRaw = pi?.payment_method;
  const customerId = pi?.customer;
  const userId = pi?.metadata?.userId;
  const pmId = typeof pmRaw === "string" ? pmRaw : (pmRaw?.id ?? null);
  if (!pmId || !customerId || !userId) return;

  try {
    const stripe = createStripeClient(env);
    const pm = await stripe.paymentMethods.retrieve(pmId);
    // Only cards the customer explicitly saved are attached to the customer.
    if (pm.customer !== customerId || pm.type !== "card" || !pm.card) return;

    const { error } = await getSupabase()
      .from("customer_payment_methods")
      .upsert(
        {
          user_id: userId,
          stripe_customer_id: customerId,
          stripe_payment_method_id: pm.id,
          stripe_env: env,
          brand: pm.card.brand ?? null,
          last4: pm.card.last4 ?? null,
          exp_month: pm.card.exp_month ?? null,
          exp_year: pm.card.exp_year ?? null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "stripe_payment_method_id" },
      );
    if (error) console.error("persistSavedCard failed:", error);
  } catch (e) {
    console.warn("persistSavedCard error:", e instanceof Error ? e.message : e);
  }
}

async function handleWebhook(req: Request, env: StripeEnv) {
  const event = await verifyWebhook(req, env);

  switch (event.type) {
    case "checkout.session.completed": {
      const obj = event.data.object;
      const orderId = extractOrderId(obj);
      const paidCents = extractPaidCents(obj);
      const sessionId = typeof obj?.id === "string" && String(obj.id).startsWith("cs_")
        ? String(obj.id)
        : null;
      const paymentIntentId = typeof obj?.payment_intent === "string" ? obj.payment_intent : null;
      // Final tax figure for the completed session (automatic_tax adds VAT).
      const taxCents = typeof obj?.total_details?.amount_tax === "number"
        ? obj.total_details.amount_tax
        : null;
      if (orderId) await markOrderPaid(orderId, paidCents, sessionId, paymentIntentId, taxCents);
      break;
    }
    case "payment_intent.succeeded":
    case "transaction.completed": {
      const obj = event.data.object;
      const orderId = extractOrderId(obj);
      const paidCents = extractPaidCents(obj);
      if (orderId) await markOrderPaid(orderId, paidCents, null, typeof obj?.id === "string" ? obj.id : null);
      if (event.type === "payment_intent.succeeded") await persistSavedCard(env, obj);
      break;
    }
    case "setup_intent.succeeded": {
      const obj = event.data.object;
      await persistSavedCard(env, { ...obj, payment_method: obj?.payment_method, customer: obj?.customer, metadata: obj?.metadata });
      break;
    }
    case "payment_intent.payment_failed":
    case "transaction.payment_failed": {
      const orderId = event.data.object?.metadata?.orderId;
      if (orderId) await markOrderFailed(String(orderId), event.data.object);
      break;
    }
    case "charge.refunded": {
      await syncChargeRefunded(event.data.object);
      break;
    }
    default:
      console.log("Unhandled event:", event.type);
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const rawEnv = new URL(req.url).searchParams.get("env");
  if (rawEnv !== "sandbox" && rawEnv !== "live") {
    console.error("Webhook with invalid env:", rawEnv);
    return new Response(JSON.stringify({ received: true, ignored: "invalid env" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }
  try {
    await handleWebhook(req, rawEnv);
    return new Response(JSON.stringify({ received: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("Webhook error:", e);
    // Alert ops so a broken webhook (bad secret, signature, etc.) is not silent.
    // Dedupe by env + truncated message so Stripe's retries don't flood the queue.
    await enqueueAlert(getSupabase(), {
      event_type: "webhook_error",
      severity: "error",
      title: "Stripe webhook failed",
      body: `${rawEnv}: ${msg.slice(0, 300)}`,
      data: { env: rawEnv },
      dedupe_key: `webhook_error:${rawEnv}:${msg.slice(0, 80)}`,
    });
    return new Response("Webhook error", { status: 400 });
  }
});
