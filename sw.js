// education-hub 서비스 워커 — 게임 자산을 캐시해 오프라인에서도 연다.
const CACHE_VERSION = 'v7';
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

// 설치 시 허브 핵심 자산을 미리 캐시한다 (앱 자산은 첫 방문 때 런타임 캐시).
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
      .catch(() => { /* 일부 자산 실패는 무시하고 런타임 캐시에 맡긴다 */ }),
  );
});

// 버전이 바뀐 캐시는 정리해 오래된 화면이 남지 않게 한다.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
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
