// Passive, read-only website inspection. GET requests only, no forms, no logins, strict SSRF guard.
import type { SiteScan } from './types.ts';

export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

const PRIVATE_V4: Array<[number, number]> = [
  [ip4('0.0.0.0'), 8],
  [ip4('10.0.0.0'), 8],
  [ip4('100.64.0.0'), 10],
  [ip4('127.0.0.0'), 8],
  [ip4('169.254.0.0'), 16],
  [ip4('172.16.0.0'), 12],
  [ip4('192.0.0.0'), 24],
  [ip4('192.168.0.0'), 16],
  [ip4('198.18.0.0'), 15],
  [ip4('224.0.0.0'), 4],
  [ip4('240.0.0.0'), 4],
];

function ip4(s: string): number {
  const p = s.split('.').map(Number);
  return ((p[0] << 24) >>> 0) + (p[1] << 16) + (p[2] << 8) + p[3];
}

export function isPrivateIp(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) {
    const n = ip4(h);
    return PRIVATE_V4.some(([base, bits]) => (n >>> (32 - bits)) === (base >>> (32 - bits)));
  }
  if (h.includes(':')) {
    if (h === '::' || h === '::1') return true;
    if (/^f[cd][0-9a-f]{2}:/.test(h)) return true; // ULA fc00::/7
    if (/^fe[89ab][0-9a-f]:/.test(h)) return true; // link-local
    if (h.startsWith('::ffff:')) return isPrivateIp(h.slice(7));
    if (h.startsWith('64:ff9b:')) return true;
    return false;
  }
  return false;
}

export function ssrfCheck(raw: string): { ok: true; url: URL } | { ok: false; reason: string } {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, reason: 'invalid URL' };
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return { ok: false, reason: 'only http and https are allowed' };
  if (url.username || url.password) return { ok: false, reason: 'credentials in URL are not allowed' };
  if (url.port && !['80', '443', '8080', '8443'].includes(url.port)) return { ok: false, reason: 'non-standard port' };
  const host = url.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.home.arpa'))
    return { ok: false, reason: 'local hostnames are not allowed' };
  if (isPrivateIp(host)) return { ok: false, reason: 'private, loopback or link-local address' };
  if (/^\d+$/.test(host) || /^0x/i.test(host)) return { ok: false, reason: 'numeric host encoding is not allowed' };
  if (!host.includes('.') && !host.includes(':')) return { ok: false, reason: 'single-label hostnames are not allowed' };
  return { ok: true, url };
}

