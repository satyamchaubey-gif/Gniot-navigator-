// Keeps the app working without internet and shows notifications.
// __FILES__ and __VERSION__ are filled in by vite.config.ts at build time.
const SHELL = 'shell-__VERSION__';
const TILES = 'tiles-v1', FONTS = 'fonts-v1';
const FILES = __FILES__;
const MAX_TILES = 600;

self.addEventListener('install', e => e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (![SHELL, TILES, FONTS].includes(name)) await caches.delete(name);
  await self.clients.claim();
})()));

async function save(name, request, response) {
  const cache = await caches.open(name);
  await cache.put(request, response);
  if (name !== TILES) return;
  const keys = await cache.keys();
  for (const old of keys.slice(0, Math.max(0, keys.length - MAX_TILES))) await cache.delete(old);
}
// The browser's own cache still decides when a tile is refreshed; our copy is only for offline.
// Only tiles someone has looked at are kept: OpenStreetMap does not allow downloading areas ahead.
async function networkFirst(event, name) {
  try {
    const response = await fetch(event.request);
    if (response.ok) event.waitUntil(save(name, event.request, response.clone()).catch(() => {}));
    return response;
  } catch (error) {
    const saved = await caches.match(event.request);
    if (saved) return saved;
    throw error;
  }
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin === location.origin) {
    if (url.pathname.startsWith('/api/')) return; // private data never goes in this cache
    if (request.mode === 'navigate') event.respondWith(fetch(request).catch(() => caches.match('/')));
    else event.respondWith(caches.match(request).then(saved => saved ?? fetch(request)));
  } else if (url.hostname === 'tile.openstreetmap.org') event.respondWith(networkFirst(event, TILES));
  else if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') event.respondWith(networkFirst(event, FONTS));
});

self.addEventListener('push', event => event.waitUntil((async () => {
  let alert = null;
  try { const res = await fetch('/api/alert'); if (res.ok) alert = await res.json(); } catch { /* show the general text */ }
  const tab = alert?.tab ?? 'connect';
  await self.registration.showNotification(alert?.title ?? 'GNIOT Navigator', { body: alert?.body ?? 'You have something new.', icon: '/icon-192.png', tag: tab, data: { tab } });
})()));

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const { tab } = event.notification.data;
  event.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: 'window' });
    if (!open) return self.clients.openWindow(`/?tab=${tab}`);
    open.postMessage({ tab });
    await open.focus();
  })());
});
