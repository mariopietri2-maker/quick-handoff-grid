/**
 * Stripe Connect onboarding for stores (Express accounts, Greece).
 * Store owner (or admin) only.
 *
 * POST { store_id, action: 'onboard' | 'status' | 'dashboard' }
 *   onboard   -> creates the connected account if needed, returns { url } (Stripe-hosted form)
 *   status    -> refreshes { connected, payouts_enabled, details_submitted }
 *   dashboard -> returns { url } to the store's Stripe Express dashboard
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.101.1";
import { getAuthedUser, unauthorized } from "../_shared/auth.ts";
import { createStripeClient } from "../_shared/stripe.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const RETURN_URL = "https://fresh2go.gr/store?tab=settings&stripe=done";
const REFRESH_URL = "https://fresh2go.gr/store?tab=settings&stripe=retry";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const user = await getAuthedUser(req);
  if (!user) return unauthorized(corsHeaders);

  const body = await req.json().catch(() => ({}));
  const storeId = String(body.store_id ?? "");
  const action = String(body.action ?? "status");
  if (!storeId) return json({ error: "store_id required" }, 400);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: store } = await admin
    .from("stores")
    .select("id, name, owner_id, stripe_account_id")
    .eq("id", storeId)
    .maybeSingle();
  if (!store) return json({ error: "store not found" }, 404);
  if (store.owner_id !== user.id && !user.isAdmin) return json({ error: "forbidden" }, 403);

  try {
    const stripe = createStripeClient("live");
    let accountId: string | null = store.stripe_account_id;

    if (action === "onboard") {
      if (!accountId) {
        const account = await stripe.accounts.create({
          type: "express",
          country: "GR",
          email: user.email ?? undefined,
          capabilities: { transfers: { requested: true } },
          business_profile: { name: store.name ?? undefined, mcc: "5812" },
          metadata: { storeId: store.id },
        });
        accountId = account.id;
        await admin.from("stores").update({ stripe_account_id: accountId }).eq("id", store.id);
      }
      const link = await stripe.accountLinks.create({
        account: accountId,
        type: "account_onboarding",
        return_url: RETURN_URL,
        refresh_url: REFRESH_URL,
      });
      return json({ url: link.url });
    }

    if (!accountId) return json({ connected: false, payouts_enabled: false, details_submitted: false });

    if (action === "dashboard") {
      const login = await stripe.accounts.createLoginLink(accountId);
      return json({ url: login.url });
    }

    const acct = await stripe.accounts.retrieve(accountId);
    const transfersActive = acct.capabilities?.transfers === "active";
    const payoutsEnabled = Boolean(acct.payouts_enabled && transfersActive);
    const detailsSubmitted = Boolean(acct.details_submitted);
    await admin
      .from("stores")
      .update({ stripe_payouts_enabled: payoutsEnabled, stripe_details_submitted: detailsSubmitted })
      .eq("id", store.id);
    return json({
      connected: true,
      payouts_enabled: payoutsEnabled,
      details_submitted: detailsSubmitted,
      requirements_due: acct.requirements?.currently_due?.length ?? 0,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    // Most common first-time cause: Connect not enabled on the platform account.
    const hint = /connect|signed up|platform/i.test(msg)
      ? "Το Stripe Connect δεν έχει ενεργοποιηθεί ακόμα στον λογαριασμό Fresh2GO."
      : undefined;
    return json({ error: msg, hint }, 502);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
