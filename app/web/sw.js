/* Niggun service worker: keeps the app shell available so the home-screen
   icon opens even when the Niggun engine (Termux) isn't running yet. */
const CACHE = "niggun-shell-v1";
const SHELL = ["/", "/web/app.css", "/web/app.js", "/web/icon.svg", "/web/icon-192.png", "/manifest.webmanifest"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  if (/^\/(api|media|cover)\//.test(u.pathname)) return; // live data: network only
  const key = u.pathname === "/index.html" ? "/" : u.pathname;
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(key, copy)); }
        return r;
      })
      .catch(() => caches.match(key))
  );
});
