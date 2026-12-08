/* Growth Room decision alerts over Web Push.
   Pushes carry no payload (so no message encryption is needed): the service worker shows
   "A decision is waiting" and opens the Growth Room, which loads the details behind its own auth.
   Requests are signed with VAPID (ES256). Endpoints are restricted to known browser push services,
   so the Worker can never be pointed at an arbitrary host (SSRF). */

import { clean, isAdmin, json, readJsonBody, type D1Like, type FetchLike } from './http.ts';

export interface PushEnv {
  DB?: D1Like;
  ADMIN_KEY?: string;
  VAPID_PUBLIC_KEY?: string; // base64url uncompressed P-256 point (65 bytes)
  VAPID_PRIVATE_JWK?: string; // JSON Web Key with d, x, y
  VAPID_SUBJECT?: string; // mailto: or https: contact
}

const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^web\.push\.apple\.com$/, /(^|\.)push\.apple\.com$/, /\.notify\.windows\.com$/];
const SAFE_TENANT = /^[a-zA-Z0-9_-]{1,64}$/;

export function isAllowedPushEndpoint(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return false;
    return PUSH_HOSTS.some((re) => re.test(u.hostname.toLowerCase()));
  } catch {
    return false;
  }
}

const b64url = (bytes: Uint8Array) => {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

export async function vapidJwt(audience: string, subject: string, privateJwk: JsonWebKey, nowSec = Math.floor(Date.now() / 1000)): Promise<string> {
  const header = b64url(new TextEncoder().encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64url(new TextEncoder().encode(JSON.stringify({ aud: audience, exp: nowSec + 12 * 3600, sub: subject })));
  const key = await crypto.subtle.importKey('jwk', { ...privateJwk, key_ops: ['sign'], ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(`${header}.${claims}`)));
  return `${header}.${claims}.${b64url(sig)}`;
}

export function handlePushKey(env: PushEnv, origin: string): Response {
  if (!env.VAPID_PUBLIC_KEY) return json(503, { status: 'unavailable', reason: 'Push alerts are not configured.' }, origin);
  return json(200, { publicKey: env.VAPID_PUBLIC_KEY }, origin);
}

export async function handlePushSubscribe(request: Request, env: PushEnv, origin: string, now = new Date()): Promise<Response> {
  if (!env.DB || !env.VAPID_PUBLIC_KEY) return json(503, { status: 'unavailable', reason: 'Push alerts are not configured.' }, origin);
  const body = await readJsonBody(request, 6_000);
  const tenantId = clean(body?.tenantId, 64);
  const sub = (body?.subscription || {}) as { endpoint?: unknown };
  const endpoint = clean(sub.endpoint, 1000);
  if (!SAFE_TENANT.test(tenantId)) return json(422, { status: 'error', error: 'Bad tenant' }, origin);
  if (!isAllowedPushEndpoint(endpoint)) return json(422, { status: 'error', error: 'Unsupported push service' }, origin);
  await env.DB.prepare('INSERT INTO push_subs (endpoint, tenant_id, created_at) VALUES (?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET tenant_id = excluded.tenant_id')
    .bind(endpoint, tenantId, now.toISOString())
    .run();
  return json(200, { ok: true }, origin);
}

export async function handlePushUnsubscribe(request: Request, env: PushEnv, origin: string): Promise<Response> {
  if (!env.DB) return json(503, { status: 'unavailable' }, origin);
  const body = await readJsonBody(request, 4_000);
  const endpoint = clean(body?.endpoint, 1000);
  if (endpoint) await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(endpoint).run();
  return json(200, { ok: true }, origin);
}

/** Owner-only: alert every device subscribed for a tenant. Call this when a decision is queued. */
export async function handlePushSend(request: Request, env: PushEnv, origin: string, fetcher: FetchLike, nowSec = Math.floor(Date.now() / 1000)): Promise<Response> {
  if (!isAdmin(request, env.ADMIN_KEY)) return json(401, { status: 'error', error: 'Owner key required' }, origin);
  if (!env.DB || !env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_JWK) return json(503, { status: 'unavailable', reason: 'Push alerts are not configured.' }, origin);
  const body = await readJsonBody(request, 2_000);
  const tenantId = clean(body?.tenantId, 64);
  if (!SAFE_TENANT.test(tenantId)) return json(422, { status: 'error', error: 'Bad tenant' }, origin);
  const jwk = JSON.parse(env.VAPID_PRIVATE_JWK) as JsonWebKey;
  const subject = env.VAPID_SUBJECT || 'mailto:hello@pimentoworks.com';
  const { results } = await env.DB.prepare('SELECT endpoint FROM push_subs WHERE tenant_id = ?').bind(tenantId).all<{ endpoint: string }>();
  let sent = 0;
  let removed = 0;
  for (const { endpoint } of results) {
    if (!isAllowedPushEndpoint(endpoint)) continue;
    const audience = new URL(endpoint).origin;
    const jwt = await vapidJwt(audience, subject, jwk, nowSec);
    try {
      const res = await fetcher(endpoint, {
        method: 'POST',
        headers: { TTL: '86400', Urgency: 'high', Authorization: `vapid t=${jwt}, k=${env.VAPID_PUBLIC_KEY}`, 'Content-Length': '0' },
        signal: AbortSignal.timeout(8000)
      });
      if (res.status === 404 || res.status === 410) {
        await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(endpoint).run();
        removed += 1;
      } else if (res.ok) {
        sent += 1;
      }
    } catch {
      /* one device failing must not stop the rest */
    }
  }
  return json(200, { ok: true, devices: results.length, sent, removed }, origin);
}
