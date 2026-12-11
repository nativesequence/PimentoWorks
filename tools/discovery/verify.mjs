// Discovery and house-rule verification gate. Exits non-zero on any failure.
//   npm run verify:discovery
//
// Checks: generated files are up to date; per-route titles, descriptions,
// headings, canonicals and social images; JSON-LD validity and @id integrity;
// FAQ and offer parity; catalog parity between app.js and packages/domain;
// sitemap/robots/private-route rules; internal links; feeds and manifests;
// zero em dashes, zero legacy pricing, no Layer C claims, Demo Data honesty.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { buildAll, loadSiteCatalog, MARKERS, ROOT } from './build.mjs';
import { SITE, OFFERS, PUBLIC_ROUTES, PRIVATE_PATHS, ROBOTS_DISALLOW } from './site.config.mjs';
import { extractFaqs, extractBetween, stripTags } from './html.mjs';

const failures = [];
const passes = [];
const check = (ok, label, detail = '') => (ok ? passes.push(label) : failures.push(detail ? `${label}: ${detail}` : label));
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));

/* 1. Generated artifacts are current (build is deterministic for unchanged content). */
const ledger = JSON.parse(read('tools/discovery/lastmod.json'));
const sameDay = Object.values(ledger).map((v) => v.modified).sort().pop();
const expected = buildAll({ today: sameDay });
const stale = Object.entries(expected).filter(([rel, content]) => !exists(rel) || read(rel) !== content).map(([rel]) => rel);
check(!stale.length, 'Generated discovery files are up to date', `stale: ${stale.join(', ')} (run npm run build:discovery)`);

