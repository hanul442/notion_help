// 홈 화면 앱으로 깔 수 있게 하는 작은 서비스 워커예요.
// 화면 파일은 한 번 받으면 저장해 두고(다음에 바로 열림), /api 는 늘 새로 받아요.
const CACHE = "hangeoreum-v1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(e.request);
      const fresh = fetch(e.request)
        .then((res) => {
          // 로그인 화면으로 넘어간 응답은 저장하지 않아요.
          if (res.ok && res.type === "basic" && !res.redirected) cache.put(e.request, res.clone());
          return res;
        })
        .catch(() => hit);
      return hit || fresh;
    }),
  );
});
