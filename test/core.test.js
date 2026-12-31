import test from 'node:test'; import assert from 'node:assert/strict';
import { indiaDate, keptDates, papersOn, PAPERS, early } from '../lib/papers.js';
process.env.APP_PASSWORD = 'correct horse battery'; process.env.CRON_SECRET = 'x'.repeat(32);
const { signedIn, sessionCookie, isCron, goodPassword } = await import('../lib/auth.js');
const req = h => new Request('http://x/', { headers: h });
test('India date rolls over at 18:30 UTC', () => {
  assert.equal(indiaDate(0, Date.parse('2026-12-26T18:29:00Z')), '2026-12-26');
  assert.equal(indiaDate(0, Date.parse('2026-12-26T18:30:00Z')), '2026-12-27');
  assert.deepEqual(keptDates(Date.parse('2027-01-01T03:00:00Z')), ['2027-01-01', '2026-12-31', '2026-12-30']);
});
test('sign-in', () => {
  assert.ok(goodPassword('correct horse battery')); assert.ok(!goodPassword('no')); assert.ok(!goodPassword(undefined));
  const c = sessionCookie().split(';')[0];
  assert.ok(signedIn(req({ cookie: c }))); assert.ok(!signedIn(req({ cookie: c.replace(/=\d/, '=9') }))); assert.ok(!signedIn(req({})));
  assert.ok(isCron(req({ authorization: 'Bearer ' + 'x'.repeat(32) }))); assert.ok(!isCron(req({ authorization: 'Bearer undefined' })));
});
test('without settings, nothing is allowed and the section hides', () => {
  const p = process.env.APP_PASSWORD; delete process.env.APP_PASSWORD;
  assert.throws(() => signedIn(req({}))); process.env.APP_PASSWORD = p;
});
const { pack, peek } = await import('../lib/pack.js');
test('pack: count, sizes and bytes are where the app reads them', () => {
  const b = pack([{ w: 2400, h: 3746, jpg: Buffer.from('abc') }, { w: 10, h: 20, jpg: Buffer.from('de') }]);
  assert.equal(b.toString('latin1', 0, 4), 'PWF1'); assert.equal(b.readUInt16LE(4), 2);
  assert.deepEqual([b.readUInt16LE(6), b.readUInt16LE(8), b.readUInt16LE(10), b.readUInt32LE(12), b.toString('latin1', 16, 19)], [0, 2400, 3746, 3, 'abc']);
  assert.equal(b.length, 6 + 13 + 12);
});
test('every paper is checked each morning, and nothing else is', async () => {
  assert.equal(papersOn('2026-12-28').length, 5);
  const { crons } = JSON.parse(await (await import('node:fs/promises')).readFile(new URL('../vercel.json', import.meta.url)));
  for (const p of PAPERS) assert.ok(crons.some(c => c.path === '/api/cron/' + p.id), p.id);
  assert.ok(crons.every(c => PAPERS.some(p => c.path.endsWith('/' + p.id))));
});
test('Dainik Bhaskar is not asked for before 7:30 India time', () => {
  const p = PAPERS.find(x => x.id === 'db');
  assert.ok(early(p, '2026-12-28', Date.parse('2026-12-28T01:59:00Z'))); assert.ok(!early(p, '2026-12-28', Date.parse('2026-12-28T02:00:00Z')));
  assert.ok(!early(p, '2026-12-27', Date.parse('2026-12-28T01:00:00Z'))); assert.ok(!early(PAPERS.find(x => x.id === 'et'), '2026-12-28', Date.parse('2026-12-28T00:00:00Z')));
});
test('papers are listed alphabetically', () => assert.deepEqual(PAPERS.map(p => p.name), ['Dainik Bhaskar', 'Economic Times', 'Hindustan Times', 'Rajasthan Patrika', 'Times of India']));
test('peek reads only the first pages', async () => {
  const b = pack([1, 2, 3, 4].map(n => ({ w: 1, h: 1, jpg: Buffer.from('page' + n) }))); let sent = 0;
  const parts = (async function* () { for (let i = 0; i < b.length; i += 7) { sent = i; yield b.subarray(i, i + 7); } })();
  assert.deepEqual((await peek(parts, 2)).map(String), ['page1', 'page2']); assert.ok(sent < b.length - 14);
});
test('alerts: one from 7:00, one when complete, latecomers after 9:00', async () => {
  const { due, fine } = await import('../lib/push.js'), [a, b, c] = ['a', 'b', 'c'], all = [a, b, c];
  assert.equal(due(all, [a], [], '06:40'), null); assert.deepEqual(due(all, [a], [], '07:05'), [a]);
  assert.equal(due(all, [a, b], [a], '08:00'), null); assert.deepEqual(due(all, all, [a], '08:10'), [b, c]);
  assert.equal(due(all, all, all, '08:20'), null); assert.deepEqual(due(all, [a, b], [a], '09:10'), [b]); assert.deepEqual(due(all, all, [], '06:10'), all);
  const k = { p256dh: 'x', auth: 'y' };
  assert.ok(fine({ endpoint: 'https://web.push.apple.com/abc', keys: k })); assert.ok(!fine({ endpoint: 'https://push.apple.com.evil.com/', keys: k })); assert.ok(!fine({ endpoint: 'http://localhost/', keys: k }));
});
test('the rest of a paper starts at the exact byte asked for', async () => {
  const { registerHooks } = await import('node:module'), body = Uint8Array.from({ length: 1000 }, (_, i) => i % 251);
  globalThis.__range = false; globalThis.__body = body;
  registerHooks({ resolve: (s, c, n) => s === '@vercel/blob' ? { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(`const f=()=>{};export{f as put,f as list,f as del,f as head};export const get=async(p,o)=>{const at=globalThis.__range?+o.headers.Range.slice(6,-1):0;return{statusCode:200,headers:new Headers(at?{'content-range':'bytes '+at+'-999/1000'}:{}),stream:new Response(globalThis.__body.slice(at)).body}}`) } : n(s, c) });
  const { readFrom } = await import('../lib/store.js?fresh');
  for (const range of [false, true]) { globalThis.__range = range; assert.deepEqual(new Uint8Array(await new Response(await readFrom('d', 'x', 333)).arrayBuffer()), body.slice(333)); }
});
