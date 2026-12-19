/**
 * Weekly automatic store payouts: each connected store's wallet balance is sent
 * to its Stripe account with a Transfer. Runs from cron (CRON_SECRET / service
 * key) or when an admin presses "Run now".
 *
 * Safety: the wallet is debited first (begin_store_payout), the transfer uses the
 * payout id as idempotency key, and any Stripe refusal puts the money back
 * (fail_store_payout). Never sends more than the platform's available balance.
 *
 * POST { dry_run?: boolean }
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.101.1";
import { getAuthedUser, hasCronSecret } from "../_shared/auth.ts";
import { createStripeClient } from "../_shared/stripe.ts";
import { enqueueAlert } from "../_shared/alerts.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const auth = req.headers.get("Authorization") ?? "";
  const bearer = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  const isService = Boolean(serviceKey) && bearer === serviceKey;
  let isManual = false;
  if (!hasCronSecret(req) && !isService) {
    const user = await getAuthedUser(req);
    if (!user?.isAdmin) return json({ error: "unauthorized" }, 401);
    isManual = true;
  }

  const body = await req.json().catch(() => ({}));
  const dryRun = Boolean(body.dry_run);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey);

  const { data: settings } = await admin
    .from("platform_settings")
    .select("store_auto_payouts_enabled, store_payout_min")
    .eq("id", 1)
    .maybeSingle();
  if (!isManual && !settings?.store_auto_payouts_enabled) {
    return json({ ok: true, skipped: "auto payouts are switched off in admin" });
  }
  const minPayout = Number(settings?.store_payout_min ?? 10);

  const stripe = createStripeClient("live");
  const { data: stores } = await admin
    .from("stores")
    .select("id, name, stripe_account_id")
    .not("stripe_account_id", "is", null);

  // Platform money actually available to send (EUR, cents).
  const balance = await stripe.balance.retrieve();
  let availableCents = (balance.available ?? [])
    .filter((b) => b.currency === "eur")
    .reduce((s, b) => s + b.amount, 0);

  const period = isoWeekKey(new Date());
  const results: Record<string, unknown>[] = [];

  for (const s of stores ?? []) {
    // Refresh the store's Stripe status first.
    let ready = false;
    try {
      const acct = await stripe.accounts.retrieve(s.stripe_account_id!);
      ready = Boolean(acct.payouts_enabled && acct.capabilities?.transfers === "active");
      await admin
        .from("stores")
        .update({ stripe_payouts_enabled: ready, stripe_details_submitted: Boolean(acct.details_submitted) })
        .eq("id", s.id);
    } catch (e) {
      results.push({ store: s.name, status: "account_error", error: errMsg(e) });
      continue;
    }
    if (!ready) {
      results.push({ store: s.name, status: "onboarding_incomplete" });
      continue;
    }

    const { data: wallet } = await admin.from("store_wallets").select("available_balance").eq("store_id", s.id).maybeSingle();
    const owed = Math.round(Number(wallet?.available_balance ?? 0) * 100);
    if (owed < Math.max(minPayout, 1) * 100) {
      results.push({ store: s.name, status: "below_minimum", amount: owed / 100 });
      continue;
    }
    if (owed > availableCents) {
      results.push({ store: s.name, status: "waiting_for_stripe_funds", amount: owed / 100, available: availableCents / 100 });
      continue;
    }
    if (dryRun) {
      results.push({ store: s.name, status: "would_pay", amount: owed / 100 });
      availableCents -= owed;
      continue;
    }

    const { data: begun, error: beginErr } = await admin.rpc("begin_store_payout", { p_store_id: s.id, p_period: period });
    const row = Array.isArray(begun) ? begun[0] : begun;
    if (beginErr || !row?.payout_id) {
      results.push({ store: s.name, status: beginErr ? "error" : "already_paid_this_week", error: beginErr?.message });
      continue;
    }
    const cents = Math.round(Number(row.amount) * 100);
    try {
      const transfer = await stripe.transfers.create(
        {
          amount: cents,
          currency: "eur",
          destination: s.stripe_account_id!,
          description: `Fresh2GO πληρωμή ${period} · ${s.name ?? ""}`.trim(),
          metadata: { storeId: s.id, payoutId: row.payout_id, period },
        },
        { idempotencyKey: `store-payout-${row.payout_id}` },
      );
      await admin.rpc("finish_store_payout", { p_payout_id: row.payout_id, p_transfer_id: transfer.id });
      availableCents -= cents;
      results.push({ store: s.name, status: "paid", amount: cents / 100, transfer: transfer.id });
    } catch (e) {
      await admin.rpc("fail_store_payout", { p_payout_id: row.payout_id, p_error: errMsg(e) });
      results.push({ store: s.name, status: "failed", amount: cents / 100, error: errMsg(e) });
    }
  }

  const failed = results.filter((r) => r.status === "failed" || r.status === "account_error");
  if (failed.length && !dryRun) {
    await enqueueAlert(admin, {
      event_type: "store_payout_failed",
      severity: "error",
      title: "Fresh2GO: αποτυχία πληρωμής καταστήματος",
      body: failed.map((f) => `${f.store}: ${f.error ?? f.status}`).join("\n"),
      dedupe_key: `store_payout_failed:${period}`,
    }).catch(() => {});
  }

  return json({ ok: true, period, dry_run: dryRun, results });
});

function isoWeekKey(d: Date): string {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
