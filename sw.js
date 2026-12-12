// Equilibrium service worker: offline app shell.
// Navigations go to the network first (so a new version shows up on the next open) and fall back to
// the cached shell when offline. Hashed bundles and icons are served cache-first.
// The build id and precache list below are filled in by scripts/postbuild-web.mjs.
//
// Caches: this build's is 'companion2-<build>'. The first build ("Companion", Sep 2026) used
// 'companion-<build>'. Release 3.1 (Oct 17, 2026):
// - The worker reads only its own current cache. It used to search every cache on the origin,
//   oldest first, so a device that once ran the first build got that build's "Companion" manifest
//   (Chrome offered to rename the installed app) and, offline, its old shell.
// - On activate it deletes this app's older caches: 'companion2-…' and the first build's
//   'companion-…'. Other apps on the same origin (the lab's 'companionlab-…') are never touched.
// Lab (Oct 18, 2026): the restructure preview's caches are 'companionlab-…'. It clears only its own
// older caches and never the live app's 'companion2-…' / 'companion-…' on the shared origin.
const CACHE = 'companion2-mxko496o';
const PRECACHE = ["./","./manifest.webmanifest","./icons/icon-192.png","./icons/icon-512.png","./icons/apple-touch-icon.png","./fonts/cinzel-700.woff2","./fonts/nunito-400.woff2","./fonts/nunito-600.woff2","./fonts/nunito-700.woff2","./fonts/jost-400.woff2","./favicon.ico","./icons/favicon.svg","./today/stone-ground.jpg","./app/static/js/web/index-dd5c8add6fb9fffa875c308c48cfc6b9.js","./art/familiars/familiar-air-sylph-head.jpg","./art/familiars/familiar-earth-gnome-head.jpg","./art/familiars/familiar-fire-salamander-head.jpg","./art/familiars/familiar-water-undine-head.jpg","./art/seals/seal-air.jpg","./art/seals/seal-earth.jpg","./art/seals/seal-fire.jpg","./art/seals/seal-water.jpg"];
const OURS = (k) => k.startsWith('companion2-') || k.startsWith('companion-');
const ownCache = () => caches.open(CACHE);

self.addEventListener('install', (event) => {
  // cache: 'reload' skips the browser's HTTP cache, so a new version stores fresh copies.
  event.waitUntil(ownCache().then((c) => c.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => OURS(k) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

// Build 1 leftovers (Nov 8): the page asks which build this worker is, so the "new version" banner shows only when
// the worker that took over is a different build from the page (public/index.html).
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'equilibrium-build' && event.ports && event.ports[0]) {
    event.ports[0].postMessage({ build: CACHE.slice(CACHE.lastIndexOf('-') + 1) });
  }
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
          ownCache().then((c) => c.put('./', copy));
          return res;
        })
        .catch(() => ownCache().then((c) => c.match('./').then((r) => r || c.match(req)))),
    );
    return;
  }

  event.respondWith(
    ownCache().then((c) =>
      c.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok && /\.(js|png|jpg|webp|woff2|mp3|m4a|webmanifest|ico)$/.test(url.pathname)) {
              c.put(req, res.clone());
            }
            return res;
          }),
      ),
    ),
  );
});
