// Public image endpoint for Fresh2GO Instagram posts.
// GET /social-image?id=<uuid>  -> JPEG.
// Rows in public.social_media_assets hold either raw bytes (data_b64) or a
// `spec` that this function renders:
//   - photo post (spec.photo_url): a real menu photo fills the frame, store logo top-left,
//     small Fresh2GO mark, optional one short line. Looks like a real restaurant post.
//   - text post (spec.headline): the Fresh2GO promo template.
// Photos/logos from Wolt's CDN are copied once into our storage (item-images/social-cache).
// Rows are written only via SQL (service role); this function only writes its image cache.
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
  // Photo post
  photo_url?: string;   // real dish photo (menu_items.image_url)
  logo_url?: string;    // store logo
  caption?: string;     // one short line on the photo, e.g. "Μαργαρίτα · €8"
  sub?: string;         // smaller second line, e.g. "Pizza Pan 1+1"
  promo?: string;       // photo post: orange promo card bottom-left ("\n" = 2nd line)
  promo_sub?: string;   // small line under the promo title
  promo_can?: boolean;  // photo post: draw a Fresh2GO drink can bottom-right
};

const PHOTO_HOSTS = ["imageproxy.wolt.com", "wolt-menu-images-cdn.wolt.com", "ojkesspghyqmjmupybva.supabase.co", "fresh2go.gr"];
// deno-lint-ignore no-explicit-any
let adminClient: any = null;

/** Fetch an image, keeping our own copy so we don't depend on outside hosts. */
async function cachedImage(u: string): Promise<Image> {
  const url = new URL(u);
  if (!PHOTO_HOSTS.includes(url.hostname)) throw new Error("host not allowed");
  const key = "social-cache/" + url.hostname.replace(/[^a-z0-9]/gi, "_") + "_" +
    url.pathname.replace(/[^a-z0-9]/gi, "_").slice(-80);
  const bucket = adminClient?.storage.from("item-images");
  if (bucket) {
    const { data } = await bucket.download(key);
    if (data) {
      try { return (await Image.decode(new Uint8Array(await data.arrayBuffer()))) as Image; } catch { /* refetch */ }
    }
  }
  const r = await fetch(url.hostname === "imageproxy.wolt.com" ? `${u}?w=1400` : u, { headers: { Accept: "image/jpeg,image/png" } });
  if (!r.ok) throw new Error(`fetch ${u} ${r.status}`);
  const buf = new Uint8Array(await r.arrayBuffer());
  const img = (await Image.decode(buf)) as Image;
  if (bucket) {
    const ct = r.headers.get("content-type") ?? "image/jpeg";
    await bucket.upload(key, buf, { contentType: ct, upsert: true }).catch(() => {});
  }
  return img;
}

