/**
 * Pimento Works Stage 1A Private Checkup Studio Edge Gateway
 * Serves redacted prospect report.json and screenshot artifacts from private R2
 * behind HMAC-SHA256 expiring signed invite tokens with X-Robots-Tag: noindex, nofollow.
 */

export interface SignedTokenPayload {
  tenantId: string;
  reportId: string;
  exp: number; // Unix epoch seconds
}

export interface R2ObjectLike {
  body: ReadableStream | string | Uint8Array | null;
  httpMetadata?: { contentType?: string };
  text(): Promise<string>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface R2BucketLike {
  get(key: string): Promise<R2ObjectLike | null>;
}

export interface WorkerEnv {
  STUDIO_REPORTS_BUCKET: R2BucketLike;
  STUDIO_SIGNING_SECRET: string;
  ALLOWED_ORIGIN?: string;
}

const SAFE_SEGMENT = /^[a-zA-Z0-9_-]{1,64}$/;
const ALLOWED_ARTIFACTS = new Set([
  'mobile-390x844.png',
  'desktop-1440x900.png'
]);

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function hmacSha256(secret: string, message: string): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return new Uint8Array(sig);
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function signStudioToken(
  payload: SignedTokenPayload,
  secret: string
): Promise<string> {
  if (!SAFE_SEGMENT.test(payload.tenantId) || !SAFE_SEGMENT.test(payload.reportId)) {
    throw new Error('Invalid tenantId or reportId format');
  }
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = toBase64Url(await hmacSha256(secret, body));
  return `${body}.${sig}`;
}

export async function verifyStudioToken(
  token: string,
  secret: string,
  nowEpochSec = Math.floor(Date.now() / 1000)
): Promise<SignedTokenPayload | null> {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sigPart] = parts;
  if (!body || !sigPart) return null;

  try {
    const expectedSig = await hmacSha256(secret, body);
    const actualSig = fromBase64Url(sigPart);
    if (!constantTimeEqual(expectedSig, actualSig)) return null;

    const parsed = JSON.parse(
      new TextDecoder().decode(fromBase64Url(body))
    ) as SignedTokenPayload;

    if (
      !parsed ||
      typeof parsed.tenantId !== 'string' ||
      typeof parsed.reportId !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (!SAFE_SEGMENT.test(parsed.tenantId) || !SAFE_SEGMENT.test(parsed.reportId)) {
      return null;
    }
    if (parsed.exp <= nowEpochSec) return null;

    return parsed;
  } catch {
    return null;
  }
}

function buildSecurityHeaders(origin?: string, contentType = 'application/json'): Headers {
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

export async function handleStudioRequest(
  request: Request,
  env: WorkerEnv,
  nowEpochSec = Math.floor(Date.now() / 1000)
): Promise<Response> {
  const url = new URL(request.url);
  const origin = env.ALLOWED_ORIGIN || '*';

  if (request.method === 'OPTIONS') {
    const headers = buildSecurityHeaders(origin, 'text/plain');
    headers.set('Access-Control-Allow-Methods', 'GET, OPTIONS');
    return new Response(null, { status: 204, headers });
  }

  if (request.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: buildSecurityHeaders(origin)
    });
  }

  const token = url.searchParams.get('token') || '';
  const claims = await verifyStudioToken(token, env.STUDIO_SIGNING_SECRET, nowEpochSec);
  if (!claims) {
    return new Response(JSON.stringify({ error: 'Invalid or expired invite token' }), {
      status: 401,
      headers: buildSecurityHeaders(origin)
    });
  }

  const prefix = `tenants/${claims.tenantId}/reports/${claims.reportId}`;

  if (url.pathname === '/api/report') {
    const obj = await env.STUDIO_REPORTS_BUCKET.get(`${prefix}/report.redacted.json`);
    if (!obj) {
      return new Response(JSON.stringify({ error: 'Report not found' }), {
        status: 404,
        headers: buildSecurityHeaders(origin)
      });
    }
    const text = await obj.text();
    return new Response(text, {
      status: 200,
      headers: buildSecurityHeaders(origin, 'application/json; charset=utf-8')
    });
  }

  if (url.pathname.startsWith('/api/artifact/')) {
    const artifactName = decodeURIComponent(url.pathname.slice('/api/artifact/'.length));
    if (!ALLOWED_ARTIFACTS.has(artifactName)) {
      return new Response(JSON.stringify({ error: 'Artifact not allowed' }), {
        status: 403,
        headers: buildSecurityHeaders(origin)
      });
    }
    const obj = await env.STUDIO_REPORTS_BUCKET.get(`${prefix}/${artifactName}`);
    if (!obj) {
      return new Response(JSON.stringify({ error: 'Artifact not found' }), {
        status: 404,
        headers: buildSecurityHeaders(origin)
      });
    }
    const buf = await obj.arrayBuffer();
    return new Response(buf, {
      status: 200,
      headers: buildSecurityHeaders(origin, 'image/png')
    });
  }

  return new Response(JSON.stringify({ error: 'Not found' }), {
    status: 404,
    headers: buildSecurityHeaders(origin)
  });
}

export default {
  fetch: (request: Request, env: WorkerEnv) => handleStudioRequest(request, env)
};
