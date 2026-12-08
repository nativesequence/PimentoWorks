/* Finding businesses worth a checkup, and a published way to reach them.
   - Google Places Text Search (New) for candidates, with per-call cost recorded against a daily cap.
     No key or cap reached means an explicit `unavailable` answer, never made-up results.
   - Contact discovery reads the business's own public homepage and contact page (GET only, SSRF
     checked on every hop, robots.txt respected). It never submits forms, never guesses addresses
     and never buys lists. An address we did not find published is entered by a human. */

import type { FetchLike } from '../../studio-edge/src/http.ts';
import { domainOf, type Finding } from './evidence.ts';

/* ---------- SSRF guard (AGENTS.md 3.2) ---------- */

function isPrivateV4(host: string): boolean {
  const p = host.split('.').map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a, b] = p;
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

export function safePublicUrl(raw: string): URL | null {
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.username || url.password) return null;
  if (url.port && !['80', '443'].includes(url.port)) return null;
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host.includes('.') || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return null;
  if (isPrivateV4(host)) return null;
  if (host.includes(':')) {
    if (host === '::1' || host === '::' || /^(fc|fd|fe8|fe9|fea|feb)/.test(host) || host.startsWith('::ffff:')) return null;
  }
  if (host === 'metadata.google.internal') return null;
  return url;
}

/* ---------- Google Places Text Search (New) ---------- */

export interface PlaceCandidate {
  placeId: string;
  business: string;
  address: string;
  website: string | null;
  phone: string | null;
  rating: number | null;
  reviewCount: number | null;
  primaryType: string | null;
  open: boolean;
}

export type PlacesResult =
  | { status: 'ok'; candidates: PlaceCandidate[]; costUsd: number }
  | { status: 'unavailable' | 'error'; reason: string; costUsd: number };

const FIELD_MASK = [
  'places.id', 'places.displayName', 'places.formattedAddress', 'places.websiteUri', 'places.nationalPhoneNumber',
  'places.rating', 'places.userRatingCount', 'places.primaryType', 'places.businessStatus'
].join(',');

export async function searchPlaces(
  query: string,
  opts: { apiKey?: string; costPerCallUsd: number; budgetLeftUsd: number; fetcher: FetchLike; pageSize?: number }
): Promise<PlacesResult> {
  if (!opts.apiKey) return { status: 'unavailable', reason: 'GOOGLE_PLACES_API_KEY is not set. Add prospects by hand or by CSV.', costUsd: 0 };
  if (opts.budgetLeftUsd < opts.costPerCallUsd) return { status: 'unavailable', reason: `Daily Places budget reached ($${opts.budgetLeftUsd.toFixed(2)} left).`, costUsd: 0 };
  let res: Response;
  try {
    res = await opts.fetcher('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': opts.apiKey, 'X-Goog-FieldMask': FIELD_MASK },
      body: JSON.stringify({ textQuery: query.slice(0, 200), pageSize: Math.min(20, opts.pageSize || 20), languageCode: 'en', regionCode: 'US' })
    });
  } catch {
    return { status: 'error', reason: 'Places API unreachable.', costUsd: 0 };
  }
  if (!res.ok) return { status: 'error', reason: `Places API answered ${res.status}.`, costUsd: opts.costPerCallUsd };
  const data = (await res.json()) as { places?: Array<Record<string, unknown>> };
  const candidates = (data.places || []).map((p) => ({
    placeId: String(p.id || ''),
    business: String((p.displayName as { text?: string } | undefined)?.text || ''),
    address: String(p.formattedAddress || ''),
    website: typeof p.websiteUri === 'string' ? p.websiteUri : null,
    phone: typeof p.nationalPhoneNumber === 'string' ? p.nationalPhoneNumber : null,
    rating: typeof p.rating === 'number' ? p.rating : null,
    reviewCount: typeof p.userRatingCount === 'number' ? p.userRatingCount : null,
    primaryType: typeof p.primaryType === 'string' ? p.primaryType : null,
    open: p.businessStatus === undefined || p.businessStatus === 'OPERATIONAL'
  })).filter((c) => c.placeId && c.business);
  return { status: 'ok', candidates, costUsd: opts.costPerCallUsd };
}

