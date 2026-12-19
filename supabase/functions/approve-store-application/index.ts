/**
 * Admin-only: approve a store application from the website.
 * - Finds or creates the owner's account (by the application email)
 * - Gives it the 'store' role
 * - Creates the store hidden and closed (is_active=false, status_override='closed')
 * - Returns a one-time "set password" link for the admin to send by SMS/Viber/email
 *
 * Body: { application_id: string }
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.101.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  if (!supabaseUrl || !serviceKey) return json({ error: "misconfigured" }, 500);

  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return json({ error: "unauthorized" }, 401);
  const userClient = createClient(supabaseUrl, anonKey || serviceKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: me } = await userClient.auth.getUser();
  if (!me?.user) return json({ error: "unauthorized" }, 401);

  const admin = createClient(supabaseUrl, serviceKey);
  const { data: isAdmin } = await admin.rpc("has_role", { _user_id: me.user.id, _role: "admin" });
  if (isAdmin !== true) return json({ error: "forbidden" }, 403);

  const body = await req.json().catch(() => ({}));
  const appId = typeof body.application_id === "string" ? body.application_id : "";
  if (!appId) return json({ error: "application_id_required" }, 400);

  const { data: app, error: appErr } = await admin
    .from("store_applications").select("*").eq("id", appId).maybeSingle();
  if (appErr || !app) return json({ error: "not_found" }, 404);
  if (app.status !== "pending") return json({ error: "already_reviewed", status: app.status }, 409);

  const email = String(app.email).trim().toLowerCase();

  // 1. Find or create the owner account.
  let userId: string | null = null;
  let isNewUser = false;
  const { data: existingId } = await admin.rpc("_auth_user_id_by_email", { p_email: email });
  if (typeof existingId === "string" && existingId) {
    userId = existingId;
  } else {
    const password = crypto.randomUUID() + crypto.randomUUID();
    const { data: created, error: cErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: app.contact_name, phone: app.phone },
    });
    if (cErr || !created?.user) return json({ error: "create_user_failed", detail: cErr?.message }, 500);
    userId = created.user.id;
    isNewUser = true;
  }

  // 2. Store role.
  const { data: prof } = await admin.from("profiles").select("user_id").eq("user_id", userId).maybeSingle();
  if (!prof) {
    await admin.from("profiles").insert({ user_id: userId, full_name: app.contact_name, phone: app.phone, role: "store" });
  }
  const { error: roleErr } = await admin.from("user_roles").upsert(
    { user_id: userId, role: "store" },
    { onConflict: "user_id,role" },
  );
  if (roleErr) return json({ error: "role_failed", detail: roleErr.message }, 500);

  // 3. Store, hidden and closed until the admin activates it.
  const { data: store, error: sErr } = await admin.from("stores").insert({
    owner_id: userId,
    name: app.shop_name,
    address: app.address,
    tagline: app.category,
    phone: app.phone,
    is_active: false,
    status_override: "closed",
    fulfilment_mode: "store",
    min_order_amount: 0,
  }).select("id").single();
  if (sErr || !store) return json({ error: "create_store_failed", detail: sErr?.message }, 500);

  await admin.from("store_applications").update({
    status: "approved",
    store_id: store.id,
    reviewed_by: me.user.id,
    reviewed_at: new Date().toISOString(),
  }).eq("id", appId);

  // 4. One-time "set password" link for the owner.
  let actionLink: string | null = null;
  const { data: linkData } = await admin.auth.admin.generateLink({
    type: "recovery",
    email,
    options: { redirectTo: "https://fresh2go.gr/auth?reset=1&next=%2Fstore" },
  });
  actionLink = (linkData as { properties?: { action_link?: string } })?.properties?.action_link ?? null;

  return json({ ok: true, store_id: store.id, user_id: userId, new_user: isNewUser, login_link: actionLink });
});
