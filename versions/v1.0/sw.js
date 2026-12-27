/* Bee Stinger service worker. vite.config.ts fills in the version and the file list. */
const CACHE = 'bee-stinger@1.0-dbb18d8a5009';
const FILES = ["./","./assets/index-Cp9Xajty.css","./assets/index-DFQLixZ5.js","./icons/icon-180.png","./icons/icon-192.png","./icons/icon-512.png","./manifest.webmanifest","./voice/boss_bat.wav","./voice/boss_bear.wav","./voice/cave_bat.wav","./voice/cave_dark.wav","./voice/cave_lever.wav","./voice/cave_nofly.wav","./voice/door_open.wav","./voice/end1.wav","./voice/end2.wav","./voice/end3.wav","./voice/forest_bell.wav","./voice/forest_box.wav","./voice/forest_flower.wav","./voice/forest_quiet.wav","./voice/forest_siren.wav","./voice/forest_sticky.wav","./voice/forest_stuck.wav","./voice/hive_move.wav","./voice/hive_out.wav","./voice/hive_sting.wav","./voice/home_ruin.wav","./voice/intro1.wav","./voice/intro2.wav","./voice/joke1.wav","./voice/joke2.wav","./voice/joke3.wav","./voice/king_fall.wav","./voice/king_fight.wav","./voice/king_quake.wav","./voice/lose1.wav","./voice/low_honey.wav","./voice/moon_all.wav","./voice/moon_escape.wav","./voice/moon_escape2.wav","./voice/moon_hello.wav","./voice/moon_jump.wav"];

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
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('bee-stinger@1.0-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = request.mode === 'navigate' ? await cache.match('./', { ignoreVary: true }) : await cache.match(request, { ignoreSearch: true, ignoreVary: true });
    return hit ?? fetch(request);
  })());
});
