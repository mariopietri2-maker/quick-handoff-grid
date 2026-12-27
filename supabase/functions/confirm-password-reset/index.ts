/**
 * Confirm password reset with email + 6-digit OTP, then set a new password.
 * Body: { email, otp, password }
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.101.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

async function sha256Hex(value: string) {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!supabaseUrl || !serviceKey) return json({ error: "misconfigured" }, 500);

  const admin = createClient(supabaseUrl, serviceKey);
  const body = await req.json().catch(() => ({}));
  const email = normalizeEmail(typeof body.email === "string" ? body.email : "");
  const otp = String(body.otp ?? "").replace(/\s+/g, "");
  const password = String(body.password ?? "");

  if (!email || !/^\d{6}$/.test(otp)) {
    return json({ error: "invalid_code", message: "Μη έγκυρος κωδικός." }, 400);
  }
  if (password.length < 6) {
    return json({ error: "weak_password", message: "Ο κωδικός πρέπει να έχει τουλάχιστον 6 χαρακτήρες." }, 400);
  }

  // The try is counted first, in one step, on the newest open code (at most 8 tries per code).
  // Only then is the code compared, so many tries at the same moment cannot slip through.
  const { data: tries, error } = await admin.rpc("take_password_reset_try", { p_email: email });
  if (error) return json({ error: "try_failed", message: "Κάτι πήγε στραβά. Δοκιμάστε ξανά." }, 500);
  const row = (tries as { id: string; user_id: string; code_hash: string }[] | null)?.[0];
  if (!row || row.code_hash !== (await sha256Hex(`${email}:${otp}`))) {
    return json({ error: "invalid_code", message: "Λάθος ή ληγμένος κωδικός." }, 400);
  }

  const { error: updErr } = await admin.auth.admin.updateUserById(row.user_id, { password });
  if (updErr) {
    return json({ error: "update_failed", message: updErr.message }, 500);
  }

  // This code and any other open code of the user are used up.
  await admin
    .from("password_reset_otps")
    .update({ consumed_at: new Date().toISOString() })
    .eq("user_id", row.user_id)
    .is("consumed_at", null);

  return json({ ok: true, message: "Ο κωδικός άλλαξε. Μπορείτε να συνδεθείτε." });
});
