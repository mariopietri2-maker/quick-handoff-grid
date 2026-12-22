/**
 * Automatic store payouts: runs every day from cron. Monthly mode (default) pays each
 * connected store its wallet balance once per calendar month from `store_payout_day`;
 * interval mode pays once `store_payout_interval_days` have passed since its last payout.
 * Stores with payout_statement_required = false are paid without an Epsilon statement first. An admin can also press "Run now"
 * (body.force = true pays every store that is owed money, ignoring the interval).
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
import { epsilonReady, loadEpsilonCfg, sendEpsilonDocument, type EpsilonCfg } from "../_shared/epsilon.ts";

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
    .select("store_auto_payouts_enabled, store_payout_min, store_payout_statement_required, store_payout_interval_days, store_payout_schedule, store_payout_day")
    .eq("id", 1)
    .maybeSingle();
  if (!isManual && !settings?.store_auto_payouts_enabled) {
    return json({ ok: true, skipped: "auto payouts are switched off in admin" });
  }
  const minPayout = Number(settings?.store_payout_min ?? 10);
  const intervalDays = Math.max(1, Number(settings?.store_payout_interval_days ?? 10));
  const schedule = String(settings?.store_payout_schedule ?? "semimonthly");
  const monthly = schedule === "monthly" || schedule === "semimonthly";
  const payoutDay = Math.min(28, Math.max(1, Number(settings?.store_payout_day ?? 1)));
  const force = isManual && Boolean(body.force);
  // Epsilon payout statement must be issued before any money moves (admin switch).
  const statementRequired = settings?.store_payout_statement_required !== false;
  const epsilon = statementRequired ? await loadEpsilonCfg(admin) : null;
  const athensDay = Number(new Date().toLocaleDateString("en-GB", { day: "numeric", timeZone: "Europe/Athens" }));

  const stripe = createStripeClient("live");
  const { data: stores } = await admin
    .from("stores")
    .select("id, name, legal_name, afm, doy, address, stripe_account_id, payout_statement_required, payout_method")
    .not("stripe_account_id", "is", null);

  // Platform money actually available to send (EUR, cents).
  const balance = await stripe.balance.retrieve();
  let availableCents = (balance.available ?? [])
    .filter((b) => b.currency === "eur")
    .reduce((s, b) => s + b.amount, 0);

  // One payout (and one statement) per store per day; the interval decides which day.
  const period = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Athens" });
  // Current pay window as period_key bounds: the month, or its half (1st–15th, 16th–end).
  const ym = period.slice(0, 7);
  const [yy, mm] = ym.split("-").map(Number);
  const nextMonth = `${mm === 12 ? yy + 1 : yy}-${String(mm === 12 ? 1 : mm + 1).padStart(2, "0")}-01`;
  const secondHalf = schedule === "semimonthly" && athensDay >= 16;
  const windowStart = secondHalf ? `${ym}-16` : `${ym}-01`;
  const windowEnd = schedule === "semimonthly" && !secondHalf ? `${ym}-16` : nextMonth;
  const windowDayStart = secondHalf ? 16 : schedule === "semimonthly" ? 1 : payoutDay;
  const results: Record<string, unknown>[] = [];

  for (const s of stores ?? []) {
    if (s.payout_method === "manual") {
      results.push({ store: s.name, status: "manual" });
      continue;
    }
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

    // Every N days: skip stores paid recently.
    if (!force && monthly) {
      // Monthly: once per calendar month (Athens), from the payout day on; retried daily until it goes through.
      if (athensDay < windowDayStart) {
        results.push({ store: s.name, status: "not_due", next_in_days: windowDayStart - athensDay });
        continue;
      }
      const { data: thisWindow } = await admin
        .from("store_payouts")
        .select("id")
        .eq("store_id", s.id)
        .neq("status", "failed")
        .gte("period_key", windowStart)
        .lt("period_key", windowEnd)
        .limit(1)
        .maybeSingle();
      if (thisWindow) {
        results.push({ store: s.name, status: "not_due" });
        continue;
      }
    } else if (!force) {
      const { data: lastPayout } = await admin
        .from("store_payouts")
        .select("created_at")
        .eq("store_id", s.id)
        .neq("status", "failed")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (lastPayout?.created_at) {
        const days = (Date.now() - new Date(lastPayout.created_at).getTime()) / 86400000;
        if (days < intervalDays - 0.5) {
          results.push({ store: s.name, status: "not_due", next_in_days: Math.ceil(intervalDays - days) });
          continue;
        }
      }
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
    // Payout statement through Epsilon, BEFORE the transfer. If it can't be issued,
    // this store's money is held (nothing is debited) and the admin is alerted.
    let statementId: string | null = null;
    if (statementRequired && s.payout_statement_required !== false) {
      const st = await ensureStatement(admin, epsilon, s, period, owed / 100, dryRun);
      if (!st.ok) {
        results.push({ store: s.name, status: "held_no_statement", amount: owed / 100, error: st.error });
        continue;
      }
      statementId = st.id;
    }

    if (dryRun) {
      results.push({ store: s.name, status: "would_pay", amount: owed / 100 });
      availableCents -= owed;
      continue;
    }

    const { data: begun, error: beginErr } = await admin.rpc("begin_store_payout", { p_store_id: s.id, p_period: period });
    const row = Array.isArray(begun) ? begun[0] : begun;
    if (beginErr || !row?.payout_id) {
      results.push({ store: s.name, status: beginErr ? "error" : "already_paid_today", error: beginErr?.message });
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
      if (statementId) {
        await admin.from("store_payout_statements").update({ payout_id: row.payout_id, updated_at: new Date().toISOString() }).eq("id", statementId);
      }
      availableCents -= cents;
      results.push({ store: s.name, status: "paid", amount: cents / 100, transfer: transfer.id });
    } catch (e) {
      await admin.rpc("fail_store_payout", { p_payout_id: row.payout_id, p_error: errMsg(e) });
      results.push({ store: s.name, status: "failed", amount: cents / 100, error: errMsg(e) });
    }
  }

  const failed = results.filter((r) => r.status === "failed" || r.status === "account_error" || r.status === "held_no_statement");
  if (failed.length && !dryRun) {
    await enqueueAlert(admin, {
      event_type: "store_payout_failed",
      severity: "error",
      title: "Fresh2GO: αποτυχία πληρωμής καταστήματος",
      body: failed.map((f) => `${f.store}: ${f.error ?? f.status}`).join("\n"),
      dedupe_key: `store_payout_failed:${isoWeekKey(new Date())}`,
    }).catch(() => {});
  }

  // Stores paid by bank transfer: remind the admin once a month, from the payout day on.
  if (!dryRun && monthly && athensDay >= windowDayStart) {
    const { data: manualStores } = await admin
      .from("stores")
      .select("id, name")
      .eq("payout_method", "manual")
      .eq("is_active", true);
    const due: string[] = [];
    for (const m of manualStores ?? []) {
      const { data: w } = await admin.from("store_wallets").select("available_balance").eq("store_id", m.id).maybeSingle();
      const owed = Number(w?.available_balance ?? 0);
      if (owed < Math.max(minPayout, 1)) continue;
      const { data: paid } = await admin.from("store_payouts").select("id").eq("store_id", m.id).neq("status", "failed")
        .gte("period_key", windowStart).lt("period_key", windowEnd).limit(1).maybeSingle();
      if (paid) continue;
      due.push(`${String(m.name ?? "").trim()}: €${owed.toFixed(2)}`);
      results.push({ store: m.name, status: "manual_due", amount: owed });
    }
    if (due.length) {
      await enqueueAlert(admin, {
        event_type: "store_manual_payout_due",
        severity: "warn",
        title: "Fresh2GO: πλήρωσε τα καταστήματα με μεταφορά",
        body: `${due.join("\n")}\nΜετά: admin → Οικονομικά → Πληρωμές καταστημάτων → «Καταχώριση πληρωμής που έκανα».`,
        dedupe_key: `store_manual_payout_due:${windowStart}`,
      }).catch(() => {});
    }
  }

  // Stores whose cash-order commission is more than their card money: they owe Fresh2GO.
  // It is taken from their next card money automatically; the admin is told once per pay window.
  if (!dryRun && monthly && athensDay >= windowDayStart) {
    const { data: negative } = await admin
      .from("store_wallets")
      .select("store_id, available_balance, stores!inner(name, is_active)")
      .lt("available_balance", -0.005)
      .eq("stores.is_active", true);
    const owing = (negative ?? []).map((w: any) => `${String(w.stores?.name ?? "").trim()}: €${Math.abs(Number(w.available_balance)).toFixed(2)}`);
    if (owing.length) {
      for (const w of negative ?? []) results.push({ store: (w as any).stores?.name, status: "owes_platform", amount: Number((w as any).available_balance) });
      await enqueueAlert(admin, {
        event_type: "store_owes_platform",
        severity: "warn",
        title: "Fresh2GO: καταστήματα οφείλουν προμήθεια",
        body: `${owing.join("\n")}\nΑπό παραγγελίες με μετρητά. Αφαιρείται αυτόματα από τις επόμενες πληρωμές με κάρτα.`,
        dedupe_key: `store_owes_platform:${windowStart}`,
      }).catch(() => {});
    }
  }

  return json({ ok: true, period, dry_run: dryRun, results });
});

type StoreInfo = { id: string; name: string | null; legal_name?: string | null; afm?: string | null; doy?: string | null; address?: string | null };

/**
 * Builds this payout's statement (all wallet movements since the last issued
 * statement) and issues it through Epsilon. Reuses an already-issued statement for
 * the same day if the amount still matches. Dry runs build it but do not issue.
 */
