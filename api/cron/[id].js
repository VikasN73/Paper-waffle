import { isCron, json } from '../../lib/auth.js';
import { run } from '../../lib/run.js';
import { tell } from '../../lib/push.js';
export async function GET(req) {
  if (!isCron(req)) return json({ error: 'Not allowed' }, 401);
  const r = await run(new URL(req.url, 'http://x').pathname.split('/').pop());
  if (r) await tell().catch(e => console.error('push', e));
  return r ? json(r) : json({ error: 'Unknown paper' }, 404);
}
