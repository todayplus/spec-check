/* 명세서 점검기 — 서비스 워커: 새 파일을 먼저 받고, 인터넷이 없으면 마지막에 받은 것을 씀 */
const CACHE = "spec-check-v1", LIBS = "spec-check-lib-1", CORE = ["./", "rules.js", "read.js", "app.js", "manifest.webmanifest", "icons/icon-192.png", "icons/favicon-32.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => caches.open(LIBS)).then(c => c.addAll(["lib/jszip.min.js", "lib/cfb.min.js", "lib/pdf.min.mjs", "lib/pdf.worker.min.mjs"])).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("spec-check-") && k !== CACHE && k !== LIBS).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || !u.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  e.respondWith((async () => {
    if (u.pathname.includes("/lib/")) { const c = await caches.open(LIBS), hit = await c.match(e.request); if (hit) return hit; const r = await fetch(e.request); if (r.ok) e.waitUntil(c.put(e.request, r.clone())); return r; }
    const c = await caches.open(CACHE), key = e.request.mode === "navigate" ? "./" : e.request;
    try { const r = await fetch(e.request); if (r.ok) e.waitUntil(c.put(key, r.clone())); return r; }
    catch (err) { const hit = await c.match(key, { ignoreSearch: true }); if (hit) return hit; throw err; }
  })());
});
