import { signedIn, json } from '../lib/auth.js';
import { PAPERS, keptDates } from '../lib/papers.js';
import { read, readFrom } from '../lib/store.js';
export async function GET(req) {
  if (!signedIn(req)) return json({ error: 'Sign in' }, 401);
  const q = new URL(req.url, 'http://x').searchParams, date = q.get('date'), id = q.get('id');
  if (!keptDates().includes(date) || !PAPERS.some(p => p.id === id)) return json({ error: 'Not found' }, 404);
  const from = Number(q.get('from'));
  if (from) {
    const rest = Number.isSafeInteger(from) && from > 0 ? await readFrom(date, id, from) : null;
    return rest ? new Response(rest, { headers: { 'Content-Type': 'application/octet-stream', 'X-From': String(from), 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store' } }) : json({ error: 'Not found' }, 404);
  }
  const r = await read(date, id);
  if (r?.statusCode !== 200) return json({ error: 'Not found' }, 404);
  return new Response(r.stream, { headers: { 'Content-Type': 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=86400', ...(r.blob.size ? { 'X-Size': String(r.blob.size) } : {}) } });
}
