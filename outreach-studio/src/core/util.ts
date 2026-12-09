// Small shared helpers: ids, escaping, typography lint, crypto.

const enc = new TextEncoder();
const dec = new TextDecoder();

export function randomId(bytes = 12): string {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return base32(b);
}

const B32 = 'abcdefghijkmnpqrstuvwxyz23456789'; // no l, o, 0, 1
export function base32(bytes: Uint8Array): string {
  let out = '';
  let bits = 0;
  let value = 0;
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function slugify(input: string, max = 32): string {
  const s = input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return (s.slice(0, max).replace(/-+$/g, '') || 'specimen');
}

export function escapeHtml(input: unknown): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// House typography: no em dashes, no en dashes. U+2014, U+2013, U+2015 and their entities.
const DASH_RE = /[\u2013\u2014\u2015]|&(?:[mn]dash|#821[12]|#x201[34]);/gi;
export function findDashes(text: string): number {
  return (String(text ?? '').match(DASH_RE) ?? []).length;
}
export function fixDashes(text: string): string {
  return String(text ?? '')
    .replace(/\s*(?:\u2014|\u2015|&(?:[m]dash|#8212|#x2014);)\s*/gi, ' - ')
    .replace(/(\d)\s*(?:\u2013|&(?:[n]dash|#8211|#x2013);)\s*(\d)/gi, '$1-$2')
    .replace(/\s*(?:\u2013|&(?:[n]dash|#8211|#x2013);)\s*/gi, ' - ');
}
export function deepFixDashes<T>(value: T): T {
  if (typeof value === 'string') return fixDashes(value) as T;
  if (Array.isArray(value)) return value.map((v) => deepFixDashes(v)) as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = deepFixDashes(v);
    return out as T;
  }
  return value;
}
export function deepCountDashes(value: unknown): number {
  if (typeof value === 'string') return findDashes(value);
  if (Array.isArray(value)) return value.reduce((n: number, v) => n + deepCountDashes(v), 0);
  if (value && typeof value === 'object') return Object.values(value).reduce((n: number, v) => n + deepCountDashes(v), 0);
  return 0;
}

export function normEmail(email: string | null | undefined): string | null {
  const e = String(email ?? '').trim().toLowerCase();
  return /^[^\s@<>]+@[^\s@<>]+\.[a-z0-9-]{2,}$/i.test(e) ? e : null;
}

export function domainOf(input: string | null | undefined): string | null {
  const raw = String(input ?? '').trim().toLowerCase();
  if (!raw) return null;
  if (raw.includes('@') && !raw.includes('/')) return raw.split('@').pop()!.replace(/^www\./, '') || null;
  try {
    const u = new URL(/^https?:\/\//.test(raw) ? raw : `https://${raw}`);
    return u.hostname.replace(/^www\./, '') || null;
  } catch {
    return null;
  }
}

export function normUrl(input: string | null | undefined): string | null {
  const raw = String(input ?? '').trim();
  if (!raw) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function b64urlEncode(data: Uint8Array | string): string {
  const bytes = typeof data === 'string' ? enc.encode(data) : data;
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function b64urlDecode(input: string): Uint8Array {
  const s = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = s.length % 4 ? '='.repeat(4 - (s.length % 4)) : '';
  const bin = atob(s + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function b64urlDecodeText(input: string): string {
  return dec.decode(b64urlDecode(input));
}

export function base64Wrapped(text: string): string {
  const bytes = enc.encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return (btoa(bin).match(/.{1,76}/g) ?? []).join('\r\n');
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function hmac(secret: string, message: string): Promise<string> {
  const key = await hmacKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return b64urlEncode(new Uint8Array(sig));
}

export async function hmacVerify(secret: string, message: string, signature: string): Promise<boolean> {
  try {
    const key = await hmacKey(secret);
    return await crypto.subtle.verify('HMAC', key, b64urlDecode(signature) as BufferSource, enc.encode(message));
  } catch {
    return false;
  }
}

async function aesKey(secret: string): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(`aes:${secret}`));
  return crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export async function seal(secret: string, plaintext: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await aesKey(secret);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(plaintext)));
  return `v1.${b64urlEncode(iv)}.${b64urlEncode(ct)}`;
}

export async function unseal(secret: string, sealed: string): Promise<string | null> {
  try {
    const [v, ivs, cts] = sealed.split('.');
    if (v !== 'v1') return null;
    const key = await aesKey(secret);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64urlDecode(ivs) as BufferSource }, key, b64urlDecode(cts) as BufferSource);
    return dec.decode(pt);
  } catch {
    return null;
  }
}

export function safeJson<T>(text: string | null | undefined, fallback: T): T {
  if (!text) return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

export function clip(text: string | null | undefined, max: number): string {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}...` : s;
}

export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // spreadsheet formula injection guard
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set('content-type', 'application/json; charset=utf-8');
  headers.set('cache-control', 'no-store');
  return new Response(JSON.stringify(data), { ...init, headers });
}

export function httpError(status: number, message: string, extra: Record<string, unknown> = {}): Response {
  return json({ error: message, ...extra }, { status });
}

export class HttpError extends Error {
  status: number;
  extra: Record<string, unknown>;
  constructor(status: number, message: string, extra: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export function firstName(name: string | null | undefined): string {
  return String(name ?? '').trim().split(/\s+/)[0] || 'there';
}
