// Public image endpoint for Fresh2GO Instagram posts.
// GET /social-image?id=<uuid>  -> JPEG.
// Rows in public.social_media_assets hold either raw bytes (data_b64) or a
// `spec` that this function renders with the Fresh2GO promo template.
// Rows are written only via SQL (service role); this function never writes.
import { createClient } from "npm:@supabase/supabase-js@2";
import { Image } from "https://deno.land/x/imagescript@1.3.0/mod.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FONT_B = "https://cdn.jsdelivr.net/npm/dejavu-fonts-ttf@2.37.3/ttf/DejaVuSans-Bold.ttf";
const FONT_R = "https://cdn.jsdelivr.net/npm/dejavu-fonts-ttf@2.37.3/ttf/DejaVuSans.ttf";
const LOGO = "https://fresh2go.gr/brand/fresh2go-mark-square.png";

const W = 1080, H = 1350;
const rgb = (r: number, g: number, b: number, a = 255) => Image.rgbaToColor(r, g, b, a);
const C = {
  cream: rgb(255, 247, 236), ink: rgb(26, 18, 12), muted: rgb(110, 92, 78),
  orange: rgb(255, 138, 61), peach: rgb(255, 226, 200), peach2: rgb(255, 236, 214), white: rgb(255, 255, 255),
};

let cache: { b?: Uint8Array; r?: Uint8Array; logo?: Image } = {};
async function bytes(u: string) {
  const r = await fetch(u);
  if (!r.ok) throw new Error(`fetch ${u} ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
}
async function assets() {
  if (!cache.b) cache.b = await bytes(FONT_B);
  if (!cache.r) cache.r = await bytes(FONT_R);
  if (!cache.logo) {
    try {
      cache.logo = (await Image.decode(await bytes(LOGO))) as Image;
      cache.logo.resize(170, 170);
    } catch { /* logo optional */ }
  }
  return cache as Required<typeof cache>;
}

function text(font: Uint8Array, size: number, s: string, color: number) {
  // renderText scale is roughly the pixel size of the font.
  return Image.renderText(font, size, s, color);
}
function center(img: Image, part: Image, y: number) {
  img.composite(part, Math.round((W - part.width) / 2), y);
}
function roundedBox(w: number, h: number, r: number, color: number) {
  const box = new Image(w, h);
  box.fill(color);
  box.roundCorners(r);
  return box;
}

type Spec = {
  kicker?: string;           // small line under the logo, e.g. "Delivery"
  headline: string;          // big line
  lines?: string[];          // up to 3 sub lines
  badge_title?: string;      // orange card title
  badge_code?: string;       // white pill inside the card (e.g. WELCOME)
  footer?: string[];         // up to 2 lines
  url?: string;              // orange url at the bottom
};

async function render(spec: Spec): Promise<Uint8Array> {
  const { b, r, logo } = await assets();
  const img = new Image(W, H);
  img.fill(C.cream);
  img.drawCircle(980, 150, 420, C.peach);
  img.drawCircle(60, 1340, 360, C.peach2);

  if (logo) img.composite(logo, 80, 80);
  img.composite(text(b, 72, "fresh2go", C.ink), 270, 100);
  img.composite(text(r, 34, spec.kicker ?? "Delivery", C.muted), 274, 192);

  const headSize = spec.headline.length > 12 ? 92 : 120;
  center(img, text(b, headSize, spec.headline, C.ink), 390);
  let y = 545;
  for (const line of (spec.lines ?? []).slice(0, 3)) {
    center(img, text(r, 46, line, C.ink), y);
    y += 60;
  }

  if (spec.badge_title || spec.badge_code) {
    const card = roundedBox(800, spec.badge_code ? 280 : 150, 40, C.orange);
    img.composite(card, 140, 730);
    if (spec.badge_title) {
      const t = text(b, spec.badge_title.length > 24 ? 40 : 46, spec.badge_title, C.white);
      center(img, t, 770);
    }
    if (spec.badge_code) {
      img.composite(roundedBox(480, 120, 28, C.white), 300, 850);
      center(img, text(b, 72, spec.badge_code, C.ink), 870);
    }
  }

  const f = spec.footer ?? [];
  if (f[0]) center(img, text(b, 44, f[0], C.ink), 1075);
  if (f[1]) center(img, text(r, 40, f[1], C.muted), 1148);
  center(img, text(b, 56, spec.url ?? "fresh2go.gr", C.orange), 1225);

  return await img.encodeJPEG(85);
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
