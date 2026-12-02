// ClearClause 오프라인용 서비스 워커 (10단계)
// - 화면(페이지)·앱 코드는 인터넷이 없을 때도 열리게 저장
// - /api/* (AI·메일·사진 다시 읽기)는 절대 저장하지 않음
// - 페이지는 '인터넷 먼저, 안 되면 저장본'이라 새 버전이 바로 반영됨
const CACHE = "cc-v4";
const PAGES = ["/", "/review", "/review/result", "/review/finding", "/review/report", "/forms", "/compare", "/compare/pick", "/fill", "/history", "/settings"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([...PAGES, "/templates/skeleton.hwpx"])).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.pathname.startsWith("/api/")) return;

  // 앱 코드·아이콘·글자 인식 파일: 저장본 먼저
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/tess/") || url.pathname === "/pdf.worker.min.mjs") {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      }))
    );
    return;
  }
  // 페이지: 인터넷 먼저, 실패하면 저장본 (?i= 같은 주소 뒤 값은 무시)
  if (req.mode === "navigate" || req.headers.get("accept")?.includes("text/html")) {
    e.respondWith(
      fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(url.pathname, copy)); }
        return res;
      }).catch(() => caches.match(url.pathname, { ignoreSearch: true }).then((hit) => hit || caches.match("/")))
    );
  }
});
