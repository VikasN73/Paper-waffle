// Saves one paper if it is missing, and deletes papers older than three days.
import sharp from 'sharp';
import { PAPERS, papersOn, early, indiaDate, keptDates } from './papers.js';
import { collect, Blocked } from './collect.js';
import { head, frame, pack } from './pack.js';
import { saved, save, saveCover, remove, removeOnly } from './store.js';
// send(bytes), if given, receives the pages as they arrive. started() runs just before the first bytes.
export async function run(id, { date = indiaDate(), site, started, send } = {}) {
  const p = PAPERS.find(x => x.id === id); if (!p || !keptDates().includes(date)) return null;
  const keep = keptDates(), have = await saved(), mine = have.filter(h => h.date === date && h.id === id), done = r => ({ date, result: { [id]: r } });
  await remove(have.filter(h => !keep.includes(h.date)).map(h => h.pathname));
  if (!papersOn(date).includes(p)) return done('not out yet');
  if (mine.some(h => !h.old)) return done('already saved');
  if (early(p, date)) return done('not out yet');
  try {
    const t = Date.now(), pages = await collect(p, date, { site, onStart: n => { started?.(); send?.(head(n)); }, onPage: (i, x) => send?.(frame(i, x)) });
    if (!pages) return done('not out yet');
    await Promise.all([saveCover(date, id, await sharp(pages[0].jpg).resize({ width: 900 }).jpeg({ quality: 80 }).toBuffer()), save(date, id, pack(pages))]);
    await removeOnly(mine.map(h => h.pathname));
    console.log(`${id}: ${pages.length} pages in ${Math.round((Date.now() - t) / 1000)}s`); return done('saved');
  } catch (e) { console.error(id, e); return done(e instanceof Blocked ? 'blocked' : 'failed'); }
}
