// Saves one paper if it is missing, and deletes papers older than three days.
import { PAPERS, indiaDate, keptDates } from './papers.js';
import { collect, Blocked } from './collect.js';
import { toPdf } from './build.js';
import sharp from 'sharp';
import { saved, save, saveCover, remove, removeOnly } from './store.js';
export async function run(id, { date = indiaDate(), site } = {}) {
  const p = PAPERS.find(x => x.id === id); if (!p || !keptDates().includes(date)) return null;
  const keep = keptDates(), have = await saved(), done = r => ({ date, result: { [id]: r } });
  await remove(have.filter(h => !keep.includes(h.date)).map(h => h.pathname));
  if (have.some(h => h.date === date && h.id === id && !h.old)) return done('already saved');
  try {
    const t = Date.now(), images = await collect(p, date, site); if (!images) return done('not out yet');
    await saveCover(date, id, await sharp(images[0]).resize({ width: 900 }).jpeg({ quality: 72 }).toBuffer());
    await save(date, id, await toPdf(images, `${p.name} ${p.city} ${date}`));
    await removeOnly(have.filter(h => h.date === date && h.id === id && h.old).map(h => h.pathname));
    console.log(`${id}: ${images.length} pages in ${Math.round((Date.now() - t) / 1000)}s`); return done('saved');
  } catch (e) { console.error(id, e); return done(e instanceof Blocked ? 'blocked' : 'failed'); }
}
