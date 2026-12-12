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
test('two devices contend for one reservation, including a stale write and a forged holder', async () => {
  const { env } = fixture();
  const first = await command(env, 'owner', { op: 'create', name: 'Demo Data' });
  const location = await command(env, 'owner', { ...call, id: first.id, version: 1 }, now);
  const lead = location.state.leads[0].id;
  const req = { op: 'reserve', id: first.id, version: location.version, lead, tab: crypto.randomUUID() };
  const other = { ...req, tab: crypto.randomUUID() };
  const result = await Promise.allSettled([req, other].map((c) => command(env, 'owner', c, now)));
  assert.equal(result.filter((r) => r.status === 'fulfilled').length, 1);
  const saved = result.find((r) => r.status === 'fulfilled').value;
  const loser = result[0].status === 'fulfilled' ? other : req;
  const retry = { ...loser, holder: saved.state.leads[0].reservation.holder, version: saved.version };
  await assert.rejects(() => command(env, 'owner', retry, now + MIN), /reserved/);
  await assert.rejects(() => command(env, 'someone else', retry, now + MIN), /unavailable/);
  const take = await command(env, 'owner', retry, now + 11 * MIN);
  assert.equal(take.version, saved.version + 1);
});
test('large location reads, writes, listings, alerts and operator joins survive compressed storage', async () => {
  const { env, db } = fixture();
  let r = await command(env, 'owner', { op: 'create', name: 'Demo Data' });
  const { id } = r;
  for (let n = 0; n < 6; n++) {
    const rows = Array.from({ length: 500 }, (_, i) => ({
      ...call,
      phone: String(4045550000 + n * 500 + i),
      kind: 'missed',
      source: 'Business line'
    }));
    r = await command(env, 'owner', { op: 'batch', id, version: r.version, rows, type: 'calls' }, now);
  }
  assert.ok(Buffer.byteLength(JSON.stringify(r.state)) > 1450000);
  const raw = db.prepare('SELECT state FROM locations WHERE id=?').get(id).state;
  assert.ok(raw.startsWith('gz1:'));
  assert.ok(Buffer.byteLength(raw) < 1450000);
  assert.equal((await command(env, 'owner', { op: 'list' }, now)).locations[0].due, 3000);
  await tick(env, now);
  const inv = await command(env, 'owner', { op: 'invite', id, version: r.version }, now);
  const op = await command(env, 'operator', { op: 'join', code: inv.code }, now);
  assert.equal(op.state.leads.length, 3000);
  await command(
    env,
    'operator',
    { op: 'schedule', id, version: op.version, lead: op.state.leads[0].id, due: now + 30 * MIN },
    now
  );
  const fresh = await command(env, 'owner', { op: 'load', id }, now);
  assert.equal(fresh.state.leads[0].scheduled, true);
  assert.equal(fresh.state.leads[0].attempts, 0);
  assert.equal(fresh.state.events.length, 3000);
});
import { syncConnection } from '../tools/recovery/connect.mjs';
import { save, getRow, alertKey } from '../tools/recovery/service.mjs';
import { DAY, addEvent } from '../callback-desk/recovery-core.js';
import {
  hoursOf,
  localParts,
  nextOpening,
  insights,
  action12,
  weeklyReport,
  watchList,
  keepDays,
  captureFields
} from '../callback-desk/insights.js';
import { protect, unprotect, makePDF } from '../tools/recovery/phone/assist.js';
const commands =
  (env, user, r, t = now) =>
  (c) =>
    command(env, user, { id: r.id, version: r.version, ...c }, t);
