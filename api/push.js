// Turns the morning alert on or off for a phone.
import { signedIn, json } from '../lib/auth.js';
import { indiaDate } from '../lib/papers.js';
import { keys, fine, join, leave, send, status } from '../lib/push.js';
export const GET = async req => signedIn(req) ? json({ key: (await keys()).publicKey }) : json({ error: 'Sign in' }, 401);
export async function POST(req) {
  if (!signedIn(req)) return json({ error: 'Sign in' }, 401);
  const { on, off, test, more, turn, date, me, check } = await req.json().catch(() => ({}));
  if (off) { await leave(String(off)); return json({ ok: true }); }
  if (me) return json(await status(String(me)));
  // A try-out of saving while the app is closed: waits so there's time to close it
  if (check) { await new Promise(r => setTimeout(r, 12000)); return json({ sent: await send({ title: 'Test alert', body: 'The alert works, but saving in the background did not finish.', check: true, turn: 1 }, undefined, String(check)) }); }
  // A phone that ran out of time asks for another turn to carry on saving
  if (more) {
    if (!(turn > 1 && turn <= 10) || date !== indiaDate()) return json({ sent: 0 });
    await new Promise(r => setTimeout(r, 5000));
    return json({ sent: await send({ title: 'Your papers are ready', body: '', date, turn }, undefined, String(more)) });
  }
  if (test) return json({ sent: await send({ title: 'Morning alert is on', body: 'You\'ll hear from Papers when the day\'s papers are ready.' }) });
  if (!fine(on)) return json({ error: 'Not a phone' }, 400);
  await join(on); return json({ ok: true });
}
