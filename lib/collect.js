// Opens the paper's InduPaper page in a real browser, presses View, and keeps the page images it shows.
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { SITE } from './papers.js';
const SKIP = /(googlesyndication|doubleclick|google-analytics|googletagmanager|fundingchoicesmessages|adtrafficquality)\./;
export class Blocked extends Error {}
const launch = async () => puppeteer.launch(process.env.CHROME_PATH
  ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'], headless: true }
  : { executablePath: await chromium.executablePath(), args: await puppeteer.defaultArgs({ args: chromium.args, headless: 'shell' }), headless: 'shell' });

// Returns { w, h, jpg } for each page in reading order, or null when the edition is not out yet.
// onStart(count) runs once the page list is known, then onPage(i, page) as each page arrives.
export async function collect(paper, date, { site = SITE, onStart, onPage } = {}) {
  const t0 = Date.now(), at = {}, mark = k => { at[k] = +((Date.now() - t0) / 1000).toFixed(1); };
  const browser = await launch(); mark('browser');
  try {
    const page = await browser.newPage(), got = new Map(), waiting = [];
    let refused = false, chain = Promise.resolve(), urls = null, active = 0;
    // Load pages in reading order, a few at a time, so the front page comes first
    const next = () => { while (active < 5 && waiting.length) { active++; waiting.shift().continue().catch(() => {}); } };
    const freed = r => { if (r.resourceType() === 'image' && r.held) { active--; next(); } };
    const share = url => { const i = urls?.indexOf(url) ?? -1; if (i >= 0 && got.has(url) && !got.get(url).sent) { got.get(url).sent = true; if (!at.first) mark('first'); onPage?.(i, got.get(url)); } };
    await page.setRequestInterception(true);
    page.on('request', r => {
      if (SKIP.test(new URL(r.url()).hostname + '.') || ['font', 'media'].includes(r.resourceType())) return r.abort();
      if (r.resourceType() === 'image') { r.held = true; waiting.push(r); return next(); }
      r.continue();
    });
    // A page that fails is asked for again, up to three times
    const tries = new Map(), early = new Set(); let lost = null;
    const again = url => {
      if (!urls) { early.add(url); return; }
      if (!urls.includes(url) || got.has(url)) return;
      const n = (tries.get(url) ?? 0) + 1; tries.set(url, n);
      if (n > 3) { lost = url; return; }
      setTimeout(() => page.$$eval('#preview img', (l, u) => { for (const i of l) if (i.src === u) { i.removeAttribute('src'); i.src = u; } }, url).catch(() => {}), 700 * n);
    };
    page.on('requestfinished', freed); page.on('requestfailed', r => { freed(r); again(r.url()); });
    page.on('response', r => {
      if ([401, 403, 429].includes(r.status()) && ['fetch', 'xhr', 'document'].includes(r.request().resourceType())) refused = true;
      if (r.request().resourceType() !== 'image' || got.has(r.url())) return;
      if (!r.ok()) return again(r.url());
      const raw = r.buffer(); raw.catch(() => {});
      // Keep every page exactly as published. Only other picture formats are converted.
      chain = chain.then(async () => {
        const b = await raw, m = await sharp(b).metadata();
        if (m.width < 1000 || m.height <= m.width) return;
        got.set(r.url(), { w: m.width, h: m.height, jpg: m.format === 'jpeg' ? b : await sharp(b).jpeg({ quality: 95, chromaSubsampling: '4:4:4' }).toBuffer() });
        share(r.url());
      }).catch(() => {});
    });
    const res = await page.goto(site + paper.page, { waitUntil: 'domcontentloaded', timeout: 60000 });
    if ([401, 403, 429].includes(res.status())) throw new Blocked(`page answered ${res.status()}`);
    await page.waitForFunction((f, v) => [...(document.querySelector(f)?.options ?? [])].some(o => o.value === v), { timeout: 40000 }, paper.cityField, paper.cityValue);
    await page.$eval(paper.cityField, (e, v) => { e.value = v; }, paper.cityValue);
    await page.$eval(paper.dateField, (e, v) => { e.value = v; }, date);
    await page.$eval(`${paper.form} .btn-view`, b => b.click());
    const shown = await page.waitForSelector('#preview img', { timeout: 60000 }).catch(() => null);
    if (refused) throw new Blocked('paper service refused');
    if (!shown) return null;
    mark('list');
    urls = await page.$$eval('#preview img', l => [...new Set(l.map(i => i.src))]);
    onStart?.(urls.length); urls.forEach(share); early.forEach(again);
    for (const end = Date.now() + 130000; Date.now() < end && !lost && !urls.every(u => got.has(u));) await new Promise(r => setTimeout(r, 200));
    await chain; mark('pages');
    console.log(`${paper.id} seconds:`, JSON.stringify(at));
    const missing = urls.filter(u => !got.has(u)).length;
    if (missing) throw new Error(`${missing} of ${urls.length} pages did not load`);
    return urls.map(u => got.get(u));
  } finally { await browser.close().catch(() => {}); }
}
