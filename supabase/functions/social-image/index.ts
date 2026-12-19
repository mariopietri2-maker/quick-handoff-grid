// Public image endpoint for Fresh2GO Instagram posts.
// GET /social-image?id=<uuid>  -> JPEG.
// Rows in public.social_media_assets hold either raw bytes (data_b64) or a
// `spec` that this function renders with the Fresh2GO promo template.
// Rows are written only via SQL (service role); this function never writes.
import { createClient } from "npm:@supabase/supabase-js@2";
import { Image } from "https://deno.land/x/imagescript@1.3.0/mod.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FONT_XB = "https://cdn.jsdelivr.net/npm/@expo-google-fonts/commissioner@0.4.1/800ExtraBold/Commissioner_800ExtraBold.ttf";
const FONT_B = "https://cdn.jsdelivr.net/npm/@expo-google-fonts/commissioner@0.4.1/700Bold/Commissioner_700Bold.ttf";
const FONT_R = "https://cdn.jsdelivr.net/npm/@expo-google-fonts/commissioner@0.4.1/400Regular/Commissioner_400Regular.ttf";
const LOGO = "https://fresh2go.gr/brand/fresh2go-mark-square.png";

// Brand = fresh2go.gr website: cream #FFF7EC, deep orange #EA580C, ink #1A120C, Commissioner.
const W = 1080, H = 1350, X = 80;
const rgb = (r: number, g: number, b: number, a = 255) => Image.rgbaToColor(r, g, b, a);
const C = {
  cream: rgb(255, 247, 236), ink: rgb(26, 18, 12), muted: rgb(98, 84, 74),
  orange: rgb(234, 88, 12), white: rgb(255, 255, 255), line: rgb(240, 228, 214),
};

const cache: { xb?: Uint8Array; b?: Uint8Array; r?: Uint8Array; logo?: Image | null } = {};
async function bytes(u: string) {
  const r = await fetch(u);
  if (!r.ok) throw new Error(`fetch ${u} ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
}
async function assets() {
  if (!cache.xb) cache.xb = await bytes(FONT_XB);
  if (!cache.b) cache.b = await bytes(FONT_B);
  if (!cache.r) cache.r = await bytes(FONT_R);
  if (cache.logo === undefined) {
    try {
      const l = (await Image.decode(await bytes(LOGO))) as Image;
      l.resize(96, 96);
      l.roundCorners(22);
      cache.logo = l;
    } catch { cache.logo = null; }
  }
  return cache as { xb: Uint8Array; b: Uint8Array; r: Uint8Array; logo: Image | null };
}

const text = (font: Uint8Array, size: number, s: string, color: number) => Image.renderText(font, size, s, color);
function box(w: number, h: number, r: number, color: number) {
  const b = new Image(w, h);
  b.fill(color);
  if (r > 0) b.roundCorners(r);
  return b;
}

type Spec = {
  kicker?: string;      // small orange caps line, default "ΙΩΑΝΝΙΝΑ"
  headline: string;     // big left-aligned headline; use \n for line breaks (max 3 lines)
  lines?: string[];     // up to 3 sub lines
  badge_title?: string; // orange card title
  badge_code?: string;  // white pill in the card (e.g. WELCOME)
  footer?: string[];    // up to 2 lines
  url?: string;         // CTA button text target, default fresh2go.gr
  cta?: string;         // CTA button label, default "Παράγγειλε στο fresh2go.gr"
};

async function render(spec: Spec): Promise<Uint8Array> {
  const { xb, b, r, logo } = await assets();
  const img = new Image(W, H);
  img.fill(C.cream);

  // Header bar like the website nav.
  img.composite(box(W, 150, 0, C.white), 0, 0);
  img.composite(box(W, 2, 0, C.line), 0, 150);
  let hx = X;
  if (logo) { img.composite(logo, X, 27); hx = X + 116; }
  const fresh = text(xb, 58, "Fresh", C.ink);
  img.composite(fresh, hx, 38);
  img.composite(text(xb, 58, "2GO", C.orange), hx + fresh.width - 4, 38);

  let y = 215;
  img.composite(text(b, 30, (spec.kicker ?? "ΙΩΑΝΝΙΝΑ").toUpperCase(), C.orange), X, y);
  y += 58;

  const heads = spec.headline.split("\n").slice(0, 3);
  const longest = Math.max(...heads.map((h) => h.length));
  const hs = longest > 16 ? 88 : longest > 11 ? 104 : 124;
  for (const h of heads) {
    const t = text(xb, hs, h, C.ink);
    img.composite(t, X - 4, y);
    y += Math.round(hs * 1.08);
  }
  y += 18;
  for (const line of (spec.lines ?? []).slice(0, 3)) {
    img.composite(text(r, 42, line, C.muted), X, y);
    y += 56;
  }
  y += 34;

  if (spec.badge_title || spec.badge_code) {
    const ch = spec.badge_code ? 250 : 130;
    img.composite(box(W - 2 * X, ch, 44, C.orange), X, y);
    if (spec.badge_title) {
      img.composite(text(b, spec.badge_title.length > 26 ? 38 : 44, spec.badge_title, C.white), X + 50, y + 38);
    }
    if (spec.badge_code) {
      const code = text(xb, 70, spec.badge_code, C.ink);
      const pw = code.width + 90;
      img.composite(box(pw, 116, 58, C.white), X + 46, y + 108);
      img.composite(code, X + 46 + 45, y + 120);
    }
    y += ch + 40;
  }

  const f = spec.footer ?? [];
  if (f[0]) { img.composite(text(b, 40, f[0], C.ink), X, y); y += 54; }
  if (f[1]) { img.composite(text(r, 36, f[1], C.muted), X, y); y += 50; }

  // CTA button pinned to the bottom, like the website's orange button.
  const label = spec.cta ?? `Παράγγειλε στο ${spec.url ?? "fresh2go.gr"}`;
  const lt = text(b, 44, label, C.white);
  const bw = lt.width + 120, bh = 112, by = H - bh - 70;
  img.composite(box(bw, bh, 56, C.orange), X, by);
  img.composite(lt, X + 60, by + 30);

  return await img.encodeJPEG(88);
}

Deno.serve(async (req) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405 });
  }
  const url = new URL(req.url);
  const id = (url.searchParams.get("id") || "").replace(/\.(jpe?g|png)$/i, "");
  if (!UUID.test(id)) return new Response("Not found", { status: 404 });

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data, error } = await admin
    .from("social_media_assets")
    .select("mime, data_b64, spec")
    .eq("id", id)
    .maybeSingle();
  if (error || !data) return new Response("Not found", { status: 404 });

  try {
    let bin: Uint8Array;
    let mime = "image/jpeg";
    if (data.data_b64) {
      bin = Uint8Array.from(atob(data.data_b64), (c) => c.charCodeAt(0));
      mime = data.mime;
    } else {
      bin = await render(data.spec as Spec);
    }
    return new Response(req.method === "HEAD" ? null : bin, {
      status: 200,
      headers: { "Content-Type": mime, "Content-Length": String(bin.length), "Cache-Control": "public, max-age=86400" },
    });
  } catch (e) {
    console.error("social-image render error", e);
    return new Response("Render failed", { status: 500 });
  }
});
