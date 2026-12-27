// Opens the paper's InduPaper page in a real browser, presses View, and keeps the page images it shows.
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import { SITE } from './papers.js';
const pdfjs = () => Promise.all([readFile(new URL('../vendor/pdf.min.js', import.meta.url), 'utf8'), readFile(new URL('../vendor/pdf.worker.min.js', import.meta.url), 'utf8')]);
const SKIP = /(googlesyndication|doubleclick|google-analytics|googletagmanager|fundingchoicesmessages|adtrafficquality)\./;
export class Blocked extends Error {}
export class Stale extends Error {}
const launch = async () => puppeteer.launch(process.env.CHROME_PATH
  ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'], headless: true }
  : { executablePath: await chromium.executablePath(), args: await puppeteer.defaultArgs({ args: chromium.args, headless: 'shell' }), headless: 'shell' });

// Returns { w, h, jpg } for each page in reading order, or null when the edition is not out yet.
// onStart(count) runs once the page list is known, then onPage(i, page) as each page arrives.
export async function collect(paper, date, { site = SITE, before = [], onStart, onPage } = {}) {
  const t0 = Date.now(), at = {}, mark = k => { at[k] = +((Date.now() - t0) / 1000).toFixed(1); };
  const browser = await launch(); mark('browser');
  try {
    const page = await browser.newPage(), got = new Map(), waiting = [];
    let refused = false, broken = false, told = false, chain = Promise.resolve(), urls = null, active = 0, sure = !paper.check;
    // Load pages in reading order, a few at a time, so the front page comes first
    const next = () => { while (active < 5 && waiting.length) { active++; waiting.shift().continue().catch(() => {}); } };
    const freed = r => { if (r.resourceType() === 'image' && r.held) { active--; next(); } };
    const share = url => { const i = urls?.indexOf(url) ?? -1; if (sure && i >= 0 && got.has(url) && !got.get(url).sent) { got.get(url).sent = true; if (!at.first) mark('first'); onPage?.(i, got.get(url)); } };
    // The site reports "no paper for this date" in an alert
    page.on('dialog', d => { told = true; d.dismiss().catch(() => {}); });
    if (paper.pdf) await page.evaluateOnNewDocument(() => { const o = URL.createObjectURL; URL.createObjectURL = b => { if (b.type === 'application/pdf') window.gotPdf = b; return o.call(URL, b); }; });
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
      if (n > 5) { lost = url; return; }
      setTimeout(() => page.$$eval('#preview img', (l, u) => { for (const i of l) if (i.src === u) { i.removeAttribute('src'); i.src = u; } }, url).catch(() => {}), 700 * n);
    };
    page.on('requestfinished', freed); page.on('requestfailed', r => { freed(r); again(r.url()); });
    page.on('response', r => {
      if ([401, 403, 429].includes(r.status()) && ['fetch', 'xhr', 'document'].includes(r.request().resourceType())) refused = true;
      if (r.status() >= 500 && ['fetch', 'xhr'].includes(r.request().resourceType())) broken = true;
      if (r.request().resourceType() !== 'image' || got.has(r.url())) return;
      if (!r.ok()) return again(r.url());
      const raw = r.buffer(); raw.catch(() => {});
      // Keep every page exactly as published. Only other picture formats are converted.
      chain = chain.then(async () => {
        const b = await raw, m = await sharp(b).metadata();
        if (m.width < 1000) return;
        got.set(r.url(), { w: m.width, h: m.height, jpg: ['jpeg', 'webp'].includes(m.format) ? b : await sharp(b).jpeg({ quality: 95, chromaSubsampling: '4:4:4' }).toBuffer() });
        share(r.url());
      }).catch(() => {});
    });
    const res = await page.goto(site + paper.page, { waitUntil: 'domcontentloaded', timeout: 60000 });
    if ([401, 403, 429].includes(res.status())) throw new Blocked(`page answered ${res.status()}`);
    await page.waitForFunction((f, v) => [...(document.querySelector(f)?.options ?? [])].some(o => o.value === v), { timeout: 40000 }, paper.cityField, paper.cityValue);
    await page.$eval(paper.cityField, (e, v) => { e.value = v; }, paper.cityValue);
    const button = `${paper.form} ${paper.pdf ? '.btn-download' : '.btn-view'}`, first = l => l.slice(0, 2).map(i => i.src);
    const loaded = async l => { for (const end = Date.now() + 40000; Date.now() < end && !l.every(u => got.has(u));) await new Promise(r => setTimeout(r, 100)); return l.filter(u => got.has(u)).map(u => got.get(u).jpg); };
    const pick = d => page.$eval(paper.dateField, (e, v) => { e.value = v; }, d);
    let seen = Promise.resolve(before);
    if (paper.check && !before.length) {
      // Look at the first pages of the day before, then go back to the day we want
      await pick(new Date(Date.parse(date) - 864e5).toISOString().slice(0, 10));
      await page.$eval(button, b => b.click());
      const end = Date.now() + 30000; let there = false;
      while (!there && !told && Date.now() < end) { await new Promise(r => setTimeout(r, 150)); there = await page.evaluate(() => !!document.querySelector('#preview img')); }
      const pages = there ? await page.$$eval('#preview img', first) : [];
      waiting.splice(0).forEach(r => { r.held = false; r.abort().catch(() => {}); });
      await page.waitForFunction(b => !document.querySelector(b).disabled, { timeout: 10000 }, button).catch(() => {});
      // Its first pages load alongside the day we want, so checking costs no extra wait
      await page.$eval('#preview', (e, l) => { e.innerHTML = ''; window.dayBefore = l.map(u => Object.assign(new Image(), { src: u })); }, pages);
      told = refused = broken = false; seen = loaded(pages);
    }
    await pick(date);
    await page.$eval(button, b => b.click());
    let shown = false;
    for (const end = Date.now() + 90000; !shown && !told && Date.now() < end;) { await new Promise(r => setTimeout(r, 150)); shown = await page.evaluate(() => !!(window.gotPdf || document.querySelector('#preview img'))); }
    if (refused) throw new Blocked('paper service refused');
    if (!shown && broken) throw new Error('paper service had a problem');
    if (!shown) return null;
    mark('list');
    if (paper.pdf) return await draw(page, { onStart, onPage, done: n => { mark('pages'); console.log(`${paper.id} seconds:`, JSON.stringify(at), n); } });
    urls = await page.$$eval('#preview img', l => [...new Set(l.map(i => i.src))]);
    if (paper.check) {
      const old = await seen, same = async () => (await loaded(urls.slice(0, 3))).some(a => old.some(b => a.equals(b)));
      if (await same()) {
        // InduPaper's nearest server can hold on to yesterday's pictures. Ask once for today's afresh
        console.log(`${paper.id}: got the day before's pages, asking again`);
        waiting.splice(0).forEach(r => { r.held = false; r.abort().catch(() => {}); });
        urls = await page.$$eval('#preview img', (l, t) => [...new Set(l.map(i => { i.src += (i.src.includes('?') ? '&' : '?') + 'fresh=' + t; return i.src; }))], Date.now());
        if (await same()) throw new Stale('still the day before');
      }
      sure = true;
    }
    onStart?.(urls.length); urls.forEach(share); early.forEach(again);
    for (const end = Date.now() + 170000; Date.now() < end && !lost && !urls.every(u => got.has(u));) await new Promise(r => setTimeout(r, 200));
    await chain; mark('pages');
    console.log(`${paper.id} seconds:`, JSON.stringify(at));
    const missing = urls.filter(u => !got.has(u)).length;
    if (missing) throw new Error(`${missing} of ${urls.length} pages did not load`);
    return urls.map(u => got.get(u));
  } finally { await browser.close().catch(() => {}); }
}

