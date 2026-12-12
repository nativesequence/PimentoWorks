import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  workspace,
  perform,
  addEvent,
  totals,
  MIN,
  DAY,
  readyNow,
  held
} from '../callback-desk/recovery-core.js';
import { audit, auditFile, fileWorkspace, bounds, project } from '../callback-desk/recovery-audit.js';
import { nextMorning, dayPlan } from '../callback-desk/recovery-tools.js';
const now = Date.parse('2026-12-09T15:00:00Z'),
  c = { phone: '4045550141', name: 'A Example', service: 'Install', at: now };
const base = () => {
  const s = workspace('Demo Data');
  perform(s, { op: 'add', ...c }, now);
  return s;
};
test('same-minute duplicate entry blocks while a later miss stays in the same inquiry', () => {
  const s = base();
  assert.throws(
    () => perform(s, { op: 'add', ...c, phone: '+1 (404) 555-0141', at: now + 5000 }, now + 5000),
    /already/
  );
  perform(s, { op: 'add', ...c, at: now + MIN }, now + MIN);
  assert.equal(s.leads.length, 1);
  assert.equal(s.leads[0].misses, 2);
  assert.equal(s.events.length, 2);
});
test('answered correction and replay update the call count, inquiry and audit', () => {
  const s = workspace('Demo Data'),
    row = { ...c, id: 'cr:42', kind: 'voicemail' };
  const l = addEvent(s, row, now);
  for (let i = 0; i < 2; i++) addEvent(s, { ...row, kind: 'answered' }, now + MIN);
  assert.equal(l.misses, 0);
  assert.equal(l.voicemail, false);
  assert.equal(l.stage, 'review');
  assert.equal(totals(s, now + MIN).missed, 0);
  const a = audit(s, now + MIN, '7');
  assert.equal(a.inbound, 1);
  assert.equal(a.inquiries.length, 0);
  addEvent(s, row, now + 2 * MIN);
  assert.equal(l.misses, 1);
});
test('new miss after first callback creates a new follow-up obligation', () => {
  const s = base(),
    l = s.leads[0];
  perform(s, { op: 'outcome', lead: l.id, stage: 'retry', attempted: true, due: now + 60 * MIN }, now + MIN);
  addEvent(s, { ...c, at: now + 10 * MIN }, now + 10 * MIN);
  assert.equal(readyNow(l, now + 10 * MIN), true);
  assert.deepEqual(totals(s, now + 10 * MIN).unresolved, [l]);
  assert.equal(audit(s, now + 10 * MIN, '7').rows.pending.length, 1);
});
test('a repeat inside the period counts even when first contact falls outside', () => {
  const s = base();
  addEvent(s, { ...c, at: now + 2 * MIN }, now + 2 * MIN);
  const t = totals(s, now + 7 * DAY + MIN);
  assert.equal(t.window.length, 0);
  assert.equal(t.missed, 1);
  assert.equal(t.missedInquiries.length, 1);
  assert.equal(t.unresolved.length, 1);
});
test('last month includes the first minute, excludes the next month and respects January rollover', () => {
  const stamp = new Date(2027, 0, 16).getTime(),
    range = bounds(stamp, 'month');
  assert.equal(range.start, new Date(2026, 11, 1).getTime());
  assert.equal(range.end, new Date(2027, 0, 1).getTime());
  const s = workspace('Demo Data');
  for (const at of [range.start - 1, range.start, range.end - 1, range.end]) addEvent(s, { ...c, at }, stamp);
  assert.equal(audit(s, stamp, 'month').missed, 2);
});
test('scheduling and changing the time protects promises and does not record an attempt', () => {
  const s = base(),
    l = s.leads[0],
    due = now + MIN * 30;
  perform(s, { op: 'schedule', lead: l.id, due }, now);
  perform(s, { op: 'schedule', lead: l.id, due: due + MIN }, now);
  addEvent(s, { ...c, at: now + MIN }, now + MIN);
  assert.equal(l.attempts, 0);
  assert.equal(readyNow(l, due), false);
  assert.throws(() => perform(s, { op: 'reserve', holder: 'test', lead: l.id }, due), /no longer due/);
  assert.equal(audit(s, due, '7').rows.pending.length, 0);
  assert.equal(readyNow(l, due + MIN), true);
  assert.equal(dayPlan(s, due + MIN).overdue.length, 1);
  assert.throws(() => perform(s, { op: 'schedule', lead: l.id, due }, due + MIN), /future/);
});
test('scheduled estimates retain value and cannot become missed-call opportunity', () => {
  const s = base(),
    l = s.leads[0];
  perform(s, { op: 'outcome', lead: l.id, stage: 'estimate', amount: 85000, due: now + DAY }, now);
  perform(s, { op: 'schedule', lead: l.id, due: now + 2 * DAY }, now);
  assert.equal(dayPlan(s, now).estimates[0].amount, 85000);
  assert.equal(audit(s, now, '7').rows.pending.length, 0);
});
test('morning briefing crosses midnight and next local morning is 9 AM', () => {
  const date = new Date(2026, 2, 7, 20),
    am = nextMorning(date.getTime());
  assert.equal(new Date(am).getHours(), 9);
  assert.equal(new Date(am).getDate(), 8);
  const s = workspace('Demo Data');
  addEvent(s, { ...c, at: date.getTime() }, am);
  assert.deepEqual(dayPlan(s, am).overnight, s.leads);
});
test('reservations expire, cannot be stolen or released by another holder, and clear on booking', () => {
  const s = base(),
    l = s.leads[0],
    req = { op: 'reserve', holder: 'a', lead: l.id };
  perform(s, req, now);
  assert.ok(held(l, now));
  for (const op of ['reserve', 'release', 'schedule'])
    assert.throws(() => perform(s, { ...req, op, holder: 'b' }, now + MIN), /reserved/);
  perform(s, { ...req, holder: 'b' }, now + 10 * MIN);
  perform(s, { op: 'outcome', lead: l.id, stage: 'booked' }, now + 11 * MIN);
  assert.equal(held(l, now + 11 * MIN), false);
  assert.throws(() => perform(s, req, now + 12 * MIN), /no longer due/);
});
const calls =
  'Caller Phone,Caller Name,Service,Call Status,Start Time,Campaign\n4045550141,A Example,Install,Missed,2026-12-09T14:00:00Z,Ads\n4045550141,A Example,Install,Voicemail,2026-12-09T14:02:00Z,Ads\n4045550142,B Example,Repair,Missed,2026-12-09T14:05:00Z,Ads\n4045550143,C,Repair,Answered,2026-12-09T14:00:00Z,Maps';