async function ensureStatement(
  // deno-lint-ignore no-explicit-any
  admin: any,
  cfg: EpsilonCfg | null,
  store: StoreInfo,
  period: string,
  amount: number,
  dryRun: boolean,
): Promise<{ ok: true; id: string | null } | { ok: false; error: string }> {
  const { data: existing } = await admin
    .from("store_payout_statements")
    .select("id, status, amount")
    .eq("store_id", store.id)
    .eq("period_key", period)
    .maybeSingle();
  if (existing?.status === "issued") {
    if (Math.abs(Number(existing.amount) - amount) < 0.005) return { ok: true, id: existing.id };
    return { ok: false, error: `statement already issued today for €${Number(existing.amount).toFixed(2)}, balance is now €${amount.toFixed(2)}` };
  }
  if (!epsilonReady(cfg)) {
    return { ok: false, error: "Epsilon is not switched on (admin → Epsilon Τιμολόγηση)" };
  }

  // Movements since the last issued statement.
  const { data: last } = await admin
    .from("store_payout_statements")
    .select("period_to")
    .eq("store_id", store.id)
    .eq("status", "issued")
    .order("period_to", { ascending: false })
    .limit(1)
    .maybeSingle();
  const periodFrom: string | null = last?.period_to ?? null;
  const periodTo = new Date().toISOString();
  let q = admin
    .from("store_wallet_ledger")
    .select("created_at, type, amount, description, order_id")
    .eq("store_id", store.id)
    .neq("type", "payout")
    .lte("created_at", periodTo)
    .order("created_at", { ascending: true })
    .limit(2000);
  if (periodFrom) q = q.gt("created_at", periodFrom);
  const { data: rows } = await q;
  const ledger = (rows ?? []) as { created_at: string; type: string; amount: number; description: string | null; order_id: string | null }[];

  const orderIds = [...new Set(ledger.map((r) => r.order_id).filter(Boolean))] as string[];
  const refs: Record<string, string> = {};
  if (orderIds.length) {
    const { data: ords } = await admin.from("orders").select("id, store_order_number").in("id", orderIds);
    for (const o of ords ?? []) refs[o.id] = o.store_order_number != null ? `#${String(o.store_order_number).padStart(4, "0")}` : String(o.id).slice(0, 8);
  }
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const sum = (f: (t: string, a: number) => boolean) => r2(ledger.filter((r) => f(r.type, Number(r.amount))).reduce((x, r) => x + Number(r.amount), 0));
  const totals = {
    food: sum((t) => t === "order_earning"),
    tips: sum((t) => t === "tip"),
    charges: sum((t, a) => t !== "order_earning" && t !== "tip" && a < 0),
    other: sum((t, a) => t !== "order_earning" && t !== "tip" && a >= 0),
    payout: r2(amount),
  };
  const lines = ledger.map((r, i) => ({
    line: i + 1,
    date: r.created_at,
    order: r.order_id ? refs[r.order_id] ?? null : null,
    type: r.type === "tip" ? "tip" : r.type === "order_earning" ? "sale_share" : r.amount < 0 ? "charge" : "adjustment",
    description: r.description ?? r.type,
    amount: r2(Number(r.amount)),
    vatRate: r.type === "tip" ? 0 : null,
  }));

  const { data: saved, error: saveErr } = await admin
    .from("store_payout_statements")
    .upsert({
      store_id: store.id, period_key: period, period_from: periodFrom, period_to: periodTo,
      amount: r2(amount), totals, lines, status: "pending", error: null, updated_at: periodTo,
    }, { onConflict: "store_id,period_key" })
    .select("id")
    .single();
  if (saveErr || !saved) return { ok: false, error: saveErr?.message ?? "could not save statement" };
  if (dryRun) return { ok: true, id: saved.id };

  const settings = (cfg!.settings ?? {}) as Record<string, unknown>;
  const payload = {
    documentType: "payout_statement",
    environment: cfg!.environment ?? "sandbox",
    companyId: cfg!.company_id ?? null,
    branchId: cfg!.branch_id ?? null,
    series: (settings["statement_series"] as string | undefined) ?? cfg!.document_series ?? null,
    currency: "EUR",
    period: { key: period, from: periodFrom, to: periodTo },
    counterpart: { storeId: store.id, name: store.legal_name || store.name, afm: store.afm ?? null, doy: store.doy ?? null, address: store.address ?? null },
    totals,
    lines,
    reference: `payout-${store.id}-${period}`,
  };
  const path = typeof settings["statement_path"] === "string" && settings["statement_path"] ? String(settings["statement_path"]) : "/documents/statements";
  const res = await sendEpsilonDocument(cfg!, path, payload, `${period}-${store.id.slice(0, 6)}`);
  if (!res.ok) {
    await admin.from("store_payout_statements").update({ status: "failed", error: res.error.slice(0, 500), payload, updated_at: new Date().toISOString() }).eq("id", saved.id);
    return { ok: false, error: res.error };
  }
  await admin.from("store_payout_statements").update({
    status: "issued", error: null, payload: { ...payload, dryRun: res.dryRun },
    number: res.number, fiscal_mark: res.mark, fiscal_uid: res.uid, fiscal_qr: res.qr,
    issued_at: new Date().toISOString(), updated_at: new Date().toISOString(),
  }).eq("id", saved.id);
  return { ok: true, id: saved.id };
}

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
