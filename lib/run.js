// Saves one paper if it is missing, and deletes papers older than three days.
import sharp from 'sharp';
import { PAPERS, papersOn, early, indiaDate, keptDates } from './papers.js';
import { collect, Blocked, Stale } from './collect.js';
import { head, frame, pack, peek } from './pack.js';
import { has, saved, save, read, saveCover, remove, removeOnly } from './store.js';
// send(bytes), if given, receives the pages as they arrive. started() runs just before the first bytes.
export async function run(id, { date = indiaDate(), site, started, send } = {}) {
  const p = PAPERS.find(x => x.id === id); if (!p || !keptDates().includes(date)) return null;
  const done = r => ({ date, result: { [id]: r } });
  if (!papersOn(date).includes(p) || early(p, date)) return done('not out yet');
  if (await has(date, id)) return done('already saved');
  const keep = keptDates(), have = await saved(), mine = have.filter(h => h.date === date && h.id === id);
  await remove(have.filter(h => !keep.includes(h.date)).map(h => h.pathname));
  if (mine.some(h => !h.old)) return done('already saved');
  try {
    const t = Date.now(), last = new Date(Date.parse(date) - 864e5).toISOString().slice(0, 10);
    // The day before's first pages, if we have them, save looking them up again
    const before = p.check && have.some(h => h.date === last && h.id === id && !h.old) ? await read(last, id).then(r => peek(r.stream, 3)).catch(() => []) : [];
    const pages = await collect(p, date, { site, before, onStart: n => { started?.(); send?.(head(n)); }, onPage: (i, x) => send?.(frame(i, x)) });
    if (!pages) return done('not out yet');
    await Promise.all([saveCover(date, id, await sharp(pages[0].jpg).resize({ width: 900 }).jpeg({ quality: 80 }).toBuffer()), save(date, id, pack(pages))]);
    await removeOnly(mine.map(h => h.pathname));
    console.log(`${id}: ${pages.length} pages in ${Math.round((Date.now() - t) / 1000)}s`); return done('saved');
  } catch (e) { console.error(id, e); return done(e instanceof Blocked ? 'blocked' : e instanceof Stale ? 'old copy' : 'failed'); }
}
