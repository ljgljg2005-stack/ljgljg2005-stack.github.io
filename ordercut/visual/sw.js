/* OrderCut 영상오더컷 서비스워커 — 범위: /ordercut/visual/
   · 캐시 이름 접두어를 'ocvisual-' 로 두어 다른 OrderCut 화면의 캐시 정리와 섞이지 않게 합니다. */
const VERSION = 'ocvisual-v1.0.2-2026-12-11';
const SCOPE = '/ordercut/visual/';
const SHELL = [
  SCOPE,
  SCOPE + 'index.html',
  SCOPE + 'styles.css?v=1.0.2',
  SCOPE + 'app.js?v=1.0.2',
  SCOPE + 'config.js?v=1.0.2',
  SCOPE + 'manifest.webmanifest',
  SCOPE + 'icons/icon-192.png',
  SCOPE + 'icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((k) => k.startsWith('ocvisual-') && k !== VERSION).map((k) => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (!url.pathname.startsWith(SCOPE)) return;

  /* 화면(HTML)은 항상 최신을 먼저 시도 */
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match(SCOPE)))
    );
    return;
  }

  /* 설정 파일은 항상 최신 우선 */
  if (url.pathname === SCOPE + 'config.js') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((hit) => {
      const network = fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => hit);
      return hit || network;
    })
  );
});
