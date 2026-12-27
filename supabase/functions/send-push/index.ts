/**
 * Drain push_outbox and deliver via FCM (Android) when credentials are configured.
 *
 * Store browsers get Web Push signed with a key pair this function makes for itself (see ensureVapid).
 *
 * Secrets (optional — without them outbox rows stay pending / are marked skipped):
 *   FCM_SERVER_KEY          — legacy FCM server key (simple)
 *   FIREBASE_SERVICE_ACCOUNT_JSON — full service-account JSON for HTTP v1
 *   FIREBASE_PROJECT_ID     — required with service account (or read from JSON)
 *
 * Auth: CRON_SECRET or service-role bearer.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.101.1";
import { hasCronSecret } from "../_shared/auth.ts";
import webpush from "npm:web-push@3.6.7";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-cron-secret",
};

type OutboxRow = {
  id: string;
  user_id: string;
  app: string;
  title: string;
  body: string;
  data: Record<string, unknown> | null;
};

type TokenRow = { token: string; platform: string; app: string };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const auth = req.headers.get("Authorization") ?? "";
  const bearer = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  // Only accept an exact service-role key match (or a valid CRON_SECRET).
  // Never trust an unverified JWT payload, even one claiming role=service_role.
  const isService = Boolean(serviceKey) && bearer === serviceKey;
  if (!hasCronSecret(req) && !isService) {
    return json({ error: "unauthorized" }, 401);
  }

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    serviceKey || Deno.env.get("SUPABASE_ANON_KEY")!,
  );

  const body = await req.json().catch(() => ({}));
  // Setup / health: makes the store notification keys if there are none, sends nothing.
  if (body.action === "check_store_push") {
    return json({ ok: true, store_push_ready: await ensureVapid(admin) });
  }
  // Small batches: claim_push_outbox also enforces one row per user (FIFO).
  const limit = Math.min(Number(body.limit ?? 12), 40);

  // Claim rows first (FOR UPDATE SKIP LOCKED) so overlapping drains cannot
  // double-send the same outbox events. sent_at is set only after FCM success.
  const { data: pending, error } = await admin.rpc("claim_push_outbox", {
    p_limit: limit,
  });

  if (error) return json({ error: error.message }, 500);
  const rows = (pending ?? []) as OutboxRow[];
  if (rows.length === 0) return json({ ok: true, drained: 0, sent: 0 });

  const fcmReady = Boolean(
    Deno.env.get("FCM_SERVER_KEY") || Deno.env.get("FIREBASE_SERVICE_ACCOUNT_JSON"),
  );

  let sent = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const row of rows) {
    try {
      const { data: tokens } = await admin
        .from("push_tokens")
        .select("token, platform, app, updated_at")
        .eq("user_id", row.user_id)
        .eq("app", row.app)
        .order("updated_at", { ascending: false });

      const all = (tokens ?? []) as TokenRow[];
      // Browser subscriptions (store website / PWA) go via Web Push; the rest via FCM.
      let webOk = false;
      const webSubs = all.filter((t) => t.platform === "web");
      const iosTokens = all.filter((t) => t.platform === "ios");
      const list = all.filter((t) => t.platform !== "web" && t.platform !== "ios");

      // iPhones: straight to Apple (APNs). Counts as delivered like a web push.
      for (const t of iosTokens) {
        const r = await sendApns(t.token, row);
        if (r === "ok") webOk = true;
        else if (r === "gone") await admin.from("push_tokens").delete().eq("token", t.token);
      }

      for (const w of webSubs) {
        const r = await sendWebPush(admin, w.token, row);
        if (r === "ok") webOk = true;
        else if (r === "gone") await admin.from("push_tokens").delete().eq("token", w.token);
      }
      if (webOk && (list.length === 0 || !fcmReady)) {
        sent++;
        await admin
          .from("push_outbox")
          .update({ sent_at: new Date().toISOString(), error: null })
          .eq("id", row.id);
        continue;
      }

      if (!fcmReady) {
        // Leave unsent so a later drain retries once FCM is configured.
        await admin
          .from("push_outbox")
          .update({ error: "fcm_not_configured", claimed_at: new Date().toISOString() })
          .eq("id", row.id);
        skipped++;
        continue;
      }

      if (list.length === 0) {
        // Retry later — token may register a few seconds after signup/login.
        await admin
          .from("push_outbox")
          .update({ error: "no_tokens", claimed_at: new Date().toISOString() })
          .eq("id", row.id);
        skipped++;
        continue;
      }

      let anyOk = webOk;
      if (webOk) sent++;
      // Freshest token first — avoid stale installs winning.
      const primary = list[0]!;
      const extras = list.slice(1);
      const channelId = resolveChannelId(row.app, row.data);
      const quiet = channelId === "driver-inbox";
      const collapseKey = resolveCollapseKey(row);
      const ok = await sendFcm({
        token: primary.token,
        title: row.title,
        body: row.body,
        data: flattenData(row.data),
        channelId,
        quiet,
        collapseKey,
      });
      if (ok) {
        anyOk = true;
        sent++;
      } else {
        await admin.from("push_tokens").delete().eq("token", primary.token);
        if (extras[0]) {
          const ok2 = await sendFcm({
            token: extras[0].token,
            title: row.title,
            body: row.body,
            data: flattenData(row.data),
            channelId,
            quiet,
            collapseKey,
          });
          if (ok2) {
            anyOk = true;
            sent++;
          } else {
            await admin.from("push_tokens").delete().eq("token", extras[0].token);
          }
        }
      }

      if (anyOk) {
        await admin
          .from("push_outbox")
          .update({ sent_at: new Date().toISOString(), error: null })
          .eq("id", row.id);
      } else {
        await admin
          .from("push_outbox")
          .update({
            error: "send_failed",
            claimed_at: new Date().toISOString(),
          })
          .eq("id", row.id);
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      errors.push(msg);
      await admin
        .from("push_outbox")
        .update({
          error: msg.slice(0, 500),
          claimed_at: new Date().toISOString(),
        })
        .eq("id", row.id);
    }
  }

  return json({
    ok: true,
    drained: rows.length,
    sent,
    skipped,
    fcmReady,
    errors: errors.slice(0, 5),
  });
});

function flattenData(data: Record<string, unknown> | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!data) return out;
  for (const [k, v] of Object.entries(data)) {
    if (v == null) continue;
    out[k] = typeof v === "string" ? v : JSON.stringify(v);
  }
  return out;
}

/** Inbox mail uses a quiet channel; offers/orders stay high-priority. */
function resolveChannelId(
  app: string,
  data: Record<string, unknown> | null,
): string {
  const type = typeof data?.type === "string" ? data.type : "";
  const channel = typeof data?.channel === "string" ? data.channel : "";
  if (channel === "driver-inbox" || type === "inbox") return "driver-inbox";
  if (app === "customer") return "customer-orders-v2";
  if (type === "store_call") return "driver-store-calls-v3";
  return "driver-offers-v6";
}

