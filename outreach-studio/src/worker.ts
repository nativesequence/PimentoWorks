// Worker entry: host routing, auth gate, security headers, static Studio assets, cron safety net.
import { ROOM_FONTS } from './core/room.ts';
import type { AuthEnv } from './auth.ts';
import { authenticate, loginPage, makeSession } from './auth.ts';
import type { Workspace } from './workspace.ts';

export { Workspace } from './workspace.ts';

export interface WorkerEnv extends AuthEnv {
  WORKSPACE: DurableObjectNamespace<Workspace>;
  ASSETS: Fetcher;
}

const STUDIO_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' wss: ws:; frame-src 'self' about:; frame-ancestors 'none'; base-uri 'none'; form-action 'self' https://accounts.google.com";

function stub(env: WorkerEnv) {
  return env.WORKSPACE.getByName('main');
}

function securityHeaders(res: Response, csp?: string): Response {
  const out = new Response(res.body, res);
  out.headers.set('x-content-type-options', 'nosniff');
  out.headers.set('referrer-policy', 'no-referrer');
  out.headers.set('x-robots-tag', 'noindex, nofollow');
  out.headers.set('permissions-policy', 'camera=(), geolocation=(), interest-cohort=(), browsing-topics=()');
  out.headers.set('strict-transport-security', 'max-age=31536000; includeSubDomains');
  out.headers.set('cross-origin-opener-policy', 'same-origin');
  if (csp && !out.headers.has('content-security-policy')) out.headers.set('content-security-policy', csp);
  return out;
}

function internal(req: Request, path: string, extra: Record<string, string>): Request {
  const url = new URL(req.url);
  const headers = new Headers();
  for (const [k, v] of req.headers) if (!k.toLowerCase().startsWith('x-os-')) headers.set(k, v);
  for (const [k, v] of Object.entries(extra)) headers.set(k, v);
  return new Request(`${url.origin}${path}${url.search}`, { method: req.method, headers, body: req.method === 'GET' || req.method === 'HEAD' ? undefined : req.body, redirect: 'manual' });
}

function visitHeader(req: Request): string {
  const cf = (req as Request & { cf?: Record<string, unknown> }).cf ?? {};
  const bm = cf.botManagement as { verifiedBot?: boolean } | undefined;
  return JSON.stringify({ country: cf.country, city: cf.city, asOrg: cf.asOrganization, verifiedBot: !!bm?.verifiedBot });
}

export default {
  async fetch(req: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(req.url);
    const room = new URL(env.ROOM_BASE_URL);
    const roomPrefix = room.pathname.replace(/\/$/, '');
    const onRoomHost = url.host === room.host && url.host !== new URL(env.STUDIO_BASE_URL).host;

    // Public Specimen rooms: either the dedicated room host, or /r/ on any host.
    let roomRest: string | null = null;
    if (onRoomHost) roomRest = roomPrefix && url.pathname.startsWith(`${roomPrefix}/`) ? url.pathname.slice(roomPrefix.length) : url.pathname;
    else if (url.pathname.startsWith('/r/')) roomRest = url.pathname.slice(2);
    if (roomRest !== null) {
      if (roomRest === '/' || roomRest === '') return new Response('Nothing here.', { status: 404, headers: { 'x-robots-tag': 'noindex', 'content-type': 'text/plain' } });
      if (roomRest === '/favicon.ico') return new Response(null, { status: 204 });
      if (roomRest.startsWith('/_f/')) {
        const name = roomRest.slice(4);
        if (!ROOM_FONTS.has(name)) return new Response('Not found', { status: 404 });
        const font = await env.ASSETS.fetch(new Request(new URL(`/fonts/${name}`, url)));
        return new Response(font.body, { status: font.status, headers: { 'content-type': 'font/woff2', 'cache-control': 'public, max-age=31536000, immutable', 'x-robots-tag': 'noindex', 'x-content-type-options': 'nosniff' } });
      }
      return stub(env).fetch(internal(req, `/_room${roomRest}`, { 'x-os-visit': visitHeader(req) }));
    }
    if (onRoomHost) return new Response('Not found', { status: 404 });

    // Studio
    if (url.pathname === '/healthz') return new Response('ok');
    if (url.pathname === '/robots.txt') return new Response('User-agent: *\nDisallow: /\n', { headers: { 'content-type': 'text/plain' } });
    if (url.pathname === '/auth/login') {
      if (req.method === 'POST') {
        const form = await req.formData();
        const token = String(form.get('token') ?? '');
        if (!env.STUDIO_TOKEN || token !== env.STUDIO_TOKEN) return securityHeaders(new Response(loginPage('That token did not match.'), { status: 401, headers: { 'content-type': 'text/html; charset=utf-8' } }));
        const session = await makeSession(env, 'operator');
        return new Response(null, {
          status: 303,
          headers: { location: '/', 'set-cookie': `os_session=${session}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${30 * 86400}` },
        });
      }
      return securityHeaders(new Response(loginPage(), { headers: { 'content-type': 'text/html; charset=utf-8' } }));
    }
    if (url.pathname === '/auth/logout') {
      return new Response(null, { status: 303, headers: { location: '/auth/login', 'set-cookie': 'os_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0' } });
    }

    const actor = await authenticate(req, env);
    const isApi = url.pathname.startsWith('/api/') || url.pathname === '/mcp' || url.pathname.startsWith('/auth/google/');
    if (!actor) {
      if (isApi) return new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401, headers: { 'content-type': 'application/json', 'www-authenticate': 'Bearer' } });
      return Response.redirect(`${url.origin}/auth/login`, 302);
    }
    if (isApi) {
      const res = await stub(env).fetch(internal(req, url.pathname, { 'x-os-actor': actor }));
      return res.status === 101 ? res : securityHeaders(res);
    }
    const asset = await env.ASSETS.fetch(req);
    return securityHeaders(asset, STUDIO_CSP);
  },

  async scheduled(_evt: ScheduledController, env: WorkerEnv, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(stub(env).tick());
  },
} satisfies ExportedHandler<WorkerEnv>;
