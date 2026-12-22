/* Network first, and always checked with the server, so updates show up at once; the cache is only for playing offline. */
const CACHE = 'jordies-adventure-2026.12.22.1242';
const FILES = ['./', 'index.html', 'js/story.js?v=2026.12.22.1242', 'js/core.js?v=2026.12.22.1242', 'js/art.js?v=2026.12.22.1242', 'js/audio.js?v=2026.12.22.1242', 'js/main.js?v=2026.12.22.1242', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png', 'fonts/berkshire-swash.woff2', 'fonts/grandstander.woff2'];
self.addEventListener('install', (e) => e.waitUntil(
  caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('version.json')) return;
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request).then((hit) => hit || caches.match(e.request, { ignoreSearch: true }))));
});
