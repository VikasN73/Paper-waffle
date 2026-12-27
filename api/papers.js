import { signedIn, json } from '../lib/auth.js';
import { papersOn, keptDates } from '../lib/papers.js';
import { saved } from '../lib/store.js';
export async function GET(req) {
  if (!signedIn(req)) return json({ error: 'Sign in' }, 401);
  const have = await saved();
  return json({ days: keptDates().map(date => ({ date, papers: papersOn(date).map(({ id, name, city }) => ({ id, name, city, size: have.find(h => h.date === date && h.id === id && !h.old)?.size ?? 0 })) })) });
}
