/* Shared HTTP helpers and binding shapes for the Pimento Works edge Worker.
   Binding interfaces are structural so unit tests can pass simple fakes. */

export interface D1StatementLike {
  bind(...values: unknown[]): D1StatementLike;
  run(): Promise<unknown>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
}

export interface D1Like {
  prepare(sql: string): D1StatementLike;
}

/** Cloudflare Email Service `send_email` binding (structured form). */
export interface EmailBindingLike {
  send(message: { from: string; to: string; subject: string; text: string; replyTo?: string }): Promise<unknown>;
}

export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export function resolveOrigin(request: Request, allowed?: string): string {
  if (!allowed) return '*';
  const list = allowed.split(',').map((s) => s.trim()).filter(Boolean);
  if (list.length <= 1) return list[0] || '*';
  const reqOrigin = request.headers.get('Origin') || '';
  return list.includes(reqOrigin) ? reqOrigin : list[0];
}

export function securityHeaders(origin?: string, contentType = 'application/json; charset=utf-8'): Headers {
  const headers = new Headers();
  headers.set('Content-Type', contentType);
  headers.set('X-Robots-Tag', 'noindex, nofollow');
  headers.set('Cache-Control', 'private, no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  if (origin) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Vary', 'Origin');
  }
  return headers;
}

export function json(status: number, body: unknown, origin?: string): Response {
  return new Response(JSON.stringify(body), { status, headers: securityHeaders(origin) });
}

/** Reads a JSON body (also accepts text/plain from navigator.sendBeacon) with a hard size cap. */
export async function readJsonBody<T = Record<string, unknown>>(request: Request, maxBytes = 64_000): Promise<T | null> {
  const declared = Number(request.headers.get('Content-Length') || '0');
  if (declared > maxBytes) return null;
  const text = await request.text();
  if (!text || text.length > maxBytes) return null;
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as T) : null;
  } catch {
    return null;
  }
}

export function clean(value: unknown, max = 200): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\u2014/g, ', ').trim().slice(0, max);
}

export function cleanMultiline(value: unknown, max = 4000): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+/g, ' ').replace(/\u2014/g, ', ').trim().slice(0, max);
}

export const EMAIL_PATTERN = /^[^\s@<>()[\],;:"]{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,24}$/i;

export function newId(prefix: string): string {
  const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  let out = '';
  for (const b of bytes) out += alphabet[b % alphabet.length];
  return `${prefix}_${out}`;
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Salted, truncated hash of the caller IP, used only for rate limits. The raw IP is never stored. */
export async function ipHash(request: Request, salt: string): Promise<string> {
  const ip = request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'unknown';
  return (await sha256Hex(`${salt}:${ip}`)).slice(0, 24);
}

export function constantTimeEqualStrings(a: string, b: string): boolean {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  if (ea.length !== eb.length) return false;
  let diff = 0;
  for (let i = 0; i < ea.length; i++) diff |= ea[i] ^ eb[i];
  return diff === 0;
}

export function isAdmin(request: Request, adminKey?: string): boolean {
  if (!adminKey || adminKey.length < 16) return false;
  const header = request.headers.get('Authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  return Boolean(token) && constantTimeEqualStrings(token, adminKey);
}

export async function notify(
  email: EmailBindingLike | undefined,
  from: string | undefined,
  to: string | undefined,
  subject: string,
  text: string,
  replyTo?: string
): Promise<boolean> {
  if (!email || !from || !to) return false;
  try {
    await email.send({ from, to, subject: clean(subject, 180), text, ...(replyTo ? { replyTo } : {}) });
    return true;
  } catch {
    return false;
  }
}
