/**
 * Public password-reset request.
 * Creates a 6-digit OTP, pushes it to the account's own devices when possible, and emails it
 * through process-email-queue (needs RESEND_API_KEY; without it, Supabase's built-in mailer is tried).
 *
 * Body: { email: string }
 * Always returns { ok: true } for existing/unknown emails (no enumeration).
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.101.1";
import { hasNoMailbox, passwordResetEmail } from "../_shared/email.ts";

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

// Only these origins may be used as the recovery-link redirect target.
// Anything else falls back to the app — prevents recovery-token capture
// via attacker-controlled redirectTo (open redirect / token leak).
const ALLOWED_REDIRECT_ORIGINS = new Set([
  "https://fresh2go.gr",
  "https://www.fresh2go.gr",
  "https://quick-handoff-grid-production.up.railway.app",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

const DEFAULT_REDIRECT_TO = "https://fresh2go.gr/auth?reset=1";

function safeRedirectTo(raw: unknown): string {
  if (typeof raw !== "string" || !raw.startsWith("http")) return DEFAULT_REDIRECT_TO;
  try {
    const url = new URL(raw);
    return ALLOWED_REDIRECT_ORIGINS.has(url.origin) ? url.toString() : DEFAULT_REDIRECT_TO;
  } catch {
    return DEFAULT_REDIRECT_TO;
  }
}

async function sha256Hex(value: string) {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomOtp() {
  const n = crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000;
  return n.toString().padStart(6, "0");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  if (!supabaseUrl || !serviceKey) return json({ error: "misconfigured" }, 500);

  const admin = createClient(supabaseUrl, serviceKey);
  const body = await req.json().catch(() => ({}));
  const email = normalizeEmail(typeof body.email === "string" ? body.email : "");
  if (!email || !email.includes("@")) {
    return json({ error: "invalid_email" }, 400);
  }

  // Generic OK payload — never reveal whether the account exists.
  const okPayload = {
    ok: true,
    message:
      "Αν υπάρχει λογαριασμός, στάλθηκε κωδικός επαναφοράς (email και/ή ειδοποίηση εφαρμογής).",
  };

  // Find auth user by email (admin list is paginated — use generateLink probe).
  const redirectTo = safeRedirectTo(body.redirectTo);

  const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
    type: "recovery",
    email,
    options: { redirectTo },
  });

  if (linkErr || !linkData?.user?.id) {
    // Unknown email or other — still pretend success.
    console.warn("generateLink failed", linkErr?.message);
    return json(okPayload);
  }

  const userId = linkData.user.id;
  const actionLink = (linkData as { properties?: { action_link?: string }; action_link?: string })
    .properties?.action_link ||
    (linkData as { action_link?: string }).action_link ||
    null;

  // Rate-limit OTP creation per email (max 5 / 15 min).
  const since = new Date(Date.now() - 15 * 60_000).toISOString();
  const { count } = await admin
    .from("password_reset_otps")
    .select("id", { count: "exact", head: true })
    .eq("email", email)
    .gte("created_at", since);
  if ((count ?? 0) >= 5) {
    return json({
      ok: true,
      message: "Πολλά αιτήματα. Δοκιμάστε ξανά σε λίγα λεπτά.",
      throttled: true,
    });
  }

  const otp = randomOtp();
  const codeHash = await sha256Hex(`${email}:${otp}`);
  const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString();

  // Invalidate previous open OTPs for this user.
  await admin
    .from("password_reset_otps")
    .update({ consumed_at: new Date().toISOString() })
    .eq("user_id", userId)
    .is("consumed_at", null);

  const { error: insErr } = await admin.from("password_reset_otps").insert({
    user_id: userId,
    email,
    code_hash: codeHash,
    expires_at: expiresAt,
  });
  if (insErr) {
    console.error("otp insert failed", insErr.message);
    return json({ error: "otp_store_failed" }, 500);
  }

  // Push notification with OTP (works without SMTP).
  try {
    const pushPayload = {
      title: "Κωδικός επαναφοράς",
      body: `Ο κωδικός σου είναι ${otp}. Ισχύει για 15 λεπτά.`,
      data: { type: "password_reset", path: "/auth?reset=1" },
    };
    // A store owner gets it on the devices where the store app is open to them.
    const { data: owned } = await admin.from("stores").select("id").eq("owner_id", userId).limit(1);
    await admin.from("push_outbox").insert([
      ...(owned?.length
        ? [{
          user_id: userId,
          app: "store",
          ...pushPayload,
          dedupe_key: `pwreset:store:${userId}:${expiresAt}`,
        }]
        : []),
      {
        user_id: userId,
        app: "customer",
        ...pushPayload,
        dedupe_key: `pwreset:customer:${userId}:${expiresAt}`,
      },
      {
        user_id: userId,
        app: "driver",
        ...pushPayload,
        dedupe_key: `pwreset:driver:${userId}:${expiresAt}`,
      },
    ]);
    // Drain immediately (best effort)
    await fetch(`${supabaseUrl}/functions/v1/send-push`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${serviceKey}`,
        apikey: anonKey || serviceKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ limit: 10 }),
    }).catch(() => null);
  } catch (e) {
    console.warn("push enqueue failed", e);
  }

  // Without our own sender, Supabase's built-in mailer is the only try (it reaches very few addresses).
  if (!Deno.env.get("RESEND_API_KEY")) {
    try {
      await fetch(`${supabaseUrl}/auth/v1/recover`, {
        method: "POST",
        headers: {
          apikey: anonKey || serviceKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email }),
      });
    } catch (e) {
      console.warn("recover email failed", e);
    }
  }

  // Our own email with the code: queue it, then send right away.
  if (!hasNoMailbox(email)) try {
    const { error: queueError } = await admin.rpc("enqueue_email", {
      queue_name: "auth_emails",
      payload: {
        to: email,
        ...passwordResetEmail(otp, actionLink),
        purpose: "auth",
        label: "password_reset",
        message_id: crypto.randomUUID(),
        idempotency_key: `pwreset:${userId}:${Date.now()}`,
        queued_at: new Date().toISOString(),
      },
    });
    if (queueError) throw new Error(queueError.message);
    await fetch(`${supabaseUrl}/functions/v1/process-email-queue`, {
      method: "POST",
      headers: { Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
      body: "{}",
    });
  } catch (e) {
    console.warn("email failed", e);
  }

  return json({ ...okPayload, needs_otp: true });
});
