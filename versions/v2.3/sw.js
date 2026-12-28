/*
 * Bee Stinger service worker. vite.config.ts fills in the version and the file list.
 * "new" is the newest version of the game at the main address. Old versions live in folders such as /v1.0/
 * with their own service worker and their own store (see tools/archive.mjs).
 */
const CACHE = 'bee-stinger@2.3-6731598e7b43';
const FILES = ["./","./assets/index-BWhVzXNo.css","./assets/index-DHHfUvgq.js","./icons/icon-180.png","./icons/icon-192.png","./icons/icon-512.png","./manifest.webmanifest"];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => Promise.all(FILES.map((f) => fetch(f, { cache: 'no-cache' }).then((r) => {
        // Cloudflare answers a missing file with the start page. Such an answer must not get into the store.
        if (!r.ok || (f !== './' && (r.headers.get('content-type') ?? '').includes('text/html'))) throw new Error(`${f}: ${r.status}`);
        return cache.put(f, r);
      }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('bee-stinger@2.3-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  // The online progress always comes from the server. It never gets into the store.
  if (new URL(request.url).pathname.startsWith('/api/')) return;
  // The folder of another version is not part of this one.
  if (/^v\d+\.\d+(\/|$)/.test(request.url.slice(self.registration.scope.length))) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = request.mode === 'navigate' ? await cache.match('./', { ignoreVary: true }) : await cache.match(request, { ignoreSearch: true, ignoreVary: true });
    return hit ?? fetch(request);
  })());
});