/* ---------- Published contact discovery ---------- */

export interface FoundEmail {
  email: string;
  foundOn: string;
  sameDomain: boolean;
}

const BAD_LOCAL = /^(no-?reply|donotreply|postmaster|mailer-daemon|abuse|privacy|webmaster|example|test|user|name|email|your(name|email)?)$/i;
const BAD_DOMAIN = /(example\.(com|org)|sentry\.io|wixpress\.com|godaddy\.com|domain\.com|email\.com|yourdomain|sentry-next)/i;
const PREFERRED = ['owner', 'office', 'info', 'contact', 'hello', 'service', 'sales', 'admin'];

async function boundedGet(url: URL, fetcher: FetchLike, maxBytes = 600_000): Promise<{ url: URL; html: string } | null> {
  let current = url;
  for (let hop = 0; hop < 4; hop++) {
    let res: Response;
    try {
      res = await fetcher(current.toString(), { method: 'GET', redirect: 'manual', headers: { 'User-Agent': 'PimentoWorksCheckup/1.0 (+passive read-only)', Accept: 'text/html' }, signal: AbortSignal.timeout(6000) });
    } catch {
      return null;
    }
    if (res.status >= 300 && res.status < 400) {
      const next = res.headers.get('Location');
      const safe = next ? safePublicUrl(new URL(next, current).toString()) : null;
      if (!safe) return null;
      current = safe;
      continue;
    }
    if (!res.ok || !(res.headers.get('Content-Type') || '').includes('html')) return null;
    const text = await res.text();
    return { url: current, html: text.slice(0, maxBytes) };
  }
  return null;
}

/** Disallowed path prefixes for every robot, from robots.txt. */
export function robotsDisallows(robots: string): string[] {
  const out: string[] = [];
  let applies = false;
  for (const line of robots.split(/\r?\n/)) {
    const [k, ...rest] = line.split(':');
    const key = k.trim().toLowerCase();
    const val = rest.join(':').trim();
    if (key === 'user-agent') applies = val === '*' || /pimento/i.test(val);
    else if (applies && key === 'disallow' && val) out.push(val);
  }
  return out;
}

