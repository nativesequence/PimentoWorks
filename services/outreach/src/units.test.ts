import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { addBusinessDays, etParts, inSendWindow, nextSendSlot } from './time.ts';
import { findingsFromReport, operatorFinding, sendableFindings, type Finding } from './evidence.ts';
import { isBlocked, lintMessage } from './lint.ts';
import { buildMime, buildQuickFixesReply, buildSequence, legalFooter, toHtml } from './compose.ts';
import { signStudioToken, signUnsubscribe, studioLink, verifyUnsubscribe, seal, unseal } from './links.ts';
import { verifyStudioToken } from '../../studio-edge/src/worker.ts';
import { actionFor, classifyByRules, stripQuoted } from './replies.ts';
import { extractEmails, discoverPublishedEmails, fitScore, rankEmails, robotsDisallows, safePublicUrl, searchPlaces } from './sourcing.ts';
import { checkSendingDomain, dailyCap, healthGate } from './deliverability.ts';
import { observedReport } from './test-helpers.ts';

const SENDER = { name: 'Christian Gregory', firstName: 'Christian', company: 'Pimento Works', city: 'Atlanta' };
const URL_ = 'https://pimentoworks.com/studio/?token=abc.def&api=https%3A%2F%2Fedge.example';

describe('Eastern Time send windows', () => {
  it('skips weekends and holidays and lands inside a window', () => {
    // Saturday 2026-12-12 15:00 UTC (10:00 ET) -> Monday 2026-12-14 morning window
    const slot = nextSendSlot(Date.UTC(2026, 11, 12, 15, 0), 'pr_test');
    const p = etParts(slot);
    assert.equal(p.date, '2026-12-14');
    assert.ok(inSendWindow(slot));
    // Christmas Eve and Christmas are skipped
    const xmas = etParts(nextSendSlot(Date.UTC(2026, 11, 24, 13, 0), 'x'));
    assert.equal(xmas.date, '2026-12-28');
    // Friday afternoon is closed, Monday morning opens
    assert.equal(inSendWindow(Date.UTC(2026, 11, 11, 19, 0)), false);
  });

  it('counts business days across a weekend', () => {
    const wed = Date.UTC(2026, 11, 9, 14, 0);
    assert.equal(etParts(addBusinessDays(wed, 3)).date, '2026-12-14');
  });
});

describe('Findings from a checkup', () => {
  it('extracts observed, owner-checkable findings with provenance, strongest first', () => {
    const f = findingsFromReport(observedReport() as never);
    const kinds = f.map((x) => x.kind);
    assert.ok(kinds.includes('no_tap_to_call'));
    assert.ok(kinds.includes('slow_mobile'));
    assert.ok(kinds.includes('weak_map_pack'));
    assert.ok(kinds.includes('nap_conflict'));
    assert.equal(f[0].severity, 3);
    const slow = f.find((x) => x.kind === 'slow_mobile') as Finding;
    assert.equal(slow.facts.seconds, 6.2);
    assert.equal(slow.source, 'PageSpeed Insights + Playwright');
    const map = f.find((x) => x.kind === 'weak_map_pack') as Finding;
    assert.match(map.sentence, /in 4 of them/);
    assert.match(map.sentence, /Cool Breeze Air was in the top 3 in 25/);
    assert.ok(f.every((x) => x.status === 'observed'));
  });

  it('marks every finding from a Demo Data report as demo, and none are sendable', () => {
    const f = findingsFromReport(observedReport({ dataOrigin: 'demo' }) as never);
    assert.ok(f.length > 0);
    assert.equal(sendableFindings(f).length, 0);
  });

  it('requires operator findings to say how and when they were checked', () => {
    assert.ok('error' in operatorFinding({ sentence: 'Phones go to voicemail after 5 PM on weekdays.', checkYourself: '', fix: '', method: '', observedAt: '2026-12-07T23:00:00Z' }));
    const ok = operatorFinding({ sentence: 'The main line went to a full voicemail box at 6:40 PM.', checkYourself: 'call after 6', fix: 'Clear the box', method: 'Called the main line from a mobile', observedAt: '2026-12-07T23:40:00Z' });
    assert.ok(!('error' in ok));
  });
});

