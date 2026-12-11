import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { randomBytes, createHmac } from 'node:crypto';
import { command, recoveryRequest, tick } from '../tools/recovery/service.mjs';
import { gateway, health } from '../tools/recovery/gateway.mjs';
import { pull, acceptHook } from '../tools/recovery/provider.mjs';
import { workspace, perform, totals, MIN } from '../callback-desk/recovery-core.js';

const now = Date.parse('2026-12-11T16:05:00Z');
const call = { op: 'add', phone: '4045550133', at: now, name: 'Demo Caller', service: 'Heat pump' };
const line = {
  token: 'demo-test-only',
  key: 'demo-key',
  account: '1',
  company: '2',
  tracker: '3',
  number: '4045550123',
  ai: true
};
const provider = {
  direction: 'inbound',
  id: 'inbound1',
  customer_phone_number: call.phone,
  tracking_phone_number: line.number,
  start_time: new Date(now).toISOString(),
  voicemail: true,
  answered: false,
  call_summary: 'No heat upstairs'
};
function fixture() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../tools/recovery/schema.sql', import.meta.url), 'utf8'));
  const DB = {
    prepare(sql) {
      const stmt = db.prepare(sql);
      function bind(...args) {
        return {
          bind,
          first: () => stmt.get(...args),
          run: () => ({ meta: stmt.run(...args) }),
          all: () => ({ results: stmt.all(...args) }),
          invoke: () => (stmt.columns().length ? { results: stmt.all(...args) } : { meta: stmt.run(...args) })
        };
      }
      return bind();
    },
    batch(stmts) {
      db.exec('BEGIN');
      try {
        let out = stmts.map((s) => s.invoke());
        db.exec('COMMIT');
        return out;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    }
  };
  const env = {
    DB,
    RECOVERY_URL: 'https://pimento-recovery-pilot.testing.workers.dev',
    DATA_KEY: randomBytes(32).toString('base64'),
    GATE_KEY: randomBytes(32).toString('hex')
  };
  const send = (url, options) => {
    assert.equal(options.redirect, 'manual');
    return recoveryRequest(new Request(url, options), env);
  };
  async function post(who, body, origin = 'https://desk.invalid', transport = send) {
    return gateway(
      new Request('https://desk.invalid/api/recovery', {
        method: 'POST',
        body: JSON.stringify(body),
        headers: {
          'oai-authenticated-user-id': who,
          'Content-Type': 'application/json',
          Origin: origin
        }
      }),
      env,
      transport
    );
  }
  return { env, db, post, send };
}
test('signed storage check leaves no records', async () => {
  const { env, send, db } = fixture();
  for (const check of ['database', 'roundtrip']) {
    const r = await health(env, send, check);
    assert.equal(r.status, 200);
    assert.equal((await r.json()).ok, true);
  }
  assert.equal(db.prepare('select count(*) AS count from locations').get().count, 0);
});
test('gateway identity, durable save, optimistic version check and tenant isolation', async () => {
  const { post } = fixture();
  const { id, version } = await (await post('a', { op: 'create', name: 'Test', user: 'b' })).json();
  assert.ok(id);
  const r = await (await post('a', { id, version, ...call })).json();
  assert.equal((await post('b', { id, op: 'load', version: r.version })).status, 422);
  assert.equal((await post('a', { id, version, ...call })).status, 409);
  const loaded = await (await post('a', { id, op: 'load', version })).json();
  assert.equal(loaded.state.leads.length, 1);
  assert.deepEqual(await (await post('a', { id, op: 'load', version: loaded.version })).json(), {
    unchanged: true
  });
});
test('rejects a redirect without forwarding signatures or caller information', async () => {
  const { post } = fixture();
  let count = 0;
  const r = await post('a', { op: 'list' }, 'https://desk.invalid', async (u, o) => {
    count++;
    assert.equal(o.redirect, 'manual');
    return Response.redirect('https://other.invalid/', 307);
  });
  assert.equal(r.status, 502);
  assert.equal(count, 1);
  assert.equal(r.headers.get('location'), null);
});
test('foreign origins and anonymous sessions rejected before storage', async () => {
  const { post } = fixture();
  assert.equal((await post('', { op: 'list' })).status, 401);
  assert.equal((await post('a', { op: 'list' }, 'https://wrong.invalid')).status, 403);
});
test('operator invites work once, then revoke takes effect on the next poll', async () => {
  const { post } = fixture(),
    create = await (await post('a', { op: 'create', name: 'Test' })).json();
  const inv = await (await post('a', { op: 'invite', id: create.id, version: 1 })).json();
  const other = await (await post('b', { op: 'join', code: inv.code })).json();
  assert.equal(other.owner, false);
  assert.equal(other.hook, '');
  assert.equal((await post('c', { op: 'join', code: inv.code })).status, 422);
  assert.equal((await post('a', { op: 'revoke', id: create.id, version: other.version })).status, 200);
  assert.equal((await post('b', { op: 'load', id: create.id, version: other.version })).status, 422);
});
test('an unanswered callback leaves the estimate open', () => {
  const s = workspace('Demo');
  perform(s, call, now);
  const lead = s.leads[0].id;
  perform(s, { op: 'outcome', lead, stage: 'estimate', amount: 51525, due: now + MIN }, now);
  perform(s, { op: 'outcome', lead, stage: 'retry', due: now + 60 * MIN, attempted: true }, now + MIN);
  assert.equal(totals(s, now + MIN).outstanding, 51525);
  perform(s, { op: 'outcome', lead, stage: 'booked' }, now + 2 * MIN);
  assert.equal(totals(s, now + 2 * MIN).outstanding, 0);
});
test('overlapping provider and file events count once and attach the summary', async () => {
  const s = workspace('Demo');
  perform(s, { op: 'batch', type: 'calls', rows: [{ ...call, kind: 'voicemail' }] }, now);
  await pull(s, line, now, async (u, o) => {
    assert.equal(o.redirect, 'manual');
    return Response.json({ calls: [provider], page: 1, total_pages: 1 });
  });
  assert.equal(s.leads[0].misses, 1);
  assert.equal(s.events.length, 1);
  assert.ok(s.leads[0].urgent);
});
test('incorrect number, redirect and partial pagination never commit a partial import', async () => {
  const s = workspace('Demo');
  for (const response of [
    Response.redirect('https://other.invalid'),
    Response.json({ calls: [{ ...provider, tracking_phone_number: '4045550199' }], page: 1, total_pages: 1 })
  ]) {
    await assert.rejects(() => pull(s, line, now, async () => response));
  }
  let page = 0;
  await assert.rejects(() =>
    pull(s, line, now, async () => Response.json({ calls: [provider], page: ++page, total_pages: 2 }))
  );
  assert.equal(s.events.length, 0);
});
test('invalid signature rejected, duplicate signed event safe', async () => {
  const s = workspace('Demo'),
    raw = JSON.stringify(provider);
  const mac = createHmac('sha256', line.key).update(raw).digest('base64');
  await assert.rejects(() => acceptHook(s, { line }, 'call', raw + ' ', mac, now));
  for (let i = 0; i < 2; i++) await acceptHook(s, { line }, 'call', raw, mac, now);
  assert.equal(s.events.length, 1);
});
test('connection failure preserves last success and signals an operator', async () => {
  const { env } = fixture(),
    location = await command(env, 'a', { op: 'create', name: 'Demo' });
  const response = await command(
    env,
    'a',
    { op: 'line', ...line, id: location.id, version: 1 },
    now,
    async () => Response.json({ calls: [provider], page: 1, total_pages: 1 })
  );
  assert.ok(!JSON.stringify(response).includes(line.token));
  await tick(env, now + 7 * MIN, async () => new Response('', { status: 503 }));
  const r = await command(env, 'a', { op: 'load', id: location.id });
  assert.match(r.state.syncIssue, /failed/);
  assert.equal(r.state.leads.length, 1);
});
test('bulk matching holds ambiguous jobs and prevents duplicate invoice links', () => {
  const s = workspace('Demo');
  perform(
    s,
    { op: 'batch', type: 'calls', rows: [call, { ...call, name: 'Someone Else', at: now - 5000 }] },
    now
  );
  const job = { ...call, id: 'J1', at: now, updated: now, status: 'booked' };
  perform(s, { op: 'batch', type: 'jobs', rows: [job] }, now);
  assert.equal(s.leads.length, 2);
  assert.ok(s.leads.every((l) => l.stage === 'review'));
  perform(s, { op: 'outcome', lead: s.leads[0].id, stage: 'link', job: 'J1' }, now);
  assert.equal(s.leads[0].stage, 'booked');
  assert.equal(s.leads[1].options.length, 0);
});
