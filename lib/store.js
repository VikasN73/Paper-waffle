import { put, list, del, get } from '@vercel/blob';
const PRE = 'papers/';
const path = (date, id) => `${PRE}${date}/${id}.pdf`;
export async function saved() {
  const out = []; let cursor;
  do {
    const r = await list({ prefix: PRE, cursor });
    for (const b of r.blobs) { const m = /^papers\/(\d{4}-\d\d-\d\d)\/(\w+)\.pdf$/.exec(b.pathname); if (m) out.push({ date: m[1], id: m[2], size: b.size, pathname: b.pathname }); }
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  return out;
}
export const save = (date, id, pdf) => put(path(date, id), pdf, { access: 'private', contentType: 'application/pdf', addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 86400 });
export const read = (date, id) => get(path(date, id), { access: 'private' });
export const remove = names => names.length ? del(names) : null;
