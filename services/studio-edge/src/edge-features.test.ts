import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleStudioRequest, signStudioToken, type WorkerEnv } from './worker.ts';
import { flattenReport, MAX_CALL_USD, type AskClient } from './ask.ts';
import { isAllowedPushEndpoint, vapidJwt } from './push.ts';
import type { D1Like, D1StatementLike } from './http.ts';

const SECRET = 'test-signing-secret-32-bytes-minimum-length';
const ADMIN = 'admin-key-for-tests-0123456789abcdef';
const NOW = 1_900_000_000;
const schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');

/** D1-shaped adapter over node:sqlite so the real schema and SQL are exercised. */
function makeD1(): D1Like & { db: DatabaseSync } {
  const db = new DatabaseSync(':memory:');
  db.exec(schema);
  const stmt = (sql: string, values: unknown[] = []): D1StatementLike => ({
    bind: (...v: unknown[]) => stmt(sql, v),
    run: async () => db.prepare(sql).run(...(values as never[])),
    first: async <T,>() => (db.prepare(sql).get(...(values as never[])) as T) ?? null,
    all: async <T,>() => ({ results: db.prepare(sql).all(...(values as never[])) as T[] })
  });
  return { db, prepare: (sql: string) => stmt(sql) };
}

function makeEnv(extra: Partial<WorkerEnv> = {}) {
  const sent: { subject: string; text: string; to: string }[] = [];
  const reports: Record<string, string> = {
    'tenants/atl_hvac_01/reports/rep_1/report.redacted.json': JSON.stringify({
      schemaVersion: '1.0.0',
      business: { name: 'Decatur Air & Heat', websiteUrl: 'https://example.com' },
      pillars: [{ id: 'maps', name: 'Google Maps', score: 31, summary: '4 of 25 grid pins in the Top 3' }]
    })
  };
  const env: WorkerEnv = {
    STUDIO_SIGNING_SECRET: SECRET,
    ALLOWED_ORIGIN: 'https://pimentoworks.com,https://nativesequence.github.io',
    STUDIO_REPORTS_BUCKET: {
      async get(key: string) {
        const v = reports[key];
        if (v === undefined) return null;
        return { body: v, text: async () => v, arrayBuffer: async () => new TextEncoder().encode(v).buffer as ArrayBuffer };
      }
    },
    DB: makeD1(),
    NOTIFY: { send: async (m) => { sent.push(m); return { messageId: 'x' }; } },
    NOTIFY_FROM: 'studio@pimentoworks.com',
    NOTIFY_TO: 'owner@example.com',
    ADMIN_KEY: ADMIN,
    BOOKING_URL: 'https://calendar.app.google/test',
    ...extra
  };
  return { env, sent };
}

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`https://edge.test${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://nativesequence.github.io', 'CF-Connecting-IP': '203.0.113.9', ...headers },
    body: JSON.stringify(body)
  });

describe('Intake: plan claims and self-serve checkup requests', () => {
  it('stores a claim, emails the owner with reply-to set, and echoes the allowed origin', async () => {
    const { env, sent } = makeEnv();
    const res = await handleStudioRequest(
      post('/api/claim', { name: 'Dana Example', business: 'Example Dental', email: 'dana@example.com', moves: ['Fix mobile speed'], planText: 'Plan text' }),
      env,
      NOW
    );
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://nativesequence.github.io');
    const body = (await res.json()) as { ok: boolean; id: string; stored: boolean; notified: boolean; bookingUrl: string };
    assert.equal(body.stored, true);
    assert.equal(body.notified, true);
    assert.equal(body.bookingUrl, 'https://calendar.app.google/test');
    assert.match(sent[0].subject, /Plan claimed: Example Dental/);
    assert.match(sent[0].text, /Fix mobile speed/);
    const row = (env.DB as ReturnType<typeof makeD1>).db.prepare('SELECT kind, email, ip_hash FROM inquiries').get() as { kind: string; email: string; ip_hash: string };
    assert.equal(row.kind, 'claim');
    assert.equal(row.email, 'dana@example.com');
    assert.notEqual(row.ip_hash, '203.0.113.9', 'raw IP must never be stored');
  });

  it('stores checkup attribution and includes it in the owner notification', async () => {
    const { env, sent } = makeEnv();
    const landingPage = '/fieldnotes/google-maps-grid/';
    const res = await handleStudioRequest(post('/api/lead', {
      business: 'Example HVAC', email: 'office@example.com', landingPage
    }), env, NOW);
    assert.equal(res.status, 200);
    const row = (env.DB as ReturnType<typeof makeD1>).db.prepare('SELECT payload FROM inquiries').get() as { payload: string };
    const stored = JSON.parse(row.payload);
    assert.equal(stored.landingPage, landingPage);
    assert.ok(sent[0].text.includes(landingPage));
  });

  it('validates fields, rejects failed Turnstile checks, and rate-limits a single network', async () => {
    const { env } = makeEnv({ TURNSTILE_SECRET: 'ts-secret' });
    const bad = await handleStudioRequest(post('/api/lead', { business: 'X', email: 'not-an-email' }), env, NOW);
    assert.equal(bad.status, 422);
    const failing = async () => new Response(JSON.stringify({ success: false }));
    const blocked = await handleStudioRequest(post('/api/lead', { business: 'X', email: 'a@b.co', turnstileToken: 't' }), env, NOW, failing);
    assert.equal(blocked.status, 403);

    const passing = async () => new Response(JSON.stringify({ success: true }));
    for (let i = 0; i < 8; i++) {
      const ok = await handleStudioRequest(post('/api/lead', { business: `Biz ${i}`, email: 'a@b.co', turnstileToken: 't' }), env, NOW, passing);
      assert.equal(ok.status, 200);
    }
    const limited = await handleStudioRequest(post('/api/lead', { business: 'Biz 9', email: 'a@b.co', turnstileToken: 't' }), env, NOW, passing);
    assert.equal(limited.status, 429);
  });

  it('answers 503 unavailable when neither storage nor email is configured (no silent success)', async () => {
    const { env } = makeEnv({ DB: undefined, NOTIFY: undefined });
    const res = await handleStudioRequest(post('/api/claim', { name: 'A', business: 'B', email: 'a@b.co' }), env, NOW);
    assert.equal(res.status, 503);
    assert.equal(((await res.json()) as { status: string }).status, 'unavailable');
  });
});

describe('Read receipts on private links', () => {
  it('ignores unsigned links, alerts once on open, and alerts once when the prospect lingers on the rival comparison', async () => {
    const { env, sent } = makeEnv({ STUDIO_PUBLIC_URL: 'https://pimentoworks.com' });
    const anon = await handleStudioRequest(post('/api/track', { token: 'nope', sid: 'abcdef123456', events: [] }), env, NOW);
    assert.equal(anon.status, 401);

    const token = await signStudioToken({ tenantId: 'atl_hvac_01', reportId: 'rep_1', exp: NOW + 3600 }, SECRET);
    const sid = 'sess0123456789';
    const open = await handleStudioRequest(post('/api/track', { token, sid, events: [{ t: 'open' }] }), env, NOW);
    assert.equal(open.status, 200);
    assert.equal(sent.length, 1);
    assert.match(sent[0].subject, /Opened: Decatur Air & Heat/);

    await handleStudioRequest(post('/api/track', { token, sid, events: [{ t: 'dwell', section: 'rival', ms: 40_000 }] }), env, NOW + 40);
    assert.equal(sent.length, 1, 'not hot yet');
    await handleStudioRequest(post('/api/track', { token, sid, events: [{ t: 'dwell', section: 'rival', ms: 30_000 }, { t: 'dwell', section: 'nonsense', ms: 999 }] }), env, NOW + 70);
    assert.equal(sent.length, 2);
    assert.match(sent[1].subject, /Good time to call/);
    assert.match(sent[1].text, /rival comparison \(1m 10s\)/);
    await handleStudioRequest(post('/api/track', { token, sid, events: [{ t: 'dwell', section: 'plan', ms: 60_000 }] }), env, NOW + 130);
    assert.equal(sent.length, 2, 'hot alert fires once per session');

    const feedDenied = await handleStudioRequest(new Request('https://edge.test/api/ops/activity'), env, NOW);
    assert.equal(feedDenied.status, 401);
    const feed = await handleStudioRequest(new Request('https://edge.test/api/ops/activity', { headers: { Authorization: `Bearer ${ADMIN}` } }), env, NOW);
    const data = (await feed.json()) as { sessions: { total_ms: number }[] };
    assert.equal(data.sessions[0].total_ms, 130_000);
  });
});

describe('Server-side AI answers grounded in the report', () => {
  const answer = (payload: object, usage = { input_tokens: 1000, output_tokens: 200, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }) =>
    ({ model: 'claude-opus-5-5', stop_reason: 'end_turn', usage, content: [{ type: 'text', text: JSON.stringify(payload) }] }) as never;

  it('flattens reports into numbered facts deterministically', () => {
    const facts = flattenReport({ label: 'Demo Data', maps: { top3: 4, grid: [9, 7, null] }, screenshots: ['skip'] });
    assert.deepEqual(facts.map((f) => f.text), ['label = Demo Data', 'maps.top3 = 4', 'maps.grid = [9, 7, n/a]']);
  });

  it('is unavailable without a key, refuses unlabeled public reports, cites facts, and records spend', async () => {
    const { env: noKey } = makeEnv();
    const unavailable = await handleStudioRequest(post('/api/ask', { question: 'How many pins?', report: { label: 'Demo Data' } }), noKey, NOW);
    assert.equal(unavailable.status, 503);

    let captured: Record<string, unknown> | null = null;
    const client: AskClient = {
      beta: {
        messages: {
          create: async (params) => {
            captured = params as unknown as Record<string, unknown>;
            return answer({ answer: 'You show up in the top three at 4 of 25 spots \u2014 mostly near downtown.', citations: ['F2', 'F99'], unknowns: [], scope: 'answered' });
          }
        }
      }
    };
    const { env } = makeEnv({ ANTHROPIC_API_KEY: 'sk-test' });
    const unlabeled = await handleStudioRequest(post('/api/ask', { question: 'How many pins?', report: { maps: { top3: 4 } } }), env, NOW, fetch, { askClient: () => client });
    assert.equal(unlabeled.status, 422);

    const res = await handleStudioRequest(post('/api/ask', { question: 'How many pins?', report: { label: 'Demo Data', maps: { top3: 4 } } }), env, NOW, fetch, { askClient: () => client });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { answer: string; citations: { id: string; text: string }[]; scope: string; costUsd: number };
    assert.equal(body.scope, 'answered');
    assert.deepEqual(body.citations.map((c) => c.id), ['F2'], 'unknown fact ids are dropped');
    assert.ok(!body.answer.includes('\u2014'), 'em dashes are stripped');
    assert.equal(body.costUsd, 0.008);
    assert.equal((captured as unknown as { model: string }).model, 'claude-opus-5-5');
    assert.equal((captured as unknown as { fallbacks: string }).fallbacks, 'default');
    const spend = (env.DB as ReturnType<typeof makeD1>).db.prepare('SELECT usd, calls FROM ask_spend').get() as { usd: number; calls: number };
    assert.equal(spend.calls, 1);
  });

  it('stops at the daily budget cap and downgrades uncited answers to not_in_report', async () => {
    const { env } = makeEnv({ ANTHROPIC_API_KEY: 'sk-test', ASK_DAILY_BUDGET_USD: '0.045' });
    const client: AskClient = { beta: { messages: { create: async () => answer({ answer: 'Probably about ten.', citations: [], unknowns: ['call volume'], scope: 'answered' }) } } };
    const first = await handleStudioRequest(post('/api/ask', { question: 'Calls per week?', report: { label: 'Demo Data', x: 1 } }), env, NOW, fetch, { askClient: () => client });
    assert.equal(((await first.json()) as { scope: string }).scope, 'not_in_report');
    await handleStudioRequest(post('/api/ask', { question: 'Again?', report: { label: 'Demo Data', x: 1 } }), env, NOW, fetch, { askClient: () => client });
    const capped = await handleStudioRequest(post('/api/ask', { question: 'Third?', report: { label: 'Demo Data', x: 1 } }), env, NOW, fetch, { askClient: () => client });
    assert.equal(capped.status, 503);
    assert.match(((await capped.json()) as { reason: string }).reason, /Daily AI budget/);
  });
});

describe('Growth Room push alerts', () => {
  it('only accepts known browser push services (SSRF guard)', () => {
    assert.equal(isAllowedPushEndpoint('https://fcm.googleapis.com/fcm/send/abc'), true);
    assert.equal(isAllowedPushEndpoint('https://web.push.apple.com/QAbc'), true);
    assert.equal(isAllowedPushEndpoint('https://169.254.169.254/latest'), false);
    assert.equal(isAllowedPushEndpoint('http://fcm.googleapis.com/x'), false);
    assert.equal(isAllowedPushEndpoint('https://evil.example/fcm.googleapis.com'), false);
  });

  it('signs a verifiable ES256 VAPID token and notifies subscribed devices, pruning dead ones', async () => {
    const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
    const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
    const pub = Buffer.from(await crypto.subtle.exportKey('raw', pair.publicKey)).toString('base64url');
    const jwt = await vapidJwt('https://fcm.googleapis.com', 'mailto:hello@pimentoworks.com', jwk, NOW);
    const [h, c, s] = jwt.split('.');
    const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pair.publicKey, Buffer.from(s, 'base64url'), new TextEncoder().encode(`${h}.${c}`));
    assert.equal(ok, true);

    const { env } = makeEnv({ VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_JWK: JSON.stringify(jwk) });
    for (const endpoint of ['https://fcm.googleapis.com/fcm/send/live', 'https://updates.push.services.mozilla.com/wpush/v2/gone']) {
      const r = await handleStudioRequest(post('/api/push/subscribe', { tenantId: 't_peachtree_hvac', subscription: { endpoint } }), env, NOW);
      assert.equal(r.status, 200);
    }
    const rejected = await handleStudioRequest(post('/api/push/subscribe', { tenantId: 't1', subscription: { endpoint: 'https://internal.example/x' } }), env, NOW);
    assert.equal(rejected.status, 422);

    const calls: { url: string; auth: string | null }[] = [];
    const fakePush = async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, auth: new Headers(init?.headers).get('Authorization') });
      return new Response(null, { status: url.includes('gone') ? 410 : 201 });
    };
    const denied = await handleStudioRequest(post('/api/ops/push', { tenantId: 't_peachtree_hvac' }), env, NOW, fakePush);
    assert.equal(denied.status, 401);
    const res = await handleStudioRequest(post('/api/ops/push', { tenantId: 't_peachtree_hvac' }, { Authorization: `Bearer ${ADMIN}` }), env, NOW, fakePush);
    assert.deepEqual(await res.json(), { ok: true, devices: 2, sent: 1, removed: 1 });
    assert.match(calls[0].auth || '', new RegExp(`^vapid t=.+, k=${pub}$`));
  });
});

describe('Growth Room AI answers from the account records', () => {
  const facts = [
    { id: 'L1', label: 'Website change, September 18', text: 'Demo Data. Mobile booking button added; load time down from 4.8 to 2.1 seconds. Check passed.' },
    { id: 'W12', label: 'Week of December 7', text: '13 tracked calls and 8 tracked form requests (sample numbers).' }
  ];
  const reply = (payload: object) =>
    ({ model: 'claude-opus-5-5', stop_reason: 'end_turn', usage: { input_tokens: 2000, output_tokens: 150 }, content: [{ type: 'text', text: JSON.stringify(payload) }] }) as never;

  it('answers from labeled Demo Data records, returns labeled citations, and shares the daily budget', async () => {
    let system = '';
    const client: AskClient = {
      beta: { messages: { create: async (p) => { system = JSON.stringify(p.system); return reply({ answer: 'On September 18 we added a booking button (sample numbers).', citations: ['L1', 'nope'], unknowns: [], scope: 'answered' }); } } }
    };
    const { env } = makeEnv({ ANTHROPIC_API_KEY: 'sk-test' });
    const res = await handleStudioRequest(post('/api/growth-ask', { question: 'What changed in September?', facts }), env, NOW, fetch, { askClient: () => client });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { citations: Array<{ id: string; label: string }>; scope: string };
    assert.deepEqual(body.citations.map((c) => [c.id, c.label]), [['L1', 'Website change, September 18']]);
    assert.match(system, /L1 \(Website change, September 18\)/);
    assert.match(system, /read-only/i);
    const spend = (env.DB as ReturnType<typeof makeD1>).db.prepare('SELECT calls FROM ask_spend').get() as { calls: number };
    assert.equal(spend.calls, 1, 'growth answers count against the same budget as checkup answers');
  });

  it('refuses unlabeled public records and malformed record lists before calling the model', async () => {
    let calls = 0;
    const client: AskClient = { beta: { messages: { create: async () => { calls++; return reply({}); } } } };
    const { env } = makeEnv({ ANTHROPIC_API_KEY: 'sk-test' });
    const real = await handleStudioRequest(post('/api/growth-ask', { question: 'Calls?', facts: [{ id: 'W1', text: '40 calls' }] }), env, NOW, fetch, { askClient: () => client });
    assert.equal(real.status, 422);
    const bad = await handleStudioRequest(post('/api/growth-ask', { question: 'Calls?', facts: [{ id: 'has space', text: 'Demo Data' }] }), env, NOW, fetch, { askClient: () => client });
    assert.equal(bad.status, 422);
    assert.equal(calls, 0);
  });
});

describe('Phone test on the live checkup', () => {
  const html = '<html><head><title>Decatur Air</title><meta name="viewport" content="width=device-width"></head><body><a href="tel:+14045550100">Call</a></body></html>';
  const site: typeof fetch = async () => new Response(html, { status: 200, headers: { 'Content-Type': 'text/html' } });
  const events = async (res: Response) =>
    (await res.text()).split('\n\n').filter(Boolean).map((c) => ({ ev: /^event: (.+)$/m.exec(c)?.[1], data: JSON.parse(/^data: (.+)$/m.exec(c)?.[1] || '{}') }));
  const shot = { finalUrl: 'https://decaturair.example/', loadMs: 3100, mainContentMs: 2200, callVisible: true, callAnywhere: true, callHeightPx: 32, fitsScreen: false, blockedRequests: 1, screenshot: 'data:image/jpeg;base64,AAAA' };
  const get = () => new Request('https://edge.test/api/live-checkup?url=decaturair.example', { headers: { Origin: 'https://pimentoworks.com', 'CF-Connecting-IP': '203.0.113.7' } });

  it('says the phone test is off when Browser Run is not bound, and keeps the basics', async () => {
    const { env } = makeEnv();
    const all = await events(await handleStudioRequest(get(), env, NOW, site));
    const phone = all.find((e) => e.data.stage === 'phone_test');
    assert.equal(phone?.data.status, 'unavailable');
    assert.match(phone?.data.detail, /not switched on/);
    assert.equal(all.at(-1)?.ev, 'complete');
    assert.equal(all.at(-1)?.data.result.phone, null);
  });

  it('streams the screenshot and plain-English verdicts, then stops at the per-caller daily limit', async () => {
    const { env } = makeEnv({ BROWSER: { fetch } });
    let runs = 0;
    const phoneRunner = async () => { runs++; return shot; };
    const all = await events(await handleStudioRequest(get(), env, NOW, site, { phoneRunner }));
    const done = all.find((e) => e.data.stage === 'phone_test' && e.data.status === 'observed');
    assert.equal(done?.data.label, 'Main content showed in 2.2 seconds on a phone');
    assert.match(done?.data.detail, /visible, but small to tap/);
    assert.match(done?.data.detail, /scroll sideways/);
    assert.equal(done?.data.phone.screenshot, shot.screenshot);
    const summary = all.at(-1)?.data.result.phone;
    assert.equal(summary.speed, 'good');
    assert.equal(summary.screenshot, undefined, 'the summary leaves the image out');

    await handleStudioRequest(get(), env, NOW, site, { phoneRunner });
    await handleStudioRequest(get(), env, NOW, site, { phoneRunner });
    const fourth = await events(await handleStudioRequest(get(), env, NOW, site, { phoneRunner }));
    assert.equal(runs, 3);
    assert.match(fourth.find((e) => e.data.stage === 'phone_test')?.data.detail, /3 times today/);
  });

  it('respects the account-wide daily cap and turns browser errors into plain sentences', async () => {
    const { env } = makeEnv({ BROWSER: { fetch }, BROWSER_DAILY_RUNS: '1' });
    const failing = async () => { throw new Error('Unable to create new browser: code: 429: message: Browser time limit exceeded for today'); };
    const first = await events(await handleStudioRequest(get(), env, NOW, site, { phoneRunner: failing }));
    assert.match(first.find((e) => e.data.stage === 'phone_test' && e.data.status === 'unavailable')?.data.detail, /busy right now/);
    const second = await events(await handleStudioRequest(get(), env, NOW, site, { phoneRunner: async () => shot }));
    assert.match(second.find((e) => e.data.stage === 'phone_test')?.data.detail, /daily limit/);
  });
});

describe('Spending limits on AI answers', () => {
  const reply = { model: 'claude-opus-5-5', stop_reason: 'end_turn', usage: { input_tokens: 1000, output_tokens: 100 }, content: [{ type: 'text', text: JSON.stringify({ answer: 'Four.', citations: ['F1'], unknowns: [], scope: 'answered' }) }] } as never;
  const ask = (env: WorkerEnv, client: AskClient, body: object = { question: 'How many pins?', report: { label: 'Demo Data' } }) =>
    handleStudioRequest(post('/api/ask', body), env, NOW, fetch, { askClient: () => client });

  it('a budget of 0 switches AI answers off without calling the model, even on a fresh day', async () => {
    let calls = 0;
    const client: AskClient = { beta: { messages: { create: async () => { calls++; return reply; } } } };
    for (const extra of [{ ASK_DAILY_BUDGET_USD: '0' }, { ASK_MONTHLY_BUDGET_USD: '0' }]) {
      const { env } = makeEnv({ ANTHROPIC_API_KEY: 'sk-test', ...extra });
      const res = await ask(env, client);
      assert.equal(res.status, 503);
      assert.match(((await res.json()) as { reason: string }).reason, /switched off/);
    }
    assert.equal(calls, 0);
  });

  it('stops at the monthly cap, counting every day this month across both Q&A routes', async () => {
    let calls = 0;
    const client: AskClient = { beta: { messages: { create: async () => { calls++; return reply; } } } };
    const { env } = makeEnv({ ANTHROPIC_API_KEY: 'sk-test', ASK_MONTHLY_BUDGET_USD: '30' });
    const db = (env.DB as ReturnType<typeof makeD1>).db;
    const today = new Date(NOW * 1000).toISOString().slice(0, 10);
    db.prepare('INSERT INTO ask_spend (day, usd, calls) VALUES (?, ?, ?)').run(`${today.slice(0, 7)}-01`, 29.99, 900);
    db.prepare('INSERT INTO ask_spend (day, usd, calls) VALUES (?, ?, ?)').run('2000-01-01', 500, 1);
    const res = await ask(env, client);
    assert.equal(res.status, 503);
    assert.match(((await res.json()) as { reason: string }).reason, /Monthly AI budget of \$30\.00/);
    assert.equal(calls, 0);
  });

  it('caps how much text one question can send, so no single call is expensive', async () => {
    let sentChars = 0;
    const client: AskClient = { beta: { messages: { create: async (p) => { sentChars = JSON.stringify(p.system).length; return reply; } } } };
    const { env } = makeEnv({ ANTHROPIC_API_KEY: 'sk-test' });
    const facts = Array.from({ length: 120 }, (_, i) => ({ id: `X${i}`, label: 'Demo Data', text: 'x'.repeat(690) }));
    const res = await handleStudioRequest(post('/api/growth-ask', { question: 'Summarize everything', facts }), env, NOW, fetch, { askClient: () => client });
    assert.equal(res.status, 200);
    assert.ok(sentChars < 66_000, `sent ${sentChars} characters`);
    assert.ok(MAX_CALL_USD < 0.1, `worst case per answer is ${MAX_CALL_USD}`);
  });
});
