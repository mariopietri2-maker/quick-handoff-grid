/**
 * Copy menu photos that still point at an outside host (e.g. Wolt's CDN) into our
 * own public storage bucket `item-images`, then point menu_items.image_url at the
 * copy. Admin only. The image_url change goes through admin_set_menu_item_image
 * with the caller's own JWT, so the admin-only image guard stays in force.
 *
 * POST { store_ids?: string[], fill?: { item_id: string, url: string }[], stores?: boolean }
 *   fill: photos for items that have none yet (downloaded the same way).
 *   stores: also copy store logos and covers (stores.image_url / cover_image_url).
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.101.1";
import { getAuthedUser, hasCronSecret, unauthorized } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const BUCKET = "item-images";
const MAX_BYTES = 6 * 1024 * 1024;
const ALLOWED_HOSTS = ["imageproxy.wolt.com", "wolt-menu-images-cdn.wolt.com", "cdn.e-food.gr"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  // Server-side runs (cron secret) copy the files only and return the new URLs; an admin then
  // saves them, so the admin-only image guard still decides who changes images.
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const authHeader = req.headers.get("Authorization") ?? "";
  const bearer = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "";
  const cronMode = hasCronSecret(req) || (Boolean(serviceKey) && bearer === serviceKey);
  if (!cronMode) {
    const user = await getAuthedUser(req);
    if (!user) return unauthorized(corsHeaders);
    if (!user.isAdmin) return json({ error: "forbidden" }, 403);
  }

  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  // Caller-scoped client: the RPC checks has_role(auth.uid(), 'admin').
  const asCaller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization")! } },
  });

  const body = await req.json().catch(() => ({}));
  const storeIds: string[] | undefined = Array.isArray(body.store_ids) ? body.store_ids : undefined;
  const fill: { item_id: string; url: string }[] = Array.isArray(body.fill) ? body.fill : [];
  const withStores = body.stores === true;

  let q = admin.from("menu_items").select("id, store_id, image_url").not("image_url", "is", null);
  if (storeIds?.length) q = q.in("store_id", storeIds);
  const { data: rows, error } = await q;
  if (error) return json({ error: error.message }, 500);

  const jobs: { id: string; store_id: string; src: string }[] = [];
  for (const r of rows ?? []) {
    const src = String(r.image_url ?? "");
    if (isExternal(src)) jobs.push({ id: r.id, store_id: r.store_id, src });
  }
  if (fill.length) {
    const ids = fill.map((f) => f.item_id);
    const { data: fillRows } = await admin.from("menu_items").select("id, store_id, image_url").in("id", ids);
    for (const r of fillRows ?? []) {
      const f = fill.find((x) => x.item_id === r.id);
      if (f && !r.image_url && isExternal(f.url)) jobs.push({ id: r.id, store_id: r.store_id, src: f.url });
    }
  }

  let copied = 0;
  const copiedUrls: { id: string; url: string }[] = [];
  const failed: { id: string; reason: string }[] = [];

  // Download one outside photo and store it in our bucket; returns our public URL.
  const copyOne = async (src: string, pathNoExt: string): Promise<string> => {
    const res = await fetch(jpegSource(src), { headers: { Accept: "image/webp,image/jpeg,image/png" } });
    if (!res.ok) throw new Error(`download ${res.status}`);
    const type = (res.headers.get("content-type") ?? "image/jpeg").split(";")[0].trim();
    if (!["image/jpeg", "image/png", "image/webp"].includes(type)) throw new Error(`unsupported image (${type})`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_BYTES) throw new Error(`size ${bytes.byteLength}`);
    const ext = type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg";
    const path = `${pathNoExt}.${ext}`;
    const up = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: type, upsert: true, cacheControl: "31536000" });
    if (up.error) throw new Error(`upload ${up.error.message}`);
    return admin.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  };

  // Store logos and covers.
  const storeUrls: { id: string; field: "image_url" | "cover_image_url"; url: string }[] = [];
  if (withStores) {
    let sq = admin.from("stores").select("id, image_url, cover_image_url");
    if (storeIds?.length) sq = sq.in("id", storeIds);
    const { data: stores } = await sq;
    for (const st of stores ?? []) {
      for (const field of ["image_url", "cover_image_url"] as const) {
        const src = String(st[field] ?? "");
        if (!isExternal(src)) continue;
        try {
          const publicUrl = await copyOne(src, `stores/${st.id}/${field === "image_url" ? "logo" : "cover"}`);
          if (!cronMode) {
            const { error: e } = await admin.from("stores").update({ [field]: publicUrl }).eq("id", st.id);
            if (e) throw new Error(`save ${e.message}`);
          }
          storeUrls.push({ id: st.id, field, url: publicUrl });
        } catch (e) {
          failed.push({ id: `${st.id}:${field}`, reason: e instanceof Error ? e.message : String(e) });
        }
      }
    }
  }

  for (const job of jobs) {
    try {
      const publicUrl = await copyOne(job.src, `menu/${job.store_id}/${job.id}`);
      if (cronMode) { copiedUrls.push({ id: job.id, url: publicUrl }); copied++; continue; }
      const { error: setErr } = await asCaller.rpc("admin_set_menu_item_image", {
        p_item_id: job.id,
        p_image_url: publicUrl,
      });
      if (setErr) throw new Error(`save ${setErr.message}`);
      copied++;
    } catch (e) {
      failed.push({ id: job.id, reason: e instanceof Error ? e.message : String(e) });
    }
  }

  return json({ ok: true, found: jobs.length, copied, failed, copiedUrls, storeUrls });
});

function isExternal(src: string): boolean {
  try {
    const u = new URL(src);
    return u.protocol === "https:" && ALLOWED_HOSTS.includes(u.hostname);
  } catch {
    return false;
  }
}

// efood serves AVIF by default, which Android can't show: ask its image CDN for JPEG.
function jpegSource(src: string): string {
  try {
    const u = new URL(src);
    if (u.hostname === "cdn.e-food.gr" && !u.pathname.startsWith("/cdn-cgi/")) {
      return `https://cdn.e-food.gr/cdn-cgi/image/format=jpeg${u.pathname}${u.search}`;
    }
  } catch { /* fall through */ }
  return src;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
