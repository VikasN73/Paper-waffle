// The "Get it now" button.
import { signedIn, json } from '../lib/auth.js';
import { run } from '../lib/run.js';
export async function POST(req) {
  if (!signedIn(req)) return json({ error: 'Sign in' }, 401);
  const { id, date } = await req.json().catch(() => ({})), r = await run(id, { date });
  return r ? json(r) : json({ error: 'Unknown paper' }, 400);
}
