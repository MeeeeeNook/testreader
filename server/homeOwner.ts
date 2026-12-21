// Xác minh mã đăng nhập Firebase của chủ trang vungocmanhcuong.id.vn (không cần khoá bí mật chung).
import crypto from 'node:crypto';

const CERTS = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const PROJECT = 'vungocmanhcuong-home';
const OWNER = 'manhcuong2006ht@gmail.com';
let cache: {until: number; certs: Record<string, string> | null} = { until: 0, certs: null };

async function certs(force = false): Promise<Record<string, string>> {
  if (!force && cache.certs && Date.now() < cache.until) return cache.certs;
  const r = await fetch(CERTS, { signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error('certs ' + r.status);
  const age = /max-age=(\d+)/.exec(r.headers.get('cache-control') || '');
  cache = { certs: await r.json(), until: Date.now() + Math.min(Number(age?.[1] || 3600), 21600) * 1000 };
  return cache.certs;
}

export async function isHomeOwner(authorization: unknown): Promise<boolean> {
  try {
    const token = (/^Bearer (\S+)$/i.exec(String(authorization || '')) || [])[1];
    const [h, p, s, extra] = (token || '').split('.');
    if (!s || extra !== undefined) return false;
    const head = JSON.parse(Buffer.from(h, 'base64url').toString());
    if (head.alg !== 'RS256' || typeof head.kid !== 'string') return false;
    let pem = (await certs())[head.kid];
    if (!pem) pem = (await certs(true))[head.kid];
    if (!pem) return false;
    const ok = crypto.verify('RSA-SHA256', Buffer.from(h + '.' + p), crypto.createPublicKey(pem), Buffer.from(s, 'base64url'));
    if (!ok) return false;
    const c = JSON.parse(Buffer.from(p, 'base64url').toString());
    const now = Date.now() / 1000;
    return c.aud === PROJECT && c.iss === 'https://securetoken.google.com/' + PROJECT &&
      typeof c.sub === 'string' && c.sub.length > 0 && c.exp > now && c.iat <= now + 300 &&
      c.email === OWNER && c.email_verified === true;
  } catch {
    return false;
  }
}
