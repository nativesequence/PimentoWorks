import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addCall,
  applyOutcome,
  businessLog,
  mergeLine,
  ownerCard,
  ownerDesk,
  reminderFile
} from '../callback-desk/owner.js';
import { casesFor, minute, day } from '../callback-desk/desk.js';
import { localInput } from '../callback-desk/view.js';
import { newLine } from '../callback-desk/line.js';

const now = new Date(2026, 4, 11, 12, 0).valueOf();
const fields = {
  phone: '(404) 555-0111',
  name: 'Anne',
  service: 'Water heater',
  source: '',
  notes: 'Leak',
  at: localInput(now - 15 * minute)
};
const start = () => addCall(ownerDesk('Trial'), fields, now).desk;
const first = (desk, at = now) => casesFor(desk, at)[0];

test('An empty solo list supports a phone number alone, validation and same-minute deduplication', () => {
  const added = addCall(ownerDesk('Solo'), { ...fields, name: '', service: '', notes: '' }, now);
  assert.equal(added.lane, 'queue');
  assert.equal(first(added.desk).owner, 'Owner');
  assert.equal(added.desk.imports.length, 0);
  assert.throws(() => addCall(added.desk, fields, now), /already on file/);
  assert.throws(() => addCall(added.desk, { ...fields, phone: 'blocked' }, now), /US caller/);
  assert.throws(() => addCall(added.desk, { ...fields, at: localInput(now + minute) }, now), /past/);
  assert.match(ownerCard(first(added.desk), now, false), /tel:\+14045550111/);
  assert.doesNotMatch(ownerCard(first(added.desk), now, true), /tel:/);
});

test('The estimate follow-up survives overnight and a calendar reminder keeps the caller private', () => {
  const initial = start();
  const when = localInput(now + 2 * day);
  const next = applyOutcome(initial, first(initial), 'estimate', { when, notes: 'Quoted' }, now);
  const item = first(next, now + day);
  assert.equal(item.lane, 'queue');
  assert.equal(item.status, 'estimate');
  assert.equal(item.due, now + 2 * day);
  assert.throws(() => applyOutcome(next, item, 'reminder', { when: fields.at }, now), /future/);
  const calendar = reminderFile(item, now);
  assert.match(calendar, /BEGIN:VALARM/);
  assert.doesNotMatch(calendar, /Anne|4045550111|Water heater|Leak/);
  const later = applyOutcome(next, item, 'reminder', { when: localInput(now + 3 * day) }, now + day);
  assert.equal(first(later, now + day).due, now + 3 * day);
});

test('New missed calls leave an existing completed job closed and require review', () => {
  const source = start();
  const booked = applyOutcome(source, first(source), 'booked', {}, now);
  const done = applyOutcome(booked, first(booked), 'completed', {}, now);
  const fresh = addCall(done, { ...fields, at: localInput(now + 5 * minute) }, now + 6 * minute);
  const items = casesFor(fresh.desk, now + 6 * minute);
  assert.deepEqual(
    items.map((i) => i.status),
    ['completed', 'review']
  );
  assert.doesNotMatch(ownerCard(items[0], now, false), /tel:/);
  assert.throws(() => reminderFile(items[0], now), /upcoming/);
});

test('Business CSV isolates a tracking line and preserves owner decisions on repeated imports', async () => {
  const line = await newLine('404-555-0199');
  const desk = { ...ownerDesk('Solo'), line };
  const csv = [
    'Tracking Number,Customer Phone Number,Start Time,Answer Status,Direction,Customer Name',
    '4045550199,4045550111,2026-05-11 11:00,Missed,Inbound,Anne',
    '4045550198,4045550112,2026-05-11 11:01,Missed,Inbound,Lee',
    '4045550199,4045550113,2026-05-11 11:02,Missed,Outbound,Jo'
  ].join('\n');
  const calls = businessLog(csv, line.number);
  assert.equal(calls.length, 1);
  assert.throws(() => businessLog(csv, '4045550123'), /No calls match/);
  assert.throws(() => businessLog(csv.replace('Tracking Number', 'Other'), line.number), /Tracking Number/);
  const one = mergeLine(desk, calls, 'Business CSV', now);
  const closed = applyOutcome(one, first(one), 'excluded', {}, now);
  const two = mergeLine(closed, calls, 'Business CSV', now);
  assert.equal(two.lineImports[1].added, 0);
  assert.equal(first(two).status, 'excluded');
  assert.doesNotMatch(ownerCard(first(one), now, false, line), /tel:/);
});
