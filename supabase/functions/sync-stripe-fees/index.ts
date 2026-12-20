/**
 * sync-stripe-fees — read the real Stripe fee of each paid card order and save it
 * (orders.stripe_fee). For stores on card_fee_mode = 'stripe_actual' the store is then
 * charged exactly that fee ("Χρέωση κάρτας (Stripe)") via record_stripe_fee().
 *
 * Runs from cron every 15 minutes. Auth: CRON_SECRET or service-role bearer.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.101.1";
import { hasCronSecret } from "../_shared/auth.ts";
import { type StripeEnv, createStripeClient } from "../_shared/stripe.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const auth = req.headers.get("Authorization") ?? "";
  const bearer = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!hasCronSecret(req) && !(serviceKey && bearer === serviceKey)) {
    return json({ error: "unauthorized" }, 401);
  }
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey);

  const since = new Date(Date.now() - 45 * 24 * 3600 * 1000).toISOString();
  const { data: rows, error } = await admin
    .from("orders")
    .select("id, stripe_payment_intent_id, stripe_environment")
    .eq("payment_method", "card")
    .eq("payment_status", "paid")
    .is("stripe_fee", null)
    .not("stripe_payment_intent_id", "is", null)
    .gte("created_at", since)
    .order("created_at", { ascending: true })
    .limit(25);
  if (error) return json({ error: error.message }, 500);

  let saved = 0;
  const errors: string[] = [];
  for (const o of rows ?? []) {
    try {
      const env: StripeEnv = o.stripe_environment === "sandbox" ? "sandbox" : "live";
      const stripe = createStripeClient(env);
      const pi = await stripe.paymentIntents.retrieve(o.stripe_payment_intent_id as string, {
        expand: ["latest_charge.balance_transaction"],
      });
      // deno-lint-ignore no-explicit-any
      const bt = (pi.latest_charge as any)?.balance_transaction;
      if (!bt || typeof bt !== "object" || typeof bt.fee !== "number") continue; // not settled yet
      const fee = Math.round(bt.fee) / 100;
      const { error: e2 } = await admin.rpc("record_stripe_fee", { p_order_id: o.id, p_fee: fee });
      if (e2) throw new Error(e2.message);
      saved++;
    } catch (e) {
      errors.push(`${String(o.id).slice(0, 8)}: ${e instanceof Error ? e.message : String(e)}`.slice(0, 200));
    }
  }
  return json({ ok: true, checked: rows?.length ?? 0, saved, errors });
});