// Turns a PDF paper into full-size page pictures, so the phone doesn't have to do the slow drawing.
async function draw(page, { onStart, onPage, done }) {
  const [lib, worker] = await pdfjs(), out = [];
  await page.evaluate(lib);
  const count = await page.evaluate(async w => {
    pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([w], { type: 'text/javascript' }));
    window.paper = await pdfjsLib.getDocument({ data: new Uint8Array(await window.gotPdf.arrayBuffer()), verbosity: 0 }).promise;
    return paper.numPages;
  }, worker);
  onStart?.(count);
  for (let i = 0; i < count; i++) {
    const p = await page.evaluate(async n => {
      const p = await paper.getPage(n), v = p.getViewport({ scale: 2600 / p.getViewport({ scale: 1 }).width }), c = document.createElement('canvas');
      c.width = Math.round(v.width); c.height = Math.round(v.height);
      await p.render({ canvasContext: c.getContext('2d', { alpha: false }), viewport: v }).promise; p.cleanup();
      const b = await new Promise(ok => c.toBlob(ok, 'image/webp', .92)), size = { w: c.width, h: c.height }; c.width = c.height = 0;
      const text = await new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(b); });
      return { ...size, data: text.slice(text.indexOf(',') + 1) };
    }, i + 1);
    out.push({ w: p.w, h: p.h, jpg: Buffer.from(p.data, 'base64') }); onPage?.(i, out[i]);
  }
  done(count); return out;
}
