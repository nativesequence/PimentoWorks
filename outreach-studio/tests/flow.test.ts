import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeHarness, connectGmail, addInbound, HUMAN_UA } from './helpers.ts';
import type { Settings } from '../src/core/types.ts';
import { findDashes } from '../src/core/util.ts';
import { HOUR, DAY } from '../src/core/time.ts';

async function body<T = Record<string, unknown>>(r: Response): Promise<T> {
  return (await r.json()) as T;
}

async function researchedProspect(h: ReturnType<typeof makeHarness>, extra: Record<string, string> = {}) {
  const csv = `company,website,email,first name,category,city,offer\nAcme Robotics,acme.example,dana@acme.example,Dana,warehouse robotics,Atlanta,ai-answers\n`;
  const imp = await body<{ created: number; ids: string[]; queued: number }>(await h.req('/api/prospects', { method: 'POST', body: JSON.stringify({ csv, research: true, ...extra }) }));
  assert.equal(imp.created, 1);
  assert.equal(imp.queued, 1);
  await h.app.runDue();
  return imp.ids[0];
}

test('full loop: research, publish, room, send, threaded follow-up, reply, fulfill, opt-out', async () => {
  const h = makeHarness();
  const defaults = await body<{ settings: Settings }>(await h.req('/api/settings'));
  assert.equal(defaults.settings.models.anthropic, 'claude-haiku-5-5');
  const rejected = await h.req('/api/settings', {
    method: 'PUT',
    body: JSON.stringify({ models: { anthropic: 'claude-fable-5-2' } }),
  });
  assert.equal(rejected.status, 400);
  const selected = await h.req('/api/settings', {
    method: 'PUT',
    body: JSON.stringify({ models: { anthropic: 'claude-sonnet-5-5' } }),
  });
  assert.equal(selected.status, 200);
  const saved = await body<{ settings: Settings }>(await h.req('/api/settings'));
  assert.equal(saved.settings.models.anthropic, 'claude-sonnet-5-5');
  const pid = await researchedProspect(h);

  // Research used the passive scan, Claude probe and synthesis; other engines are explicitly unavailable.
  const draft = await body<{ content: { engines: Array<{ engine: string; status: string; reason?: string; citesDomain?: boolean }>; headline: string; jsonLd: string; generatedBy: string; scan: { robots: { aiBots: Array<{ bot: string; access: string }> } } }; copy: { t1Subject: string; t1Opening: string }; nextId: string }>(
    await h.req(`/api/prospects/${pid}/draft`),
  );
  assert.equal(draft.content.generatedBy, 'claude');
  assert.equal(draft.nextId, 'PW-001');
  const claude = draft.content.engines.find((e) => e.engine === 'claude')!;
  assert.equal(claude.status, 'ok');
  assert.equal(claude.citesDomain, false);
  const gpt = draft.content.engines.find((e) => e.engine === 'chatgpt')!;
  assert.equal(gpt.status, 'unavailable');
  assert.match(gpt.reason!, /no ChatGPT API key/);
  assert.equal(draft.content.scan.robots.aiBots.find((b) => b.bot === 'OAI-SearchBot')!.access, 'blocked');
  assert.equal(findDashes(JSON.stringify(draft)), 0, 'synthesis em dash was fixed');
  assert.ok(h.calls.every((c) => !c.startsWith('POST https://acme.example')), 'site was only read with GET');
  const ledger = await body<{ rows: Array<{ purpose: string; model: string; costUsd: number; status: string }> }>(await h.req('/api/ledger'));
  assert.ok(ledger.rows.some((r) => r.purpose === 'synthesis' && r.model === 'claude-sonnet-5-5' && r.status === 'ok' && r.costUsd > 0));

  // Publish
  const pub = await body<{ specimen: { id: string; slug: string; roomUrl: string; previewUrl: string; subject: string } }>(
    await h.req('/api/specimens', { method: 'POST', body: JSON.stringify({ prospectId: pid }) }),
  );
  const s = pub.specimen;
  assert.equal(s.id, 'PW-001');
  assert.ok(s.roomUrl.startsWith('https://for.test/acme-robotics-'));
  const dup = await h.req('/api/specimens', { method: 'POST', body: JSON.stringify({ prospectId: pid }) });
  assert.equal(dup.status, 409, 'second live room for same contact is refused');

  // Room: preview is not tracked, bots are not people, humans are counted
  const preview = await h.room(`/${s.slug}?preview=${new URL(s.previewUrl).searchParams.get('preview')}`);
  assert.equal(preview.status, 200);
  const html = await preview.text();
  assert.match(html, /Owner preview, not tracked/);
  assert.equal(preview.headers.get('x-robots-tag'), 'noindex, nofollow, noarchive');
  assert.ok(!preview.headers.get('set-cookie'));
  assert.match(preview.headers.get('content-security-policy')!, /default-src 'none'/);
  assert.match(preview.headers.get('content-security-policy')!, /font-src 'self'/);
  assert.match(html, /url\('_f\/satoshi-400\.woff2'\)/);
  assert.match(html, /Get my free checkup/);
  assert.match(html, /Book 30 minutes with the founder/);
  assert.doesNotMatch(html, /fonts\.googleapis|https:\/\/[^"']*\.woff2/);
  await h.room(`/${s.slug}`, { ua: 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)' });
  await h.room(`/${s.slug}`);
  await h.room(`/${s.slug}/event`, { method: 'POST', body: JSON.stringify({ type: 'engaged', sid: 'abc', scroll: 62 }) });
  await h.room(`/${s.slug}/event`, { method: 'POST', body: JSON.stringify({ type: 'engaged', sid: 'abc', scroll: 70 }) });
  await h.room(`/${s.slug}/event`, { method: 'POST', body: JSON.stringify({ type: 'copy_jsonld', sid: 'abc' }) });
  const dl = await h.room(`/${s.slug}/patch.jsonld`);
  assert.equal(dl.headers.get('content-type'), 'application/ld+json; charset=utf-8');
  JSON.parse(await dl.text());
  const md = await (await h.room(`/${s.slug}/brief.md`)).text();
  assert.match(md, /# Your AI search check: Acme Robotics/);
  assert.match(md, /Not probed: no ChatGPT API key configured/);
  let detail = await body<{ specimen: { views: number; humanReads: number; copies: number; downloadsJson: number; downloadsMd: number } }>(await h.req(`/api/specimens/${s.id}`));
  assert.deepEqual([detail.specimen.views, detail.specimen.humanReads, detail.specimen.copies, detail.specimen.downloadsJson, detail.specimen.downloadsMd], [1, 1, 1, 1, 1]);
  assert.ok(h.events.some((e) => e.type === 'view'), 'live feed got the view');

  // Sending needs Gmail
  const noGmail = await h.req(`/api/specimens/${s.id}/send`, { method: 'POST', body: JSON.stringify({ step: 1 }) });
  assert.equal(noGmail.status, 412);
  await connectGmail(h);

  // Touch 01
  const t1 = await h.req(`/api/specimens/${s.id}/send`, { method: 'POST', body: JSON.stringify({ step: 1, mode: 'now' }) });
  assert.equal(t1.status, 200, await t1.clone().text());
  assert.equal(h.sent.length, 1);
  const raw1 = h.sent[0].raw;
  assert.match(raw1, /^X-Outreach-Specimen: PW-001$/m);
  assert.match(raw1, /^List-Unsubscribe: <https:\/\/for\.test\/u\/PW-001\./m);
  assert.equal(h.sent[0].threadId, undefined);

  // Queue: Touch 02 due two business days later (Thu), warm signal right now
  let state = await body<{ queue: Array<{ step: string; bucket: string }> }>(await h.req('/api/state'));
  assert.ok(state.queue.some((q) => q.step === 'send_t2' && q.bucket === 'upcoming'));
  assert.ok(state.queue.some((q) => q.step === 'warm'));
  h.clock.t += 2 * DAY + HOUR;
  state = await body(await h.req('/api/state'));
  assert.ok(state.queue.some((q) => q.step === 'send_t2' && (q.bucket === 'due_now' || q.bucket === 'overdue')));

  // Touch 02 threads under Touch 01
  const t2 = await h.req(`/api/specimens/${s.id}/send`, { method: 'POST', body: JSON.stringify({ step: 2, mode: 'now' }) });
  assert.equal(t2.status, 200, await t2.clone().text());
  assert.equal(h.sent[1].threadId, 'th1');
  const mid1 = raw1.match(/^Message-ID: (.+)$/m)![1].trim();
  assert.match(h.sent[1].raw, new RegExp(`^In-Reply-To: ${mid1.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'm'));
  assert.match(h.sent[1].raw, /^Subject: Re: /m);

  // Reply 01 arrives: quoted menu is ignored, command detected, triage drafts a reply
  addInbound(h, { id: 'in1', threadId: 'th1', from: 'Dana <dana@acme.example>', subject: 'Re: x', text: '01\n\nOn Tue wrote:\n> 03  Archive now' });
  await h.req('/api/gmail/sync', { method: 'POST' });
  await h.app.runDue();
  detail = await body(await h.req(`/api/specimens/${s.id}`));
  const sp = (detail as unknown as { specimen: { replyCommand: string; replyIntent: string; replyDraft: string } }).specimen;
  assert.equal(sp.replyCommand, '01');
  assert.equal(sp.replyIntent, 'interested');
  state = await body(await h.req('/api/state'));
  assert.equal(state.queue[0].step, 'fulfill_01');

  // Fulfill 01: threaded Gmail draft with both files attached
  const f = await h.req(`/api/specimens/${s.id}/fulfill`, { method: 'POST', body: JSON.stringify({ kind: 'brief' }) });
  assert.equal(f.status, 200);
  assert.equal(h.drafts.length, 1);
  assert.equal(h.drafts[0].threadId, 'th1');
  assert.match(h.drafts[0].raw, /filename="acme-robotics-[a-z0-9]+-brief\.md"/);
  assert.match(h.drafts[0].raw, /application\/ld\+json/);

  // Unsubscribe link (RFC 8058 one-click POST) suppresses and archives
  const unsub = raw1.match(/^List-Unsubscribe: <([^>]+)>/m)![1];
  const path = new URL(unsub).pathname;
  const page = await h.room(path);
  assert.match(await page.text(), /Stop these emails\?/);
  await h.room(path, { method: 'POST', body: 'List-Unsubscribe=One-Click', headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  const sup = await body<{ items: Array<{ value: string }> }>(await h.req('/api/suppression'));
  assert.ok(sup.items.some((i) => i.value === 'dana@acme.example'));
  const after = await h.room(`/${s.slug}`);
  assert.equal(after.status, 410);
  const blocked = await h.req(`/api/specimens/${s.id}/extend`, { method: 'POST', body: '{}' });
  assert.equal(blocked.status, 409, 'opted-out rooms cannot be regenerated');
  const reimport = await body<{ created: number; skipped: Array<{ reason: string }> }>(await h.req('/api/prospects', { method: 'POST', body: JSON.stringify({ rows: [{ company: 'Acme Robotics 2', email: 'dana@acme.example' }] }) }));
  assert.equal(reimport.created, 0);
  assert.match(reimport.skipped[0].reason, /Do Not Contact/);
  await h.req('/api/suppression', { method: 'POST', body: JSON.stringify({ value: 'ops@other.example', reason: 'asked' }) });
  const fresh = await body<{ created: number }>(await h.req('/api/prospects', { method: 'POST', body: JSON.stringify({ rows: [{ company: 'Acme Robotics 2', email: 'ops@other.example' }] }) }));
  assert.equal(fresh.created, 1);
  const p2 = (await body<{ prospects: Array<{ company: string; status: string }> }>(await h.req('/api/state'))).prospects.find((p) => p.company === 'Acme Robotics 2')!;
  assert.equal(p2.status, 'dnc', 'suppressed contacts are flagged on import');

  // CSV export
  const csv = await (await h.req('/api/export.csv')).text();
  assert.match(csv.split('\r\n')[0], /^spread_id,company/);
  assert.match(csv, /PW-001,Acme Robotics/);
});

test('DNC is enforced at publish and send, reply 03 suppresses, expiry returns 410 with late-hit tracking', async () => {
  const h = makeHarness({ ANTHROPIC_API_KEY: undefined });
  await connectGmail(h);
  await h.req('/api/suppression', { method: 'POST', body: JSON.stringify({ value: 'blocked.example', reason: 'asked' }) });
  const r = await h.req('/api/specimens', { method: 'POST', body: JSON.stringify({ company: 'Blocked Co', url: 'https://blocked.example', email: 'x@blocked.example' }) });
  assert.equal(r.status, 409);
  assert.equal((await body<{ code: string }>(r)).code, 'dnc');

  // Template synthesis without an Anthropic key: honest labels, no fabricated readings
  const pid = await researchedProspect(h);
  const d = await body<{ content: { generatedBy: string; engines: Array<{ status: string }>; headline: string } }>(await h.req(`/api/prospects/${pid}/draft`));
  assert.equal(d.content.generatedBy, 'template');
  assert.ok(d.content.engines.every((e) => e.status !== 'ok'));
  assert.match(d.content.headline, /OAI-SearchBot|PerplexityBot/);

  const pub = await body<{ specimen: { id: string; slug: string } }>(await h.req('/api/specimens', { method: 'POST', body: JSON.stringify({ prospectId: pid, ttlHours: 1 }) }));
  const s = pub.specimen;
  await h.req(`/api/specimens/${s.id}/send`, { method: 'POST', body: JSON.stringify({ step: 1 }) });
  addInbound(h, { id: 'r3', threadId: 'th1', from: 'dana@acme.example', subject: 'Re: hi', text: '03' });
  await h.app.syncGmail('manual');
  const t2 = await h.req(`/api/specimens/${s.id}/send`, { method: 'POST', body: JSON.stringify({ step: 2 }) });
  assert.equal(t2.status, 409);
  const st = await body<{ specimens: Array<{ id: string; outcome: string; state: string }> }>(await h.req('/api/state'));
  assert.deepEqual(
    st.specimens.filter((x) => x.id === s.id).map((x) => [x.outcome, x.state]),
    [['dnc', 'archived']],
  );

  // Another specimen to test expiry + late hit + regenerate
  const pub2 = await body<{ specimen: { id: string; slug: string } }>(
    await h.req('/api/specimens', { method: 'POST', body: JSON.stringify({ company: 'Beta LLC', url: 'https://beta.example', email: 'ann@beta.example', firstName: 'Ann', ttlHours: 1 }) }),
  );
  h.app.markSent(pub2.specimen.id, 1, 'tester');
  h.clock.t += 2 * HOUR;
  await h.app.runDue();
  const gone = await h.room(`/${pub2.specimen.slug}`);
  assert.equal(gone.status, 410);
  assert.match(await gone.text(), /This room was archived/);
  const unknown = await h.room('/no-such-room');
  assert.equal(unknown.status, 404);
  const st2 = await body<{ queue: Array<{ step: string; specimenId: string }> }>(await h.req('/api/state'));
  assert.ok(st2.queue.some((q) => q.step === 'respin' && q.specimenId === pub2.specimen.id));
  const regen = await h.req(`/api/specimens/${pub2.specimen.id}/extend`, { method: 'POST', body: JSON.stringify({ hours: 72 }) });
  assert.equal(regen.status, 200);
  assert.equal((await h.room(`/${pub2.specimen.slug}`)).status, 200);
});

test('scheduling respects the send window and daily cap; replies cancel scheduled follow-ups', async () => {
  const h = makeHarness({ ANTHROPIC_API_KEY: undefined, DAILY_SEND_CAP: '1' });
  await connectGmail(h);
  const mk = async (n: number) =>
    (await body<{ specimen: { id: string } }>(await h.req('/api/specimens', { method: 'POST', body: JSON.stringify({ company: `Co ${n}`, url: `https://co${n}.example`, email: `a@co${n}.example`, timezone: 'America/Chicago' }) }))).specimen.id;
  const a = await mk(1);
  const b = await mk(2);
  const ta = await body<{ touch: { scheduledFor: number } }>(await h.req(`/api/specimens/${a}/send`, { method: 'POST', body: JSON.stringify({ step: 1, mode: 'schedule' }) }));
  const tb = await body<{ touch: { scheduledFor: number } }>(await h.req(`/api/specimens/${b}/send`, { method: 'POST', body: JSON.stringify({ step: 1, mode: 'schedule' }) }));
  assert.ok(ta.touch.scheduledFor > h.clock.t);
  assert.ok(tb.touch.scheduledFor - ta.touch.scheduledFor > 12 * HOUR, 'cap of 1 per day pushes the second send to the next business day');
  const nowTry = await h.req(`/api/specimens/${a}/send`, { method: 'POST', body: JSON.stringify({ step: 1, mode: 'now' }) });
  assert.equal(nowTry.status, 409, 'already scheduled');
  h.clock.t = ta.touch.scheduledFor + 1000;
  await h.app.runDue();
  assert.equal(h.sent.length, 1);
  addInbound(h, { id: 'rx', threadId: 'th1', from: 'a@co1.example', subject: 'Re: x', text: 'Sounds good, tell me more.' });
  await h.app.syncGmail('manual');
  const st = await body<{ queue: Array<{ step: string; specimenId: string }> }>(await h.req('/api/state'));
  assert.ok(st.queue.some((q) => q.specimenId === a && q.step === 'reply'));
});

test('auto-replies shift follow-ups and bounces suppress the address', async () => {
  const h = makeHarness({ ANTHROPIC_API_KEY: undefined });
  await connectGmail(h);
  const id = (await body<{ specimen: { id: string } }>(await h.req('/api/specimens', { method: 'POST', body: JSON.stringify({ company: 'Gamma', url: 'https://gamma.example', email: 'g@gamma.example' }) }))).specimen.id;
  await h.req(`/api/specimens/${id}/send`, { method: 'POST', body: JSON.stringify({ step: 1 }) });
  addInbound(h, { id: 'ooo', threadId: 'th1', from: 'g@gamma.example', subject: 'Automatic reply: hello', text: 'I am out of the office, back on December 21.' });
  await h.app.syncGmail('manual');
  let st = await body<{ specimens: Array<{ oooUntil: number; repliedAt: number | null }>; queue: Array<{ step: string; dueAt: number }> }>(await h.req('/api/state'));
  assert.equal(new Date(st.specimens[0].oooUntil).getUTCDate(), 21);
  assert.equal(st.specimens[0].repliedAt, null, 'auto-replies are not replies');
  assert.ok(st.queue.find((q) => q.step === 'send_t2')!.dueAt >= st.specimens[0].oooUntil);
  addInbound(h, { id: 'bnc', threadId: 'th1', from: 'Mail Delivery Subsystem <mailer-daemon@googlemail.com>', subject: 'Delivery Status Notification (Failure)', text: "Your message wasn't delivered to g@gamma.example because the address couldn't be found." });
  await h.app.syncGmail('manual');
  st = await body(await h.req('/api/state'));
  assert.equal(st.queue[0].step, 'bounced');
  const sup = await body<{ items: Array<{ value: string; reason: string }> }>(await h.req('/api/suppression'));
  assert.ok(sup.items.some((i) => i.value === 'g@gamma.example' && i.reason === 'hard bounce'));
});

test('manual sends from Gmail are reconciled by the specimen header', async () => {
  const h = makeHarness({ ANTHROPIC_API_KEY: undefined });
  await connectGmail(h);
  const id = (await body<{ specimen: { id: string } }>(await h.req('/api/specimens', { method: 'POST', body: JSON.stringify({ company: 'Delta', url: 'https://delta.example', email: 'd@delta.example' }) }))).specimen.id;
  addInbound(h, { id: 'manual1', threadId: 'thm', from: 'Chris <me@studio.test>', subject: 'Hello Delta', text: 'Hi', headers: { 'X-Outreach-Specimen': id, To: 'd@delta.example' }, labelIds: ['SENT'] });
  const r = await h.app.syncGmail('manual');
  assert.equal(r.sent, 1);
  const st = await body<{ specimens: Array<{ touch1SentAt: number | null }> }>(await h.req('/api/state'));
  assert.ok(st.specimens[0].touch1SentAt);
});

test('AI budget caps stop paid calls with an explicit reason', async () => {
  const h = makeHarness({ AI_DAILY_BUDGET_USD: '0.005' });
  const pid = await researchedProspect(h);
  const d = await body<{ content: { generatedBy: string; engines: Array<{ engine: string; status: string; reason?: string }> } }>(await h.req(`/api/prospects/${pid}/draft`));
  const claude = d.content.engines.find((e) => e.engine === 'claude')!;
  assert.equal(claude.status, 'unavailable');
  assert.match(claude.reason!, /daily AI budget reached/);
  assert.equal(d.content.generatedBy, 'template');
  assert.ok(!h.calls.some((c) => c.includes('api.anthropic.com')), 'no paid call was made');
});

test('unauthenticated studio requests are refused; cross-origin writes are refused', async () => {
  const h = makeHarness();
  assert.equal((await h.req('/api/state', { actor: null })).status, 401);
  const x = await h.req('/api/suppression', { method: 'POST', body: JSON.stringify({ value: 'a@b.co' }), headers: { origin: 'https://evil.example' } });
  assert.equal(x.status, 403);
});

test('MCP: initialize, list tools, call get_queue; no tool can send email', async () => {
  const h = makeHarness({ ANTHROPIC_API_KEY: undefined });
  const rpc = async (method: string, params: Record<string, unknown> = {}, id = 1) =>
    body<{ result: Record<string, unknown> }>(await h.req('/mcp', { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id, method, params }) }));
  const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } });
  assert.equal((init.result.serverInfo as { name: string }).name, 'outreach-studio');
  const list = await rpc('tools/list');
  const names = (list.result.tools as Array<{ name: string }>).map((t) => t.name);
  assert.ok(names.includes('get_queue') && names.includes('add_prospects'));
  assert.ok(!names.some((n) => /send/.test(n)));
  const add = await rpc('tools/call', { name: 'add_prospects', arguments: { rows: [{ company: 'Echo', url: 'echo.example' }] } });
  assert.equal(add.result.isError, false);
  const q = await rpc('tools/call', { name: 'get_queue', arguments: {} });
  assert.equal(q.result.isError, false);
  const n = await h.req('/mcp', { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) });
  assert.equal(n.status, 202);
});

