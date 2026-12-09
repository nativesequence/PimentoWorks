import { test } from 'node:test';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import { addBusinessDays, isBusinessDay, nextSendWindow, usHolidays, zonedParts } from '../src/core/time.ts';
import { csvCell, deepCountDashes, fixDashes, seal, unseal, findDashes } from '../src/core/util.ts';
import { analyzeHtml, botAccess, parseRobots, ssrfCheck, isPrivateIp } from '../src/core/scan.ts';
import { detectCommand, isAutoReply, isBounce, looksLikeOptOut, parseReturnDate, stripQuoted, type GmailMessage } from '../src/core/gmail.ts';
import { classifyHit } from '../src/core/bots.ts';
import { buildMime, renderEmail } from '../src/core/email.ts';
import { defaultBrands } from '../src/core/config.ts';
import { defaultCopy, buildJsonLd } from '../src/core/content.ts';
import { DEFAULT_OFFERS } from '../src/core/config.ts';
import { SITE_HTML, ROBOTS } from './helpers.ts';
import { matchPlace } from '../src/core/places.ts';
import { socialPlatforms } from '../src/core/checkup.ts';
import { costOf, worstCaseUsd } from '../src/core/ledger.ts';

const TZ = 'America/New_York';

test('business days skip weekends and US holidays', () => {
  assert.ok(usHolidays(2026).has('2026-11-26'), 'Thanksgiving 2026');
  assert.ok(usHolidays(2026).has('2026-07-03'), 'July 4 2026 is a Saturday, observed Friday');
  const wed = Date.UTC(2026, 10, 25, 15); // Wed Nov 25 2026 10:00 ET
  const plus2 = addBusinessDays(wed, 2, TZ);
  const p = zonedParts(plus2, TZ);
  assert.deepEqual([p.m, p.d, p.hh], [11, 30, 10], 'Wed + 2 business days: Thanksgiving skipped, Fri 27 then Mon 30');
  assert.equal(isBusinessDay(Date.UTC(2026, 11, 12, 15), TZ), false, 'Saturday');
});

test('send window lands on the next business morning in the recipient timezone', () => {
  const fridayNight = Date.UTC(2026, 11, 12, 2); // Fri Dec 11 21:00 ET
  const at = nextSendWindow(fridayNight, TZ, '08:40', '11:15');
  const p = zonedParts(at, TZ);
  assert.deepEqual([p.weekday, p.hh, p.mm], [1, 8, 40]);
  const la = nextSendWindow(fridayNight, 'America/Los_Angeles', '08:40', '11:15');
  assert.equal(zonedParts(la, 'America/Los_Angeles').hh, 8);
});

test('typography: em and en dashes are detected and fixed everywhere', () => {
  assert.equal(findDashes(`a \u2014 b &${'m'}dash; c 1\u20132`), 3);
  assert.equal(fixDashes('Acme \u2014 carts'), 'Acme - carts');
  assert.equal(fixDashes('pages 1\u20133'), 'pages 1-3');
  assert.equal(deepCountDashes({ a: ['x\u2014y'], b: { c: 'z\u2013' } }), 2);
});