export function extractEmails(html: string, siteDomain: string, pageUrl: string): FoundEmail[] {
  const found = new Map<string, FoundEmail>();
  const decoded = html.replace(/&#64;|&commat;|\s*\[at\]\s*|\s*\(at\)\s*/gi, '@').replace(/&#46;|\s*\[dot\]\s*/gi, '.');
  for (const m of decoded.matchAll(/(?:mailto:)?([a-z0-9._%+-]{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,24})/gi)) {
    const email = m[1].toLowerCase().replace(/^\.+|\.+$/g, '');
    const [local, domain] = email.split('@');
    if (!local || !domain || BAD_LOCAL.test(local) || BAD_DOMAIN.test(domain) || /\.(png|jpe?g|gif|webp|svg|css|js)$/i.test(domain)) continue;
    if (!found.has(email)) found.set(email, { email, foundOn: pageUrl, sameDomain: domain === siteDomain || domain.endsWith(`.${siteDomain}`) });
  }
  return [...found.values()];
}

/** Ranks published addresses: the business's own domain first, then role inboxes the owner reads. */
export function rankEmails(list: FoundEmail[]): FoundEmail[] {
  const score = (e: FoundEmail) => {
    const local = e.email.split('@')[0];
    const i = PREFERRED.findIndex((p) => local.startsWith(p));
    return (e.sameDomain ? 100 : 0) + (i >= 0 ? 50 - i : /^[a-z]+(\.[a-z]+)?$/.test(local) ? 60 : 0);
  };
  return [...list].sort((a, b) => score(b) - score(a));
}

export async function discoverPublishedEmails(website: string, fetcher: FetchLike): Promise<{ emails: FoundEmail[]; checked: string[]; note?: string }> {
  const base = safePublicUrl(website);
  if (!base) return { emails: [], checked: [], note: 'Website address is not a public http(s) URL.' };
  const siteDomain = domainOf(base.toString());
  let disallow: string[] = [];
  const robots = await (async () => {
    try {
      const r = await fetcher(new URL('/robots.txt', base).toString(), { method: 'GET', signal: AbortSignal.timeout(4000) });
      return r.ok ? await r.text() : '';
    } catch {
      return '';
    }
  })();
  disallow = robotsDisallows(robots.slice(0, 50_000));
  const allowed = (u: URL) => !disallow.some((d) => d !== '/' ? u.pathname.startsWith(d) : true);

  const checked: string[] = [];
  const emails: FoundEmail[] = [];
  const home = allowed(base) ? await boundedGet(base, fetcher) : null;
  if (!home) return { emails: [], checked, note: allowed(base) ? 'Homepage could not be read.' : 'robots.txt asks robots not to read this site.' };
  checked.push(home.url.toString());
  emails.push(...extractEmails(home.html, siteDomain, home.url.toString()));

  const contactLinks = new Set<string>();
  for (const m of home.html.matchAll(/href\s*=\s*["']([^"'#]+)["'][^>]*>([^<]{0,60})/gi)) {
    if (/contact|about|reach|get-in-touch/i.test(`${m[1]} ${m[2]}`)) {
      const u = safePublicUrl(new URL(m[1], home.url).toString());
      if (u && domainOf(u.toString()) === siteDomain && allowed(u)) contactLinks.add(u.toString());
    }
  }
  for (const link of [...contactLinks].slice(0, 2)) {
    const page = await boundedGet(new URL(link), fetcher);
    if (!page) continue;
    checked.push(page.url.toString());
    emails.push(...extractEmails(page.html, siteDomain, page.url.toString()));
  }
  const unique = new Map(emails.map((e) => [e.email, e]));
  return { emails: rankEmails([...unique.values()]), checked };
}

/* ---------- Fit score ---------- */

export interface FitInput {
  vertical: string;
  website?: string | null;
  email?: string | null;
  rating?: number | null;
  reviewCount?: number | null;
  findings: Finding[];
}

/** 0 to 100 with reasons. Favors established local operators with clear, observed leaks and a published inbox. */
export function fitScore(p: FitInput, priorityVerticals: string[]): { score: number; reasons: string[] } {
  let score = 0;
  const reasons: string[] = [];
  if (p.website) { score += 10; reasons.push('Has a website we can check'); } else reasons.push('No website found');
  if (p.email) { score += 15; reasons.push('Published business email'); } else reasons.push('No published email yet');
  if (typeof p.reviewCount === 'number') {
    if (p.reviewCount >= 15 && p.reviewCount <= 400) { score += 15; reasons.push(`${p.reviewCount} Google reviews: established, not a big chain`); } else if (p.reviewCount > 400) { score += 5; reasons.push('Large review base: may already have an agency'); } else { score += 5; reasons.push('Few reviews: may be very small'); }
  }
  if (typeof p.rating === 'number' && p.rating >= 4.2) { score += 10; reasons.push('Strong rating: good operator worth growing'); }
  const observed = p.findings.filter((f) => f.status === 'observed');
  const leak = Math.min(40, observed.reduce((t, f) => t + f.severity * 5, 0));
  if (leak) { score += leak; reasons.push(`${observed.length} observed leak${observed.length === 1 ? '' : 's'} (${observed.map((f) => f.hook).slice(0, 3).join('; ')})`); }
  if (priorityVerticals.map((v) => v.toLowerCase()).includes(p.vertical.toLowerCase())) { score += 10; reasons.push(`Priority vertical: ${p.vertical}`); }
  return { score: Math.max(0, Math.min(100, score)), reasons };
}
