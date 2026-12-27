/**
 * Sends the emails waiting in the queue (password-reset codes) through Resend.
 *
 * Secrets: RESEND_API_KEY (needed to send), EMAIL_FROM (optional, default below).
 * Without the key nothing is sent: only messages too old to be useful are cleared.
 * Auth: service key or CRON_SECRET. Called by request-password-reset right after it queues a code.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.101.1";
import { hasCronSecret } from "../_shared/auth.ts";
import { EmailError, isExpired, resendRequest, type EmailPayload } from "../_shared/email.ts";

const QUEUES = ["auth_emails", "transactional_emails"] as const;
const DEFAULT_TTL_MINUTES = { auth_emails: 15, transactional_emails: 60 };
const MAX_ATTEMPTS = 5;
const READ_BATCH = 50;
const MAX_READS_PER_CALL = 20;

type QueueMessage = { msg_id: number; read_ct: number; message: EmailPayload; enqueued_at?: string };

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!supabaseUrl || !serviceKey) return json({ error: "misconfigured" }, 500);

  const auth = req.headers.get("Authorization") ?? "";
  const bearer = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (bearer !== serviceKey && !hasCronSecret(req)) return json({ error: "unauthorized" }, 401);

  const apiKey = Deno.env.get("RESEND_API_KEY") || Deno.env.get("EMAIL_API_KEY") || "";
  const from = Deno.env.get("EMAIL_FROM") || "Fresh2GO <no-reply@fresh2go.gr>";
  const admin = createClient(supabaseUrl, serviceKey);

  const { data: state } = await admin
    .from("email_send_state")
    .select("retry_after_until, auth_email_ttl_minutes, transactional_email_ttl_minutes")
    .maybeSingle();
  const paused = Boolean(state?.retry_after_until && new Date(state.retry_after_until) > new Date());

  const remove = async (queue: string, id: number) => {
    const { error } = await admin.rpc("delete_email", { queue_name: queue, message_id: id });
    if (error) console.error("delete_email failed", queue, id, error.message);
  };
  const log = async (p: EmailPayload, status: string, error_message: string | null = null) => {
    await admin.from("email_send_log").insert({
      message_id: p.message_id ?? null,
      template_name: p.label || "email",
      recipient_email: p.to,
      status,
      error_message,
    });
  };

  let sent = 0;
  let expired = 0;
  let failed = 0;

  for (const queue of QUEUES) {
    const ttl = (queue === "auth_emails" ? state?.auth_email_ttl_minutes : state?.transactional_email_ttl_minutes) ??
      DEFAULT_TTL_MINUTES[queue];

    // Old messages stand first in the line: clear them until the useful ones come up.
    for (let read = 0; read < MAX_READS_PER_CALL; read++) {
      const { data, error } = await admin.rpc("read_email_batch", { queue_name: queue, batch_size: READ_BATCH, vt: 30 });
      if (error) {
        console.error("read_email_batch failed", queue, error.message);
        break;
      }
      const messages = (data ?? []) as QueueMessage[];
      if (messages.length === 0) break;

      const fresh: QueueMessage[] = [];
      for (const m of messages) {
        if (isExpired(m.message?.queued_at ?? m.enqueued_at, ttl)) {
          await remove(queue, m.msg_id); // a code nobody can use any more
          expired++;
        } else {
          fresh.push(m);
        }
      }
      if (fresh.length === 0) continue;
      if (!apiKey || paused) break; // they stay in the queue and show up again after 30 seconds

      for (const m of fresh) {
        const p = m.message;
        if (m.read_ct > MAX_ATTEMPTS) {
          await log(p, "failed", `gave up after ${MAX_ATTEMPTS} attempts`);
          await remove(queue, m.msg_id);
          failed++;
          continue;
        }
        try {
          const { url, init } = resendRequest(apiKey, from, p);
          const res = await fetch(url, init);
          if (!res.ok) throw await EmailError.from(res);
          await log(p, "sent");
          await remove(queue, m.msg_id);
          sent++;
        } catch (e) {
          failed++;
          const err = e instanceof EmailError ? e : new EmailError(0, e instanceof Error ? e.message : String(e));
          console.error("email failed", err.status, err.message);
          await log(p, err.status === 429 ? "rate_limited" : "failed", err.message.slice(0, 500));
          if (err.status === 429) {
            await admin.from("email_send_state").update({
              retry_after_until: new Date(Date.now() + (err.retryAfterSeconds ?? 60) * 1000).toISOString(),
              updated_at: new Date().toISOString(),
            }).eq("id", 1);
            return json({ ok: true, sent, expired, failed, stopped: "rate_limited" });
          }
          // Wrong key or unverified domain: every email would fail the same way.
          if (err.status === 401 || err.status === 403) {
            return json({ ok: false, sent, expired, failed, stopped: err.message });
          }
          if (err.status === 422 || err.status === 400) await remove(queue, m.msg_id); // this one can never go out
        }
      }
      break; // one round of sending per call
    }
  }

  return json({ ok: true, configured: Boolean(apiKey), sent, expired, failed });
});