test('csv cells guard against formula injection', () => {
  assert.equal(csvCell('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
  assert.equal(csvCell('a,b'), '"a,b"');
});

test('AES-GCM sealing round trips and rejects the wrong key', async () => {
  const sealed = await seal('k1', 'refresh-token');
  assert.equal(await unseal('k1', sealed), 'refresh-token');
  assert.equal(await unseal('k2', sealed), null);
});

test('SSRF guard blocks private, local and odd targets', () => {
  for (const bad of ['http://localhost/', 'http://127.0.0.1/', 'http://169.254.169.254/latest/meta-data', 'http://10.1.2.3/', 'http://[::1]/', 'http://[fd00::1]/', 'file:///etc/passwd', 'http://2130706433/', 'http://intranet/', 'http://user:pw@acme.example/', 'http://acme.example:22/'])
    assert.equal(ssrfCheck(bad).ok, false, bad);
  assert.equal(ssrfCheck('https://acme.example/').ok, true);
  assert.equal(isPrivateIp('100.64.1.1'), true);
  assert.equal(isPrivateIp('8.8.8.8'), false);
});

test('robots.txt AI crawler audit', () => {
  const g = parseRobots(ROBOTS);
  assert.equal(botAccess(g, 'OAI-SearchBot'), 'blocked');
  assert.equal(botAccess(g, 'PerplexityBot'), 'blocked');
  assert.equal(botAccess(g, 'ClaudeBot'), 'allowed');
  assert.equal(botAccess(parseRobots(''), 'GPTBot'), 'unspecified');
  assert.equal(botAccess(parseRobots('User-agent: GPTBot\nDisallow: /private\n'), 'GPTBot'), 'partial');
});

test('HTML analysis extracts entity signals', () => {
  const a = analyzeHtml(SITE_HTML, 'https://acme.example/');
  assert.equal(a.title, 'Acme Robotics | Warehouse automation');
  assert.deepEqual(a.jsonLdTypes, ['WebPage']);
  assert.equal(a.phoneLinks, 1);
  assert.ok(a.socialLinks?.[0].includes('linkedin.com/company/acme'));
});

test('reply parsing ignores the quoted 01/02/03 menu and reads the real command', () => {
  const quotedOnly = 'Thanks, interesting.\n\nOn Tue, Dec 8, 2026 at 10:00 AM Chris <me@studio.test> wrote:\n> If useful, reply with a number:\n> 01  Send the raw brief\n> 02  15-minute review';
  assert.equal(detectCommand(quotedOnly), null);
  assert.equal(stripQuoted(quotedOnly), 'Thanks, interesting.');
  assert.equal(detectCommand('02\n\nOn Tue wrote:\n> 01'), '02');
  assert.equal(detectCommand('Option 1 please'), '01');
  assert.equal(detectCommand('2 weeks from now works better for our whole team, can we talk then about everything?'), null);
  assert.equal(detectCommand('03'), '03');
  assert.equal(looksLikeOptOut('Please remove me from your list'), true);
  assert.equal(looksLikeOptOut('Thanks!\n\nOn Mon wrote:\n> unsubscribe link'), false);
});

const msg = (headers: Record<string, string>, text = ''): GmailMessage => ({
  id: 'x',
  threadId: 't',
  payload: { mimeType: 'text/plain', headers: Object.entries(headers).map(([name, value]) => ({ name, value })), body: { data: Buffer.from(text).toString('base64url') } },
});

test('auto-replies and bounces are recognized', () => {
  assert.equal(isAutoReply(msg({ Subject: 'Automatic reply: Hello', From: 'a@b.com' })), true);
  assert.equal(isAutoReply(msg({ 'Auto-Submitted': 'auto-replied', From: 'a@b.com', Subject: 'Re: hi' })), true);
  assert.equal(isAutoReply(msg({ Subject: 'Re: hi', From: 'a@b.com' })), false);
  assert.equal(isBounce(msg({ From: 'Mail Delivery Subsystem <mailer-daemon@googlemail.com>' })), true);
  const now = Date.UTC(2026, 11, 8);
  const back = parseReturnDate("I'm out of the office and back on Monday, December 14.", now)!;
  assert.equal(new Date(back).getUTCDate(), 14);
  assert.equal(parseReturnDate('No date here', now), null);
});

test('hit classification: scanners and expanders are not people', () => {
  const h = (o: Record<string, string>) => new Headers(o);
  const human = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148';
  assert.equal(classifyHit(human, h({ 'accept-language': 'en' }), {}), 'person');
  assert.equal(classifyHit('Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)', h({}), {}), 'bot');
  assert.equal(classifyHit(human, h({ 'accept-language': 'en' }), { asOrg: 'Amazon.com, Inc.' }), 'suspect');
  assert.equal(classifyHit(human, h({}), {}), 'suspect');
  assert.equal(classifyHit(human, h({ 'accept-language': 'en', 'sec-purpose': 'prefetch' }), {}), 'bot');
});

test('two-reader email: no pixels, plain-text twin carries everything, MIME has one-click unsubscribe', () => {
  const brand = defaultBrands({ SENDER_NAME: 'Chris Operator' } as never)[0];
  const offer = DEFAULT_OFFERS[0];
  const copy = defaultCopy({ company: 'Acme', firstName: 'Dana' }, brand, offer, 'Acme is not cited.', 72);
  const r = renderEmail({ step: 1, copy, subject: copy.t1Subject, brand, specimenId: 'PW-001', company: 'Acme', roomUrl: 'https://for.test/acme-x', roomLive: true, expiresAt: Date.UTC(2026, 11, 11), unsubscribeUrl: 'https://for.test/u/PW-001.sig', senderEmail: 'me@studio.test', timezone: TZ });
  assert.ok(!/<img/i.test(r.html), 'no images or pixels');
  for (const needle of ['https://for.test/acme-x', '01', '02', '03', 'PW-001', 'Hi Dana,', 'https://for.test/u/PW-001.sig']) assert.ok(r.text.includes(needle), needle);
  assert.equal(findDashes(r.html + r.text), 0);
  assert.ok(!copy.t1Subject.includes('NS-'), 'subject carries no ID code');
  const mime = buildMime({ from: { name: 'Chris', email: 'me@studio.test' }, to: 'dana@acme.example', subject: 'Héllo', html: r.html, text: r.text, messageId: '<a@b>', unsubscribeUrl: 'https://for.test/u/x', specimenId: 'PW-001', date: 0 });
  assert.match(mime, /^List-Unsubscribe-Post: List-Unsubscribe=One-Click$/m);
  assert.match(mime, /^Subject: =\?UTF-8\?B\?/m);
  assert.match(mime, /multipart\/alternative/);
});

test('JSON-LD patch is a valid @graph anchored to stable ids', () => {
  const g = JSON.parse(buildJsonLd({ company: 'Acme', url: 'https://acme.example/', domain: 'acme.example', category: 'warehouse robotics', city: 'Atlanta' }, defaultBrands({} as never)[0], DEFAULT_OFFERS[0], null));
  assert.equal(g['@context'], 'https://schema.org');
  assert.equal(g['@graph'][0]['@id'], 'https://acme.example/#organization');
  assert.equal(g['@graph'][1].publisher['@id'], 'https://acme.example/#organization');
  assert.equal(g['@graph'][0]['@type'], 'LocalBusiness');
  assert.equal(g['@graph'][2]['@type'], 'Service');
});

test('defaults are Pimento Works only, and saved settings drop the retired brand', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { nodeDb, setMeta } = await import('../src/core/db.ts');
  const { loadSettings } = await import('../src/core/config.ts');
  const brands = defaultBrands({} as never);
  assert.deepEqual(brands.map((b) => b.id), ['pimento-works']);
  assert.ok(DEFAULT_OFFERS.every((o) => o.brand === 'pimento-works' && /free checkup/.test(o.boundaries)));
  assert.ok(DEFAULT_OFFERS.every((o) => !/text-back|reactivation|answering service/i.test(`${o.promise} ${o.deliverables.join(' ')}`)));
  const db = nodeDb(new DatabaseSync(':memory:'));
  db.script('CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);');
  const old = { ...brands[0], id: 'native-sequence', name: 'Old brand' };
  setMeta(db, 'settings', { brands: [old, brands[0]], offers: [{ ...DEFAULT_OFFERS[0], id: 'old', brand: 'native-sequence' }, DEFAULT_OFFERS[1]] });
  const s = loadSettings(db, {} as never);
  assert.deepEqual(s.brands.map((b) => b.id), ['pimento-works']);
  assert.deepEqual(s.offers.map((o) => o.id), [DEFAULT_OFFERS[1].id]);
});

test('rooms match the site look and only load same-origin fonts', async () => {
  const { ROOM_FONTS } = await import('../src/core/room.ts');
  assert.ok(ROOM_FONTS.has('satoshi-400.woff2') && !ROOM_FONTS.has('../secret'));
  for (const f of ROOM_FONTS) assert.ok(existsSync(new URL(`../public/fonts/${f}`, import.meta.url)), f);
});

test('site scan reads published phone numbers and the mobile viewport', () => {
  const html = `<html><head><meta name="viewport" content="width=device-width, initial-scale=1"><script type="application/ld+json">{"@type":"Plumber","name":"X","telephone":"+1 (404) 555-0142"}</script></head><body><a href="tel:404.555.0142">Call</a><a href="tel:+1-770-555-0100">Office</a><a href="https://www.facebook.com/x">FB</a><a href="https://nextdoor.com/pages/x">ND</a></body></html>`;
  const a = analyzeHtml(html, 'https://x.example/');
  assert.deepEqual(a.phones?.sort(), ['4045550142', '7705550100']);
  assert.equal(a.viewport, true);
  assert.equal(analyzeHtml('<html><head></head></html>', 'https://x.example/').viewport, false);
  assert.deepEqual(socialPlatforms({ ...a, sameAs: [] } as never), ['Facebook', 'Nextdoor']);
});

test('Places match prefers the website domain, then the same name, and never a different business', () => {
  const places = [
    { id: 'a', displayName: { text: 'Summit Ridge Roofing' }, websiteUri: 'https://summitroof.example' },
    { id: 'b', displayName: { text: 'Summit Ridge Plumbing LLC' }, websiteUri: 'https://www.summitridgeplumbing.example/' },
  ];
  assert.equal(matchPlace(places, { company: 'Summit Ridge Plumbing', domain: 'summitridgeplumbing.example' })?.id, 'b');
  assert.equal(matchPlace(places, { company: 'Summit Ridge Plumbing', domain: null })?.id, 'b');
  assert.equal(matchPlace(places, { company: 'Oak Street Plumbing', domain: 'oak.example' }), null);
});

test('first email shows the checkup snapshot in both parts, with status in words', () => {
  const brand = defaultBrands({} as never)[0];
  const offer = DEFAULT_OFFERS.find((o) => o.id === 'checkup')!;
  const copy = { ...defaultCopy({ company: 'Acme & Co', firstName: 'Dana' }, brand, offer, 'Signal.', 72), snapshot: [
    { label: 'Google Maps', status: 'mixed' as const, line: '#5 on Google Maps for "plumber in Decatur"' },
    { label: 'Listings', status: 'gap' as const, line: 'Google shows <b>another</b> number.' },
    { label: 'Social', status: 'not_checked' as const, line: 'Not checked: site unreadable.' },
  ] };
  const r = renderEmail({ step: 1, copy, subject: 'S', brand, specimenId: 'PW-001', company: 'Acme & Co', roomUrl: 'https://for.example/x', roomLive: true, expiresAt: Date.UTC(2026, 11, 11), unsubscribeUrl: 'https://for.example/u/x', senderEmail: 'me@x.example', timezone: TZ });
  assert.match(r.html, /Checkup snapshot/);
  assert.match(r.html, /Needs work/);
  assert.match(r.html, /&lt;b&gt;another&lt;\/b&gt;/, 'escaped');
  assert.match(r.html, /See the full report/);
  assert.match(r.text, /\[Broken\] Listings: Google shows <b>another<\/b> number\./);
  assert.match(r.text, /See the full report: https:\/\/for\.example\/x/);
  const plain = renderEmail({ step: 1, copy: { ...copy, snapshot: undefined }, subject: 'S', brand, specimenId: 'PW-001', company: 'Acme & Co', roomUrl: 'https://for.example/x', roomLive: true, expiresAt: Date.UTC(2026, 11, 11), unsubscribeUrl: 'https://for.example/u/x', senderEmail: 'me@x.example', timezone: TZ });
  assert.doesNotMatch(plain.html, /Checkup snapshot/);
  assert.match(plain.html, /Open the room/);
});

test('Anthropic model pricing and worst-case caps match Haiku, Sonnet, Opus and Fable tiers', () => {
  assert.ok(Math.abs(costOf('anthropic', 10_000, 2_000, 1, 'claude-haiku-5-5') - 0.012) < 1e-9);
  assert.ok(Math.abs(costOf('anthropic', 120_000, 2_000, 0, 'claude-haiku-5-5') - 0.065) < 1e-9);
  assert.equal(costOf('anthropic', 1_000_000, 1_000_000, 0, 'claude-haiku-4-5-20251001'), 6);
  assert.equal(costOf('anthropic', 1_000_000, 1_000_000, 0, 'claude-sonnet-5-5'), 12);
  assert.equal(costOf('anthropic', 1_000_000, 1_000_000, 0, 'claude-opus-5-5'), 24);
  assert.equal(costOf('anthropic', 1_000_000, 1_000_000, 0, 'claude-fable-5-2'), 48);
  assert.equal(worstCaseUsd('claude_probe', 'claude-haiku-5-5'), 0.04);
  assert.equal(worstCaseUsd('synthesis', 'claude-haiku-5-5'), 0.01);
  assert.equal(worstCaseUsd('claude_probe', 'claude-opus-5-5'), 0.19);
  assert.equal(worstCaseUsd('synthesis', 'claude-opus-5-5'), 0.26);
});
