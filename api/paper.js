import { signedIn, json } from '../lib/auth.js';
import { PAPERS, keptDates } from '../lib/papers.js';
import { read } from '../lib/store.js';
export async function GET(req) {
  if (!signedIn(req)) return json({ error: 'Sign in' }, 401);
  const q = new URL(req.url, 'http://x').searchParams, date = q.get('date'), id = q.get('id');
  if (!keptDates().includes(date) || !PAPERS.some(p => p.id === id)) return json({ error: 'Not found' }, 404);
  const r = await read(date, id);
  if (r?.statusCode !== 200) return json({ error: 'Not found' }, 404);
  return new Response(r.stream, { headers: { 'Content-Type': 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=86400', ...(r.blob.size ? { 'X-Size': String(r.blob.size) } : {}) } });
}
