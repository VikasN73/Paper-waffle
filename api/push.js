// Turns the morning alert on or off for a phone.
import { signedIn, json } from '../lib/auth.js';
import { keys, fine, join, leave, send } from '../lib/push.js';
export const GET = async req => signedIn(req) ? json({ key: (await keys()).publicKey }) : json({ error: 'Sign in' }, 401);
export async function POST(req) {
  if (!signedIn(req)) return json({ error: 'Sign in' }, 401);
  const { on, off, test } = await req.json().catch(() => ({}));
  if (off) { await leave(String(off)); return json({ ok: true }); }
  if (test) return json({ sent: await send({ title: 'Morning alert is on', body: 'You\'ll hear from Papers when the day\'s papers are ready.' }) });
  if (!fine(on)) return json({ error: 'Not a phone' }, 400);
  await join(on); return json({ ok: true });
}
