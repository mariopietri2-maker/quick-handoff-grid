/**
 * Customer deletes their own account from inside the app (App Store 5.1.1(v),
 * Play policy). Removes personal data, keeps order amounts for tax records with
 * address/notes anonymised, signs the user out everywhere.
 *
 * Refused (409) while an order is in progress, and for staff/store/driver
 * accounts (those go through support so stores and payouts are not orphaned).
 * POST {} with the user's JWT.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.101.1";
import { getAuthedUser, unauthorized } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const ACTIVE = ["pending", "placed", "accepted", "preparing", "ready", "picked_up"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const user = await getAuthedUser(req);
  if (!user) return unauthorized(corsHeaders);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const uid = user.id;

  if (user.isAdmin || user.isSupport || user.isStore || user.isDriver) {
    return json({ error: "staff_account", message: "Για λογαριασμούς καταστήματος/συνεργάτη επικοινώνησε με την υποστήριξη." }, 409);
  }
  const { count: owned } = await admin.from("stores").select("id", { count: "exact", head: true }).eq("owner_id", uid);
  if ((owned ?? 0) > 0) {
    return json({ error: "store_owner", message: "Ο λογαριασμός διαχειρίζεται κατάστημα — επικοινώνησε με την υποστήριξη." }, 409);
  }
  const { count: active } = await admin
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("customer_id", uid)
    .in("status", ACTIVE);
  if ((active ?? 0) > 0) {
    return json({ error: "active_order", message: "Έχεις παραγγελία σε εξέλιξη. Δοκίμασε ξανά όταν ολοκληρωθεί." }, 409);
  }

  const steps: Record<string, string> = {};
  const run = async (name: string, p: PromiseLike<{ error: { message: string } | null }>) => {
    const { error } = await p;
    steps[name] = error ? `error: ${error.message}` : "ok";
  };

  // Personal data the customer owns outright.
  for (const [table, col] of [
    ["push_tokens", "user_id"],
    ["saved_addresses", "user_id"],
    ["customer_locations", "customer_id"],
    ["customer_favorites", "user_id"],
    ["customer_payment_methods", "user_id"],
    ["phone_otps", "user_id"],
    ["password_reset_otps", "user_id"],
    ["group_order_participants", "user_id"],
  ] as const) {
    await run(table, admin.from(table).delete().eq(col, uid));
  }

  // Order history stays (accounting), without address or free-text notes.
  await run(
    "orders",
    admin.from("orders").update({ delivery_address: "Διαγραμμένος λογαριασμός", notes: null }).eq("customer_id", uid),
  );
  await run(
    "profiles",
    admin
      .from("profiles")
      .update({ full_name: "Διαγραμμένος χρήστης", phone: null, avatar_url: null, stripe_customer_id: null })
      .eq("user_id", uid),
  );

  // Soft delete keeps the id for order history, frees the email, blocks sign-in.
  const { error: delErr } = await admin.auth.admin.deleteUser(uid, true);
  if (delErr) return json({ error: "delete_failed", message: delErr.message, steps }, 500);

  return json({ ok: true, steps });
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
