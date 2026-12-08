import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleStudioRequest, signStudioToken, type WorkerEnv } from './worker.ts';
import { flattenReport, type AskClient } from './ask.ts';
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
    const { env } = makeEnv({ ANTHROPIC_API_KEY: 'sk-test', ASK_DAILY_BUDGET_USD: '0.01' });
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
