// Keeps the app itself on the phone, so saved papers open without internet.
const NAME = "waffle-16", SHELL = ["/", "/vendor/pdf.min.js", "/vendor/pdf.worker.min.js", "/icon.png"];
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

// Morning alert. Shows it, then uses the time the phone allows to save the papers for offline reading.
// Whatever isn't finished is picked up when the app is next opened.
let halt = null;
addEventListener("message", e => { if (e.data === "app is open") halt?.abort(); });
addEventListener("push", e => {
  let m = {}; try { m = e.data.json(); } catch {}
  e.waitUntil(registration.showNotification(m.title || "Papers", {body: m.body || "", icon: "/icon.png", tag: "papers", data: "/"}).catch(() => {}).then(() => m.date && gather().catch(e => console.warn(e))));
});
addEventListener("periodicsync", e => { if (e.tag === "papers") e.waitUntil(gather().catch(() => {})); });
addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({type: "window"}).then(l => l[0] ? l[0].focus() : clients.openWindow("/")));
});
async function store(mode, fn) {
  const db = await new Promise((ok, no) => { const r = indexedDB.open("papers", 1); r.onupgradeneeded = () => r.result.createObjectStore("p", {keyPath: "id"}); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  try { return await new Promise((ok, no) => { const t = db.transaction("p", mode), q = fn(t.objectStore("p")); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); } finally { db.close(); }
}
async function gather() {
  if ((await clients.matchAll({type: "window"})).some(c => c.visibilityState === "visible")) return; // the open app does it
  halt = new AbortController(); const signal = halt.signal;
  const r = await fetch("/api/papers", {signal}); if (!r.ok) return;
  const {days} = await r.json(); await store("readwrite", s => s.put({id: "shelf", days}));
  const d = days[0], have = (await store("readonly", s => s.get("have")))?.list || [];
  for (const p of d.papers) {
    const tag = d.date + p.id, key = "n" + tag.replaceAll("-", ""), box = "inbox:" + key;
    if (!p.size || have.includes(tag) || await store("readonly", s => s.get(box))) continue;
    const r = await fetch("/api/paper?date=" + d.date + "&id=" + p.id, {signal}); if (!r.ok) continue;
    const pages = await unpack(r.body.getReader(), (i, page) => store("readwrite", s => s.put({id: key + "/" + i, ...page})));
    if (pages) await store("readwrite", s => { s.put({id: key, pages}); return s.put({id: box, key, date: d.date, pid: p.id, name: p.name, size: p.size, pages}); });
  }
}
// Reads the saved form of a paper: "PWF1", page count, then each page
async function unpack(stream, page) {
  let b = new Uint8Array(0), count = 0, got = 0;
  for (;;) {
    const {done, value} = await stream.read(); if (done) return count && got === count ? count : 0;
    const n = new Uint8Array(b.length + value.length); n.set(b); n.set(value, b.length); b = n;
    if (!count) { if (b.length < 6) continue; if (String.fromCharCode(...b.subarray(0, 4)) !== "PWF1") return 0; count = new DataView(b.buffer).getUint16(4, true); b = b.slice(6); }
    for (;;) {
      if (b.length < 10) break;
      const v = new DataView(b.buffer, b.byteOffset), len = v.getUint32(6, true); if (b.length < 10 + len) break;
      const bytes = b.slice(10, 10 + len).buffer;
      await page(v.getUint16(0, true) + 1, {w: v.getUint16(2, true), h: v.getUint16(4, true), type: new Uint8Array(bytes)[0] === 82 ? "image/webp" : "image/jpeg", bytes});
      got++; b = b.slice(10 + len);
    }
  }
}