describe('Claim checker', () => {
  const findings = findingsFromReport(observedReport() as never);
  const base = { citedIds: [findings[0].id], findings, allowedLinkHosts: ['pimentoworks.com'] };

  it('passes every touch of the template sequence', () => {
    const seq = buildSequence({ id: 'pr_1', business: 'Peachtree Comfort HVAC', firstName: 'Dana' }, sendableFindings(findings), URL_, 'Wednesday, December 30', SENDER);
    assert.equal(seq.length, 3);
    for (const d of seq) {
      const issues = lintMessage({ ...base, subject: d.subject, body: d.body, citedIds: d.citedIds, extraNumbers: ['30'] });
      assert.equal(isBlocked(issues), false, `touch ${d.touch}: ${JSON.stringify(issues)}`);
    }
  });

  it('blocks invented numbers, prices, guarantees, Layer C offers, em dashes and stray links', () => {
    const check = (body: string, subject = 'A note') => lintMessage({ ...base, subject, body }).filter((i) => i.severity === 'block').map((i) => i.code);
    assert.ok(check('Owners like you lose 47 calls a month.').includes('UNCITED_NUMBER'));
    assert.ok(check('Our Growth plan is $3,000 a month.').includes('PRICE'));
    assert.ok(check('We guarantee page one in 90 days.').includes('GUARANTEE'));
    assert.ok(check('We also set up an AI receptionist and missed-call text-back.').includes('LAYER_C'));
    assert.ok(check('Fast site \u2014 slow site.').includes('EM_DASH'));
    assert.ok(check('See https://evil.example/x').includes('LINK_HOST'));
    assert.ok(check('Hi {{first_name}}').includes('UNRESOLVED'));
    assert.ok(check('ok', 'FREE AUDIT!!!').includes('SUBJECT_SHOUTY'));
    assert.ok(lintMessage({ ...base, subject: 's', body: 'b', citedIds: [] }).some((i) => i.code === 'NO_EVIDENCE'));
  });

  it('allows numbers that are in the cited evidence and refuses demo citations', () => {
    const slow = findings.find((f) => f.kind === 'slow_mobile') as Finding;
    assert.equal(isBlocked(lintMessage({ ...base, citedIds: [slow.id], subject: 'Phone speed', body: 'It took 6.2 seconds on a phone.' })), false);
    const demo = findingsFromReport(observedReport({ dataOrigin: 'demo' }) as never);
    assert.ok(lintMessage({ ...base, findings: demo, citedIds: [demo[0].id], subject: 's', body: demo[0].sentence }).some((i) => i.code === 'NOT_OBSERVED'));
  });
});

describe('Email build', () => {
  it('builds multipart MIME with plain text first and RFC 8058 one-click unsubscribe headers', () => {
    const text = `Hi Dana,\n\nShort note.\n\n${legalFooter('Pimento Works', '123 Main St, Decatur, GA 30030', 'https://o.example/u/tok')}`;
    const mime = buildMime({ fromName: 'Christian Gregory', fromEmail: 'christian@pimento-mail.com', to: 'office@peachtree.example', subject: 'Peachtree Comfort: the call button', text, html: toHtml(text), unsubscribeUrl: 'https://o.example/u/tok', unsubscribeMailto: 'christian@pimento-mail.com', prospectRef: 'pr_1/t1' }, 'seed-1234');
    assert.match(mime, /List-Unsubscribe: <https:\/\/o\.example\/u\/tok>, <mailto:christian@pimento-mail\.com\?subject=unsubscribe>/);
    assert.match(mime, /List-Unsubscribe-Post: List-Unsubscribe=One-Click/);
    assert.ok(mime.indexOf('text/plain') < mime.indexOf('text/html'));
    assert.doesNotMatch(mime, /<img/i);
    assert.throws(() => buildMime({ fromName: 'x', fromEmail: 'bad', to: 'a@b.co', subject: 's', text: 't', html: 'h', unsubscribeUrl: 'u', prospectRef: 'r' }));
    assert.doesNotMatch(toHtml(text), /<img|tracking|pixel/i);
  });

  it('turns a "1" reply into the fixes, in plain text', () => {
    const d = buildQuickFixesReply({ id: 'pr_1', business: 'Peachtree', firstName: 'Dana' }, sendableFindings(findingsFromReport(observedReport() as never)), SENDER);
    assert.match(d.body, /1\. Add a tap-to-call button/);
    assert.equal(d.citedIds.length, 3);
  });
});

