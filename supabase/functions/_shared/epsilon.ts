// Epsilon Digital helper: send one document and read back its fiscal identity.
// Credentials live only in Supabase secrets (EPSILON_API_KEY, or
// EPSILON_SUBSCRIPTION_KEY, or EPSILON_EMAIL + EPSILON_PASSWORD).
// Non-secret settings come from invoice_provider_config (admin → Epsilon Τιμολόγηση).

export type EpsilonCfg = {
  provider: string;
  enabled: boolean;
  environment?: string | null;
  api_base_url?: string | null;
  company_id?: string | null;
  branch_id?: string | null;
  document_series?: string | null;
  settings?: Record<string, unknown> | null;
};

export type EpsilonResult =
  | { ok: true; number: string | null; mark: string | null; uid: string | null; qr: string | null; dryRun: boolean }
  | { ok: false; error: string };

// deno-lint-ignore no-explicit-any
export async function loadEpsilonCfg(admin: any): Promise<EpsilonCfg | null> {
  const { data } = await admin
    .from("invoice_provider_config")
    .select("provider, enabled, environment, api_base_url, company_id, branch_id, document_series, settings")
    .eq("id", 1)
    .maybeSingle();
  return (data ?? null) as EpsilonCfg | null;
}

export function epsilonReady(cfg: EpsilonCfg | null): boolean {
  return Boolean(cfg && cfg.enabled && cfg.provider === "epsilon");
}

export async function sendEpsilonDocument(
  cfg: EpsilonCfg,
  path: string,
  payload: Record<string, unknown>,
  fakeNumberPrefix: string,
): Promise<EpsilonResult> {
  const settings = (cfg.settings ?? {}) as Record<string, unknown>;
  if (Deno.env.get("EPSILON_DRY_RUN") === "true" || settings["dry_run"] === true) {
    return { ok: true, number: `TEST-${fakeNumberPrefix}`, mark: null, uid: null, qr: null, dryRun: true };
  }
  const base = (Deno.env.get("EPSILON_API_URL") ?? cfg.api_base_url ?? "https://beta-api.epsilonnet.gr").replace(/\/+$/, "");
  const url = `${base}${path.startsWith("/") ? path : `/${path}`}`;
  const apiKey = Deno.env.get("EPSILON_API_KEY") ?? "";
  const subKey = Deno.env.get("EPSILON_SUBSCRIPTION_KEY") ?? "";
  const email = Deno.env.get("EPSILON_EMAIL") ?? "";
  const pass = Deno.env.get("EPSILON_PASSWORD") ?? "";
  if (!apiKey && !subKey && !(email && pass)) {
    return { ok: false, error: "missing_credentials: add the Epsilon key in Supabase secrets" };
  }
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (apiKey) headers["Authorization"] = `Bearer ${apiKey}`;
  if (subKey) headers["Ocp-Apim-Subscription-Key"] = subKey;
  if (email) headers["X-Epsilon-Email"] = email;

  const controller = new AbortController();
  const timeoutMs = Number(settings["timeout_ms"] ?? 20000);
  const t = setTimeout(() => controller.abort(), Number.isFinite(timeoutMs) ? timeoutMs : 20000);
  try {
    const resp = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(email && pass && !apiKey ? { ...payload, auth: { email, password: pass } } : payload),
      signal: controller.signal,
    });
    const text = await resp.text();
    let json: Record<string, unknown> = {};
    try { json = text ? JSON.parse(text) as Record<string, unknown> : {}; } catch { /* keep raw */ }
    if (!resp.ok) return { ok: false, error: `epsilon_http_${resp.status}: ${text.slice(0, 300)}` };
    const pick = (...keys: string[]) => {
      for (const k of keys) {
        const v = json[k];
        if (v !== undefined && v !== null && String(v) !== "") return String(v);
      }
      return null;
    };
    return {
      ok: true,
      number: pick("number", "documentNumber", "invoiceNumber", "seriesNumber", "aa"),
      mark: pick("mark", "MARK", "fiscal_mark", "fiscalMark", "invoiceMark"),
      uid: pick("uid", "UID", "fiscal_uid", "fiscalUid", "invoiceUid"),
      qr: pick("qr", "qrUrl", "qr_url", "fiscal_qr", "fiscalQr", "qrCode"),
      dryRun: false,
    };
  } catch (e) {
    return { ok: false, error: `epsilon_network: ${e instanceof Error ? e.message : "unknown"}` };
  } finally {
    clearTimeout(t);
  }
}