test('room page is accessible-minded and free of dashes; bots never count', async () => {
  const h = makeHarness({ ANTHROPIC_API_KEY: undefined });
  const s = (await body<{ specimen: { id: string; slug: string } }>(await h.req('/api/specimens', { method: 'POST', body: JSON.stringify({ company: 'Foxtrot', url: 'https://acme.example', email: 'f@foxtrot.example' }) }))).specimen;
  for (const ua of ['Mozilla/5.0 (compatible; Googlebot/2.1)', 'curl/8.4.0', 'Microsoft Office/16.0 (Windows NT 10.0; Microsoft Outlook 16.0)', 'facebookexternalhit/1.1'])
    await h.room(`/${s.slug}`, { ua });
  await h.room(`/${s.slug}`, { ua: HUMAN_UA, headers: { 'accept-language': '' } });
  const html = await (await h.room(`/${s.slug}`)).text();
  assert.equal(findDashes(html), 0);
  assert.match(html, /<html lang="en">/);
  assert.match(html, /aria-labelledby="h-engines"/);
  const d = await body<{ specimen: { views: number; suspectHits: number } }>(await h.req(`/api/specimens/${s.id}`));
  assert.equal(d.specimen.views, 1);
  assert.equal(d.specimen.suspectHits, 1);
});

