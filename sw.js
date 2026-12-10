// education-hub 서비스 워커 — 게임 자산을 캐시해 오프라인에서도 연다.
const CACHE_VERSION = 'v1';
const CACHE_NAME = 'education-hub-' + CACHE_VERSION;
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './icon.svg',
  './README.md',
  './data/games.json',
  './docs/UPDATELOG.md',
  './js/app.js',
  './js/changelog.js',
  './js/progress.js',
  './js/pwa.js',
  './js/registry.js',
  './package.json',
  './scripts/check-links.mjs',
  './tests/registry.test.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith('education-hub-') && k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        return res;
      })
      .catch(() => caches.match(event.request).then((m) => m || caches.match('./index.html')))
  );
});
