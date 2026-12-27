/** Building and reading email requests (Resend). No Deno APIs here, so the website's tests can import it. */

export type EmailPayload = {
  to: string;
  subject: string;
  html: string;
  text?: string;
  label?: string;
  message_id?: string;
  idempotency_key?: string;
  queued_at?: string;
};

export class EmailError extends Error {
  constructor(public status: number, message: string, public retryAfterSeconds: number | null = null) {
    super(message);
  }
  static async from(res: Response): Promise<EmailError> {
    const body = await res.json().catch(() => null) as { message?: string } | null;
    const wait = Number(res.headers.get("retry-after"));
    return new EmailError(res.status, body?.message || `HTTP ${res.status}`, Number.isFinite(wait) && wait > 0 ? wait : null);
  }
}

/** True when a message is too old to be useful. A message without a date counts as old. */
export function isExpired(queuedAt: string | undefined | null, ttlMinutes: number, now = Date.now()): boolean {
  const t = queuedAt ? new Date(queuedAt).getTime() : NaN;
  return !Number.isFinite(t) || now - t > ttlMinutes * 60_000;
}

export function resendRequest(apiKey: string, from: string, p: EmailPayload): { url: string; init: RequestInit } {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };
  // Same key on a retry = the email goes out once.
  const key = p.message_id || p.idempotency_key;
  if (key) headers["Idempotency-Key"] = key;
  return {
    url: "https://api.resend.com/emails",
    init: {
      method: "POST",
      headers,
      body: JSON.stringify({ from, to: [p.to], subject: p.subject, html: p.html, ...(p.text ? { text: p.text } : {}) }),
    },
  };
}

/**
 * Accounts without a real mailbox: Google Play's test account (its robot asks for a code many times a
 * day) and old test users. Mail to them would bounce and hurt our sender's name.
 */
export function hasNoMailbox(email: string): boolean {
  const e = email.trim().toLowerCase();
  return e === "play-review@fresh2go.gr" || /\.(test|invalid|example|local)$/.test(e);
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** The password-reset email: the code big and first, the link second. */
export function passwordResetEmail(otp: string, actionLink: string | null, askedByAdmin = false) {
  const why = askedByAdmin
    ? "Η ομάδα του Fresh2GO ζήτησε νέο κωδικό για τον λογαριασμό σου."
    : "Ζήτησες νέο κωδικό για τον λογαριασμό σου στο Fresh2GO.";
  const button = actionLink
    ? `<p style="margin:24px 0"><a href="${escapeHtml(actionLink)}" style="background:#EA580C;color:#fff;text-decoration:none;font-weight:700;padding:14px 22px;border-radius:12px;display:inline-block">Αλλαγή κωδικού</a></p>`
    : "";
  return {
    subject: `${otp} είναι ο κωδικός σου για το Fresh2GO`,
    html:
      `<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#2B1D14">` +
      `<p style="font-size:20px;font-weight:800;color:#EA580C;margin:0 0 16px">Fresh2GO</p>` +
      `<p style="margin:0 0 12px">${why}</p>` +
      `<p style="margin:0 0 4px">Γράψε αυτόν τον κωδικό στην εφαρμογή:</p>` +
      `<p style="font-size:34px;font-weight:800;letter-spacing:6px;margin:4px 0 12px">${escapeHtml(otp)}</p>` +
      button +
      `<p style="font-size:13px;color:#6B5B4E;margin:16px 0 0">Ισχύει για 15 λεπτά. Αν δεν το ζήτησες εσύ, αγνόησέ το: ο κωδικός σου δεν άλλαξε.</p>` +
      `</div>`,
    text: `${why}\n\nΚωδικός: ${otp}\n${actionLink ? `Ή άνοιξε: ${actionLink}\n` : ""}\nΙσχύει για 15 λεπτά. Αν δεν το ζήτησες εσύ, αγνόησέ το.`,
  };
}
