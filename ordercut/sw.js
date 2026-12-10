/* OrderCut 옛 서비스워커 은퇴 스크립트 — 범위: /ordercut/
   배열오더컷이 /ordercut/array/ 로 자리 잡으면서, /ordercut/ 범위에 남아 있던
   예전 서비스워커와 캐시를 정리하고 스스로 등록을 해제합니다.
   (새 배열오더컷 캐시 'ordercut-array-…' 는 건드리지 않습니다.) */
const KEEP_PREFIX = 'ordercut-array-';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith('ordercut-') && !k.startsWith(KEEP_PREFIX))
          .map((k) => caches.delete(k))
      );
    } catch (_) {}
    try { await self.registration.unregister(); } catch (_) {}
  })());
});