function resolveCollapseKey(row: OutboxRow): string {
  const data = row.data ?? {};
  if (typeof data.collapse_key === "string" && data.collapse_key) {
    return data.collapse_key;
  }
  const type = typeof data.type === "string" ? data.type : "";
  const orderId = typeof data.order_id === "string" ? data.order_id : "";
  if (type === "order_status" && orderId) return `order:${orderId}`;
  if (type === "offer") return `driver-offer:${row.user_id}`;
  if (type === "inbox") return `inbox:${row.user_id}`;
  if (type === "store_call") {
    const callId = typeof data.call_id === "string" ? data.call_id : "";
    return callId ? `store_call:${callId}` : `store_call:${row.user_id}:${row.id}`;
  }
  return `${row.app}:${row.user_id}`;
}

function resolveAndroidSound(channelId: string): string {
  if (
    channelId === "driver-store-calls-v3" ||
    channelId === "driver-offers-v6" ||
    channelId === "driver-offers-v4" ||
    channelId === "driver-offers-v3" ||
    channelId === "driver-offers-v2"
  ) {
    return "fresh_delivery";
  }
  if (channelId === "customer-orders-v2") return "customer_notify";
  return "default";
}

async function sendFcm(opts: {
  token: string;
  title: string;
  body: string;
  data: Record<string, string>;
  channelId: string;
  quiet?: boolean;
  collapseKey?: string;
}): Promise<boolean> {
  // Prefer HTTP v1 (service account). Legacy FCM_SERVER_KEY is often disabled on new Firebase projects.
  const saRaw = Deno.env.get("FIREBASE_SERVICE_ACCOUNT_JSON");
  if (saRaw) {
    let sa: { client_email: string; private_key: string; project_id?: string };
    try {
      sa = JSON.parse(saRaw);
    } catch {
      console.warn("Invalid FIREBASE_SERVICE_ACCOUNT_JSON");
      return false;
    }
    const projectId = Deno.env.get("FIREBASE_PROJECT_ID") || sa.project_id;
    if (!projectId) return false;

    const accessToken = await getGoogleAccessToken(sa);
    if (!accessToken) return false;

    const offerSound = resolveAndroidSound(opts.channelId);
    const collapse = opts.collapseKey || undefined;
    const res = await fetch(
      `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: (() => {
            // Data-only + HIGH priority for driver offers / store calls so
            // onMessageReceived runs in background and plays custom sound.
            // Notification+data payloads are system-displayed silently for
            // many OEMs when the app is backgrounded.
            const data = {
              ...opts.data,
              title: opts.title,
              body: opts.body,
              channel_id: opts.channelId,
            };
            if (opts.quiet) {
              return {
                token: opts.token,
                notification: { title: opts.title, body: opts.body },
                data,
                android: {
                  priority: "NORMAL",
                  collapse_key: collapse,
                  notification: {
                    channel_id: opts.channelId,
                    sound: offerSound,
                    tag: collapse,
                    notification_priority: "PRIORITY_DEFAULT",
                  },
                },
              };
            }
            // Offers + store calls: send DATA-ONLY HIGH priority so onMessageReceived
            // ALWAYS runs (foreground AND background) and plays the loud looping
            // alarm sound + posts our own MAX notification. A `notification` block
            // would be system-displayed when backgrounded and only play the (soft)
            // channel sound — onMessageReceived never runs, so the loud ring is skipped.
            const msgType = opts.data?.type || "";
            const isCritical =
              msgType === "store_call" ||
              msgType === "offer" ||
              opts.channelId === "driver-store-calls-v3" ||
              opts.channelId === "driver-offers-v6" ||
              opts.channelId === "driver-offers-v4" ||
              opts.channelId === "driver-offers-v3";
            if (isCritical) {
              return {
                token: opts.token,
                data,
                android: {
                  priority: "HIGH",
                  collapse_key: collapse,
                  ttl: "300s",
                },
              };
            }
            return {
              token: opts.token,
              data,
              android: {
                priority: "HIGH",
                collapse_key: collapse,
                ttl: "120s",
              },
            };
          })(),
        }),
      },
    );
    if (!res.ok) {
      console.warn("FCM v1 send failed", res.status, await res.text());
      return false;
    }
    return true;
  }

  const legacyKey = Deno.env.get("FCM_SERVER_KEY");
  if (legacyKey) {
    const offerSound = resolveAndroidSound(opts.channelId);
    const collapse = opts.collapseKey || undefined;
    const res = await fetch("https://fcm.googleapis.com/fcm/send", {
      method: "POST",
      headers: {
        Authorization: `key=${legacyKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(
        opts.quiet
          ? {
            to: opts.token,
            priority: "normal",
            collapse_key: collapse,
            notification: {
              title: opts.title,
              body: opts.body,
              sound: offerSound,
              android_channel_id: opts.channelId,
              tag: collapse,
            },
            data: { ...opts.data, title: opts.title, body: opts.body },
          }
          : (
            opts.data?.type === "store_call" ||
            opts.data?.type === "offer" ||
            opts.channelId === "driver-store-calls-v3" ||
            opts.channelId === "driver-offers-v6" ||
            opts.channelId === "driver-offers-v4" ||
            opts.channelId === "driver-offers-v3"
          )
          ? {
            to: opts.token,
            priority: "high",
            content_available: true,
            collapse_key: collapse,
            data: {
              ...opts.data,
              title: opts.title,
              body: opts.body,
              channel_id: opts.channelId,
            },
          }
          : {
            to: opts.token,
            priority: "high",
            content_available: true,
            collapse_key: collapse,
            data: {
              ...opts.data,
              title: opts.title,
              body: opts.body,
              channel_id: opts.channelId,
            },
          },
      ),
    });
    if (!res.ok) {
      console.warn("FCM legacy send failed", res.status, await res.text());
      return false;
    }
    const json = await res.json().catch(() => ({}));
    if (json.failure && !json.success) return false;
    return true;
  }

  return false;
}

