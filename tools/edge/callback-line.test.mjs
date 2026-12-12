import { test } from 'node:test';
import assert from 'node:assert/strict';
import { callbackLine } from './callback-line.mjs';
import { newLine } from '../../callback-desk/line.js';

const origin = 'https://example.test';
const line = await newLine('4045550199');
const config = {
  accountId: '123',
  companyId: 'COM1',
  trackerId: 'TRK1',
  token: 'test-only',
  number: line.number
};
const env = { PIMENTO_CALLRAIL_LINES: JSON.stringify({ [line.setupId]: config }) };
function request(key = line.key, from = origin) {
  return new Request(origin + '/api/callback-line', {
    method: 'POST',
    headers: { Origin: from, 'X-Callback-Key': key }
  });
}
const row = {
  direction: 'inbound',
  customer_phone_number: '+14045550111',
  start_time: '2026-12-08T11:20:22-05:00',
  tracking_phone_number: '+14045550199',
  customer_name: 'Casey',
  answered: true,
  voicemail: false,
  id: 'one',
  source: 'Maps',
  recording: 'private-asset',
  agent_email: 'internal@example.test'
};
test('Unpaired, invalid and cross-origin attempts never reach CallRail', async () => {
  let count = 0;
  const send = async () => {
    count++;
  };
  for (const r of [request('invalid'), request('a'.repeat(64)), request(line.key, 'https://other.test')]) {
    assert.equal((await callbackLine(r, env, send)).status, 403);
  }
  assert.equal((await callbackLine(request(), {}, send)).status, 403);
  assert.equal(count, 0);
});
test('Paired read filters by tracker and company, handles pages, detects voicemail and strips unrelated fields', async () => {
  let page = 0;
  const response = await callbackLine(request(), env, async (path, options) => {
    const url = new URL(path);
    assert.equal(url.origin, 'https://api.callrail.com');
    assert.equal(url.searchParams.get('company_id'), 'COM1');
    assert.equal(url.searchParams.get('tracker_id'), 'TRK1');
    assert.equal(url.searchParams.get('direction'), 'inbound');
    assert.equal(options.headers.Authorization, 'Token token=test-only');
    page++;
    assert.equal(url.searchParams.get('page'), String(page));
    return Response.json({
      page,
      total_pages: 2,
      calls:
        page === 1
          ? [row]
          : [
              { ...row, id: 'two', voicemail: true, start_time: '2026-12-08T11:22:00-05:00' },
              { ...row, id: 'three', customer_phone_number: 'unknown' }
            ]
    });
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  const result = await response.json();
  assert.deepEqual(
    result.calls.map((c) => c.status),
    ['answered', 'missed']
  );
  assert.equal(result.skipped, 1);
  assert.doesNotMatch(JSON.stringify(result), /private-asset|internal@example|test-only|recording/);
});
test('A mismatched tracking number or page failure discards all partial results', async () => {
  for (const bad of [
    Response.json({
      page: 2,
      total_pages: 2,
      calls: [{ ...row, id: 'two', tracking_phone_number: '+14045550101' }]
    }),
    new Response('rate limit', { status: 429 })
  ]) {
    let n = 0;
    const response = await callbackLine(request(), env, async () =>
      ++n === 1 ? Response.json({ page: 1, total_pages: 2, calls: [row] }) : bad
    );
    assert.equal(response.status, 502);
    assert.doesNotMatch(await response.text(), /Casey|5550111|test-only/);
  }
});
