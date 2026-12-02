/* ============================================================
   서비스 워커 — 오프라인 보기용 캐시
   · 범위: /app/ 안에서만 동작합니다 (기존 사이트에 영향 없음)
   · 내용을 고쳤을 때는 아래 VERSION 을 올리면 기기에 반영됩니다.
   ============================================================ */

var VERSION = "v1.0.8-2026-12-03";
var CACHE = "gj-app-" + VERSION;

var PRECACHE = [
  "./",
  "./index.html",
  "./shortform.html",
  "./kakao-friends.html",
  "./expo.html",
  "./privacy.html",
  "./offline.html",
  "./styles.css",
  "./app.js",
  "./config.js",
  "./manifest.webmanifest",
  "./data/notices.json",
  "./icons/favicon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon-180.png"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      // 하나가 실패해도 나머지는 담기도록 개별로 넣습니다.
      return Promise.all(PRECACHE.map(function (url) {
        return cache.add(new Request(url, { cache: "reload" })).catch(function () { return null; });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k !== CACHE && k.indexOf("gj-app-") === 0) return caches.delete(k);
        return null;
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("message", function (event) {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

function isSameOrigin(url) {
  return url.origin === self.location.origin;
}

function inScope(url) {
  return isSameOrigin(url) && url.pathname.indexOf(new URL("./", self.location.href).pathname) === 0;
}

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;

  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (!inScope(url)) return; // 카카오톡 채널·구글 폼 등 바깥 주소는 그대로 둡니다.

  // 1) 화면 이동: 네트워크 우선 → 캐시 → 오프라인 안내
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
        return res;
      }).catch(function () {
        return caches.match(req).then(function (hit) {
          return hit || caches.match("./offline.html") || caches.match("./index.html");
        });
      })
    );
    return;
  }

  // 2) 소식·설정 파일: 최신을 먼저, 실패하면 캐시
  //    (config.js 는 주소를 바꿔 넣는 파일이라 항상 새 것을 먼저 봅니다)
  if (url.pathname.indexOf("/data/") !== -1 || url.pathname.slice(-9) === "config.js") {
    event.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
        return res;
      }).catch(function () { return caches.match(req); })
    );
    return;
  }

  // 3) 나머지 파일: 캐시 먼저 보여 주고, 뒤에서 새 파일로 갱신
  event.respondWith(
    caches.match(req).then(function (hit) {
      var network = fetch(req).then(function (res) {
        if (res && res.status === 200 && res.type === "basic") {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () { return hit; });
      return hit || network;
    })
  );
});
