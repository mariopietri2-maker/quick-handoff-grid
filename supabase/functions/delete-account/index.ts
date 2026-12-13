/**
 * delete-account: self-service deletion for CUSTOMER accounts.
 * Order totals are kept (tax records); personal data is removed and the auth
 * user is soft-deleted so order foreign keys stay valid.
 * Every step is safe to repeat: on any error the user can simply retry.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.101.1";
import { getAuthedUser, unauthorized } from "../_shared/auth.ts";
import { type StripeEnv, createStripeClient } from "../_shared/stripe.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
const refuse = (message: string) => reply({ ok: false, message });

// deno-lint-ignore no-explicit-any
function must<T extends { error: any }>(r: T): T {
  if (r.error) throw r.error;
  return r;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);

  const user = await getAuthedUser(req);
  if (!user) return unauthorized(corsHeaders);
  const body = await req.json().catch(() => ({}));
  if (body.confirm !== "DELETE") return reply({ error: "Confirmation required" }, 400);

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const uid = user.id;

  try {
    const roles = must(await admin.from("user_roles").select("role").eq("user_id", uid)).data ?? [];
    const stores = must(await admin.from("stores").select("id").eq("owner_id", uid).limit(1)).data ?? [];
    const driver = must(await admin.from("driver_profiles").select("id").eq("user_id", uid).limit(1)).data ?? [];
    if (roles.some((r) => r.role !== "customer") || stores.length || driver.length) {
      return refuse("Ο λογαριασμός έχει και άλλους ρόλους. Επικοινώνησε με την υποστήριξη.");
    }

    const open = must(
      await admin.from("orders").select("id").eq("customer_id", uid)
        .not("status", "in", "(pending,delivered,cancelled)").limit(1),
    ).data ?? [];
    if (open.length) return refuse("Έχεις παραγγελία σε εξέλιξη. Δοκίμασε μόλις ολοκληρωθεί.");

    const wallet = must(
      await admin.from("customer_wallets").select("balance").eq("user_id", uid).maybeSingle(),
    ).data;
    if (Number(wallet?.balance ?? 0) > 0) {
      return refuse("Έχεις υπόλοιπο στο πορτοφόλι. Επικοινώνησε με την υποστήριξη.");
    }

    const cards = must(
      await admin.from("customer_payment_methods")
        .select("stripe_customer_id, stripe_env").eq("user_id", uid),
    ).data ?? [];
    const profile = must(
      await admin.from("profiles").select("stripe_customer_id").eq("user_id", uid).maybeSingle(),
    ).data;
    if (profile?.stripe_customer_id && !cards.some((c) => c.stripe_customer_id === profile.stripe_customer_id)) {
      cards.push({ stripe_customer_id: profile.stripe_customer_id, stripe_env: "live" });
    }
    for (const c of new Map(cards.map((c) => [c.stripe_customer_id, c])).values()) {
      const env: StripeEnv = c.stripe_env === "sandbox" ? "sandbox" : "live";
      try {
        await createStripeClient(env).customers.del(c.stripe_customer_id);
      } catch (e) {
        if ((e as { code?: string }).code !== "resource_missing") throw e;
      }
    }

    for (const table of ["customer_payment_methods", "saved_addresses", "customer_favorites", "push_tokens"]) {
      must(await admin.from(table).delete().eq("user_id", uid));
    }
    must(await admin.from("orders").update({
      delivery_address: null,
      delivery_latitude: null,
      delivery_longitude: null,
      notes: null,
    }).eq("customer_id", uid));
    must(await admin.from("reviews").update({ comment: null }).eq("customer_id", uid));
    must(await admin.from("profiles").update({
      full_name: null,
      phone: null,
      avatar_url: null,
      stripe_customer_id: null,
    }).eq("user_id", uid));

    must(await admin.auth.admin.updateUserById(uid, {
      user_metadata: { full_name: null, name: null, phone: null, avatar_url: null, picture: null, email: null },
    }));
    must(await admin.auth.admin.deleteUser(uid, true)); // true = soft delete
    return reply({ ok: true });
  } catch (e) {
    console.error("delete-account failed", e);
    return reply({ ok: false, message: "Η διαγραφή δεν ολοκληρώθηκε. Δοκίμασε ξανά." }, 200);
  }
});