const jobs =
  'id,phone,name,service,status,created_at,updated_at,invoice,amount_usd\nj1,4045550141,A Example,Install,completed,2026-12-09T14:10:00Z,2026-12-09T14:15:00Z,inv-1,985.75';
test('two-file audit reconciles invoices, separates calls from inquiries and skips answered calls', () => {
  const s = fileWorkspace(calls, jobs, now),
    a = audit(s, now, '7');
  assert.deepEqual(
    [
      a.inbound,
      a.missed,
      a.inquiries.length,
      a.repeat.length,
      a.rows.pending.length,
      a.rows.booked.length,
      a.dollars
    ],
    [4, 3, 2, 1, 1, 1, 98575]
  );
  assert.equal(Object.values(a.rows).flat().length, 2);
  assert.equal(a.ownerAmount, 0);
});
test('ambiguous job and later answer stay out of model, cancellation contributes no invoice', () => {
  const a = audit(fileWorkspace(calls, jobs.replace('A Example', 'A Other'), now), now, '7');
  assert.equal(a.rows.verify.length, 1);
  assert.equal(a.dollars, 0);
  const b = audit(fileWorkspace(calls, jobs.replace('completed', 'canceled'), now), now, '7');
  assert.equal(b.rows.closed.length, 1);
  assert.equal(b.dollars, 0);
  const later = audit(
    fileWorkspace(calls + '\n4045550142,B Example,Repair,Answered,2026-12-09T14:09:00Z,Ads', jobs, now),
    now,
    '7'
  );
  assert.equal(later.rows.verify.length, 1);
  assert.equal(later.rows.pending.length, 0);
});
test('file parser names invalid rows and rejects conflicting times or invoice values', () => {
  assert.throws(() => auditFile(calls.replace('Missed', 'Mystery'), 'calls', now), /row 2/);
  assert.throws(() => auditFile(calls.replace('14:02', '14:00'), 'calls', now), /row 3/);
  assert.throws(() => auditFile(jobs.replace('985.75', '-8'), 'jobs', now), /row 2/);
  assert.throws(() => auditFile(jobs.replace('inv-1', ''), 'jobs', now), /row 2/);
});
test('opportunity model handles cents, capacity, zero, bad inputs and original example', () => {
  assert.equal(project(24, '650', '35', '10').gross, 546000);
  assert.equal(project(24, '650.55', '35', '2').gross, 130110);
  assert.equal(project(10, '100', 20, 0).gross, 0);
  for (const v of [-3, 101, '', 'NaN']) assert.equal(project(10, 100, v, 10), null);
});
test('possible dispatch cancellation on a manual booking requires a human decision', () => {
  const s = base(),
    lead = s.leads[0].id;
  perform(s, { op: 'outcome', lead, stage: 'booked' }, now);
  perform(
    s,
    {
      op: 'batch',
      type: 'jobs',
      rows: [{ ...c, id: 'JOB', name: 'Different', updated: now, status: 'canceled' }]
    },
    now
  );
  assert.equal(s.leads[0].stage, 'review');
  assert.equal(totals(s, now).booked.length, 0);
  const same = structuredClone(s);
  perform(s, { op: 'outcome', lead, stage: 'link', job: 'JOB' }, now);
  assert.equal(s.leads[0].stage, 'canceled');
  perform(same, { op: 'outcome', lead, stage: 'dismiss', confirm: true }, now);
  assert.equal(same.leads[0].stage, 'booked');
  assert.equal(same.leads[0].options.length, 0);
});
test('a manually entered missed call also present in the file counts once', () => {
  const s = base();
  perform(s, { op: 'batch', type: 'calls', rows: [{ ...c, kind: 'missed' }] }, now);
  assert.equal(totals(s, now).missed, 1);
});
