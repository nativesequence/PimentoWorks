import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MIN } from '../callback-desk/recovery-core.js';
import {
  checkContact,
  selectQueue,
  replyStats,
  sourceStats,
  updateWithVersion
} from '../callback-desk/recovery-tools.js';

const now = Date.parse('2026-12-11T16:05:00Z');
const lead = {
  id: 'a',
  stage: 'new',
  name: 'Demo Data',
  phone: '4045550155',
  first: now,
  history: [],
  source: 'Google Ads',
  attempts: 0
};
const later = {
  ...lead,
  id: 'b',
  name: 'Sample Caller',
  phone: '4045550142',
  stage: 'retry',
  due: now + MIN,
  estimatePending: true,
  source: 'Referral',
  job: 'Job-A'
};
const state = { leads: [lead, later] };
const current = { id: 'demo', owner: true, state, version: 1 };
const fresh = (change) => ({ ...current, state: { leads: [{ ...lead, ...change }, later] }, version: 2 });
const stale = () => Object.assign(Error('newer update'), { status: 409 });
test('ready and later switch at the exact due time, preserving pending estimates', () => {
  assert.deepEqual(selectQueue(state.leads, 'ready', '', now), [lead]);
  assert.deepEqual(selectQueue(state.leads, 'later', '', now), [later]);
  assert.deepEqual(selectQueue(state.leads, 'ready', '', now + MIN), [lead, later]);
  assert.deepEqual(selectQueue(state.leads, 'estimates', '', now + MIN), [later]);
});
test('search accepts country codes, formatted numbers, partial numbers, names, sources and job IDs', () => {
  for (const term of [' +1 (404) 555-0155 ', '0155', 'demo', 'ADS'])
    assert.deepEqual(selectQueue(state.leads, 'all', term, now), [lead]);
  for (const term of ['Job-a', 'referral'])
    assert.deepEqual(selectQueue(state.leads, 'all', term, now), [later]);
  assert.deepEqual(selectQueue(state.leads, 'later', '0155', now), []);
});
test('source breakdown separates owner amounts and completed invoices, excluding cancellations', () => {
  const all = sourceStats([
    lead,
    { ...lead, stage: 'completed', source: ' GOOGLE ADS ', invoice: { amount: 12750 } },
    { ...lead, stage: 'completed', amount: 45000 },
    { ...lead, stage: 'canceled', invoice: { amount: 13000 } },
    later
  ]);
  assert.deepEqual(
    all.map((v) => [v.name, v.leads.length, v.booked, v.invoiced]),
    [
      ['Google Ads', 4, 2, 12750],
      ['Referral', 1, 0, 0]
    ]
  );
});
test('first attempts use the earliest valid timing and ignore missing evidence', () => {
  const a = {
    ...lead,
    firstAttempt: now + 50 * MIN,
    history: [{ at: now + 15 * MIN, what: 'Return call detected.' }]
  };
  const b = { ...lead, history: [{ at: now + 21 * MIN, what: 'Try again · Callback attempted' }] };
  const invalid = { ...lead, firstAttempt: now - MIN };
  assert.deepEqual(replyStats([b, lead, a, invalid]), { median: 18, quick: [a], leads: [a, b] });
  assert.equal(replyStats([lead]).median, null);
});
test('a new booking, phone edit, line change or lost access withholds dialing', async () => {
  for (const next of [
    fresh({ stage: 'booked' }),
    fresh({ phone: '4045550156' }),
    { ...fresh({}), owner: false },
    { ...fresh({}), state: { ...state, line: '4045550177' } },
    { ...fresh({}), state: { leads: [] } }
  ]) {
    assert.equal(await checkContact(current, 'a', async () => next), null);
  }
  await assert.rejects(
    checkContact(current, 'a', async () => {
      throw Error('Unavailable');
    }),
    /Unavailable/
  );
  assert.equal(await checkContact(fresh({ stage: 'canceled' }), 'a', async () => assert.fail()), null);
});
test('unchanged inquiry permits a user-initiated call after a version check', async () => {
  assert.equal(
    await checkContact(current, 'a', async (request) => {
      assert.deepEqual(request, { op: 'load', id: 'demo', version: 1 });
      return { unchanged: true };
    }),
    lead
  );
  assert.equal(await checkContact(current, 'a', async () => fresh({})), lead);
});
test('edit retries once after an unrelated change with the latest workspace version', async () => {
  const requests = [];
  const next = { ...fresh({}), state: { leads: [lead, { ...later, name: 'Changed' }] } };
  const result = await updateWithVersion(current, { op: 'edit', lead: 'a', note: 'Test' }, async (req) => {
    requests.push(req);
    if (requests.length === 1) throw stale();
    if (req.op === 'load') return next;
    return 'saved';
  });
  assert.equal(result, 'saved');
  assert.deepEqual(
    requests.map((r) => r.version),
    [1, undefined, 2]
  );
  assert.equal(requests[2].note, 'Test');
});
test('concurrent changes to the same inquiry preserve the draft and never overwrite the booking', async () => {
  const draft = { op: 'outcome', lead: 'a', stage: 'retry', note: 'Return this call' };
  let writes = 0;
  await assert.rejects(
    updateWithVersion(current, draft, async (req) => {
      if (req.op === 'load') return fresh({ stage: 'booked' });
      writes++;
      throw stale();
    }),
    (e) => e.status === 409 && e.updated.state.leads[0].stage === 'booked'
  );
  assert.equal(draft.note, 'Return this call');
  assert.equal(writes, 1);
});
test('a version conflict never automatically repeats a job link, import, or account change', async () => {
  for (const action of [{ op: 'outcome', stage: 'link' }, { op: 'batch' }, { op: 'revoke' }]) {
    let writes = 0;
    await assert.rejects(
      updateWithVersion(current, action, async () => {
        writes++;
        throw stale();
      }),
      { status: 409 }
    );
    assert.equal(writes, 1);
  }
});
