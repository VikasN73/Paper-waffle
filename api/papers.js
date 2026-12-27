import { signedIn, json } from '../lib/auth.js';
import { PAPERS, keptDates } from '../lib/papers.js';
import { saved } from '../lib/store.js';
export async function GET(req) {
  if (!signedIn(req)) return json({ error: 'Sign in' }, 401);
  const have = await saved();
  return json({ days: keptDates().map(date => ({ date, papers: PAPERS.map(({ id, name, city }) => ({ id, name, city, size: have.find(h => h.date === date && h.id === id && !h.old)?.size ?? 0 })) })) });
}
