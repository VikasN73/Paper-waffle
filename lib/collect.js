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

// Returns page images as JPEG buffers in reading order, or null when the edition is not out yet.
export async function collect(paper, date, site = SITE) {
  const browser = await launch();
  try {
    const page = await browser.newPage(), got = new Map();
    let refused = false, chain = Promise.resolve();
    await page.setRequestInterception(true);
    page.on('request', r => SKIP.test(new URL(r.url()).hostname + '.') || ['font', 'media'].includes(r.resourceType()) ? r.abort() : r.continue());
    page.on('response', r => {
      if ([401, 403, 429].includes(r.status()) && ['fetch', 'xhr', 'document'].includes(r.request().resourceType())) refused = true;
      if (r.request().resourceType() !== 'image' || !r.ok() || got.has(r.url())) return;
      const raw = r.buffer(); raw.catch(() => {});
      // Shrink one at a time to stay inside 2 GB. 1800 px keeps small print readable when zoomed.
      chain = chain.then(async () => {
        const b = await raw, m = await sharp(b).metadata();
        if (m.width >= 1000 && m.height > m.width) got.set(r.url(), await sharp(b).resize({ width: 1800, withoutEnlargement: true }).jpeg({ quality: 70 }).toBuffer());
      }).catch(() => {});
    });
    const res = await page.goto(site + paper.page, { waitUntil: 'domcontentloaded', timeout: 60000 });
    if ([401, 403, 429].includes(res.status())) throw new Blocked(`page answered ${res.status()}`);
    await page.waitForFunction((f, v) => [...(document.querySelector(f)?.options ?? [])].some(o => o.value === v), { timeout: 40000 }, paper.cityField, paper.cityValue);
    await page.$eval(paper.cityField, (e, v) => { e.value = v; }, paper.cityValue);
    await page.$eval(paper.dateField, (e, v) => { e.value = v; }, date);
    // The pages still download, but the browser doesn't spend time drawing them.
    await page.addStyleTag({ content: '#preview img{display:none!important}' });
    await page.$eval(`${paper.form} .btn-view`, b => b.click());
    const shown = await page.waitForSelector('#preview img', { timeout: 60000 }).catch(() => null);
    if (refused) throw new Blocked('paper service refused');
    if (!shown) return null;
    const urls = await page.$$eval('#preview img', l => [...new Set(l.map(i => i.src))]);
    for (const end = Date.now() + 130000; Date.now() < end && !urls.every(u => got.has(u));) await new Promise(r => setTimeout(r, 500));
    await chain;
    const missing = urls.filter(u => !got.has(u)).length;
    if (missing) throw new Error(`${missing} of ${urls.length} pages did not load`);
    return urls.map(u => got.get(u));
  } finally { await browser.close().catch(() => {}); }
}
