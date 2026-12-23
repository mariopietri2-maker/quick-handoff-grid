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

/** Public VAPID key (safe to ship). The private key lives only in Supabase secrets. */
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
    let sub = await reg?.pushManager.getSubscription();
    // Permission was given earlier but the browser never subscribed (or the subscription was lost):
    // subscribe now — no tap is needed once permission is granted.
    if (!sub && reg) {
      await navigator.serviceWorker.ready;
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(WEB_PUSH_PUBLIC_KEY),
      });
    }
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
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(WEB_PUSH_PUBLIC_KEY),
    }));
  const uid = userId ?? (await currentUserId());
  if (!uid) throw new Error('Not signed in');
  await saveSubscription(uid, sub);
  return 'enabled';
}
