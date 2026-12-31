import { put, list, del, get, head } from '@vercel/blob';
const PRE = 'papers/';
// ".pack" and ".v2.pdf" hold full-size pages. Plain ".pdf" files are older, smaller copies and get replaced.
const path = (date, id, ext = 'pack') => `${PRE}${date}/${id}.${ext}`;
export async function saved() {
  const out = []; let cursor;
  do {
    const r = await list({ prefix: PRE, cursor });
    for (const b of r.blobs) { const m = /^papers\/(\d{4}-\d\d-\d\d)\/(\w+)\.(pack|v2\.pdf|pdf)$/.exec(b.pathname); if (m) out.push({ date: m[1], id: m[2], old: m[3] === 'pdf', size: b.size, pathname: b.pathname }); }
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  return out;
}
export const save = (date, id, pdf) => put(path(date, id), pdf, { access: 'private', contentType: 'application/octet-stream', addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 86400 });
// Is this paper saved? Much cheaper than listing everything: Vercel's free plan allows 2,000 lists and uploads a month
export const has = (date, id) => head(path(date, id)).then(() => true, () => false);
export async function read(date, id) {
  for (const ext of ['pack', 'v2.pdf']) { const r = await get(path(date, id, ext), { access: 'private' }).catch(() => null); if (r?.statusCode === 200) return r; }
  return null;
}
// The rest of a paper, from a byte onwards
export async function readFrom(date, id, from) {
  const r = await get(path(date, id), { access: 'private', headers: { Range: `bytes=${from}-` } }).catch(() => null);
  if (r?.statusCode !== 200) return null;
  if ((r.headers?.get('content-range') || '').startsWith(`bytes ${from}-`)) return r.stream;
  // Storage sent the whole paper: skip what the phone already has
  let left = from;
  return r.stream.pipeThrough(new TransformStream({ transform(b, out) { const cut = Math.min(left, b.length); left -= cut; if (cut < b.length) out.enqueue(b.subarray(cut)); } }));
}
const pic = (date, id) => `${PRE}${date}/${id}.jpg`;
export const saveCover = (date, id, jpg) => put(pic(date, id), jpg, { access: 'private', contentType: 'image/jpeg', addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 86400 });
export const readCover = (date, id) => get(pic(date, id), { access: 'private' });
// Takes PDF names and removes each PDF with its front-page picture.
export const remove = names => names.length ? del([...new Set(names.flatMap(n => [n, n.replace(/\.(pack|v2\.pdf|pdf)$/, '.jpg')]))]) : null;
export const removeOnly = names => names.length ? del(names) : null;
