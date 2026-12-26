import { createHmac, createHash, timingSafeEqual } from 'node:crypto';
const same = (a, b) => timingSafeEqual(createHash('sha256').update(String(a)).digest(), createHash('sha256').update(String(b)).digest());
const need = k => { const v = process.env[k]; if (!v || v.length < 12) throw new Error(`${k} must be set to at least 12 characters`); return v; };
const sign = exp => createHmac('sha256', need('CRON_SECRET') + need('APP_PASSWORD')).update(String(exp)).digest('hex');
export const goodPassword = p => same(p ?? '', need('APP_PASSWORD'));
export const isCron = req => same(req.headers.get('authorization') ?? '', `Bearer ${need('CRON_SECRET')}`);
export function sessionCookie() {
  const age = 90 * 86400, exp = Math.floor(Date.now() / 1000) + age;
  return `mp=${exp}.${sign(exp)}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;
}
export function signedIn(req) {
  need('APP_PASSWORD'); need('CRON_SECRET'); // not set up: fail, so the app hides the section
  const m = /(?:^|;\s*)mp=(\d+)\.([0-9a-f]{64})/.exec(req.headers.get('cookie') ?? '');
  return !!m && +m[1] > Date.now() / 1000 && same(m[2], sign(m[1]));
}
export const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store', ...headers } });
