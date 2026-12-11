// Host-aware discovery rules for the static site, run as Cloudflare Pages
// middleware (functions/_middleware.js). Pure function: easy to unit test.
//
// - www and other alias hosts 301 to https://pimentoworks.com
// - Non-production hosts (*.pages.dev, *.workers.dev, previews) get
//   X-Robots-Tag: noindex, nofollow and a "Disallow: /" robots.txt
// - Private surfaces always get X-Robots-Tag: noindex, nofollow, and their
//   HTML is never cached (Cache-Control: private, no-store)
// - Public routes answer Accept: text/markdown with their Markdown twin
// - Public routes canonicalize their trailing slash and send Link: rel=canonical
// - The homepage and its Markdown twin link to the public discovery manifest

import { SITE, PUBLIC_ROUTES, PRIVATE_PATHS } from '../discovery/site.config.mjs';

const NOINDEX = 'noindex, nofollow';

export function isProductionHost(host) {
  return SITE.productionHosts.includes(String(host || '').toLowerCase());
}

export function isPrivatePath(pathname) {
  return PRIVATE_PATHS.some((p) => pathname === p.slice(0, -1) || pathname.startsWith(p));
}

/** True when the client asks for Markdown at least as strongly as HTML. */
export function prefersMarkdown(accept) {
  if (!accept) return false;
  const q = {};
  for (const part of accept.split(',')) {
    const [type, ...params] = part.trim().toLowerCase().split(';');
    const qp = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
    q[type.trim()] = qp ? Number(qp.slice(2)) : 1;
  }
  const md = q['text/markdown'] ?? 0;
  const html = q['text/html'] ?? 0;
  return md > 0 && md >= html;
}

function routeFor(pathname) {
  if (pathname === '/index.html') return { route: PUBLIC_ROUTES.find((r) => r.path === '/'), redirect: true };
  for (const r of PUBLIC_ROUTES) {
    if (pathname === r.path) return { route: r, redirect: false };
    if (r.path !== '/' && (pathname === r.path.slice(0, -1) || pathname === `${r.path}index.html`)) {
      return { route: r, redirect: true };
    }
  }
  return { route: null, redirect: false };
}

function twinRoute(pathname) {
  return PUBLIC_ROUTES.find((r) => pathname === `/${r.md}`) || null;
}

function withHeaders(res, mutate) {
  const headers = new Headers(res.headers);
  mutate(headers);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

function setPageLinks(headers, route) {
  headers.set('Link', `<${SITE.origin}${route.path}>; rel="canonical"`);
  if (route.path === '/') {
    headers.append('Link', '</manifest.discovery.json>; rel="describedby"; type="application/json"');
  }
}

function appendVary(headers, value) {
  const cur = headers.get('Vary');
  if (!cur) headers.set('Vary', value);
  else if (!cur.toLowerCase().split(/\s*,\s*/).includes(value.toLowerCase())) headers.set('Vary', `${cur}, ${value}`);
}

/**
 * @param {Request} request
 * @param {() => Promise<Response>} next  serves the static asset for the request
 * @param {{ ASSETS?: { fetch(req: Request): Promise<Response> } }} env
 */
export async function handleSiteRequest(request, next, env = {}) {
  const url = new URL(request.url);
  const host = url.hostname.toLowerCase();
  const production = isProductionHost(host);

  if (SITE.redirectHosts.includes(host)) {
    return Response.redirect(`${SITE.origin}${url.pathname}${url.search}`, 301);
  }
  if (production && url.protocol === 'http:') {
    return Response.redirect(`${SITE.origin}${url.pathname}${url.search}`, 301);
  }

  if (!production && url.pathname === '/robots.txt') {
    return new Response('# Non-production host: nothing here should be indexed.\nUser-agent: *\nDisallow: /\n', {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': NOINDEX, 'Cache-Control': 'no-store' }
    });
  }

  const { route, redirect } = routeFor(url.pathname);
  if (route && redirect) {
    const base = production ? SITE.origin : `${url.protocol}//${url.host}`;
    return Response.redirect(`${base}${route.path}${url.search}`, 301);
  }

  if (route && prefersMarkdown(request.headers.get('Accept')) && env.ASSETS) {
    const twin = await env.ASSETS.fetch(new Request(new URL(`/${route.md}`, url), { method: 'GET' }));
    if (twin.ok) {
      return withHeaders(twin, (h) => {
        h.set('Content-Type', 'text/markdown; charset=utf-8');
        setPageLinks(h, route);
        appendVary(h, 'Accept');
        if (!production) h.set('X-Robots-Tag', NOINDEX);
      });
    }
  }

  const res = await next();
  const twinOf = twinRoute(url.pathname);
  const isHtml = (res.headers.get('Content-Type') || '').includes('text/html');

  return withHeaders(res, (h) => {
    if (!production || isPrivatePath(url.pathname)) h.set('X-Robots-Tag', NOINDEX);
    if (isPrivatePath(url.pathname) && isHtml) h.set('Cache-Control', 'private, no-store');
    if (route && res.ok) {
      setPageLinks(h, route);
      appendVary(h, 'Accept');
    }
    if (twinOf) {
      h.set('Content-Type', 'text/markdown; charset=utf-8');
      setPageLinks(h, twinOf);
    }
  });
}