async function getGoogleAccessToken(sa: {
  client_email: string;
  private_key: string;
}): Promise<string | null> {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(
    JSON.stringify({
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  );
  const unsigned = `${header}.${claim}`;
  const key = await importPkcs8(sa.private_key);
  const sig = await crypto.subtle.sign(
    { name: "RSASSA-PKCS1-v1_5" },
    key,
    new TextEncoder().encode(unsigned),
  );
  const jwt = `${unsigned}.${b64url(sig)}`;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
  });
  if (!res.ok) {
    console.warn("Google token exchange failed", await res.text());
    return null;
  }
  const data = await res.json();
  return data.access_token as string;
}

function b64url(input: string | ArrayBuffer): string {
  const bytes =
    typeof input === "string"
      ? new TextEncoder().encode(input)
      : new Uint8Array(input);
  let bin = "";
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function importPkcs8(pem: string): Promise<CryptoKey> {
  const cleaned = pem
    .replace(/-----BEGIN PRIVATE KEY-----/, "")
    .replace(/-----END PRIVATE KEY-----/, "")
    .replace(/\s+/g, "");
  const raw = Uint8Array.from(atob(cleaned), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey(
    "pkcs8",
    raw,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/**
 * Web Push to a browser subscription (JSON from PushSubscription.toJSON()).
 * Returns "gone" when the subscription can't work any more, so the token is removed:
 * 404/410 = the browser unsubscribed, 403 = it was made for another key pair (the store
 * app subscribes again with the current one the next time it is opened).
 */
let vapidReady = false;

/**
 * The key pair that signs store notifications. Settings (VAPID_*) win if they are there;
 * otherwise this server makes its own pair once and keeps it in the Vault, so nobody has
 * to copy a private key around. The store app reads the public half (get_push_public_key).
 */
// deno-lint-ignore no-explicit-any
async function ensureVapid(admin: any): Promise<boolean> {
  if (vapidReady) return true;
  let pub = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
  let priv = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
  if (!pub || !priv) {
    const { data: kept, error } = await admin.rpc("get_push_keys");
    if (error) {
      console.error("get_push_keys failed", error.message);
      return false;
    }
    let pair = kept as { public?: string; private?: string } | null;
    if (!pair?.private) {
      const fresh = webpush.generateVAPIDKeys();
      const { data: saved, error: saveError } = await admin.rpc("init_push_keys", {
        p_public: fresh.publicKey,
        p_private: fresh.privateKey,
      });
      if (saveError) {
        console.error("init_push_keys failed", saveError.message);
        return false;
      }
      pair = saved as { public?: string; private?: string } | null;
    }
    pub = pair?.public ?? "";
    priv = pair?.private ?? "";
  }
  if (!pub || !priv) return false;
  webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT") || "mailto:support@fresh2go.gr", pub, priv);
  vapidReady = true;
  return true;
}

// deno-lint-ignore no-explicit-any
async function sendWebPush(admin: any, token: string, row: OutboxRow): Promise<"ok" | "gone" | "fail"> {
  if (!(await ensureVapid(admin))) return "fail";
  let sub: unknown;
  try {
    sub = JSON.parse(token);
  } catch {
    return "gone";
  }
  const data = row.data ?? {};
  const orderId = typeof data.order_id === "string" ? data.order_id : undefined;
  try {
    await webpush.sendNotification(
      sub as any,
      JSON.stringify({
        title: row.title,
        body: row.body,
        tag: orderId,
        url: row.app === "store" ? "/store" : "/",
        data,
      }),
      { TTL: 600, urgency: "high" },
    );
    return "ok";
  } catch (e) {
    const code = (e as { statusCode?: number })?.statusCode;
    if (code === 404 || code === 410 || code === 403) return "gone";
    console.warn("web push failed", code, e instanceof Error ? e.message : e);
    return "fail";
  }
}

/**
 * Apple Push (token auth, .p8 key). Secrets: APNS_KEY_ID, APNS_TEAM_ID, APNS_KEY_P8
 * (contents of AuthKey_XXXX.p8), APNS_BUNDLE_ID (default gr.fresh2go.customer),
 * APNS_SANDBOX=1 only for Xcode debug builds. Without secrets: skipped.
 */
let apnsJwt: { token: string; at: number } | null = null;
async function apnsToken(): Promise<string | null> {
  const keyId = Deno.env.get("APNS_KEY_ID");
  const teamId = Deno.env.get("APNS_TEAM_ID");
  const p8 = Deno.env.get("APNS_KEY_P8");
  if (!keyId || !teamId || !p8) return null;
  const now = Math.floor(Date.now() / 1000);
  if (apnsJwt && now - apnsJwt.at < 50 * 60) return apnsJwt.token;
  const header = b64url(JSON.stringify({ alg: "ES256", kid: keyId }));
  const claims = b64url(JSON.stringify({ iss: teamId, iat: now }));
  const der = Uint8Array.from(
    atob(p8.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")),
    (c) => c.charCodeAt(0),
  );
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(`${header}.${claims}`));
  apnsJwt = { token: `${header}.${claims}.${b64url(sig)}`, at: now };
  return apnsJwt.token;
}

async function sendApns(deviceToken: string, row: OutboxRow): Promise<"ok" | "gone" | "fail"> {
  let jwt: string | null;
  try {
    jwt = await apnsToken();
  } catch (e) {
    console.warn("APNs key error", e instanceof Error ? e.message : e);
    return "fail";
  }
  if (!jwt) return "fail";
  const host = Deno.env.get("APNS_SANDBOX") === "1" ? "api.sandbox.push.apple.com" : "api.push.apple.com";
  const topic = Deno.env.get("APNS_BUNDLE_ID") || "gr.fresh2go.customer";
  const data = row.data ?? {};
  try {
    const res = await fetch(`https://${host}/3/device/${deviceToken}`, {
      method: "POST",
      headers: {
        authorization: `bearer ${jwt}`,
        "apns-topic": topic,
        "apns-push-type": "alert",
        "apns-priority": "10",
        ...(typeof data.order_id === "string" ? { "apns-collapse-id": `order-${data.order_id}`.slice(0, 64) } : {}),
      },
      body: JSON.stringify({
        aps: { alert: { title: row.title, body: row.body }, sound: "default" },
        ...flattenData(row.data),
      }),
    });
    if (res.ok) return "ok";
    const reason = await res.text();
    if (res.status === 410 || /BadDeviceToken|Unregistered/.test(reason)) return "gone";
    console.warn("APNs send failed", res.status, reason);
    return "fail";
  } catch (e) {
    console.warn("APNs error", e instanceof Error ? e.message : e);
    return "fail";
  }
}