describe('Signed links', () => {
  it('makes private checkup tokens the edge Worker accepts', async () => {
    const token = await signStudioToken('prospects', 'run_peachtree_01', 2_000_000_000, 'shared-secret-32-bytes-minimum-xx');
    const claims = await verifyStudioToken(token, 'shared-secret-32-bytes-minimum-xx', 1_900_000_000);
    assert.deepEqual(claims, { tenantId: 'prospects', reportId: 'run_peachtree_01', exp: 2_000_000_000 });
    assert.match(studioLink('https://pimentoworks.com/', 'https://edge.example/', token), /^https:\/\/pimentoworks\.com\/studio\/\?token=.+&api=https%3A%2F%2Fedge\.example$/);
  });

  it('round-trips unsubscribe tokens and rejects tampering', async () => {
    const t = await signUnsubscribe('pr_abc123def', 'sekret');
    assert.equal(await verifyUnsubscribe(t, 'sekret'), 'pr_abc123def');
    assert.equal(await verifyUnsubscribe(t, 'other'), null);
    assert.equal(await verifyUnsubscribe(`${t}x`, 'sekret'), null);
  });

  it('seals and unseals stored tokens', async () => {
    const s = await seal('refresh-token-value', 'k');
    assert.ok(!s.includes('refresh'));
    assert.equal(await unseal(s, 'k'), 'refresh-token-value');
    assert.equal(await unseal(s, 'wrong'), null);
  });
});

describe('Reply reading', () => {
  const msg = (body: string, extra: Partial<{ from: string; subject: string; headers: Record<string, string> }> = {}) => ({ from: 'dana@peachtree.example', subject: 'Re: hi', body, headers: {}, ...extra });

  it('reads the reply menu and ignores the menu quoted from our own email', () => {
    assert.equal(classifyByRules(msg('2\n\nSent from my iPhone')).intent, 'wants_call');
    assert.equal(classifyByRules(msg('1 please')).intent, 'wants_fixes');
    assert.equal(classifyByRules(msg('3')).intent, 'opt_out');
    const quoted = 'Thanks!\n\nOn Tue, Dec 8, 2026 at 9:10 AM Christian <c@x.com> wrote:\n> 1 - send me the fixes\n> 2 - talk\n> 3 - stop';
    assert.equal(stripQuoted(quoted), 'Thanks!');
    assert.notEqual(classifyByRules(msg(quoted)).intent, 'wants_fixes');
  });

  it('catches opt-outs, bounces and out-of-office with a return date', () => {
    assert.equal(classifyByRules(msg('Please remove me from your list.')).intent, 'opt_out');
    assert.equal(classifyByRules(msg('x', { from: 'mailer-daemon@googlemail.com', subject: 'Delivery Status Notification (Failure)' })).intent, 'bounce');
    const ooo = classifyByRules(msg('I am out of the office and will be back on January 5.', { headers: { 'Auto-Submitted': 'auto-replied' } }), new Date('2026-12-20T00:00:00Z'));
    assert.equal(ooo.intent, 'auto_reply');
    assert.equal(ooo.returnDate, '2027-01-05');
    assert.equal(actionFor('opt_out').suppress, true);
    assert.equal(actionFor('auto_reply').stopSequence, false);
  });
});

