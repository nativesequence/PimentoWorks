import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convert, parseFile, suggest, timeOf } from '../callback-desk/files.js';
import { casesFor, emptyDesk, reconcile, recordAction, report, minute, day } from '../callback-desk/desk.js';
import { details, queueShell } from '../callback-desk/view.js';
import { sample } from '../callback-desk/sample.js';

const now = new Date('2026-04-08T12:00:00Z').valueOf();
const caller = { phone: '4045550100', name: 'Casey James', service: 'No heat' };
const call = { ...caller, id: 'call1', status: 'missed', at: now - 50 * minute };
const job = { ...caller, id: 'job1', status: 'booked', at: now - 5 * minute };
const load = (calls, jobs = []) => reconcile(emptyDesk('Test'), calls, jobs, { at: now, through: now });
const compare = (calls, jobs = []) => casesFor(load(calls, jobs), now);

test('CSV handles quoted commas, escaped quotes, BOM, multiline fields, time zones and outbound rows', () => {
  const data = parseFile(
    '\uFEFFCaller Number,Call Time,Answered,Name,Direction\r\n"+1 (404) 555-0100",2026-04-08T08:00:00-04:00,no,"James, ""Casey""\nJr.",Inbound\r\nblocked,unknown,no,Staff,Outbound'
  );
  const result = convert(data, 'calls', suggest(data.headers, 'calls'));
  assert.deepEqual(result.errors, []);
  assert.equal(result.outbound, 1);
  assert.equal(result.records[0].name, 'James, "Casey"\nJr.');
  assert.equal(result.records[0].phone, caller.phone);
  assert.equal(result.records[0].at, now);
  assert.equal(result.records[0].status, 'missed');
  assert.equal(timeOf('04/08/2026 12:30 AM'), new Date(2026, 3, 8, 0, 30).valueOf());
  assert.ok(Number.isNaN(timeOf('02/30/2026 8:23 PM')));
});

test('Invalid records and ambiguous results are surfaced before an import', () => {
  assert.throws(() => parseFile('a,b\n"broken'), /quote/);
  const data = parseFile(
    'Phone,Timestamp,Status\n4045550100,2026-04-08 10:10,answered\n4045550100,2026-04-08 10:10,missed\n4045550100,2026-04-08 10:13,unknown\n,2026-04-08 10:16,voicemail'
  );
  const parsed = convert(data, 'calls', suggest(data.headers, 'calls'));
  assert.equal(parsed.errors.length, 3);
  const file = parseFile('Job ID,Customer Phone,Booked At,Status\n1,4045550100,2026-04-08,pending');
  const result = convert(file, 'jobs', suggest(file.headers, 'jobs'));
  assert.equal(result.records[0].status, 'uncertain');
  assert.equal(result.records[0].dateOnly, true);
});

test('Overlapping files preserve the callback, assignments and history without double counting', () => {
  const first = load([call]);
  const edited = recordAction(
    first,
    casesFor(first, now)[0],
    { owner: 'Mae', label: 'Assigned' },
    now - 20 * minute
  );
  const repeated = { ...call, id: 'later', at: now - 10 * minute };
  const second = reconcile(edited, [call, repeated], [], { at: now, through: now });
  assert.equal(second.imports.at(-1).newCalls, 1);
  const items = casesFor(second, now);
  assert.equal(items.length, 1);
  assert.equal(items[0].misses.length, 2);
  assert.equal(items[0].owner, 'Mae');
  assert.equal(items[0].history.length, 1);
  assert.equal(items[0].lane, 'queue');
  assert.throws(() => reconcile(second, [call], [], { through: now - 1 }), /current/);
  assert.throws(() => reconcile(second, [{ ...call, status: 'answered' }], [], { through: now }), /changed/);
});

test('Clear bookings, cancellations and completion revisions suppress follow-up', () => {
  const booked = load([call], [job]);
  assert.equal(casesFor(booked, now)[0].status, 'booked');
  for (const status of ['completed', 'canceled']) {
    const after = reconcile(booked, [call], [{ ...job, status }], { at: now, through: now });
    const [item] = casesFor(after, now);
    assert.equal(item.status, status);
    assert.equal(item.lane, 'closed');
    assert.equal(after.jobs.length, 1);
    assert.equal(item.job.id, job.id);
  }
});

test('Shared phone numbers, date-only bookings and ambiguous matches require review', () => {
  for (const change of [
    { dateOnly: true },
    { name: 'Someone else' },
    { service: '' },
    { at: call.at - 1 },
    { status: 'uncertain' }
  ]) {
    assert.equal(compare([call], [{ ...job, ...change }])[0].lane, 'review');
  }
  assert.equal(compare([call, { ...call, id: 'answer', status: 'answered', at: now - 1 }])[0].lane, 'review');
  const shared = [call, { ...call, id: 'another', name: 'Other name', at: now - 20 * minute }];
  assert.ok(compare(shared).every((i) => i.lane === 'review'));
  assert.ok(compare(shared, [job]).every((i) => i.lane === 'review'));
  const source = load(shared, [job]);
  const chosen = recordAction(
    source,
    casesFor(source, now)[0],
    { status: 'booked', job: job.id, label: 'Matched' },
    now
  );
  const [first, second] = casesFor(chosen, now);
  assert.equal(first.status, 'booked');
  assert.equal(second.options[0].taken, true);
  assert.throws(() => recordAction(chosen, second, { status: 'booked', job: job.id }, now), /Recheck/);
});

test('A manual check expires when dispatch is stale, and new evidence supersedes clearance', () => {
  const old = load([call]);
  const at = now + 2 * day;
  const [stale] = casesFor(old, at);
  assert.equal(stale.lane, 'review');
  const cleared = recordAction(old, stale, { label: 'Checked', status: 'ready', owner: 'Mae' }, at);
  assert.equal(casesFor(cleared, at)[0].lane, 'queue');
  assert.equal(casesFor(cleared, at + 61 * minute)[0].lane, 'review');
  const booked = reconcile(cleared, [call], [job], { at, through: at });
  assert.equal(casesFor(booked, at)[0].status, 'booked');
});

test('Manual confirmations follow the linked job as its dispatch status changes', () => {
  const different = { ...job, name: 'Other name' };
  const first = load([call], [different]);
  const accepted = recordAction(
    first,
    casesFor(first, now)[0],
    { label: 'Matched', status: 'booked', job: job.id },
    now
  );
  const update = reconcile(accepted, [call], [{ ...different, status: 'canceled' }], { at: now, through: now });
  assert.equal(casesFor(update, now)[0].status, 'canceled');
});

test('Demo mode disables dialing, review has no dial link, and imported content stays inert', () => {
  const items = casesFor(sample(now), now);
  assert.equal(items.length, 24);
  assert.ok(queueShell(items, { lane: 'queue', query: '' }).includes('Callbacks'));
  const [item] = compare([{ ...call, name: '=1+1', service: '<img onerror="bad">' }]);
  assert.match(report([item], false), /"'=1\+1"/);
  assert.doesNotMatch(details(item, now, true), /tel:|<img/);
  assert.match(details(item, now, false), /tel:\+14045550100/);
  assert.doesNotMatch(
    details(
      items.find((i) => i.lane === 'review'),
      now,
      false
    ),
    /tel:/
  );
});
