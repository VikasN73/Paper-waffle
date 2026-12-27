// Keeps the app itself on the phone, so saved papers open without internet.
const NAME = "waffle-2", SHELL = ["/", "/vendor/pdf.min.js", "/vendor/pdf.worker.min.js", "/fonts/masthead.woff2", "/fonts/headline.woff2", "/fonts/text.woff2", "/fonts/text-italic.woff2", "/fonts/hindi.woff2", "/grain.png", "/icon.png"];
addEventListener("install", e => e.waitUntil(caches.open(NAME).then(c => c.addAll(SHELL)).then(() => skipWaiting())));
addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== NAME).map(n => caches.delete(n)))).then(() => clients.claim())));
addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api/")) return;
  if (e.request.mode === "navigate") e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(NAME).then(c => c.put("/", copy))); }
    return r;
  }).catch(() => caches.match("/")));
  else if (SHELL.includes(u.pathname)) e.respondWith(caches.match(u.pathname).then(r => r || fetch(e.request)));
});
