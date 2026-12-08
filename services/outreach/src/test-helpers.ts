/* Test-only helpers: a D1-compatible database on node:sqlite (so tests run the real schema.sql),
   a fake Gmail, and a sample observed CheckupReport. Not imported by the Worker. */

import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import type { D1Like, D1StatementLike } from '../../studio-edge/src/http.ts';

const norm = (v: unknown) => (v === undefined ? null : typeof v === 'boolean' ? Number(v) : v);

export function sqliteD1(...schemaFiles: string[]): D1Like & { raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:');
  for (const f of schemaFiles) raw.exec(readFileSync(f, 'utf8'));
  const stmt = (sql: string, params: unknown[] = []): D1StatementLike => ({
    bind: (...values: unknown[]) => stmt(sql, values.map(norm)),
    run: async () => {
      const r = raw.prepare(sql).run(...(params as never[]));
      return { success: true, meta: { changes: Number(r.changes) } };
    },
    first: async <T>() => (raw.prepare(sql).get(...(params as never[])) as T) ?? null,
    all: async <T>() => ({ results: raw.prepare(sql).all(...(params as never[])) as T[] })
  });
  return { prepare: (sql: string) => stmt(sql), raw };
}

export interface SentMail { raw: string; threadId?: string }

export function fakeGmail(email = 'christian@pimento-mail.com') {
  const sent: SentMail[] = [];
  const threads = new Map<string, Array<Record<string, unknown>>>();
  let n = 0;
  return {
    email,
    sent,
    threads,
    async send(raw: string, threadId?: string) {
      n++;
      const tid = threadId || `thread_${n}`;
      sent.push({ raw, threadId });
      const list = threads.get(tid) || [];
      list.push({ id: `sent_${n}`, threadId: tid, labelIds: ['SENT'], internalDate: String(Date.now()), payload: { headers: [{ name: 'From', value: email }] } });
      threads.set(tid, list);
      return { id: `sent_${n}`, threadId: tid, rfcMessageId: `<msg${n}@mail.gmail.com>` };
    },
    async thread(id: string) {
      return { messages: (threads.get(id) || []) as never[] };
    },
    async search() {
      return [];
    },
    reply(threadId: string, from: string, text: string, headers: Record<string, string> = {}, at = Date.now()) {
      const list = threads.get(threadId) || [];
      const data = Buffer.from(text, 'utf8').toString('base64url');
      list.push({
        id: `in_${list.length}_${threadId}`,
        threadId,
        labelIds: ['INBOX'],
        internalDate: String(at),
        payload: { mimeType: 'text/plain', headers: [{ name: 'From', value: from }, { name: 'Subject', value: 'Re: hi' }, ...Object.entries(headers).map(([name, value]) => ({ name, value }))], body: { data } }
      });
      threads.set(threadId, list);
    }
  };
}

export function observedReport(over: Record<string, unknown> = {}) {
  const at = '2026-12-07T15:00:00.000Z';
  const cells = Array.from({ length: 25 }, (_, i) => ({
    index: i, row: Math.floor(i / 5), col: i % 5, label: `c${i}`, lat: 33.7 + i / 1000, lng: -84.4, keyword: 'hvac repair',
    rank: i < 4 ? 2 : 9, topCompetitors: [{ name: 'Cool Breeze Air' }, { name: 'Other Co' }], status: 'observed', collectedAt: at
  }));
  return {
    schemaVersion: '1.0.0',
    runId: 'run_peachtree_01',
    dataOrigin: 'observed',
    collectedAt: at,
    business: { name: 'Peachtree Comfort HVAC', city: 'Decatur', websiteUrl: 'https://peachtreecomfort.example', primaryKeyword: 'hvac repair', lat: 33.77, lng: -84.29 },
    summary: { working: 'x', broken: 'y', quickWin: 'z' },
    pillars: [{ id: 'web', name: 'Web', status: 'observed', score: 40, summary: 's' }],
    evidenceRecords: [
      { id: 'e1', pillar: 'web', title: 'Website', status: 'observed', source: 'PageSpeed Insights + Playwright', collectedAt: at, collectionMethod: 'Passive GET and phone render', limitations: 'Lab test on one device', costUsd: 0 },
      { id: 'e2', pillar: 'maps', title: 'Maps', status: 'observed', source: 'DataForSEO Maps 5x5', collectedAt: at, collectionMethod: '25-point grid', limitations: 'One keyword, one day', costUsd: 0.5 }
    ],
    marketCells: cells,
    websiteAudit: { mobileLabLcpMs: 6200, hasTelLink: false, hasFormElement: true, hasLocalBusinessSchema: false, hasGa4Tag: false, hasGtmTag: false },
    napChecks: [{ dir: 'Yelp', note: 'Old phone', ok: false }],
    costLedger: { budgetCapUsd: 5, totalSpentUsd: 0.5, entries: [] },
    ...over
  };
}
