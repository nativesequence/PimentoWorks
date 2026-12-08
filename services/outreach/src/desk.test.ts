import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { handleRequest, parseCsv, runTick, withDeps, type DeskEnv } from './worker.ts';
import { signUnsubscribe } from './links.ts';
import { fakeGmail, observedReport, sqliteD1 } from './test-helpers.ts';
import type { AiClient } from './ai.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const SCHEMAS = [path.join(here, '../schema.sql'), path.join(here, '../../studio-edge/schema.sql')];
const KEY = 'owner-key-0123456789abcdef-xyz';
const WED_9AM_ET = new Date('2026-12-09T14:05:00Z');

function setup(extra: Partial<DeskEnv> = {}) {
  const DB = sqliteD1(...SCHEMAS);
  const mail: Array<{ subject: string; text: string }> = [];
  const env: DeskEnv = {
    DB,
    OUTREACH_ADMIN_KEY: KEY,
    OUTREACH_SIGNING_SECRET: 'outreach-signing-secret-for-tests',
    STUDIO_SIGNING_SECRET: 'studio-signing-secret-for-tests-32',
    STUDIO_PUBLIC_URL: 'https://pimentoworks.com',
    STUDIO_EDGE_URL: 'https://edge.pimentoworks.example',
    OUTREACH_PUBLIC_URL: 'https://outreach.pimentoworks.example',
    POSTAL_ADDRESS: '123 Main St, Decatur, GA 30030',
    BOOKING_URL: 'https://calendar.app.google/abc',
    NOTIFY: { send: async (m) => { mail.push({ subject: m.subject, text: m.text }); } },
    NOTIFY_FROM: 'desk@pimentoworks.com',
    NOTIFY_TO: 'owner@example.com',
    ...extra
  };
  const gmail = fakeGmail();
  const noNet = async () => new Response('offline', { status: 503 });
  const deps = withDeps(noNet, { gmail });
  const call = async (method: string, p: string, body?: unknown, now = WED_9AM_ET, auth = true) => {
    const res = await handleRequest(new Request(`https://outreach.pimentoworks.example${p}`, {
      method,
      headers: { ...(auth ? { Authorization: `Bearer ${KEY}` } : {}), 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    }), env, deps, now);
    const text = await res.text();
    let data: Record<string, unknown> = {};
    try { data = JSON.parse(text); } catch { data = { html: text }; }
    return { status: res.status, data, res };
  };
  return { env, DB, gmail, deps, call, mail };
}

async function readyProspect(s: ReturnType<typeof setup>) {
  const created = await s.call('POST', '/api/outreach/prospects', { business: 'Peachtree Comfort HVAC', vertical: 'hvac', city: 'Decatur', website: 'https://peachtreecomfort.example', email: 'office@peachtreecomfort.example', emailSource: 'https://peachtreecomfort.example/contact', firstName: 'Dana' });
  const id = (created.data.prospect as { id: string }).id;
  await s.call('POST', `/api/outreach/prospects/${id}/report`, observedReport());
  return id;
}

describe('Outreach Desk HTTP', () => {
  it('requires the owner key for the API and MCP', async () => {
    const s = setup();
    assert.equal((await s.call('GET', '/api/outreach/today', undefined, WED_9AM_ET, false)).status, 401);
    assert.equal((await s.call('POST', '/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/list' }, WED_9AM_ET, false)).status, 401);
    assert.equal((await s.call('GET', '/api/outreach/today')).status, 200);
  });

  it('runs the full path: report, review gate, draft, approve, send in window, threaded follow-up', async () => {
    const s = setup();
    const id = await readyProspect(s);

    const early = await s.call('POST', `/api/outreach/prospects/${id}/draft`, {});
    assert.equal(early.status, 409, 'cannot draft before the human fact-check');
    assert.match(String(early.data.error), /Fact-check/);

    assert.equal((await s.call('POST', `/api/outreach/prospects/${id}/review`)).status, 200);
    const drafted = await s.call('POST', `/api/outreach/prospects/${id}/draft`, {});
    assert.equal(drafted.status, 200);
    const msgs = drafted.data.messages as Array<{ touch: number; subject: string; body_text: string; lintIssues: Array<{ severity: string }> }>;
    assert.equal(msgs.length, 3);
    assert.ok(msgs.every((m) => !m.lintIssues.some((i) => i.severity === 'block')));
    assert.match(msgs[0].body_text, /https:\/\/pimentoworks\.com\/studio\/\?token=/);
    assert.doesNotMatch(msgs.map((m) => m.body_text).join('\n'), /\u2014/);

    // Editing a draft to add an invented number blocks approval.
    const bad = await s.call('PATCH', `/api/outreach/messages/${(msgs[0] as unknown as { id: string }).id}`, { body: `${msgs[0].body_text}\n\nShops like yours lose 38 calls a month.` });
    assert.ok((bad.data.lintIssues as Array<{ code: string }>).some((i) => i.code === 'UNCITED_NUMBER'));
    assert.equal((await s.call('POST', `/api/outreach/prospects/${id}/approve`)).status, 422);
    await s.call('PATCH', `/api/outreach/messages/${(msgs[0] as unknown as { id: string }).id}`, { body: msgs[0].body_text });

    const approved = await s.call('POST', `/api/outreach/prospects/${id}/approve`);
    assert.equal(approved.status, 200);
    const firstAt = Date.parse(String(approved.data.firstSendAt));
    assert.ok(firstAt >= WED_9AM_ET.getTime());

    // Saturday: nothing goes out.
    const sat = await runTick(s.env, s.deps, new Date('2026-12-12T15:00:00Z'));
    assert.equal(((sat.send as { sent: string[] }).sent || []).length, 0);

    const tick = await runTick(s.env, s.deps, new Date(firstAt + 60_000));
    assert.equal((tick.send as { sent: string[] }).sent.length, 1);
    assert.equal(s.gmail.sent.length, 1);
    const raw = s.gmail.sent[0].raw;
    assert.match(raw, /List-Unsubscribe-Post: List-Unsubscribe=One-Click/);
    const plain = Buffer.from(raw.split('Content-Transfer-Encoding: base64\r\n\r\n')[1].split('\r\n--')[0].replace(/\r\n/g, ''), 'base64').toString('utf8');
    assert.match(plain, /123 Main St, Decatur, GA 30030/);
    assert.match(plain, /https:\/\/outreach\.pimentoworks\.example\/u\//);

    // Touch 2 is scheduled 3 business days later, threaded.
    const detail = await s.call('GET', `/api/outreach/prospects/${id}`);
    const t2 = (detail.data.messages as Array<{ touch: number; send_after: string; status: string }>).find((m) => m.touch === 2);
    assert.ok(t2 && t2.send_after && Date.parse(t2.send_after) > firstAt + 2 * 86400_000);
    await runTick(s.env, s.deps, new Date(Date.parse(t2.send_after) + 60_000));
    assert.equal(s.gmail.sent.length, 2);
    assert.equal(s.gmail.sent[1].threadId, 'thread_1');
    assert.match(s.gmail.sent[1].raw, /In-Reply-To: <msg1@mail\.gmail\.com>/);
  });

  it('stops the sequence on a reply, prepares a booking draft for approval, and alerts the owner', async () => {
    const s = setup();
    const id = await readyProspect(s);
    await s.call('POST', `/api/outreach/prospects/${id}/review`);
    await s.call('POST', `/api/outreach/prospects/${id}/draft`, {});
    const ap = await s.call('POST', `/api/outreach/prospects/${id}/approve`);
    const t = Date.parse(String(ap.data.firstSendAt)) + 60_000;
    await runTick(s.env, s.deps, new Date(t));
    s.gmail.reply('thread_1', 'Dana <office@peachtreecomfort.example>', '2 - sure, next week works\n\nOn Wed, Dec 9, 2026 Christian wrote:\n> 1 - fixes\n> 2 - talk\n> 3 - stop');
    const sync = await s.call('POST', '/api/outreach/run', { what: 'sync' }, new Date(t + 3600_000));
    assert.equal((sync.data.sync as { recorded: number }).recorded, 1);

    const d = await s.call('GET', `/api/outreach/prospects/${id}`);
    assert.equal(d.data.stage, 'replied');
    assert.ok((d.data.messages as Array<{ status: string }>).every((m) => m.status === 'sent'), 'unsent touches are cancelled');
    const reply = (d.data.replies as Array<{ id: string; intent: string; draft_body: string }>)[0];
    assert.equal(reply.intent, 'wants_call');
    assert.match(reply.draft_body, /calendar\.app\.google/);
    assert.ok(s.mail.some((m) => /replied: wants call/.test(m.subject)));

    const sent = await s.call('POST', `/api/outreach/replies/${reply.id}/send`, { body: reply.draft_body }, new Date(t + 7200_000));
    assert.equal(sent.status, 200);
    assert.equal(s.gmail.sent.at(-1)?.threadId, 'thread_1');
  });

  it('one-click unsubscribe suppresses for good and cancels scheduled touches; GET alone does nothing', async () => {
    const s = setup();
    const id = await readyProspect(s);
    await s.call('POST', `/api/outreach/prospects/${id}/review`);
    await s.call('POST', `/api/outreach/prospects/${id}/draft`, {});
    await s.call('POST', `/api/outreach/prospects/${id}/approve`);
    const tok = await signUnsubscribe(id, s.env.OUTREACH_SIGNING_SECRET);

    const get = await s.call('GET', `/u/${tok}`, undefined, WED_9AM_ET, false);
    assert.equal(get.status, 200);
    assert.equal((await s.call('GET', `/api/outreach/prospects/${id}`)).data.stage, 'in_sequence');

    const post = await handleRequest(new Request(`https://outreach.pimentoworks.example/u/${tok}`, { method: 'POST', body: 'List-Unsubscribe=One-Click', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }), s.env, s.deps, WED_9AM_ET);
    assert.equal(post.status, 200);
    const d = await s.call('GET', `/api/outreach/prospects/${id}`);
    assert.equal(d.data.stage, 'suppressed');
    assert.equal((d.data.messages as unknown[]).length, 0);
    const again = await s.call('POST', '/api/outreach/prospects', { business: 'Peachtree Comfort Again', vertical: 'hvac', email: 'office@peachtreecomfort.example' });
    assert.equal((again.data.prospect as { stage: string }).stage, 'suppressed');
    assert.equal((await s.call('POST', `/api/outreach/prospects/${id}/draft`, {})).status, 409);
  });

  it('never lets a Demo Data report through the review gate', async () => {
    const s = setup();
    const created = await s.call('POST', '/api/outreach/prospects', { business: 'Demo Plumbing', vertical: 'plumbing', email: 'hi@demoplumbing.example' });
    const id = (created.data.prospect as { id: string }).id;
    await s.call('POST', `/api/outreach/prospects/${id}/report`, observedReport({ dataOrigin: 'demo', runId: 'demo_run' }));
    const r = await s.call('POST', `/api/outreach/prospects/${id}/review`);
    assert.equal(r.status, 409);
    assert.match(String(r.data.error), /Demo Data/);
  });

  it('uses the template when the AI draft invents a number, and the AI draft when it is clean', async () => {
    const fakeAi = (payload: Record<string, unknown>): AiClient => ({
      beta: { messages: { create: async () => ({ id: 'm', type: 'message', role: 'assistant', model: 'fake-model', stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(payload) }], usage: { input_tokens: 1000, output_tokens: 200 } }) as never } }
    });
    for (const [payload, expected] of [
      [{ subject: 'your phone site', opener: 'I run Pimento Works in Atlanta and ran a read-only checkup on you this week.', findingParagraph: 'Your homepage took 6.2 seconds on a phone, which costs you 40% of callers.', citedIds: ['f_slow_mobile'] }, 'template'],
      [{ subject: 'your phone site', opener: 'I run Pimento Works in Atlanta and ran a read-only checkup on you this week.', findingParagraph: 'Your homepage took 6.2 seconds to show its main content on a phone. Run it through pagespeed.web.dev to see it yourself.', citedIds: ['f_slow_mobile'] }, 'ai']
    ] as const) {
      const s = setup({ ANTHROPIC_API_KEY: 'test-key' });
      s.deps.aiClient = () => fakeAi(payload);
      const id = await readyProspect(s);
      await s.call('POST', `/api/outreach/prospects/${id}/review`);
      const r = await s.call('POST', `/api/outreach/prospects/${id}/draft`, { useAi: true });
      assert.equal(r.data.author, expected, String(r.data.aiNote));
      const spend = s.DB.raw.prepare("SELECT usd FROM outreach_spend WHERE kind = 'ai'").get() as { usd: number };
      assert.ok(spend.usd > 0);
    }
  });

  it('pauses sending when bounces climb, and says why', async () => {
    const s = setup();
    const now = WED_9AM_ET.toISOString();
    for (let i = 0; i < 25; i++) {
      const pid = `pr_seed${String(i).padStart(4, '0')}`;
      s.DB.raw.exec(`INSERT INTO outreach_prospects (id, created_at, updated_at, business, vertical, source, stage) VALUES ('${pid}', '${now}', '${now}', 'Seed ${i}', 'hvac', 'manual', 'paused')`);
      s.DB.raw.exec(`INSERT INTO outreach_messages (id, prospect_id, touch, status, subject, body_text, author, created_at, sent_at) VALUES ('msg_seed${i}', '${pid}', 1, 'sent', 's', 'b', 'template', '${now}', '${now}')`);
    }
    for (let i = 0; i < 2; i++) s.DB.raw.exec(`INSERT INTO outreach_replies (id, prospect_id, received_at, intent, confidence, classifier, snippet) VALUES ('b${i}', 'pr_seed000${i}', '${now}', 'bounce', 1, 'rules', 'x')`);
    const t = await s.call('GET', '/api/outreach/today');
    const health = t.data.health as { ok: boolean; reasons: string[] };
    assert.equal(health.ok, false);
    assert.match(health.reasons[0], /Bounce rate/);
    const tick = await runTick(s.env, s.deps, WED_9AM_ET);
    assert.match(String((tick.send as { skipped: string }).skipped), /Bounce rate/);
  });

  it('sends owner alerts from the connected mailbox when there is no send_email binding', async () => {
    const s = setup({ NOTIFY: undefined });
    const id = await readyProspect(s);
    await s.call('POST', `/api/outreach/prospects/${id}/review`);
    await s.call('POST', `/api/outreach/prospects/${id}/draft`, {});
    const ap = await s.call('POST', `/api/outreach/prospects/${id}/approve`);
    const t = Date.parse(String(ap.data.firstSendAt)) + 60_000;
    await runTick(s.env, s.deps, new Date(t));
    s.gmail.reply('thread_1', 'Dana <office@peachtreecomfort.example>', 'What would the fix cost us?');
    await s.call('POST', '/api/outreach/run', { what: 'sync' }, new Date(t + 3600_000));
    const alert = s.gmail.sent.find((m) => /To: <owner@example\.com>/.test(m.raw));
    assert.ok(alert, 'alert went out through Gmail');
    assert.match(alert.raw, /Subject: Peachtree Comfort HVAC replied: question/);
    assert.equal(alert.threadId, undefined, 'alerts never join the prospect thread');
  });

  it('imports a CSV and dedupes by domain', async () => {
    const s = setup();
    const csv = 'business,vertical,city,website,email\n"Smith & Sons Plumbing, LLC",plumbing,Marietta,smithsons.example,info@smithsons.example\nDup,plumbing,Marietta,https://www.smithsons.example,\n';
    assert.equal(parseCsv(csv)[0].business, 'Smith & Sons Plumbing, LLC');
    const r = await s.call('POST', '/api/outreach/import', { csv });
    assert.deepEqual(r.data, { created: 1, existing: 1, errors: [] });
    const exp = await s.call('GET', '/api/outreach/export.csv');
    assert.match(String(exp.data.html), /Smith & Sons Plumbing, LLC/);
  });
});

