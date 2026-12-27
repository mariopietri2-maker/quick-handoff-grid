import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
const upsert = vi.fn(async () => ({ error: null }));
const removed: string[] = [];
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: (...a: unknown[]) => rpc(...a),
    auth: { getUser: async () => ({ data: { user: { id: 'owner' } } }) },
    from: () => ({ upsert, delete: () => ({ eq: async (_c: string, token: string) => { removed.push(token); return { error: null }; } }) }),
  },
}));
vi.mock('@/lib/pwa', () => ({ registerStorePwa: async () => null, isNativeShell: () => false }));

import { WEB_PUSH_PUBLIC_KEY, getStoreWebPushState, madeForKey } from '@/lib/web-push';

const bytes = (b64: string) => Uint8Array.from(atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const SERVER_KEY = WEB_PUSH_PUBLIC_KEY.replace(/^BI2/, 'BXx');

function browserWith(existingKey: string | null) {
  const make = (key: Uint8Array, id: string) => ({
    options: { applicationServerKey: key.buffer.slice(0) },
    toJSON: () => ({ endpoint: id }),
    unsubscribe: vi.fn(async () => { current = null; return true; }),
  });
  let current: ReturnType<typeof make> | null = existingKey ? make(bytes(existingKey), 'old') : null;
  const subscribe = vi.fn(async (o: { applicationServerKey: Uint8Array }) => (current = make(o.applicationServerKey, 'new')));
  const reg = { pushManager: { getSubscription: async () => current, subscribe } };
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { getRegistration: async () => reg, ready: Promise.resolve(reg) } });
  vi.stubGlobal('PushManager', class {});
  vi.stubGlobal('Notification', { permission: 'granted' });
  return { subscribe, old: current };
}

describe('store notifications follow the key the server signs with', () => {
  beforeEach(() => { rpc.mockReset(); upsert.mockClear(); removed.length = 0; });

  it('compares keys byte by byte', () => {
    const k = bytes(WEB_PUSH_PUBLIC_KEY);
    expect(madeForKey(k.buffer.slice(0) as ArrayBuffer, k)).toBe(true);
    expect(madeForKey(bytes(SERVER_KEY).buffer.slice(0) as ArrayBuffer, k)).toBe(false);
    expect(madeForKey(null, k)).toBe(false);
  });

  it('keeps a subscription made for the current key', async () => {
    rpc.mockResolvedValue({ data: SERVER_KEY, error: null });
    const b = browserWith(SERVER_KEY);
    expect(await getStoreWebPushState('owner')).toBe('enabled');
    expect(b.subscribe).not.toHaveBeenCalled();
    expect(upsert).toHaveBeenCalledTimes(1);
  });

  it('replaces one made for an old key, and removes the old device row', async () => {
    rpc.mockResolvedValue({ data: SERVER_KEY, error: null });
    const b = browserWith(WEB_PUSH_PUBLIC_KEY);
    expect(await getStoreWebPushState('owner')).toBe('enabled');
    expect(b.old!.unsubscribe).toHaveBeenCalled();
    expect(removed).toEqual(['{"endpoint":"old"}']);
    expect(Array.from(b.subscribe.mock.calls[0][0].applicationServerKey)).toEqual(Array.from(bytes(SERVER_KEY)));
  });

  it('leaves a working subscription alone when the server cannot be asked', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '500', message: 'network' } });
    const b = browserWith(SERVER_KEY);
    expect(await getStoreWebPushState('owner')).toBe('enabled');
    expect(b.old!.unsubscribe).not.toHaveBeenCalled();
  });

  it('works before the server has its own key (function not there yet)', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'not found' } });
    const b = browserWith(null);
    expect(await getStoreWebPushState('owner')).toBe('enabled');
    expect(Array.from(b.subscribe.mock.calls[0][0].applicationServerKey)).toEqual(Array.from(bytes(WEB_PUSH_PUBLIC_KEY)));
  });
});
