// education-hub 서비스 워커 — 게임 자산을 캐시해 오프라인에서도 연다.
const CACHE_VERSION = 'v5';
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

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  const isHTMLorJS = event.request.mode === 'navigate' || url.pathname.endsWith('.js') || url.pathname.endsWith('.html') || url.pathname.endsWith('/');
  if (isHTMLorJS) {
    // 최신 자원 우선: 네트워크 성공 시 캐시 갱신, 실패 시 캐시
    event.respondWith(
      fetch(event.request, { cache: 'no-store' })
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          return res;
        })
        .catch(() => caches.match(event.request).then((m) => m || caches.match('./index.html')))
    );
    return;
  }
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const fetched = fetch(event.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          return res;
        })
        .catch(() => cached);
      return cached || fetched;
    })
  );
});
