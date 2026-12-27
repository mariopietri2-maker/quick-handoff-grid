/**
 * Browser (Web Push) notifications for the store website / installed store PWA.
 *
 * The store app runs in the browser, so it can't use Firebase like the native apps.
 * The owner allows notifications once; the browser subscription is saved in
 * push_tokens (platform='web', app='store') and send-push delivers "Νέα παραγγελία"
 * even when the page is closed (Android Chrome, desktop, iOS 16.4+ installed PWA).
 */
import { supabase } from '@/integrations/supabase/client';
import { registerStorePwa, isNativeShell } from '@/lib/pwa';

/** First public key we shipped. Used only until the server has made its own pair (get_push_public_key). */
export const WEB_PUSH_PUBLIC_KEY =
  'BI2_OeykK5mQDg2l3riU_EoU3qs6radZDXiI0Arfor_dO8m0m7ffk-K3VwzwRqSWRi--wvo8lSENV285dJ7QpDk';

export type WebPushState = 'unsupported' | 'denied' | 'enabled' | 'available';

export function webPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    !isNativeShell() &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(b64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function getRegistration(): Promise<ServiceWorkerRegistration | null> {
  const existing = await navigator.serviceWorker.getRegistration('/');
  return existing ?? (await registerStorePwa());
}

async function currentUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getUser();
  return data?.user?.id ?? null;
}

/**
 * The public key the server signs with. Null when we couldn't ask (offline): then an existing
 * subscription is left alone.
 */
async function serverPublicKey(): Promise<string | null> {
  try {
    const { data, error } = await (supabase as any).rpc('get_push_public_key');
    if (error) return error.code === 'PGRST202' ? WEB_PUSH_PUBLIC_KEY : null; // older server: function missing
    return typeof data === 'string' && /^[A-Za-z0-9_-]{80,95}$/.test(data) ? data : WEB_PUSH_PUBLIC_KEY;
  } catch {
    return null;
  }
}

/** Was this subscription made for that key? A browser that doesn't say counts as "no". */
export function madeForKey(current: ArrayBuffer | null | undefined, key: Uint8Array): boolean {
  if (!current) return false;
  const a = new Uint8Array(current);
  return a.length === key.length && a.every((v, i) => v === key[i]);
}

/**
 * This browser's subscription for the server's current key. One made for an older key can never
 * receive anything, so it is replaced (no tap needed once notifications are allowed).
 */
async function currentSubscription(reg: ServiceWorkerRegistration): Promise<PushSubscription | null> {
  const existing = await reg.pushManager.getSubscription();
  const publicKey = await serverPublicKey();
  if (!publicKey) return existing;
  const key = urlBase64ToUint8Array(publicKey);
  if (existing) {
    if (madeForKey(existing.options?.applicationServerKey, key)) return existing;
    const old = JSON.stringify(existing.toJSON());
    await existing.unsubscribe().catch(() => false);
    await (supabase as any).from('push_tokens').delete().eq('token', old).then(() => undefined, () => undefined);
  }
  await navigator.serviceWorker.ready;
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
}

async function saveSubscription(userId: string, sub: PushSubscription) {
  const { error } = await (supabase as any).from('push_tokens').upsert(
    {
      user_id: userId,
      token: JSON.stringify(sub.toJSON()),
      platform: 'web',
      app: 'store',
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'token' },
  );
  if (error) throw new Error(error.message);
}

/** Current state, and silently refreshes a granted subscription (keeps updated_at fresh). */
export async function getStoreWebPushState(userId?: string | null): Promise<WebPushState> {
  if (!webPushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission !== 'granted') return 'available';
  try {
    const reg = await getRegistration();
    // Also covers: permission given earlier but the browser never subscribed, or lost its subscription.
    const sub = reg ? await currentSubscription(reg) : null;
    if (!sub) return 'available';
    const uid = userId ?? (await currentUserId());
    if (uid) await saveSubscription(uid, sub);
    return 'enabled';
  } catch {
    return 'available';
  }
}

/** Ask permission (must be called from a tap) and subscribe this browser. */
export async function enableStoreWebPush(userId?: string | null): Promise<WebPushState> {
  if (!webPushSupported()) return 'unsupported';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'available';
  const reg = await getRegistration();
  if (!reg) throw new Error('Service worker not available');
  await navigator.serviceWorker.ready;
  const sub = await currentSubscription(reg);
  if (!sub) throw new Error('Could not subscribe');
  const uid = userId ?? (await currentUserId());
  if (!uid) throw new Error('Not signed in');
  await saveSubscription(uid, sub);
  return 'enabled';
}

/** True once the server signs with its own key: only then can a test notification arrive. */
export async function storePushIsOn(): Promise<boolean> {
  const { data, error } = await (supabase as any).rpc('get_push_public_key');
  return !error && typeof data === 'string' && data.length > 80;
}

/** Asks the server to push one test notification to this owner's devices. */
export async function sendTestStorePush(): Promise<'sent' | 'no_device'> {
  const { data, error } = await (supabase as any).rpc('send_test_store_push');
  if (error) throw new Error(error.message);
  return data === 'no_device' ? 'no_device' : 'sent';
}