describe('Sourcing', () => {
  it('blocks private, loopback and metadata targets', () => {
    for (const bad of ['http://127.0.0.1', 'http://169.254.169.254/latest', 'http://10.0.0.5', 'file:///etc/passwd', 'http://localhost:8080', 'https://[::1]/', 'http://192.168.1.1']) assert.equal(safePublicUrl(bad), null, bad);
    assert.ok(safePublicUrl('peachtreecomfort.example'));
  });

  it('finds published addresses, ranks the business domain first, and respects robots.txt', async () => {
    const found = extractEmails('<a href="mailto:Office@PeachtreeComfort.example">Email</a> or owner [at] gmail.com, logo@2x.png noreply@peachtreecomfort.example', 'peachtreecomfort.example', 'https://peachtreecomfort.example/');
    assert.deepEqual(rankEmails(found).map((e) => e.email), ['office@peachtreecomfort.example', 'owner@gmail.com']);
    assert.deepEqual(robotsDisallows('User-agent: *\nDisallow: /private\nUser-agent: Googlebot\nDisallow: /g'), ['/private']);

    const pages: Record<string, string> = {
      'https://peachtreecomfort.example/robots.txt': 'User-agent: *\nDisallow: /admin',
      'https://peachtreecomfort.example/': '<a href="/contact-us">Contact</a>',
      'https://peachtreecomfort.example/contact-us': '<p>Write us: service@peachtreecomfort.example</p>'
    };
    const fetcher = async (input: string | URL | Request) => {
      const u = String(input);
      const body = pages[u];
      return body === undefined ? new Response('no', { status: 404 }) : new Response(body, { status: 200, headers: { 'Content-Type': u.endsWith('.txt') ? 'text/plain' : 'text/html' } });
    };
    const r = await discoverPublishedEmails('https://peachtreecomfort.example/', fetcher);
    assert.equal(r.emails[0].email, 'service@peachtreecomfort.example');
    assert.equal(r.emails[0].foundOn, 'https://peachtreecomfort.example/contact-us');
  });

  it('says unavailable instead of inventing results when Places is not set up or over budget', async () => {
    const never = async () => { throw new Error('should not be called'); };
    assert.equal((await searchPlaces('hvac atlanta', { costPerCallUsd: 0.035, budgetLeftUsd: 2, fetcher: never })).status, 'unavailable');
    assert.equal((await searchPlaces('hvac atlanta', { apiKey: 'k', costPerCallUsd: 0.035, budgetLeftUsd: 0.01, fetcher: never })).status, 'unavailable');
  });

  it('scores fit with reasons', () => {
    const f = findingsFromReport(observedReport() as never);
    const s = fitScore({ vertical: 'hvac', website: 'https://x.example', email: 'o@x.example', rating: 4.7, reviewCount: 120, findings: f }, ['hvac']);
    assert.ok(s.score >= 80, String(s.score));
    assert.ok(s.reasons.some((r) => r.includes('Priority vertical')));
  });
});

describe('Deliverability', () => {
  it('ramps the daily cap weekly and pauses on bad signals', () => {
    const start = Date.UTC(2026, 11, 1);
    assert.equal(dailyCap(new Date(start).toISOString(), start, 30), 8);
    assert.equal(dailyCap(new Date(start).toISOString(), start + 15 * 86400_000, 30), 20);
    assert.equal(dailyCap(new Date(start).toISOString(), start + 60 * 86400_000, 30), 30);
    assert.equal(healthGate({ sent: 50, bounced: 1, optOuts: 1, hostile: 0 }).ok, true);
    assert.equal(healthGate({ sent: 50, bounced: 3, optOuts: 0, hostile: 0 }).ok, false);
    assert.equal(healthGate({ sent: 10, bounced: 0, optOuts: 0, hostile: 3 }).ok, false);
  });

  it('checks SPF, DMARC, DKIM and MX over DNS-over-HTTPS', async () => {
    const answers: Record<string, string[]> = {
      'pimento-mail.com/TXT': ['"v=spf1 include:_spf.google.com ~all"'],
      '_dmarc.pimento-mail.com/TXT': ['"v=DMARC1; p=none; rua=mailto:x@y.com"'],
      'google._domainkey.pimento-mail.com/TXT': ['"v=DKIM1; k=rsa; p=MIIB"'],
      'pimento-mail.com/MX': ['1 smtp.google.com.']
    };
    const fetcher = async (input: string | URL | Request) => {
      const u = new URL(String(input));
      const data = answers[`${u.searchParams.get('name')}/${u.searchParams.get('type')}`] || [];
      return Response.json({ Answer: data.map((d) => ({ data: d })) });
    };
    const r = Object.fromEntries((await checkSendingDomain('pimento-mail.com', 'google', fetcher)).map((c) => [c.name, c.status]));
    assert.deepEqual(r, { SPF: 'pass', DMARC: 'warn', DKIM: 'pass', MX: 'pass' });
  });
});