/** Crop away near-white margins (many logos sit in a big white square). */
function trimWhite(src: Image): Image {
  const { width: w, height: h, bitmap } = src;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  // Skip a 3% border (shadows/lines at the file edge) and ignore very light greys.
  const mx = Math.round(w * 0.03), my = Math.round(h * 0.03);
  for (let y = my; y < h - my; y += 2) {
    for (let x = mx; x < w - mx; x += 2) {
      const i = (y * w + x) * 4;
      const a = bitmap[i + 3];
      if (a > 20 && (bitmap[i] < 200 || bitmap[i + 1] < 200 || bitmap[i + 2] < 200)) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return src;
  const pad = Math.round(Math.max(maxX - minX, maxY - minY) * 0.08);
  minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
  maxX = Math.min(w - 1, maxX + pad); maxY = Math.min(h - 1, maxY + pad);
  return src.clone().crop(minX, minY, maxX - minX + 1, maxY - minY + 1);
}

/** Scale to cover w×h, then centre-crop. */
function cover(src: Image, w: number, h: number): Image {
  const s = Math.max(w / src.width, h / src.height);
  const img = src.clone().resize(Math.ceil(src.width * s), Math.ceil(src.height * s));
  return img.crop(Math.floor((img.width - w) / 2), Math.floor((img.height - h) / 2), w, h);
}

// ---- BEGIN PROMO ----
/** A drink can with the Fresh2GO wordmark, drawn in code (no outside image). */
async function drawCan(xb: Uint8Array, b: Uint8Array, cw = 280, ch = 470): Promise<Image> {
  const pad = 40;
  const out = new Image(cw + pad * 2, ch + pad * 2);
  // soft shadow (stacked translucent rounded boxes)
  for (let i = 14; i >= 1; i--) {
    const g = i * 3;
    out.composite(box(cw + g * 2, ch + g, 40 + g, rgb(15, 8, 2, 7)), pad - g + 16, pad - Math.round(g / 2) + 22);
  }
  const rimT = 40, rimB = 34, bandT = rimT + 118, bandB = rimT + 342;
  const body = new Image(cw, ch);
  body.fill((x: number, y: number) => {
    const t = (x - 1) / (cw - 1);
    const k = 0.66 + 0.34 * Math.sin(Math.PI * t);
    const hl = Math.max(0, 1 - Math.abs(t - 0.27) / 0.06) * 0.5;
    let base: number[];
    if (y <= rimT || y >= ch - rimB) base = [205, 208, 212];
    else if (y > bandT && y < bandB) base = [255, 247, 236];
    else base = [234, 88, 12];
    const c = base.map((v) => Math.min(255, Math.round(v * k + 255 * hl)));
    return rgb(c[0], c[1], c[2], 255);
  });
  // silhouette: main body + narrower rounded top and bottom
  const mask = new Image(cw, ch);
  mask.composite(box(cw, ch - rimT - rimB + 12, 22, C.white), 0, rimT - 6);
  mask.composite(box(cw - 28, rimT + 12, 14, C.white), 14, 0);
  mask.composite(box(cw - 36, rimB + 12, 16, C.white), 18, ch - rimB - 12);
  const can = new Image(cw, ch);
  can.fill((x: number, y: number) => {
    const m = mask.getRGBAAt(x, y)[3];
    if (!m) return 0;
    const p = body.getRGBAAt(x, y);
    return rgb(p[0], p[1], p[2], m);
  });
  can.composite(box(cw - 8, 3, 0, rgb(140, 140, 146)), 4, rimT);
  can.composite(box(cw - 8, 3, 0, rgb(140, 140, 146)), 4, ch - rimB);
  const center = (img: Image, y: number) => can.composite(img, Math.round((cw - img.width) / 2), y);
  center(await text(xb, 50, "ΔΩΡΟ", C.white), rimT + 52);
  const f1 = await text(xb, 72, "Fresh", C.ink), f2 = await text(xb, 72, "2GO", C.orange);
  const gap = 4, top = bandT + Math.round((bandB - bandT - f1.height - f2.height - gap) / 2);
  center(f1, top);
  center(f2, top + f1.height + gap);
  center(await text(b, 28, "330ml", rgb(255, 240, 225)), ch - rimB - 56);
  // darken edges over the text too
  const shadeOver = new Image(cw, ch);
  shadeOver.fill((x: number, y: number) => {
    if (!mask.getRGBAAt(x, y)[3]) return 0;
    const t = (x - 1) / (cw - 1);
    return rgb(0, 0, 0, Math.round(70 * Math.pow(1 - Math.sin(Math.PI * t), 1.5)));
  });
  can.composite(shadeOver, 0, 0);
  out.composite(can, pad, pad);
  return out;
}

/** Orange promo card (left) + Fresh2GO can (right), bottom of a photo post.
 *  spec.promo: card title, "\n" for a second line; spec.promo_sub: small line; spec.promo_can: draw the can. */
async function drawPromo(img: Image, W: number, H: number, xb: Uint8Array, b: Uint8Array, r: Uint8Array, spec: Spec) {
  let canW = 0;
  if (spec.promo_can) {
    const can = await drawCan(xb, b);
    canW = can.width - 40;
    img.composite(can, W - can.width - 10, H - can.height - 24);
  }
  if (spec.promo) {
    const maxW = W - 56 - canW - 30 - 80;
    const lines = String(spec.promo).split("\n").slice(0, 2);
    let size = 58, ts: Image[] = [];
    for (; size >= 34; size -= 2) {
      ts = [];
      for (const l of lines) ts.push(await text(xb, size, l, C.white));
      if (Math.max(...ts.map((t) => t.width)) <= maxW) break;
    }
    const sub = spec.promo_sub ? await text(r, 34, spec.promo_sub, rgb(255, 236, 220)) : null;
    if (sub && sub.width > maxW) sub.resize(maxW, Image.RESIZE_AUTO);
    const lh = Math.round(size * 1.18);
    const cw = Math.max(...ts.map((t) => t.width), sub ? sub.width : 0) + 80;
    const chh = 52 + lh * ts.length + (sub ? 50 : 0);
    const cy = H - chh - 64;
    img.composite(box(cw, chh, 40, rgb(234, 88, 12, 245)), 56, cy);
    ts.forEach((t, i) => img.composite(t, 96, cy + 22 + i * lh));
    if (sub) img.composite(sub, 98, cy + 30 + lh * ts.length);
  }
}
// ---- END PROMO ----

async function renderPhoto(spec: Spec): Promise<Uint8Array> {
  const { xb, b, r } = await assets();
  const img = new Image(W, H);
  img.fill(C.cream);
  img.composite(cover(await cachedImage(spec.photo_url!), W, H), 0, 0);

  // Soft dark fade at the bottom so the line stays readable (only if there is text).
  const hasText = !!(spec.caption || spec.sub);
  if (hasText) {
    const fade = 420;
    for (let i = 0; i < fade; i++) {
      const a = Math.round(170 * Math.pow(i / fade, 1.6));
      img.composite(box(W, 1, 0, rgb(20, 12, 6, a)), 0, H - fade + i);
    }
  }

  // Store logo: white rounded tile, top-left.
  if (spec.logo_url) {
    try {
      const logo = trimWhite(await cachedImage(spec.logo_url));
      // Fit inside the tile keeping the logo's shape (wide wordmarks get a wider tile).
      const ratio = logo.width / logo.height;
      const th = 176, tw = Math.min(380, Math.max(176, Math.round(ratio * 150) + 26));
      const tile = box(tw, th, 36, C.white);
      const s = Math.min((tw - 26) / logo.width, (th - 26) / logo.height);
      const l = logo.clone().resize(Math.max(1, Math.round(logo.width * s)), Math.max(1, Math.round(logo.height * s)));
      tile.composite(l, Math.round((tw - l.width) / 2), Math.round((th - l.height) / 2));
      img.composite(tile, 56, 56);
    } catch (e) { console.warn("logo failed", e); }
  }

  if (spec.caption) img.composite(text(xb, spec.caption.length > 22 ? 58 : 70, spec.caption, C.white), 64, H - (spec.sub ? 196 : 150));
  if (spec.sub) img.composite(text(r, 38, spec.sub, rgb(255, 240, 225)), 66, H - 112);

  if (spec.promo || spec.promo_can) {
    await drawPromo(img, W, H, xb, b, r, spec);
    return await img.encodeJPEG(90);
  }

  // Small Fresh2GO mark bottom-right.
  const f1 = text(b, 34, "Fresh", hasText ? C.white : C.ink);
  const f2 = text(b, 34, "2GO", C.orange);
  const pillW = f1.width + f2.width + 44;
  const px = W - pillW - 52, py = H - 96;
  if (!hasText) img.composite(box(pillW, 60, 30, rgb(255, 255, 255, 235)), px, py - 8);
  img.composite(f1, px + 22, py + 2);
  img.composite(f2, px + 22 + f1.width - 2, py + 2);

  return await img.encodeJPEG(90);
}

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
  adminClient = admin;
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
      const spec = data.spec as Spec;
      bin = spec?.photo_url ? await renderPhoto(spec) : await render(spec);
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

