// Gets a missing paper now. The pages are sent to the phone as they arrive, and saved for later too.
import { signedIn, json } from '../lib/auth.js';
import { run } from '../lib/run.js';
export async function POST(req) {
  if (!signedIn(req)) return json({ error: 'Sign in' }, 401);
  const { id, date } = await req.json().catch(() => ({}));
  let out, open = true, started = false;
  const stream = new ReadableStream({ start(c) { out = c; }, cancel() { open = false; } });
  const push = f => { if (open) try { f(); } catch { open = false; } };
  // Zero bytes until the first page, so the phone doesn't give up while the paper is being found
  const beat = setInterval(() => { if (!started) push(() => out.enqueue(new Uint8Array(1))); }, 4000);
  push(() => out.enqueue(new Uint8Array(1)));
  // Carries on saving even if the phone goes away
  run(id, { date, started: () => { started = true; }, send: b => push(() => out.enqueue(b)) }).then(r => push(() => {
    if (!started) out.enqueue(new TextEncoder().encode(JSON.stringify(r ?? { error: 'Unknown paper' }))); // nothing to read: say why
    else if (r?.result[id] !== 'saved') return out.error(new Error('failed'));
    out.close();
  }), () => push(() => out.error(new Error('failed')))).finally(() => clearInterval(beat));
  return new Response(stream, { headers: { 'Content-Type': 'application/octet-stream', 'X-Accel-Buffering': 'no', 'Cache-Control': 'private, no-store' } });
}
