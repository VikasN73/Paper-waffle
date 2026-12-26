import { goodPassword, sessionCookie, json } from '../lib/auth.js';
export async function POST(req) {
  const { password } = await req.json().catch(() => ({}));
  if (!goodPassword(password)) { await new Promise(r => setTimeout(r, 1500)); return json({ error: 'Wrong password' }, 401); }
  return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie() });
}
