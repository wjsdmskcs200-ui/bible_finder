/* 개역개정 성경찾기 - 서비스 워커
   - 앱 화면(HTML/아이콘)만 보관해서 설치/오프라인 실행을 지원합니다.
   - 말씀 데이터(bible.json / bible.ver)는 항상 네트워크를 먼저 시도하고, 오프라인이면 저장해 둔 것을 씁니다.
   - 화면 코드를 고쳐 다시 배포하면, 앱을 한 번 열어 둔 뒤 그다음 실행부터 새 버전이 반영됩니다. (아래 VERSION 은 바꾸지 않아도 됨) */
const VERSION = "v3";
const CACHE = "bible-finder-" + VERSION;
const SHELL = ["./", "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "apple-touch-icon.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("bible-finder-") && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;   // 외부(Supabase 등)는 손대지 않음

  // 화면(HTML): 저장해 둔 화면을 먼저 바로 열고, 뒤에서 새 버전을 받아 둔다 (다음 실행부터 반영)
  //  → 인터넷이 없거나 '연결은 됐지만 응답이 없는' 상태여도 기다리지 않고 즉시 열린다.
  if (req.mode === "navigate") {
    e.respondWith(
      caches.match("./").then(cached => {
        const fresh = fetch(req)
          .then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put("./", copy)); } return res; })
          .catch(() => null);
        if (cached) { e.waitUntil(fresh); return cached; }
        return fresh.then(r => r || Response.error());
      })
    );
    return;
  }

  // 말씀 데이터: 네트워크 우선 (새 버전을 바로 받기 위해) → 오프라인이면 저장해 둔 것
  if (/\/bible\.(json|ver)$/.test(url.pathname)) {
    e.respondWith(
      fetch(req)
        .then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; })
        .catch(() => caches.match(req).then(r => r || Response.error()))
    );
    return;
  }

  // 아이콘·매니페스트 등 정적 파일: 저장본을 먼저 쓰고 뒤에서 갱신
  e.respondWith(
    caches.match(req).then(cached => {
      const fresh = fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
        return res;
      }).catch(() => cached);
      return cached || fresh;
    })
  );
});