test('single-use named roles stay isolated, guard financial settings, and revoke assignments', async () => {
  const { env } = fixture();
  const start = await command(env, 'owner', { op: 'create', name: 'Demo Data' }, now);
  let r = await commands(env, 'owner', start)(call);
  const id = r.id,
    lead = r.state.leads[0].id;
  for (const [role, label] of [
    ['operator', 'Taylor'],
    ['viewer', 'Sam']
  ]) {
    r = await commands(env, 'owner', r)({ op: 'teamAdd', role, label });
    const code = r.code;
    r = await command(env, label, { op: 'join', code }, now);
    assert.equal(r.role, role);
    assert.equal(r.me, label);
    assert.equal(r.hook, '');
    await assert.rejects(() => command(env, 'other', { op: 'join', code }, now), /expired/);
    await assert.rejects(
      () => commands(env, label, r)({ op: 'preferences', daysKept: 30 }),
      /owner|Read-only/
    );
    await assert.rejects(() => commands(env, label, r)({ op: 'backups' }), /owner|Read-only/);
    if (role === 'viewer')
      await assert.rejects(
        () => commands(env, label, r)({ op: 'assign', lead, assignee: 'Taylor' }),
        /Read-only/
      );
    else r = await commands(env, label, r)({ op: 'assign', lead, assignee: 'Taylor' });
  }
  assert.equal(r.state.leads[0].assignee, 'Taylor');
  r = await commands(env, 'owner', r)({ op: 'teamRemove', label: 'Taylor' });
  assert.equal(r.state.leads[0].assignee, undefined);
  await assert.rejects(() => command(env, 'Taylor', { op: 'load', id }, now), /unavailable/);
  assert.equal((await command(env, 'Sam', { op: 'list' }, now)).locations.length, 1);
  await assert.rejects(() => commands(env, 'owner', r)({ op: 'offboard', confirm: 'no' }), /confirm/);
  r = await commands(env, 'owner', r)({ op: 'offboard', confirm: r.state.name });
  assert.equal((await command(env, 'Sam', { op: 'list' }, now)).locations.length, 0);
  await assert.rejects(() => commands(env, 'owner', r)(call), /Resume/);
  r = await commands(env, 'owner', r)({ op: 'resume' });
  assert.equal(r.state.paused, false);
});
test('daily snapshot restore preserves current permissions and settings, clears reservations and saves safety copy', async () => {
  const { env } = fixture();
  let r = await command(env, 'u', { op: 'create', name: 'Demo Data' }, now);
  r = await commands(env, 'u', r)(call);
  r = await commands(env, 'u', r)({ op: 'reserve', lead: r.state.leads[0].id, tab: crypto.randomUUID() });
  await tick(env, now + MIN);
  r = await command(env, 'u', { op: 'load', id: r.id });
  const data = await commands(env, 'u', r, now + MIN)({ op: 'backups' });
  assert.equal(data.backups.length, 1);
  r = await commands(env, 'u', r)({ op: 'preferences', delay: 30 });
  r = await commands(env, 'u', r)({ ...call, phone: '4045550198' });
  r = await commands(env, 'u', r, now + 2 * MIN)({ op: 'restore', at: data.backups[0].at, confirm: true });
  assert.equal(r.state.leads.length, 1);
  assert.equal(r.state.prefs.delay, 30);
  assert.equal(r.state.leads[0].reservation, undefined);
  assert.equal((await commands(env, 'u', r, now + 2 * MIN)({ op: 'backups' })).backups.length, 2);
  await assert.rejects(
    () => commands(env, 'u', r, now + 10 * DAY)({ op: 'restore', at: now + MIN, confirm: true }),
    /seven days/
  );
});
test('large high entropy state crosses multiple D1 segments, remains readable and retains a restorable copy', async () => {
  const { env, db } = fixture();
  const r = await command(env, 'x', { op: 'create', name: 'Demo Data' });
  const row = await getRow(env, r.id, 'x');
  const data = { ...r.state, customers: [{ id: 'sample', name: randomBytes(1400000).toString('base64') }] };
  await save(env, row, data);
  assert.ok(db.prepare('SELECT count(*) AS n FROM segments').get().n > 1);
  const out = await command(env, 'x', { id: r.id, op: 'load' });
  assert.equal(out.state.customers[0].name.length, data.customers[0].name.length);
  await commands(env, 'x', out)({ op: 'snapshot' });
  await save(env, row, r.state);
  const restored = await commands(env, 'x', row, now + MIN)({ op: 'restore', at: now, confirm: true });
  assert.ok(data.customers[0].name === restored.state.customers[0].name);
});
test('schedule respects weekend, holiday, calendar conflicts and local Friday digest', () => {
  const s = workspace('Demo Data');
  const friday = Date.parse('2026-12-11T21:00:00Z');
  action12(s, { op: 'preferences', holidays: ['2026-12-14'], quiet: true }, friday);
  const opening = Date.parse('2026-12-15T13:00:00Z');
  s.availability = [{ start: opening, end: opening + 30 * MIN }];
  assert.equal(nextOpening(s, friday + 2 * 60 * MIN), opening + 30 * MIN);
  assert.ok(weeklyReport(s, friday));
  assert.equal(weeklyReport(s, friday + MIN), false);
  assert.equal(localParts(friday, hoursOf(s).zone).hour, 16);
  assert.ok(alertKey(s, friday));
  assert.equal(alertKey(s, friday + 2 * 60 * MIN), '');
  assert.throws(() => action12(s, { op: 'preferences', zone: 'bad/zone' }, now), /zone/);
  assert.throws(() => action12(s, { op: 'preferences', holidays: ['2026-02-30'] }, now), /holiday/);
});
test('estimates move across 48 hours, 7 and 14 days and reset on an actual attempt', () => {
  const s = workspace('Demo Data');
  action12(s, call, now);
  const lead = s.leads[0].id;
  action12(s, { op: 'outcome', lead, stage: 'estimate', amount: 50000, due: now + DAY }, now);
  assert.deepEqual(
    [1, 2, 7, 14].map((d) => watchList(s, now + d * DAY)[0].level),
    [0, 2, 7, 14]
  );
  action12(s, { op: 'outcome', lead, stage: 'retry', attempted: true, due: now + 16 * DAY }, now + 15 * DAY);
  assert.equal(watchList(s, now + 15 * DAY)[0].level, 0);
  action12(s, { op: 'outcome', lead, stage: 'declined', lostReason: 'Price' }, now + 16 * DAY);
  assert.equal(insights(s, now + 16 * DAY, 30).losses[0][0], 'Price');
  keepDays(s, now + 17 * DAY);
  assert.equal(s.leads.length, 0);
  assert.equal(s.events.length, 0);
});
test('recovery math separates booked, invoiced, paid, confirmed and spending', () => {
  const s = workspace('Demo Data');
  assert.equal(insights(s, now).score, null);
  action12(s, { ...call, source: 'Google Ads' }, now);
  const lead = s.leads[0].id;
  action12(s, { op: 'outcome', stage: 'booked', lead, attempted: true }, now);
  assert.equal(insights(s, now).recovered.length, 0);
  action12(s, { op: 'outcome', stage: 'completed', amount: 22000, lead }, now);
  assert.throws(() => action12(s, { op: 'evidence', lead, confirm: true }, now), /Describe/);
  assert.throws(() => action12(s, { op: 'evidence', lead, amount: 22001 }, now), /amount/);
  action12(s, { op: 'evidence', lead, amount: 11000, confirm: true, note: 'Customer confirmed' }, now);
  for (const amount of [1200, 3000]) action12(s, { op: 'spend', source: 'Google Ads', at: now, amount }, now);
  action12(s, { op: 'preferences', margin: 45 }, now);
  const r = insights(s, now);
  assert.equal(r.sources[0].roi, 65);
  assert.equal(r.t.invoiced, 0);
  assert.equal(r.collected, 11000);
  assert.equal(r.recovered.length, 1);
  assert.equal(r.sources[0].spend, 3000);
  assert.equal(r.heat.flat().flat().length, 1);
  assert.ok(r.score >= 0 && r.score <= 100);
});
test('smart capture distinguishes multiple numbers and encrypted drafts are tamper resistant', async () => {
  const text = 'This is Alex Reed. Call 404-555-0118 about a drain. 404.555.0118 and 404-555-0119.';
  const record = captureFields(text);
  assert.deepEqual(record.numbers, ['4045550118', '4045550119']);
  assert.equal(record.name, 'Alex Reed');
  assert.equal(record.service, 'a drain');
  const pass = 'sample phrase for testing';
  const data = await protect(text, pass, 'key1');
  assert.ok(!data.includes('Reed'));
  assert.equal(await unprotect(data, pass, 'key1'), text);
  await assert.rejects(() => unprotect(data, pass, 'key2'), /unlock/);
  await assert.rejects(() => unprotect(data, 'incorrect password', 'key1'), /unlock/);
});
test('PDF offsets, demo label and special characters survive export', async () => {
  const pdf = await makePDF('Owner report', 'Demo Data', 'Example (a)', [['Misses', 5]], ['Check dispatch']);
  const raw = await pdf.text();
  assert.ok(raw.startsWith('%PDF-1.4'));
  assert.match(raw, /Demo Data/);
  assert.equal(raw.slice(+raw.split('startxref\n')[1].split('\n')[0], -1).slice(0, 4), 'xref');
});
const link = { token: 'demo-token-only', key: 'demo-key', account: '12345', auto: true };
const start = new Date(now).toISOString();
const reply = (body) => async (url, opts) => {
  assert.equal(opts.redirect, 'manual');
  assert.ok(url.startsWith('https://'));
  assert.ok(!url.includes(link.token));
  return Response.json(body);
};
test('Twilio, CSV and CallRail events deduplicate while distinct calls remain separate', async () => {
  const s = workspace('Demo Data');
  const record = {
    sid: 'CA1',
    start_time: start,
    from: call.phone,
    to: line.number,
    status: 'no-answer',
    direction: 'inbound'
  };
  action12(s, { op: 'batch', type: 'calls', rows: [{ phone: call.phone, kind: 'missed', at: now }] }, now);
  const out = await syncConnection(
    s,
    'twilio',
    { ...link, account: 'AC' + '1'.repeat(32), scope: line.number },
    now,
    reply({ calls: [record, { ...record, status: 'completed', sid: 'CA2' }] })
  );
  addEvent(out, { ...call, id: 'cr:c1', kind: 'missed' }, now);
  assert.equal(out.connections.twilio.count, 1);
  assert.equal(out.events.length, 1);
  addEvent(out, { ...call, id: 'cr:c2', at: now + 1, kind: 'missed' }, now);
  assert.equal(out.events.length, 2);
});
test('Jobber imports directory and outstanding estimates for human linking', async () => {
  const s = workspace('Demo Data');
  action12(s, call, now);
  const client = { id: 'customer', phones: [{ number: call.phone, primary: true }], name: call.name };
  const out = await syncConnection(
    s,
    'jobber',
    link,
    now,
    reply({
      data: {
        clients: { nodes: [client] },
        jobs: { nodes: [] },
        quotes: {
          nodes: [
            {
              client,
              id: 'q1',
              title: 'Heating',
              createdAt: start,
              quoteStatus: 'awaiting_response',
              amounts: { total: 650 }
            }
          ]
        }
      }
    })
  );
  assert.equal(out.quotes[0].amount, 65000);
  assert.equal(out.customers.length, 1);
  action12(out, { op: 'quote', idQuote: 'jobber:q1', lead: out.leads[0].id, confirm: true }, now);
  assert.equal(out.leads[0].stage, 'estimate');
});
test('Housecall Pro and QuickBooks reconcile an invoice using payment line evidence, not balance alone', async () => {
  const s = workspace('Demo Data');
  action12(s, call, now);
  const job = {
    id: 'a',
    created_at: start,
    updated_at: start,
    customer: { id: 'c', mobile_number: call.phone, first_name: 'Demo', last_name: 'Caller' },
    description: call.service,
    work_status: 'completed',
    invoice_number: '1',
    total_amount: 40000
  };
  const out = await syncConnection(s, 'housecall', link, now, async (url) =>
    Response.json(url.includes('/jobs') ? { jobs: [job] } : { estimates: [] })
  );
  assert.equal(out.leads[0].invoice.amount, 40000);
  const ref = { value: 'test' };
  const mock = (n) => async (url) =>
    Response.json({
      QueryResponse: url.includes('Invoice')
        ? { Invoice: [{ DocNumber: '1', Id: 'ii', CustomerRef: ref, TotalAmt: 400, Balance: 200 }] }
        : {
            Payment: [
              {
                Id: 'p',
                CustomerRef: ref,
                TotalAmt: 200,
                Line: [{ Amount: n, LinkedTxn: [{ TxnId: 'ii', TxnType: 'Invoice' }] }]
              }
            ]
          }
    });
  const paid = await syncConnection(out, 'quickbooks', link, now, mock(200));
  assert.equal(insights(paid, now).verified, 20000);
  const conflict = await syncConnection(paid, 'quickbooks', link, now, mock(150));
  assert.equal(insights(conflict, now).paidCount, 0);
});
test('ServiceTitan protects uncertain dispatch matches and reads invoice evidence', async () => {
  const s = workspace('Demo Data');
  action12(s, call, now);
  const out = await syncConnection(s, 'titan', link, now, async (url) =>
    Response.json(
      url.includes('/jobs')
        ? {
            data: [
              {
                id: 3,
                customerId: 2,
                invoiceId: 1,
                jobStatus: 'Completed',
                createdOn: start,
                modifiedOn: start
              }
            ]
          }
        : url.includes('/contacts')
          ? { data: [{ type: 'MobilePhone', value: call.phone }] }
          : { number: '42', total: 200 }
    )
  );
  assert.equal(out.leads[0].stage, 'review');
  assert.equal(out.jobs[0].amount, 20000);
});
test('Google Ads costs link once and Calendar saves busy intervals without titles', async () => {
  const s = workspace('Demo Data');
  action12(s, { ...call, source: 'Google Ads' }, now);
  const mock = reply([
    {
      results: [
        {
          customer: { currencyCode: 'USD', timeZone: 'America/New_York' },
          segments: { date: '2026-12-10' },
          metrics: { costMicros: 42000000 }
        }
      ]
    }
  ]);
  let r = await syncConnection(s, 'ads', link, now, mock);
  r = await syncConnection(r, 'ads', link, now, mock);
  assert.equal(insights(r, now).sources[0].spend, 4200);
  r = await syncConnection(
    r,
    'calendar',
    { ...link, account: 'primary' },
    now,
    reply({
      calendars: { primary: { busy: [{ start, end: new Date(now + MIN).toISOString(), title: 'private' }] } }
    })
  );
  assert.deepEqual(r.availability, [{ start: now, end: now + MIN }]);
});
test('credential encryption, automatic refresh failure, disconnect and no redirect', async () => {
  const { env, db } = fixture();
  let r = await command(env, 'owner', { op: 'create', name: 'Demo Data' }, now);
  r = await command(
    env,
    'owner',
    { ...link, id: r.id, version: 1, op: 'integration', provider: 'calendar', mode: 'connect' },
    now,
    reply({ calendars: { 12345: { busy: [] } } })
  );
  assert.ok(!JSON.stringify(r).includes(link.token));
  assert.ok(!db.prepare('SELECT config FROM locations').get().config.includes(link.token));
  await tick(env, now + 16 * MIN, async () => new Response('', { status: 401 }));
  r = await command(env, 'owner', { op: 'load', id: r.id });
  assert.match(r.state.connections.calendar.error, /401/);
  r = await commands(env, 'owner', r)({ op: 'integration', mode: 'remove', provider: 'calendar' });
  assert.deepEqual(r.state.connections, {});
});
test('Stripe accepts only test mode and binds a portal to the completed subscription at this location', async () => {
  const { env } = fixture();
  let r = await command(env, 'owner', { op: 'create', name: 'Demo Data' }, now);
  const pay = (mode, data) =>
    command(env, 'owner', { op: 'billing', mode, id: r.id, version: r.version }, now, reply(data));
  env.STRIPE_PRICE_ID = 'price_demo';
  env.STRIPE_TEST_KEY = 'invalid';
  await assert.rejects(() => pay('checkout', {}), /test credentials/);
  env.STRIPE_TEST_KEY = 'sk_test_demo';
  r = await pay('checkout', {
    id: 'cs_test_sample',
    url: 'https://checkout.stripe.com/test',
    livemode: false
  });
  assert.equal(r.state.billing, 'pending');
  await assert.rejects(
    () => pay('status', { status: 'complete', client_reference_id: 'other' }),
    /test account/
  );
  r = await pay('status', {
    status: 'complete',
    client_reference_id: r.id,
    subscription: { id: 'sub_test', status: 'active' },
    customer: 'cus_test'
  });
  assert.equal(r.state.billing, 'active');
  r = await pay('portal', { url: 'https://billing.stripe.com/p/session/test' });
  assert.ok(r.redirect.includes('stripe.com/'));
});
test('the operations index reflects current booked revenue, guarded writes and rollback to an empty queue', async () => {
  const { env, db } = fixture();
  const user = 'team';
  let r = await command(env, user, { op: 'create', name: 'Demo Data' }, now);
  await commands(env, user, r)({ op: 'snapshot' });
  r = await commands(env, user, r)(call);
  const request = {
    op: 'batch',
    type: 'jobs',
    rows: [{ id: 'j1', ...call, status: 'completed', updated: now, invoice: 'I1', amount: 20000 }]
  };
  r = await commands(env, user, r)(request);
  await assert.rejects(() => commands(env, user, r)({ ...call, version: 1 }), /newer update/);
  const list = async () => (await command(env, user, { op: 'list' }, now)).locations[0];
  const first = await list();
  assert.equal(first.amount, 20000);
  assert.equal(first.booked, 1);
  assert.ok(!JSON.stringify(first).includes(call.phone));
  r = await commands(env, user, r, now + MIN)({ op: 'restore', at: now, confirm: true });
  assert.equal((await list()).booked, 0);
  assert.equal(db.prepare('SELECT count(*) AS n FROM inquiry_index').get().n, 0);
});