/** Resolve via DNS-over-HTTPS and refuse hostnames that point at private space (rebinding guard). */
export async function dnsGuard(host: string, f: FetchLike): Promise<string | null> {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':')) return null;
  for (const type of ['A', 'AAAA']) {
    try {
      const res = await f(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${type}`, {
        headers: { accept: 'application/dns-json' },
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as { Answer?: Array<{ type: number; data: string }> };
      for (const a of data.Answer ?? []) {
        if ((a.type === 1 || a.type === 28) && isPrivateIp(a.data)) return `resolves to a private address (${a.data})`;
      }
    } catch {
      // DNS lookups are best effort; the platform also blocks private egress.
    }
  }
  return null;
}

export async function safeGet(
  raw: string,
  f: FetchLike,
  opts: { userAgent: string; maxBytes?: number; timeoutMs?: number; accept?: string },
): Promise<{ res: Response; body: string; finalUrl: string; ms: number } | { error: string }> {
  let current = raw;
  const started = Date.now();
  for (let hop = 0; hop < 5; hop++) {
    const check = ssrfCheck(current);
    if (!check.ok) return { error: check.reason };
    const dns = await dnsGuard(check.url.hostname, f);
    if (dns) return { error: dns };
    let res: Response;
    try {
      res = await f(check.url.toString(), {
        method: 'GET',
        redirect: 'manual',
        headers: { 'user-agent': opts.userAgent, accept: opts.accept ?? 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5' },
        signal: AbortSignal.timeout(opts.timeoutMs ?? 9000),
      });
    } catch (err) {
      return { error: `fetch failed: ${(err as Error).message}` };
    }
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      current = new URL(res.headers.get('location')!, check.url).toString();
      continue;
    }
    const body = await readCapped(res, opts.maxBytes ?? 1_500_000);
    return { res, body, finalUrl: check.url.toString(), ms: Date.now() - started };
  }
  return { error: 'too many redirects' };
}

async function readCapped(res: Response, max: number): Promise<string> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < max) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
  }
  try {
    await reader.cancel();
  } catch {
    /* ignore */
  }
  const all = new Uint8Array(Math.min(total, max));
  let off = 0;
  for (const c of chunks) {
    const take = Math.min(c.byteLength, all.length - off);
    all.set(c.subarray(0, take), off);
    off += take;
    if (off >= all.length) break;
  }
  return new TextDecoder().decode(all);
}

export const AI_BOTS: Array<{ bot: string; owner: string; purpose: string }> = [
  { bot: 'OAI-SearchBot', owner: 'OpenAI', purpose: 'ChatGPT search results' },
  { bot: 'ChatGPT-User', owner: 'OpenAI', purpose: 'Live fetches when a user asks' },
  { bot: 'GPTBot', owner: 'OpenAI', purpose: 'Model training' },
  { bot: 'Claude-SearchBot', owner: 'Anthropic', purpose: 'Claude search results' },
  { bot: 'Claude-User', owner: 'Anthropic', purpose: 'Live fetches when a user asks' },
  { bot: 'ClaudeBot', owner: 'Anthropic', purpose: 'Model training' },
  { bot: 'PerplexityBot', owner: 'Perplexity', purpose: 'Perplexity search index' },
  { bot: 'Perplexity-User', owner: 'Perplexity', purpose: 'Live fetches when a user asks' },
  { bot: 'Google-Extended', owner: 'Google', purpose: 'Gemini grounding and training' },
  { bot: 'Googlebot', owner: 'Google', purpose: 'Google Search and AI Overviews' },
  { bot: 'Bingbot', owner: 'Microsoft', purpose: 'Bing and Copilot answers' },
  { bot: 'Applebot-Extended', owner: 'Apple', purpose: 'Apple Intelligence training' },
  { bot: 'CCBot', owner: 'Common Crawl', purpose: 'Open web corpus used by many models' },
];

interface RobotsGroup {
  agents: string[];
  rules: Array<{ allow: boolean; path: string }>;
}

export function parseRobots(text: string): RobotsGroup[] {
  const groups: RobotsGroup[] = [];
  let current: RobotsGroup | null = null;
  let lastWasAgent = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;
    const idx = line.indexOf(':');
    if (idx < 0) continue;
    const field = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();
    if (field === 'user-agent') {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if ((field === 'allow' || field === 'disallow') && current) {
      current.rules.push({ allow: field === 'allow', path: value });
      lastWasAgent = false;
    } else {
      lastWasAgent = false;
    }
  }
  return groups;
}

export function botAccess(groups: RobotsGroup[], bot: string): 'allowed' | 'blocked' | 'partial' | 'unspecified' {
  const name = bot.toLowerCase();
  const specific = groups.filter((g) => g.agents.includes(name));
  const chosen = specific.length ? specific : groups.filter((g) => g.agents.includes('*'));
  if (!chosen.length) return 'unspecified';
  const rules = chosen.flatMap((g) => g.rules).filter((r) => r.path !== '' || !r.allow);
  const disallowRoot = rules.some((r) => !r.allow && r.path === '/');
  const allowRoot = rules.some((r) => r.allow && (r.path === '/' || r.path === '/*'));
  if (disallowRoot && !allowRoot) return 'blocked';
  const anyDisallow = rules.some((r) => !r.allow && r.path && r.path !== '/');
  if (!specific.length && !rules.length) return 'unspecified';
  return anyDisallow ? 'partial' : 'allowed';
}

function attr(tag: string, name: string): string | undefined {
  const m = tag.match(new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  return m ? decodeEntities(m[2] ?? m[3] ?? m[4] ?? '') : undefined;
}

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&nbsp;/g, ' ');
}

function metaContent(html: string, key: string): string | undefined {
  const re = /<meta\b[^>]*>/gi;
  for (const tag of html.match(re) ?? []) {
    const n = (attr(tag, 'name') ?? attr(tag, 'property') ?? '').toLowerCase();
    if (n === key) return attr(tag, 'content');
  }
  return undefined;
}

function collectTypes(node: unknown, out: Set<string>, sameAs: Set<string>, names: string[]): void {
  if (Array.isArray(node)) {
    for (const n of node) collectTypes(n, out, sameAs, names);
    return;
  }
  if (!node || typeof node !== 'object') return;
  const obj = node as Record<string, unknown>;
  const t = obj['@type'];
  const types = Array.isArray(t) ? t.map(String) : t ? [String(t)] : [];
  for (const ty of types) out.add(ty);
  if (types.some((x) => /Organization|LocalBusiness|Corporation|Store|Service|Contractor|Business/i.test(x)) && typeof obj.name === 'string') names.push(obj.name);
  const sa = obj.sameAs;
  if (typeof sa === 'string') sameAs.add(sa);
  if (Array.isArray(sa)) for (const s of sa) if (typeof s === 'string') sameAs.add(s);
  for (const [k, v] of Object.entries(obj)) if (k !== 'sameAs' && typeof v === 'object') collectTypes(v, out, sameAs, names);
}

const SOCIAL = /(linkedin\.com|x\.com|twitter\.com|facebook\.com|instagram\.com|youtube\.com|github\.com|crunchbase\.com|yelp\.com|tiktok\.com|threads\.net|bsky\.app|nextdoor\.com|pinterest\.com)/i;

/** Last 10 digits of a phone number, so +1 (404) 555-0142 and 404.555.0142 compare equal. */
export function phoneKey(raw: string): string | null {
  const d = raw.replace(/\D/g, '');
  return d.length >= 10 ? d.slice(-10) : null;
}

export function analyzeHtml(html: string, baseUrl: string): Partial<SiteScan> {
  const title = decodeEntities((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').replace(/\s+/g, ' ').trim()) || undefined;
  const h1 = decodeEntities((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()) || undefined;
  const lang = html.match(/<html[^>]*\blang\s*=\s*["']?([a-zA-Z-]+)/i)?.[1];
  let canonical: string | undefined;
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) if ((attr(tag, 'rel') ?? '').toLowerCase() === 'canonical') canonical = attr(tag, 'href');
  const types = new Set<string>();
  const sameAs = new Set<string>();
  const names: string[] = [];
  let blocks = 0;
  let errors = 0;
  const phoneSet = new Set<string>();
  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) {
    blocks++;
    for (const t of m[1].matchAll(/"telephone"\s*:\s*"([^"]{7,40})"/g)) {
      const k = phoneKey(t[1]);
      if (k) phoneSet.add(k);
    }
    try {
      collectTypes(JSON.parse(m[1].trim()), types, sameAs, names);
    } catch {
      errors++;
    }
  }
  const social = new Set<string>();
  let phones = 0;
  let emails = 0;
  for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+)["']/gi)) {
    const href = m[1];
    if (href.startsWith('tel:')) {
      phones++;
      const k = phoneKey(href.slice(4).replace(/%20|%2B|%28|%29|%2D/gi, ' '));
      if (k) phoneSet.add(k);
    }
    else if (href.startsWith('mailto:')) emails++;
    else if (SOCIAL.test(href)) {
      try {
        const u = new URL(href, baseUrl);
        social.add(`${u.origin}${u.pathname}`.replace(/\/$/, ''));
      } catch {
        /* ignore */
      }
    }
  }
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return {
    title,
    description: metaContent(html, 'description'),
    ogTitle: metaContent(html, 'og:title'),
    ogImage: metaContent(html, 'og:image'),
    canonical,
    lang,
    h1,
    wordCount: text ? text.split(' ').length : 0,
    jsonLdTypes: [...types].sort(),
    jsonLdBlocks: blocks,
    jsonLdErrors: errors,
    organizationName: names[0],
    sameAs: [...sameAs].slice(0, 20),
    socialLinks: [...social].slice(0, 20),
    phoneLinks: phones,
    phones: [...phoneSet].slice(0, 6),
    viewport: /width\s*=\s*device-width/i.test(metaContent(html, 'viewport') ?? ''),
    emailLinks: emails,
  };
}

export async function scanSite(url: string, f: FetchLike, userAgent: string, now: number): Promise<SiteScan> {
  const empty: SiteScan = {
    status: 'error',
    scannedAt: now,
    requestedUrl: url,
    jsonLdTypes: [],
    jsonLdBlocks: 0,
    jsonLdErrors: 0,
    sameAs: [],
    socialLinks: [],
    phoneLinks: 0,
    emailLinks: 0,
    robots: { found: false, aiBots: AI_BOTS.map((b) => ({ ...b, access: 'unspecified' as const })) },
    llmsTxt: false,
    sitemap: false,
  };
  const check = ssrfCheck(url);
  if (!check.ok) return { ...empty, status: 'blocked', error: check.reason };
  const page = await safeGet(url, f, { userAgent });
  if ('error' in page) return { ...empty, error: page.error };
  const origin = new URL(page.finalUrl).origin;
  const [robots, llms, sitemap] = await Promise.all([
    safeGet(`${origin}/robots.txt`, f, { userAgent, maxBytes: 200_000, accept: 'text/plain' }),
    safeGet(`${origin}/llms.txt`, f, { userAgent, maxBytes: 50_000, accept: 'text/plain' }),
    safeGet(`${origin}/sitemap.xml`, f, { userAgent, maxBytes: 50_000, accept: 'application/xml' }),
  ]);
  const robotsText = 'error' in robots || !robots.res.ok ? '' : robots.body;
  const groups = parseRobots(robotsText);
  const looksText = (r: typeof llms) => !('error' in r) && r.res.ok && !/<html/i.test(r.body.slice(0, 500));
  return {
    ...empty,
    ...analyzeHtml(page.body, page.finalUrl),
    status: page.res.ok ? 'ok' : 'error',
    error: page.res.ok ? undefined : `HTTP ${page.res.status}`,
    finalUrl: page.finalUrl,
    httpStatus: page.res.status,
    responseMs: page.ms,
    https: page.finalUrl.startsWith('https:'),
    server: page.res.headers.get('server') ?? undefined,
    robots: {
      found: !!robotsText,
      aiBots: AI_BOTS.map((b) => ({ ...b, access: robotsText ? botAccess(groups, b.bot) : 'unspecified' })),
    },
    llmsTxt: looksText(llms),
    sitemap: !('error' in sitemap) && sitemap.res.ok && /<(urlset|sitemapindex)/i.test(sitemap.body),
  };
}
