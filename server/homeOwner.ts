// Xác minh mã đăng nhập Firebase của trang chính vungocmanhcuong.id.vn (không cần khoá bí mật chung).
// Chủ trang được nhận ngay. Tài khoản khác thì hỏi lại trang chính xem tài khoản đó có được
// đăng nhập trang chính không (danh sách do trang chính giữ, ở đây không lưu email nào khác).
import crypto from 'node:crypto';

const CERTS = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const PROJECT = 'vungocmanhcuong-home';
const OWNER = 'manhcuong2006ht@gmail.com';
const CHECK = 'https://vungocmanhcuong.id.vn/api/site-stats?site=check';
const allowed = new Map<string, number>(); // sub|iat -> hạn nhớ kết quả

let cache: {until: number; certs: Record<string, string> | null} = { until: 0, certs: null };

async function certs(force = false): Promise<Record<string, string>> {
  if (!force && cache.certs && Date.now() < cache.until) return cache.certs;
  const r = await fetch(CERTS, { signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error('certs ' + r.status);
  const age = /max-age=(\d+)/.exec(r.headers.get('cache-control') || '');
  cache = { certs: await r.json(), until: Date.now() + Math.min(Number(age?.[1] || 3600), 21600) * 1000 };
  return cache.certs;
}

async function askHome(authorization: string, key: string): Promise<boolean> {
  const now = Date.now();
  for (const [k, until] of allowed) if (until < now) allowed.delete(k);
  if ((allowed.get(key) || 0) > now) return true;
  try {
    const r = await fetch(CHECK, { headers: { Authorization: authorization }, signal: AbortSignal.timeout(6000) });
    if (!r.ok) return false;
    const j = await r.json();
    if (j?.ok !== true) return false;
    allowed.set(key, now + 5 * 60 * 1000);
    return true;
  } catch {
    return false;
  }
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
      c.email_verified === true && typeof c.email === 'string' && c.email.length > 0 &&
      (c.email === OWNER || await askHome(String(authorization), c.sub + '|' + c.iat));
  } catch {
    return false;
  }
}
