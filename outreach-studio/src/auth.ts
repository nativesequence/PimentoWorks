// Studio authentication. Fails closed. Order: Cloudflare Access JWT (signature verified against the team
// JWKS), bearer token (API and MCP clients), signed session cookie (token login), local dev bypass.
import { b64urlDecode, b64urlDecodeText, hmac, hmacVerify } from './core/util.ts';
import type { AppEnv } from './core/types.ts';

export interface AuthEnv extends AppEnv {
  ACCESS_TEAM_DOMAIN?: string; // e.g. yourteam.cloudflareaccess.com
  ACCESS_AUD?: string; // Access application audience tag
  ALLOWED_EMAILS?: string; // comma separated
  DEV_AUTH?: string; // "1" allows unauthenticated access on localhost only
}

let jwksCache: { at: number; keys: Array<JsonWebKey & { kid?: string }> } | null = null;

async function accessKeys(team: string, f: typeof fetch): Promise<Array<JsonWebKey & { kid?: string }>> {
  if (jwksCache && Date.now() - jwksCache.at < 3_600_000) return jwksCache.keys;
  const res = await f(`https://${team}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error(`Access certs HTTP ${res.status}`);
  const data = (await res.json()) as { keys: Array<JsonWebKey & { kid?: string }> };
  jwksCache = { at: Date.now(), keys: data.keys ?? [] };
  return jwksCache.keys;
}

export async function verifyAccessJwt(token: string, env: AuthEnv, f: typeof fetch, now = Date.now()): Promise<string | null> {
  if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const head = JSON.parse(b64urlDecodeText(parts[0])) as { alg: string; kid?: string };
    const claims = JSON.parse(b64urlDecodeText(parts[1])) as { aud?: string | string[]; exp?: number; nbf?: number; iss?: string; email?: string };
    if (head.alg !== 'RS256') return null;
    const keys = await accessKeys(env.ACCESS_TEAM_DOMAIN, f);
    const jwk = keys.find((k) => k.kid === head.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlDecode(parts[2]) as BufferSource, new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
    if (!ok) return null;
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!aud.includes(env.ACCESS_AUD)) return null;
    if (claims.iss && claims.iss !== `https://${env.ACCESS_TEAM_DOMAIN}`) return null;
    if (!claims.exp || claims.exp * 1000 < now) return null;
    if (claims.nbf && claims.nbf * 1000 > now + 60_000) return null;
    return claims.email?.toLowerCase() ?? null;
  } catch {
    return null;
  }
}

function allowed(env: AuthEnv, email: string): boolean {
  const list = (env.ALLOWED_EMAILS ?? '')
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
  return list.length === 0 || list.includes(email);
}

function sessionKey(env: AuthEnv): string | null {
  return env.SIGNING_KEY ?? env.STUDIO_TOKEN ?? null;
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function cookieValue(req: Request, name: string): string | null {
  const raw = req.headers.get('cookie') ?? '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return null;
}

export async function makeSession(env: AuthEnv, actor: string, now = Date.now()): Promise<string | null> {
  const key = sessionKey(env);
  if (!key) return null;
  const exp = now + 30 * 86_400_000;
  const body = `${encodeURIComponent(actor)}.${exp}`;
  return `${body}.${await hmac(key, `session:${body}`)}`;
}

export async function authenticate(req: Request, env: AuthEnv, f: typeof fetch = fetch, now = Date.now()): Promise<string | null> {
  const jwt = req.headers.get('cf-access-jwt-assertion') ?? cookieValue(req, 'CF_Authorization');
  if (jwt) {
    const email = await verifyAccessJwt(jwt, env, f, now);
    if (email && allowed(env, email)) return email;
  }
  const auth = req.headers.get('authorization') ?? '';
  if (env.STUDIO_TOKEN && auth.startsWith('Bearer ') && timingSafeEqual(auth.slice(7).trim(), env.STUDIO_TOKEN)) return 'token';
  const cookie = cookieValue(req, 'os_session');
  const key = sessionKey(env);
  if (cookie && key) {
    const [actor, exp, sig] = cookie.split('.');
    if (actor && exp && sig && Number(exp) > now && (await hmacVerify(key, `session:${actor}.${exp}`, sig))) return decodeURIComponent(actor);
  }
  const host = new URL(req.url).hostname;
  if (env.DEV_AUTH === '1' && (host === 'localhost' || host === '127.0.0.1')) return 'dev@localhost';
  return null;
}

export function loginPage(error = ''): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Outreach Studio</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0d0f0c;color:#ece6d6;font:16px/1.5 ui-sans-serif,system-ui,sans-serif}form{width:min(360px,90vw);display:grid;gap:12px}input,button{font:inherit;padding:12px 14px;border-radius:10px;border:1px solid #ffffff2a;background:#161a14;color:inherit}button{background:#ece6d6;color:#0d0f0c;font-weight:650;cursor:pointer}p{margin:0;color:#e2604a;min-height:1.5em}h1{font-size:20px;margin:0 0 6px}</style></head>
<body><form method="post" action="/auth/login"><h1>Outreach Studio</h1><label for="t">Studio token</label><input id="t" name="token" type="password" autocomplete="current-password" required autofocus><button type="submit">Sign in</button><p role="alert">${error}</p></form></body></html>`;
}
