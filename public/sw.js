/* fresh2go — PWA service worker (customer / store / driver). */
const CACHE = 'fresh-pwa-v7';
const PRECACHE = [
  '/',
  '/order',
  '/store',
  '/driver',
  '/manifest.json',
  '/manifest-store.json',
  '/manifest-customer.json',
  '/manifest-driver.json',
  '/icons/store-192.png',
  '/icons/store-512.png',
  '/icons/app-192.png',
  '/icons/app-512.png',
  '/favicon.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))),
    ).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(url.pathname || '/', copy)).catch(() => {});
          return res;
        })
        .catch(async () => {
          const path = url.pathname || '/';
          const candidates = [path, '/order', '/store', '/driver', '/'];
          for (const p of candidates) {
            const hit = await caches.match(p);
            if (hit) return hit;
          }
          return caches.match('/');
        }),
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      const networked = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);
      return cached || networked;
    }),
  );
});

/* ---- Web Push (store "Νέα παραγγελία" alerts when the page is closed) ---- */
self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: 'Fresh2GO', body: event.data ? event.data.text() : '' };
  }
  const title = payload.title || 'Fresh2GO';
  const data = payload.data || {};
  const options = {
    body: payload.body || '',
    icon: '/icons/store-192.png',
    badge: '/icons/store-192.png',
    tag: payload.tag || data.order_id || undefined,
    renotify: true,
    requireInteraction: data.type === 'new_order',
    vibrate: [300, 150, 300, 150, 300],
    data: { url: payload.url || '/store', ...data },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || '/store';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const c of clients) {
        if (new URL(c.url).pathname.startsWith('/store') && 'focus' in c) {
          return c.focus();
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});
