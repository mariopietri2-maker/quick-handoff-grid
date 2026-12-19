import { supabase } from '@/integrations/supabase/client';

/**
 * Sends web errors (admin, store, checkout) to public.app_errors so they show
 * up in Admin → Προβλήματα next to the native app's errors.
 * Capped per page load and deduped so a render loop can't flood the table.
 */
const MAX_PER_LOAD = 20;
const seen = new Set<string>();
let sent = 0;

function webApp(): string {
  const p = typeof window !== 'undefined' ? window.location.pathname : '';
  if (p.startsWith('/admin')) return 'web-admin';
  if (p.startsWith('/store')) return 'web-store';
  if (p.startsWith('/driver')) return 'web-driver';
  return 'web-customer';
}

function isNoise(msg: string): boolean {
  return (
    msg.includes('ResizeObserver loop') ||
    msg.includes('Script error.') ||
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Load failed') ||
    msg.includes('NetworkError')
  );
}

export async function reportError(message: string, context?: Record<string, unknown> | string): Promise<void> {
  try {
    const msg = String(message || 'unknown').slice(0, 300);
    if (isNoise(msg)) return;
    const key = `${webApp()}|${msg}`;
    if (seen.has(key) || sent >= MAX_PER_LOAD) return;
    seen.add(key);
    sent += 1;
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user?.id ?? null;
    const ctx = typeof context === 'string' ? context : JSON.stringify({
      path: window.location.pathname,
      ua: navigator.userAgent.slice(0, 120),
      ...(context ?? {}),
    });
    await supabase.from('app_errors').insert({
      app: webApp(),
      user_id: uid,
      message: msg,
      context: ctx.slice(0, 2000),
    });
  } catch {
    /* never let reporting break the page */
  }
}

let installed = false;
export function installGlobalErrorReporting(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('error', (e) => {
    void reportError(e.message || String(e.error ?? 'error'), {
      kind: 'window.error',
      src: `${e.filename ?? ''}:${e.lineno ?? ''}`,
      stack: String((e.error as Error | undefined)?.stack ?? '').slice(0, 800),
    });
  });
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason as { message?: string; stack?: string } | undefined;
    void reportError(r?.message ?? String(e.reason ?? 'unhandled rejection'), {
      kind: 'unhandledrejection',
      stack: String(r?.stack ?? '').slice(0, 800),
    });
  });
}