test('evergreen offer: no research or spend, honest room, reply 01 starts the real checkup', async () => {
  const h = makeHarness();
  await connectGmail(h);
  const csv = `company,website,email,first name,offer\nBirch Street Plumbing,birch.example,sam@birch.example,Sam,six-minute\n`;
  const imp = await body<{ created: number; ids: string[]; queued: number }>(await h.req('/api/prospects', { method: 'POST', body: JSON.stringify({ csv, research: true }) }));
  assert.equal(imp.created, 1);
  assert.equal(imp.queued, 0, 'evergreen prospects are never researched');
  const pid = imp.ids[0];
  await h.app.runDue();
  assert.ok(h.calls.every((c) => !c.includes('birch.example') && !c.includes('anthropic')), 'no site read, no paid call');

  const draft = await body<{ prospect: { status: string }; content: { mode: string; engines: unknown[]; scan: unknown; primaryFix: { title: string }; nextFixes: unknown[]; summary: string }; copy: { menu: string[]; t1Opening: string; t1Subject: string } }>(
    await h.req(`/api/prospects/${pid}/draft`),
  );
  assert.equal(draft.prospect.status, 'ready');
  assert.equal(draft.content.mode, 'evergreen');
  assert.deepEqual(draft.content.engines, []);
  assert.equal(draft.content.scan, null);
  assert.equal(1 + draft.content.nextFixes.length, 6, 'six checks');
  assert.match(draft.content.summary, /Nothing here is about Birch Street Plumbing/);
  assert.equal(draft.copy.menu[0], 'Run my free checkup');
  assert.doesNotMatch(draft.copy.t1Opening, /I put \S+ through|we found|blocks|not named/i, 'claims nothing about them');

  const pub = await body<{ specimen: { id: string; slug: string } }>(await h.req('/api/specimens', { method: 'POST', body: JSON.stringify({ prospectId: pid }) }));
  const s = pub.specimen;
  const room = await (await h.room(`/${s.slug}`, { ua: HUMAN_UA })).text();
  assert.match(room, /Same checklist for everyone/);
  assert.match(room, /Ask AI who to call/);
  assert.match(room, /Run my free checkup/);
  assert.doesNotMatch(room, />AI search answers<|>Website basics<|Observed signal|h-engines|h-crawl/, 'no research sections');
  const md = await (await h.room(`/${s.slug}/brief.md`)).text();
  assert.match(md, /## 6\. Ask what a booked job cost/);

  const t1 = await h.req(`/api/specimens/${s.id}/send`, { method: 'POST', body: JSON.stringify({ step: 1, mode: 'now' }) });
  assert.equal(t1.status, 200, await t1.clone().text());
  const parts = [...h.sent[0].raw.matchAll(/base64\r\n\r\n([A-Za-z0-9+/=\r\n]+?)\r\n--/g)].map((m) => Buffer.from(m[1].replace(/\r\n/g, ''), 'base64').toString('utf8'));
  assert.ok(parts.length >= 2 && parts.every((x) => x.includes('Run my free checkup')), 'menu in text and html parts');

  addInbound(h, { id: 'e1', threadId: 'th1', from: 'Sam <sam@birch.example>', subject: 'Re: x', text: '01 please' });
  await h.app.syncGmail('manual');
  await h.app.runDue();
  const state = await body<{ queue: Array<{ step: string; label: string; actions: string[]; specimenId: string }> }>(await h.req('/api/state'));
  const item = state.queue.find((q) => q.specimenId === s.id)!;
  assert.equal(item.step, 'fulfill_01');
  assert.match(item.label, /free checkup/);
  assert.ok(item.actions.includes('start_checkup'));

  const start = await body<{ prospectId: string; offer: string; queued: number }>(await h.req(`/api/specimens/${s.id}/checkup`, { method: 'POST', body: '{}' }));
  assert.equal(start.prospectId, pid);
  assert.equal(start.offer, 'checkup');
  assert.equal(start.queued, 1);
  await h.app.runDue();
  const after = await body<{ content: { mode?: string; generatedBy: string } }>(await h.req(`/api/prospects/${pid}/draft`));
  assert.equal(after.content.mode, undefined, 'now a researched checkup');
  assert.equal(after.content.generatedBy, 'claude');
});

type Area = { id: string; status: string; line: string; facts: Array<{ label: string; value: string }> };

test('checkup offer: six-area report from Maps, site and AI readings, locked at publish, previewed in the first email', async () => {
  const h = makeHarness({ GOOGLE_PLACES_API_KEY: 'gp-test' });
  await connectGmail(h);
  const csv = `company,website,email,first name,category,city,offer\nAcme Robotics,acme.example,dana@acme.example,Dana,warehouse robotics,"Atlanta, GA",checkup\n`;
  const imp = await body<{ ids: string[]; queued: number }>(await h.req('/api/prospects', { method: 'POST', body: JSON.stringify({ csv, research: true }) }));
  assert.equal(imp.queued, 1);
  const pid = imp.ids[0];
  await h.app.runDue();

  assert.equal(h.places.bodies.length, 2, 'one profile lookup and one local search');
  assert.match(h.places.bodies[0].fieldMask, /places\.reviews/);
  assert.equal(h.places.bodies[0].textQuery, 'Acme Robotics Atlanta, GA');
  assert.equal(h.places.bodies[1].textQuery, 'warehouse robotics in Atlanta, GA');
  assert.doesNotMatch(h.places.bodies[1].fieldMask, /reviews|rating/, 'the local search asks for ids and names only');
  const ledger = await body<{ rows: Array<{ provider: string; costUsd: number; status: string }> }>(await h.req('/api/ledger'));
  const gp = ledger.rows.filter((r) => r.provider === 'google-places');
  assert.equal(gp.length, 2, 'both Places calls are on the ledger');

  const draft = await body<{ content: { checkup: { areas: Area[]; working: string[]; broken: string[] }; primaryFix: { title: string }; nextFixes: Array<{ title: string }> }; copy: { snapshot: Array<{ label: string; status: string }>; menu: string[]; t1CardTitle: string } }>(
    await h.req(`/api/prospects/${pid}/draft`),
  );
  const areas = Object.fromEntries(draft.content.checkup.areas.map((a) => [a.id, a]));
  assert.deepEqual(draft.content.checkup.areas.map((a) => a.id), ['maps', 'website', 'reviews', 'listings', 'ai', 'social']);
  assert.equal(areas.maps.status, 'mixed', '#5 locally, 3 photos');
  assert.match(areas.maps.line, /#5 on Google Maps for "warehouse robotics in Atlanta, GA"/);
  assert.equal(areas.reviews.status, 'good');
  assert.match(areas.reviews.line, /4\.8 stars from 64 Google reviews, newest we saw 10 days ago/);
  assert.equal(areas.listings.status, 'gap', 'Google and the site show different numbers');
  assert.match(areas.listings.line, /\(555\) 555-0199/);
  assert.equal(areas.social.status, 'mixed', 'LinkedIn only');
  assert.ok(draft.content.checkup.working.some((x) => /4\.8 stars/.test(x)));
  assert.ok(draft.content.checkup.broken.some((x) => /different number/.test(x)));
  assert.equal(draft.copy.snapshot.length, 6);
  assert.equal(draft.copy.menu[0], 'Run my full checkup');
  assert.equal(draft.copy.t1CardTitle, 'Checkup report for Acme Robotics');

  // A tampered report in the publish request is ignored: the observed report comes from stored research.
  const fake = { ...draft.content, checkup: { ...draft.content.checkup, areas: draft.content.checkup.areas.map((a) => ({ ...a, status: 'good', line: 'All perfect.' })) } };
  const pub = await body<{ specimen: { id: string; slug: string } }>(await h.req('/api/specimens', { method: 'POST', body: JSON.stringify({ prospectId: pid, content: fake, copy: { ...draft.copy, snapshot: [] } }) }));
  const s = pub.specimen;
  const room = await (await h.room(`/${s.slug}`, { ua: HUMAN_UA })).text();
  assert.doesNotMatch(room, /All perfect\./);
  assert.match(room, /The checkup/);
  assert.match(room, /What's working/);
  assert.match(room, /What's broken/);
  assert.match(room, /Quick wins/);
  assert.match(room, /Google Maps, via the Google Places API/);
  assert.match(room, /Run my full checkup/);
  const md = await (await h.room(`/${s.slug}/brief.md`)).text();
  assert.match(md, /\| Listings \| Broken \|/);

  const t1 = await h.req(`/api/specimens/${s.id}/send`, { method: 'POST', body: JSON.stringify({ step: 1, mode: 'now' }) });
  assert.equal(t1.status, 200, await t1.clone().text());
  const parts = [...h.sent[0].raw.matchAll(/base64\r\n\r\n([A-Za-z0-9+/=\r\n]+?)\r\n--/g)].map((m) => Buffer.from(m[1].replace(/\r\n/g, ''), 'base64').toString('utf8'));
  const text = parts.find((x) => !x.includes('<html'))!;
  const htmlPart = parts.find((x) => x.includes('<html'))!;
  assert.match(text, /\[Broken\] Listings: /);
  assert.match(text, /\[Working\] Reviews: 4\.8 stars/);
  assert.match(htmlPart, /Checkup snapshot/);
  assert.match(htmlPart, /See the full report/);
  assert.doesNotMatch(htmlPart, /All perfect/);

  addInbound(h, { id: 'c1', threadId: 'th1', from: 'Dana <dana@acme.example>', subject: 'Re: x', text: '01' });
  await h.app.syncGmail('manual');
  await h.app.runDue();
  const state = await body<{ queue: Array<{ step: string; label: string; specimenId: string }> }>(await h.req('/api/state'));
  assert.match(state.queue.find((q) => q.specimenId === s.id)!.label, /Run their full checkup \(01\)/);
});

test('checkup without a Places key, over budget, or on an API error: Maps, reviews and listings say Not checked', async () => {
  const csv = `company,website,email,first name,category,city,offer\nAcme Robotics,acme.example,dana@acme.example,Dana,warehouse robotics,Atlanta,checkup\n`;
  const run = async (h: ReturnType<typeof makeHarness>) => {
    const imp = await body<{ ids: string[] }>(await h.req('/api/prospects', { method: 'POST', body: JSON.stringify({ csv, research: true }) }));
    await h.app.runDue();
    const d = await body<{ content: { checkup: { areas: Area[] } } }>(await h.req(`/api/prospects/${imp.ids[0]}/draft`));
    return Object.fromEntries(d.content.checkup.areas.map((a) => [a.id, a]));
  };
  const noKey = makeHarness();
  const a1 = await run(noKey);
  assert.equal(noKey.places.bodies.length, 0, 'no call without a key');
  for (const id of ['maps', 'reviews', 'listings']) {
    assert.equal(a1[id].status, 'not_checked');
    assert.match(a1[id].line, /no Google Places API key configured/);
    assert.deepEqual(a1[id].facts, [], 'nothing filled in');
  }
  assert.notEqual(a1.website.status, 'not_checked', 'the free checks still run');

  const capped = makeHarness({ GOOGLE_PLACES_API_KEY: 'gp-test', RESEARCH_RUN_BUDGET_USD: '0.03' });
  const a2 = await run(capped);
  assert.equal(capped.places.bodies.length, 0, 'the cap is checked before the call');
  assert.match(a2.maps.line, /per-run research cap reached/);

  const failing = makeHarness({ GOOGLE_PLACES_API_KEY: 'gp-test' });
  failing.places.status = 429;
  const a3 = await run(failing);
  assert.equal(a3.reviews.status, 'not_checked');
  assert.match(a3.maps.line, /HTTP 429: quota/);
});

test('the Preview shortcut opens the selected saved Gmail draft without sending or creating one', async () => {
  const h = makeHarness();
  await connectGmail(h);
  const pid = await researchedProspect(h);
  const p = await body<{ specimen: { id: string } }>(await h.req('/api/specimens', { method: 'POST', body: JSON.stringify({ prospectId: pid }) }));
  const spec = '/api/specimens/' + p.specimen.id;
  const path = spec + '/gmail-draft?step=1';
  const before = await h.req(path);
  assert.equal(before.status, 303);
  assert.equal(before.headers.get('location'), 'https://mail.google.com/mail/u/?authuser=me%40studio.test#drafts');
  assert.equal(h.drafts.length, 0);
  const post = await h.req(spec + '/send', { method: 'POST', body: JSON.stringify({ step: 1, mode: 'draft' }) });
  assert.equal(post.status, 200);
  const { touch } = await post.json() as { touch: { id: string } };
  const open = await h.req(path);
  assert.equal(open.status, 303);
  assert.equal(open.headers.get('location'), 'https://mail.google.com/mail/u/?authuser=me%40studio.test#drafts/edited-dm1');
  assert.equal(open.headers.get('cache-control'), 'no-store');
  h.app.db.run('DELETE FROM meta WHERE key = ?', 'gmail_draft:' + touch.id);
  const legacy = await h.req(path);
  assert.equal(legacy.headers.get('location'), 'https://mail.google.com/mail/u/?authuser=me%40studio.test#drafts/dm1');
  assert.equal((await h.req(path, { actor: null })).status, 401);
  assert.equal((await h.req(spec + '/gmail-draft?step=7')).status, 400);
  assert.equal(h.drafts.length, 1);
  assert.equal(h.sent.length, 0);
});
