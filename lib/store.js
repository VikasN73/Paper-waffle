import { put, list, del, get } from '@vercel/blob';
const PRE = 'papers/';
// "v2" files hold full-size pages. Older, smaller copies are reported as old so they get replaced.
const path = (date, id) => `${PRE}${date}/${id}.v2.pdf`;
export async function saved() {
  const out = []; let cursor;
  do {
    const r = await list({ prefix: PRE, cursor });
    for (const b of r.blobs) { const m = /^papers\/(\d{4}-\d\d-\d\d)\/(\w+)(\.v2)?\.pdf$/.exec(b.pathname); if (m) out.push({ date: m[1], id: m[2], old: !m[3], size: b.size, pathname: b.pathname }); }
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  return out;
}
export const save = (date, id, pdf) => put(path(date, id), pdf, { access: 'private', contentType: 'application/pdf', addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 86400 });
export const read = (date, id) => get(path(date, id), { access: 'private' });
const pic = (date, id) => `${PRE}${date}/${id}.jpg`;
export const saveCover = (date, id, jpg) => put(pic(date, id), jpg, { access: 'private', contentType: 'image/jpeg', addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 86400 });
export const readCover = (date, id) => get(pic(date, id), { access: 'private' });
// Takes PDF names and removes each PDF with its front-page picture.
export const remove = names => names.length ? del([...new Set(names.flatMap(n => [n, n.replace(/(\.v2)?\.pdf$/, '.jpg')]))]) : null;
export const removeOnly = names => names.length ? del(names) : null;
