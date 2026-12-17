/**
 * process-refunds — drain pending card refunds and create a Stripe refund for
 * the charge back to the customer's card.
 *
 * The refunds row was enqueued by `refund_order(..., 'original')` or auto-cancel.
 * Unpaid PaymentIntents are marked complete with no Stripe call.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { corsHeaders } from "../_shared/cors.ts";
import { enqueueAlert } from "../_shared/alerts.ts";

function createStripeClient(env: Record<string, string>) {
  const key = env.STRIPE_SECRET_KEY ?? Deno.env.get("STRIPE_SECRET_KEY") ?? "";
  return {
    paymentIntents: {
      retrieve: async (id: string) => {
        const res = await fetch(`https://api.stripe.com/v1/payment_intents/${id}`, {
          headers: { Authorization: `Bearer ${key}` },
        });
        if (!res.ok) throw new Error(await res.text());
        return res.json();
      },
    },
    refunds: {
      create: async (
        body: Record<string, unknown>,
        opts?: { idempotencyKey?: string },
      ) => {
        const form = new URLSearchParams();
        for (const [k, v] of Object.entries(body)) {
          if (v == null) continue;
          if (typeof v === "object") {
            for (const [mk, mv] of Object.entries(v as Record<string, unknown>)) {
              form.set(`${k}[${mk}]`, String(mv));
            }
          } else {
            form.set(k, String(v));
          }
        }
        const res = await fetch("https://api.stripe.com/v1/refunds", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/x-www-form-urlencoded",
            ...(opts?.idempotencyKey ? { "Idempotency-Key": opts.idempotencyKey } : {}),
          },
          body: form,
        });
        if (!res.ok) throw new Error(await res.text());
        return res.json();
      },
    },
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const admin = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  );

  const { data: pending, error } = await admin.rpc("claim_pending_refunds", { p_limit: 20 });
  if (error) return json({ error: error.message }, 500);

  const rows = (pending ?? []) as Array<{
    id: string;
    order_id: string;
    stripe_payment_intent_id: string;
    amount: number;
    attempts: number;
  }>;

  let processed = 0;
  const errors: string[] = [];
  const env = Deno.env.toObject();

  for (const row of rows) {
    try {
      const cents = Math.round(Number(row.amount) * 100);
      if (!row.stripe_payment_intent_id || cents <= 0) {
        await complete(admin, row.id, null, false, "invalid refund row");
        continue;
      }

      const stripe = createStripeClient(env);
      const pi = await stripe.paymentIntents.retrieve(row.stripe_payment_intent_id);
      if (pi.status !== "succeeded" && !pi.latest_charge) {
        await complete(admin, row.id, null, false, "PaymentIntent was never charged — nothing to refund");
        continue;
      }
      const refund = await stripe.refunds.create(
        {
          payment_intent: row.stripe_payment_intent_id,
          amount: cents,
          reason: "requested_by_customer",
          metadata: { refundId: row.id, orderId: row.order_id },
        },
        { idempotencyKey: `refund_${row.id}` },
      );

      await complete(admin, row.id, refund.id, true, null);
      processed++;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      errors.push(msg.slice(0, 200));
      if (row.attempts >= 5) {
        await complete(admin, row.id, null, false, msg);
      } else {
        await admin
          .from("refunds")
          .update({ status: "pending", failure_message: msg.slice(0, 500) })
          .eq("id", row.id);
      }
      const quiet = /never charged|requires_payment_method|cannot be refunded|nothing to refund/i.test(msg);
      if (!quiet) {
        await enqueueAlert(admin, {
          event_type: "card_refund_failed",
          severity: "error",
          title: "Card refund failed",
          body: `Refund ${row.id.slice(0, 8)} for order ${row.order_id}: ${msg.slice(0, 300)}`,
          data: { refund_id: row.id, order_id: row.order_id },
          dedupe_key: `card_refund_failed:${row.id}`,
        });
      }
    }
  }

  return json({
    ok: true,
    drained: rows.length,
    processed,
    errors: errors.slice(0, 5),
  });
});

async function complete(
  admin: ReturnType<typeof createClient>,
  refundId: string,
  stripeRefundId: string | null,
  succeeded: boolean,
  errorMsg: string | null,
) {
  const { error } = await admin.rpc("complete_card_refund", {
    p_refund_id: refundId,
    p_stripe_refund_id: stripeRefundId,
    p_succeeded: succeeded,
    p_error: errorMsg,
  });
  if (error) console.error("complete_card_refund failed:", error.message);
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
