/* Signed links.
   - Private checkup links use the exact token format of services/studio-edge (HMAC-SHA256 over
     base64url JSON {tenantId, reportId, exp}), so the existing Studio, report gateway and read
     receipts work unchanged. The desk only needs the same STUDIO_SIGNING_SECRET.
   - Unsubscribe links carry the prospect id signed with the desk's own secret. They never expire:
     an opt-out link must keep working for as long as the email exists. */

const enc = new TextEncoder();
const SAFE = /^[a-zA-Z0-9_-]{1,64}$/;

export function toB64Url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromB64Url(s: string): Uint8Array<ArrayBuffer> {
  const padded = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function hmac(secret: string, msg: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(msg)));
}

function equal(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

export async function signStudioToken(tenantId: string, reportId: string, expEpochSec: number, secret: string): Promise<string> {
  if (!SAFE.test(tenantId) || !SAFE.test(reportId)) throw new Error('Invalid tenantId or reportId');
  const body = toB64Url(enc.encode(JSON.stringify({ tenantId, reportId, exp: expEpochSec })));
  return `${body}.${toB64Url(await hmac(secret, body))}`;
}

export function studioLink(publicUrl: string, edgeUrl: string, token: string): string {
  const base = publicUrl.replace(/\/$/, '');
  return `${base}/studio/?token=${encodeURIComponent(token)}&api=${encodeURIComponent(edgeUrl.replace(/\/$/, ''))}`;
}

export async function signUnsubscribe(prospectId: string, secret: string): Promise<string> {
  const body = toB64Url(enc.encode(prospectId));
  const sig = toB64Url((await hmac(`unsub:${secret}`, body)).slice(0, 16));
  return `${body}.${sig}`;
}

export async function verifyUnsubscribe(token: string, secret: string): Promise<string | null> {
  const [body, sig] = token.split('.');
  if (!body || !sig || body.length > 120) return null;
  try {
    const expected = (await hmac(`unsub:${secret}`, body)).slice(0, 16);
    if (!equal(expected, fromB64Url(sig))) return null;
    const id = new TextDecoder().decode(fromB64Url(body));
    return SAFE.test(id) ? id : null;
  } catch {
    return null;
  }
}

/* ---------- AES-GCM for the stored Gmail refresh token ---------- */

async function aesKey(secret: string): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(`outreach-token-key:${secret}`));
  return crypto.subtle.importKey('raw', digest, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function seal(plain: string, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(secret), enc.encode(plain)));
  return `${toB64Url(iv)}.${toB64Url(ct)}`;
}

export async function unseal(sealed: string, secret: string): Promise<string | null> {
  const [iv, ct] = sealed.split('.');
  if (!iv || !ct) return null;
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64Url(iv) as Uint8Array<ArrayBuffer> }, await aesKey(secret), fromB64Url(ct) as Uint8Array<ArrayBuffer>);
    return new TextDecoder().decode(pt);
  } catch {
    return null;
  }
}