/* 2. Per-route head, headings and social images. */
const titles = new Set();
const descriptions = new Set();
for (const route of PUBLIC_ROUTES) {
  const html = read(route.file);
  const title = stripTags((html.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '');
  const desc = ((html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '').replace(/&amp;/g, '&');
  check(title.length >= 50 && title.length <= 60, `${route.path} title is 50-60 chars`, `${title.length}: ${title}`);
  check(desc.length >= 140 && desc.length <= 160, `${route.path} description is 140-160 chars`, `${desc.length}`);
  check(!titles.has(title), `${route.path} title is unique`);
  check(!descriptions.has(desc), `${route.path} description is unique`);
  titles.add(title);
  descriptions.add(desc);
  check((html.match(/<h1\b/g) || []).length === 1, `${route.path} has exactly one <h1>`);
  check(html.includes(MARKERS.headStart) && html.includes(MARKERS.headEnd), `${route.path} has discovery head markers`);
  const canonical = (html.match(/<link rel="canonical" href="([^"]+)"/) || [])[1];
  check(canonical === `${SITE.origin}${route.path}`, `${route.path} canonical`, canonical);
  check(/<meta name="robots" content="index, follow/.test(html), `${route.path} is indexable`);
  for (const prop of ['og:url', 'og:title', 'og:description', 'og:image', 'og:image:alt', 'og:site_name', 'og:locale', 'og:type']) {
    check(new RegExp(`<meta property="${prop}" content="[^"]+"`).test(html), `${route.path} has ${prop}`);
  }
  for (const name of ['twitter:card', 'twitter:title', 'twitter:description', 'twitter:image', 'twitter:image:alt']) {
    check(new RegExp(`<meta name="${name}" content="[^"]+"`).test(html), `${route.path} has ${name}`);
  }
  const og = (html.match(/<meta property="og:image" content="([^"]+)"/) || [])[1] || '';
  check(og.startsWith(`${SITE.origin}/`), `${route.path} og:image is absolute`, og);
  const imgRel = og.replace(`${SITE.origin}/`, '');
  if (exists(imgRel)) {
    const buf = fs.readFileSync(path.join(ROOT, imgRel));
    const w = buf.readUInt32BE(16);
    const h = buf.readUInt32BE(20);
    check(w === 1200 && h === 630, `${route.path} social image is 1200x630`, `${w}x${h}`);
  } else check(false, `${route.path} social image exists`, imgRel);
  for (const rel of ['apple-touch-icon', 'alternate" type="text/markdown', 'alternate" type="application/rss+xml', 'alternate" type="application/feed+json', 'manifest']) {
    check(html.includes(`rel="${rel}`), `${route.path} links rel=${rel.split('"')[0]}`);
  }
  check(exists(route.md), `${route.path} Markdown twin exists`);
}

/* 3. JSON-LD: valid, no dangling @id, FAQ and offer parity. */
for (const route of PUBLIC_ROUTES) {
  const html = read(route.file);
  const blocks = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  check(blocks.length === 1, `${route.path} has one JSON-LD block`, String(blocks.length));
  let data;
  try {
    data = JSON.parse(blocks[0]);
  } catch (e) {
    check(false, `${route.path} JSON-LD parses`, e.message);
    continue;
  }
  const defined = new Set();
  const refs = [];
  const walk = (node) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== 'object') return;
    const keys = Object.keys(node);
    if (keys.length === 1 && keys[0] === '@id') refs.push(node['@id']);
    else if (node['@id']) defined.add(node['@id']);
    keys.forEach((k) => walk(node[k]));
  };
  walk(data);
  const dangling = refs.filter((r) => !defined.has(r));
  check(!dangling.length, `${route.path} JSON-LD has no dangling @id`, dangling.join(', '));
  const types = data['@graph'].map((n) => [].concat(n['@type']).join('+'));
  for (const t of ['WebSite', 'ProfessionalService+LocalBusiness+Organization', 'Person', 'BreadcrumbList']) {
    check(types.includes(t), `${route.path} JSON-LD includes ${t}`);
  }
  const org = data['@graph'].find((n) => n['@id'] === `${SITE.origin}/#org`);
  const offerNames = org.hasOfferCatalog.itemListElement.map((o) => o.name);
  check(
    JSON.stringify(offerNames) ===
      JSON.stringify(OFFERS.map(o => o.name)),
    `${route.path} OfferCatalog matches all approved offers`,
    offerNames.join(', ')
  );
  for (const offer of OFFERS.filter(o => o.price.unit)) {
    const node = org.hasOfferCatalog.itemListElement.find(o => o.name === offer.name);
    check(node?.priceSpecification?.unitCode === 'MON', `${route.path} ${offer.sku} states monthly billing`);
  }
  if (route.kind === 'offer') {
    for (const sku of route.offerSkus) check(OFFERS.some(o => o.sku === sku && o.path.split('#')[0] === route.path), `${route.path} service resolves to its canonical offer`);
  }
  if (route.kind === 'home') {
    const faq = data['@graph'].find((n) => n['@type'] === 'FAQPage');
    const visible = extractFaqs(html);
    check(
      faq && faq.mainEntity.length === visible.length && faq.mainEntity.every((q, i) => q.name === visible[i].q && q.acceptedAnswer.text === visible[i].a),
      '/ FAQPage matches the visible FAQs 1:1',
      `${faq?.mainEntity.length} vs ${visible.length}`
    );
  }
}

/* 4. Locked pricing (ADR-003) in config, MASTER_BRIEF and the WebMCP tool. */
const locked = {
  'free-checkup': { kind: 'fixed', amount: 0 },
  'quick-fix': { kind: 'fixed', amount: 500 },
  'owners-growth-desk': { kind: 'fixed', amount: 500, unit: 'MON' },
  'growth-desk-plus': { kind: 'fixed', amount: 1000, unit: 'MON' },
  'foundation-sprint': { kind: 'range', min: 2500, max: 4500 },
  growth: { kind: 'range', min: 2500, max: 4500, unit: 'MON' },
  'workflow-automation-sprint': { kind: 'range', min: 2500, max: 4500 },
  expansion: { kind: 'range', min: 5000, max: 8500, unit: 'MON' },
  enterprise: { kind: 'custom' }
};
for (const o of OFFERS) check(JSON.stringify(o.price) === JSON.stringify(locked[o.sku]), `Offer ${o.sku} matches locked pricing`);
check(read('MASTER_BRIEF.md').includes('$5,000 - $8,500+/mo') && read('MASTER_BRIEF.md').includes('$2,500 - $4,500'), 'MASTER_BRIEF.md still carries the locked ranges');
const appJs = read('app.js');
for (const tier of ['Free Checkup Studio', 'Foundation Sprint', 'Workflow Automation Sprint', 'Enterprise']) {
  check(appJs.includes(`name: '${tier}'`), `WebMCP pimento_get_offer_pricing lists ${tier}`);
}

/* 5. Automation catalog parity: site (app.js) vs packages/domain. */
const siteIds = loadSiteCatalog().map((w) => w.id).sort();
const domainIds = [...read('packages/domain/src/automations.ts').matchAll(/id: '(auto-\d+)'/g)].map((m) => m[1]).sort();
check(JSON.stringify(siteIds) === JSON.stringify(domainIds), 'Automation catalog ids match between app.js and packages/domain', `${siteIds.length} vs ${domainIds.length}`);

/* 6. Sitemap, robots, private routes, headers. */
const sitemap = read('sitemap.xml');
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
check(JSON.stringify(locs.sort()) === JSON.stringify(PUBLIC_ROUTES.map((r) => `${SITE.origin}${r.path}`).sort()), 'Sitemap lists exactly the public routes');
for (const p of PRIVATE_PATHS) check(!sitemap.includes(`${SITE.origin}${p}`), `Sitemap excludes ${p}`);
const robots = read('robots.txt');
check(robots.includes(`Sitemap: ${SITE.origin}/sitemap.xml`), 'robots.txt references the sitemap');
for (const d of ROBOTS_DISALLOW) check(robots.includes(`Disallow: ${d}`), `robots.txt disallows ${d}`);
check(!/Disallow: \/studio\/\n/.test(robots), 'robots.txt leaves /studio/ crawlable so its noindex is seen');
const headers = read('_headers');
for (const p of PRIVATE_PATHS) {
  const dir = p.replace(/\/$/, '');
  const pageFile = `${dir.slice(1)}/index.html`;
  if (exists(pageFile)) {
    check(/<meta name="robots" content="noindex, nofollow"/.test(read(pageFile)), `${pageFile} is noindex, nofollow`);
  }
  check(new RegExp(`^${dir}/\\*\\n  X-Robots-Tag: noindex, nofollow`, 'm').test(headers), `_headers marks ${p} noindex`);
}
for (const pageFile of ['outreach-studio/public/index.html', 'apps/web/index.html', 'apps/ops/index.html', 'growth-room-preview/index.html', 'studio-preview/index.html']) {
  if (exists(pageFile)) check(/noindex, nofollow/.test(read(pageFile)), `${pageFile} is noindex, nofollow`);
}
const csp = (headers.match(/Content-Security-Policy(?:-Report-Only)?: (.+)/) || [])[1] || '';
for (const origin of ['https://pimento-studio-edge.christiangregory.workers.dev', 'https://challenges.cloudflare.com', 'https://calendar.google.com', 'https://get.geojs.io']) {
  check(csp.includes(origin), `CSP allows ${origin}`);
}
check(/object-src 'none'/.test(csp) && /frame-ancestors 'self'/.test(csp), 'CSP blocks plugins and foreign framing');
const notFound = exists('404.html') ? read('404.html') : '';
check(/noindex/.test(notFound) && ['href="/"', 'href="/automations/"', 'href="/about/"', 'href="/fieldnotes/"'].every((h) => notFound.includes(h)), '404.html is noindex and links to every hub');
check(!/<script\b/.test(notFound), '404.html needs no JavaScript');
check(exists('functions/_middleware.js'), 'Edge middleware exists');
check(exists(`${SITE.indexNowKey}.txt`) && read(`${SITE.indexNowKey}.txt`).trim() === SITE.indexNowKey, 'IndexNow key file is served');

/* 7. Feeds, llms files and discovery manifest. */
const feed = JSON.parse(read('fieldnotes/feed.json'));
check(feed.version === 'https://jsonfeed.org/version/1.1' && feed.items.length >= 1, 'JSON Feed 1.1 has items');
check(/<rss version="2.0"/.test(read('fieldnotes/rss.xml')) && /<item>/.test(read('fieldnotes/rss.xml')), 'RSS 2.0 feed has items');
for (const it of feed.items) {
  const id = it.url.split('#')[1];
  if (id) check(read('fieldnotes/index.html').includes(`id="${id}"`), `Feed item anchor #${id} exists`);
  else check(PUBLIC_ROUTES.some(r => it.url === SITE.origin + r.path), `Feed item ${it.url} has a public page`);
}
const llms = read('llms.txt');
check(!llms.includes('github.io'), 'llms.txt uses canonical pimentoworks.com URLs');
for (const r of PUBLIC_ROUTES) check(llms.includes(`${SITE.origin}${r.path}`), `llms.txt links ${r.path}`);
const manifest = JSON.parse(read('manifest.discovery.json'));
check(!JSON.stringify(manifest).match(/\/api\/(lead|claim|track|push|ops|ask)/), 'Discovery manifest lists no private or mutating endpoints');
check(manifest.offers.length === 9, 'Discovery manifest lists 9 offers');

/* 8. Internal links on public pages resolve. */
for (const route of PUBLIC_ROUTES.concat([{ file: '404.html', path: '/' }])) {
  const html = read(route.file).replace(/<script[\s\S]*?<\/script>/g, '');
  const ids = new Set([...read('index.html').matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  for (const [, href] of html.matchAll(/<a\b[^>]*href="([^"]+)"/g)) {
    if (/^(https?:|mailto:|tel:|javascript:|#)/.test(href)) continue;
    const base = route.file === '404.html' ? 'http://x/' : `http://x${route.path}`;
    const u = new URL(href, base);
    let rel = decodeURIComponent(u.pathname).replace(/^\//, '');
    if (!rel || rel.endsWith('/')) rel += 'index.html';
    check(exists(rel), `${route.file} link ${href} resolves`);
    if (u.hash && (u.pathname === '/' || u.pathname === '/index.html') && route.file !== 'index.html') {
      check(ids.has(u.hash.slice(1)), `${route.file} anchor ${href} exists on the home page`);
    }
  }
}

/* 9. House rules across tracked text files. */
const tracked = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' })
  .split('\n')
  .filter((f) => f && /\.(html|js|mjs|ts|tsx|css|json|md|txt|xml|toml|example)$/.test(f) && !f.startsWith('node_modules/') && exists(f));
const emDash = new RegExp(['\\u2014', '&' + 'mdash;'].join('|'));
const emHits = tracked.filter((f) => f !== 'AGENTS.md' && emDash.test(read(f)));
check(!emHits.length, 'Zero em dashes in tracked text files', emHits.join(', '));
check(!new RegExp('&' + 'mdash;').test(read('AGENTS.md')), 'AGENTS.md mentions the entity only as a rule');
const legacy = tracked.filter((f) => /\$1,850/.test(read(f)) && !/^(AGENTS|DECISIONS|MASTER_BRIEF|STATE)\.md$|tools\/discovery\/verify\.mjs$/.test(f));
check(!legacy.length, 'No legacy $1,850/mo pricing', legacy.join(', '));

const publicCopy = PUBLIC_ROUTES.flatMap((r) => [r.file, r.md]).concat(['llms.txt', 'llms-full.txt', 'manifest.discovery.json']);
const layerC = /(ai voice receptionist|voice receptionist|missed-call (sms )?text-back|text-back bot|sms promo blast|outbound (quote|estimate) follow-up (sms )?bot|reactivation (bot|blast)|two-way crm dispatch write-back)/i;
const exclusionWords = /\b(no|not|never|zero|without|exclud\w*|out of|keep|blocked|don'?t|instead|risk|layer c|v1)\b/i;
for (const f of publicCopy) {
  const text = f.endsWith('.html') ? stripTags(read(f).replace(/<script[\s\S]*?<\/script>/g, '')) : read(f);
  // A mention is fine when the sentence, or the list it sits in (previous lines), says it is excluded.
  const lines = text.split('\n');
  const leaks = [];
  lines.forEach((line, i) => {
    const context = lines.slice(Math.max(0, i - 8), i).join(' ');
    for (const s of line.split(/(?<=[.!?:])\s+/)) {
      if (layerC.test(s) && !exclusionWords.test(s) && !(/^\s*(-|"|\d+\.)/.test(line) && exclusionWords.test(context))) leaks.push(s.trim());
    }
  });
  check(!leaks.length, `${f} makes no Layer C claims`, leaks.slice(0, 2).join(' | '));
}
const siteFiles = tracked.filter((f) => /\.(html|js|json)$/.test(f) && !f.startsWith('tools/') && !f.startsWith('packages/') && !f.startsWith('services/'));
const demoHits = siteFiles.filter((f) => /(Demo Data[^\n<]{0,30}\bMeasured\b|>\s*Measured\s*<)/.test(read(f)));
check(!demoHits.length, 'No Demo Data labeled Measured', demoHits.join(', '));
const pii = tracked.filter((f) => /(^|\/)(report\.json|\.env)$/.test(f) || f.startsWith('.local-runs/'));
check(!pii.length, 'No prospect reports or .env files tracked', pii.join(', '));

/* Report. */
console.log(`verify:discovery ${failures.length ? 'FAILED' : 'passed'}: ${passes.length} checks passed, ${failures.length} failed.`);
if (failures.length) {
  console.log(failures.map((f) => `  x ${f}`).join('\n'));
  process.exit(1);
}
