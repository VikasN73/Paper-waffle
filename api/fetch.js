// Gets a missing paper now. The pages are sent to the phone as they arrive, and saved for later too.
import { signedIn, json } from '../lib/auth.js';
import { run } from '../lib/run.js';
export async function POST(req) {
  if (!signedIn(req)) return json({ error: 'Sign in' }, 401);
  const { id, date } = await req.json().catch(() => ({}));
  let out, open = true, begin;
  const stream = new ReadableStream({ start(c) { out = c; }, cancel() { open = false; } });
  const push = f => { if (open) try { f(); } catch { open = false; } };
  const streaming = new Promise(ok => { begin = ok; });
  // Carries on saving even if the phone goes away
  const work = run(id, { date, started: () => begin(true), send: b => push(() => out.enqueue(b)) });
  work.then(r => push(() => r?.result[id] === 'failed' ? out.error(new Error('failed')) : out.close()), () => push(() => out.error(new Error('failed'))));
  if (await Promise.race([streaming, work.then(() => false)]))
    return new Response(stream, { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'private, no-store' } });
  const r = await work;
  return r ? json(r) : json({ error: 'Unknown paper' }, 400);
}
