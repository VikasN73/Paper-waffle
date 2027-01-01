// Keeps the app itself on the phone, so saved papers open without internet.
const NAME = "waffle-18", SHELL = ["/", "/vendor/pdf.min.js", "/vendor/pdf.worker.min.js", "/icon.png"];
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

// Morning alert. An iPhone gives a web app about 30 seconds from the moment an alert arrives until it has to be
// shown, so the time goes into saving papers first and the alert is shown last. If papers are left, the server is
// asked for another turn, which carries on from the exact page where this one stopped.
let halt = null, slice = 22000;
const sleep = ms => new Promise(ok => setTimeout(ok, ms));
addEventListener("message", e => { if (e.data === "app is open") halt?.abort(); });
addEventListener("push", e => {
  let m = {}; try { m = e.data.json(); } catch {}
  const n = e.notification; if (n && !m.title) m = {...n.data, title: n.title, body: n.body}; // Apple's format hands over its own alert
  e.waitUntil(m.check ? tryOut() : m.date ? morning(m) : show(m.title || "Papers", m.body || ""));
});
addEventListener("periodicsync", e => { if (e.tag === "papers") e.waitUntil(gather(120000).catch(() => {})); });
const show = (title, body, silent = false) => registration.showNotification(title, {body, silent, icon: "/icon.png", tag: "papers", data: "/"}).catch(() => {});
// The test button: how much can this phone download while the app is closed? Nothing is kept
async function tryOut() {
  const at = Date.now(), stop = new AbortController(), bell = setTimeout(() => stop.abort(), slice); let bytes = 0, open = await visible();
  const work = (async () => {
    const {days} = await fetch("/api/papers", {signal: stop.signal}).then(r => r.json()), all = days.flatMap(d => d.papers.filter(p => p.size).map(p => ({d, p})));
    for (const {d, p} of all) {
      const r = await fetch("/api/paper?date=" + d.date + "&id=" + p.id, {signal: stop.signal, cache: "no-store"}), s = r.body.getReader();
      for (;;) { const {done, value} = await s.read(); if (done) break; bytes += value.length; if (bytes > 3e7) { stop.abort(); return; } }
    }
  })().catch(() => {});
  await Promise.race([work, sleep(slice + 1500)]); clearTimeout(bell);
  const mb = Math.round(bytes / 1e6), s = Math.max(1, Math.round((Date.now() - at) / 1000));
  await store("readwrite", q => q.put({id: "tried", t: at, mb, s, open})).catch(() => {});
  await show(mb ? "Test passed: " + mb + " MB in " + s + " seconds" : "Alerts work, but nothing downloaded", open ? "The app was open. Close it fully and test again." : mb ? "Papers can save while the app is closed." : "Check the phone's internet and try again.");
}
async function morning(m) {
  const turn = m.turn || 1, at = Date.now();
  // Whatever happens to the download, the alert is shown in time
  const r = await Promise.race([gather(slice).catch(() => null), sleep(slice + 2000).then(() => null)]) || await count().catch(() => null);
  if (!r) return show(m.title || "Your papers are ready", "Open the app to save them.");
  const left = r.total - r.done, more = left > 0 && !r.open && r.bytes > 0 && turn < 10;
  await store("readwrite", s => s.put({id: "night", t: at, done: r.done, total: r.total, turn, mb: r.bytes / 1e6, s: (Date.now() - at) / 1000})).catch(() => {});
  const asked = more && registration.pushManager.getSubscription().then(s => s && fetch("/api/push", {method: "POST", keepalive: true, headers: {"content-type": "application/json"}, body: JSON.stringify({more: s.endpoint, turn: turn + 1, date: m.date})})).catch(() => {});
  if (!left) await show(r.total > 1 ? "All " + r.total + " papers saved" : "Your paper is saved", "Ready to read, even offline.");
  else await show(more ? "Saving your papers: " + r.done + " of " + r.total : r.done ? r.done + " of " + r.total + " papers saved" : m.title || "Your papers are ready", more ? "The rest are on their way." : "Open the app to save the rest.", more && turn > 1);
  await asked;
}
addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({type: "window"}).then(l => l[0] ? l[0].focus() : clients.openWindow("/")));
});
async function store(mode, fn) {
  const db = await new Promise((ok, no) => { const r = indexedDB.open("papers", 1); r.onupgradeneeded = () => r.result.createObjectStore("p", {keyPath: "id"}); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  try { return await new Promise((ok, no) => { const t = db.transaction("p", mode), q = fn(t.objectStore("p")); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); } finally { db.close(); }
}
const label = (d, p) => { const tag = d.date + p.id, key = "n" + tag.replaceAll("-", ""); return {tag, key, box: "inbox:" + key, part: "part:" + key}; };
const visible = async () => (await clients.matchAll({type: "window"})).some(c => c.visibilityState === "visible");
// How many of the day's collected papers are already on the phone
async function missing(d) {
  const have = (await store("readonly", s => s.get("have")))?.list || [], out = [];
  for (const p of d.papers) if (p.size && !have.includes(label(d, p).tag) && !await store("readonly", s => s.get(label(d, p).box))) out.push(p);
  return out;
}
async function count(bytes = 0, open = false) {
  const d = (await store("readonly", s => s.get("shelf")))?.days[0]; if (!d) return null;
  const total = d.papers.filter(p => p.size).length; return {total, done: total - (await missing(d)).length, bytes, open};
}
async function gather(ms) {
  if (await visible()) return count(0, true); // the open app does it
  halt = new AbortController(); const signal = halt.signal, bell = setTimeout(() => halt.abort(), ms); let bytes = 0;
  try {
    const r = await fetch("/api/papers", {signal}); if (!r.ok) return null;
    const {days} = await r.json(); await store("readwrite", s => s.put({id: "shelf", days}));
    const d = days[0], todo = await missing(d);
    // Finish a half-saved paper first, and fetch two at a time to use the short window well
    const parts = (await store("readonly", s => s.getAllKeys(IDBKeyRange.bound("part:", "part:~")))); todo.sort((a, b) => parts.includes(label(d, b).part) - parts.includes(label(d, a).part));
    const one = async () => { for (let p; !signal.aborted && (p = todo.shift());) await fetchPaper(d, p, signal, n => { bytes += n; }).catch(() => {}); };
    await Promise.all([one(), one()]);
  } catch {} finally { clearTimeout(bell); }
  return count(bytes, await visible());
}
async function fetchPaper(d, p, signal, tick) {
  const {key, box, part} = label(d, p), had = await store("readonly", s => s.get(part)), so = had?.size === p.size ? had : {id: part, size: p.size, at: 0, count: 0, got: 0};
  const r = await fetch("/api/paper?date=" + d.date + "&id=" + p.id + (so.at ? "&from=" + so.at : ""), {signal}); if (!r.ok) return;
  if (so.at && r.headers.get("x-from") !== String(so.at)) so.at = so.count = so.got = 0;
  await unpack(r.body.getReader(), so, tick, (i, page) => store("readwrite", s => { s.put({id: key + "/" + i, ...page}); return s.put(so); }));
  if (so.count && so.got === so.count) await store("readwrite", s => { s.delete(part); s.put({id: key, pages: so.count}); return s.put({id: box, key, date: d.date, pid: p.id, name: p.name, size: p.size, pages: so.count}); });
}
// Reads the saved form of a paper: "PWF1", page count, then each page. "so" remembers how far it got
async function unpack(stream, so, tick, page) {
  let b = new Uint8Array(0);
  for (;;) {
    const {done, value} = await stream.read(); if (done) return;
    tick(value.length);
    const n = new Uint8Array(b.length + value.length); n.set(b); n.set(value, b.length); b = n;
    if (!so.count) { if (b.length < 6) continue; if (String.fromCharCode(...b.subarray(0, 4)) !== "PWF1") return; so.count = new DataView(b.buffer).getUint16(4, true); so.at = 6; b = b.slice(6); }
    for (;;) {
      if (b.length < 10) break;
      const v = new DataView(b.buffer, b.byteOffset), len = v.getUint32(6, true); if (b.length < 10 + len) break;
      const bytes = b.slice(10, 10 + len).buffer; so.got++; so.at += 10 + len;
      await page(v.getUint16(0, true) + 1, {w: v.getUint16(2, true), h: v.getUint16(4, true), type: new Uint8Array(bytes)[0] === 82 ? "image/webp" : "image/jpeg", bytes});
      b = b.slice(10 + len);
    }
  }
}