describe('Outreach Desk MCP', () => {
  it('lists read, draft and suppress tools only, and answers tools/call', async () => {
    const s = setup();
    const init = await s.call('POST', '/mcp', { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 't', version: '1' } } });
    assert.equal((init.data.result as { serverInfo: { name: string } }).serverInfo.name, 'pimento-outreach-desk');
    const note = await s.call('POST', '/mcp', { jsonrpc: '2.0', method: 'notifications/initialized' });
    assert.equal(note.status, 202);
    const list = await s.call('POST', '/mcp', { jsonrpc: '2.0', id: 2, method: 'tools/list' });
    const names = (list.data.result as { tools: Array<{ name: string }> }).tools.map((t) => t.name);
    assert.deepEqual(names.sort(), ['draft_sequence', 'outreach_today', 'pipeline_summary', 'prospect_lookup', 'suppress_contact']);
    assert.ok(!names.some((n) => /send|approve/.test(n)));
    const id = await readyProspect(s);
    const look = await s.call('POST', '/mcp', { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'prospect_lookup', arguments: { query: 'peachtree' } } });
    const out = (look.data.result as { structuredContent: { id: string; findings: unknown[] } }).structuredContent;
    assert.equal(out.id, id);
    assert.ok(out.findings.length >= 3);
    const err = await s.call('POST', '/mcp', { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'draft_sequence', arguments: { prospectId: id } } });
    assert.equal((err.data.result as { isError: boolean }).isError, true, 'drafting still needs the human fact-check');
  });
});
