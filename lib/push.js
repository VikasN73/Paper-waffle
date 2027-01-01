// Tells the phone when the morning's papers are ready. Keys and phones are kept in the private store.
import webpush from 'web-push';
import { put, get } from '@vercel/blob';
import { papersOn, indiaDate } from './papers.js';
import { has } from './store.js';
const file = async (name, none) => { const r = await get(`push/${name}.json`, { access: 'private' }).catch(() => null); return r?.statusCode === 200 ? new Response(r.stream).json().catch(() => none) : none; };
const keep = (name, v) => put(`push/${name}.json`, JSON.stringify(v), { access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 60 });
// Made once, the first time a phone asks
export async function keys() {
  let k = await file('keys', null);
  if (!k) { k = webpush.generateVAPIDKeys(); await keep('keys', k); }
  return k;
}
// Only real push services, so this can't be used to call other addresses
export const fine = s => { try { const u = new URL(s.endpoint); return u.protocol === 'https:' && /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/.test(u.hostname) && typeof s.keys?.p256dh === 'string' && typeof s.keys?.auth === 'string'; } catch { return false; } };
const SITE = 'https://paper-waffle.vercel.app/';
// Does the server know this phone, and when did it last send an alert?
export const status = async endpoint => ({ known: (await file('phones', [])).some(s => s.endpoint === endpoint), last: await file('last', null) });
export async function join(sub) {
  const all = (await file('phones', [])).filter(s => s.endpoint !== sub.endpoint);
  await keep('phones', [...all, { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } }].slice(-5));
}
export const leave = async endpoint => keep('phones', (await file('phones', [])).filter(s => s.endpoint !== endpoint));
export async function send(message, post = webpush.sendNotification.bind(webpush), only) {
  const all = await file('phones', []), phones = only ? all.filter(s => s.endpoint === only) : all; if (!phones.length) return 0;
  const k = await keys(), gone = []; let ok = 0, why = '';
  // Apple's own alert format: if the phone stops the app before it can show its alert, the phone shows this one itself
  const { title, body, ...data } = message;
  const text = JSON.stringify({ web_push: 8030, mutable: true, notification: { title, body: body || 'Open the app to save them.', navigate: SITE, tag: 'papers', data }, ...message });
  for (const s of phones) {
    try { await post(s, text, { TTL: 6 * 3600, urgency: 'high', vapidDetails: { subject: SITE, ...k } }); ok++; }
    catch (e) { why = String(e.statusCode ?? e.message); if ([404, 410].includes(e.statusCode)) gone.push(s.endpoint); else console.error('push', e.statusCode ?? e.message); }
  }
  if (gone.length) await keep('phones', all.filter(s => !gone.includes(s.endpoint)));
  if (!message.turn) await keep('last', { t: Date.now(), ok, of: phones.length, why });
  return ok;
}
// Vercel's free plan runs a job at any minute of its hour, so 6:30-7:29 is one window: the alert must be allowed from its start.
// Not one alert per paper: the first from 6:30 India time, then once everything is in, and after 9:00 for latecomers.
export function due(all, ready, told, time) {
  const fresh = ready.filter(id => !told.includes(id)); if (!fresh.length) return null;
  return ready.length === all.length || (!told.length && time >= '06:30') || time >= '09:00' ? fresh : null;
}
export async function tell(now = Date.now(), post) {
  // Cheapest questions first, and nothing at all when no phone has the alert on
  if (!(await file('phones', [])).length) return 0;
  const date = indiaDate(0, now), all = papersOn(date), was = await file('told', {}), told = was.date === date ? was.ids : [];
  if (all.every(p => told.includes(p.id))) return 0;
  const ready = []; for (const p of all) if (told.includes(p.id) || await has(date, p.id)) ready.push(p);
  const fresh = due(all, ready, all.filter(p => told.includes(p.id)), new Date(now + 5.5 * 3600e3).toISOString().slice(11, 16));
  if (!fresh) return 0;
  const n = await send({ title: fresh.length === all.length ? 'Your papers are ready' : fresh.length === 1 ? `${fresh[0].name} is ready` : `${fresh.length} papers are ready`, body: fresh.length > 1 ? fresh.map(p => p.name).join(', ') : 'Saving it to your phone', date }, post);
  if (n) await keep('told', { date, ids: [...told, ...fresh.map(p => p.id)] });
  return n;
}
