import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  SEARCH_CONSOLE_READONLY_SCOPE,
  buildGenerativeAiQuery,
  classifySearchConsoleProperty,
  combineGoogleAiSnapshots,
  compareGoogleAiWindows,
  defaultComparisonWindows,
  fetchGenerativeAiPerformance,
  replaceWindowRows,
  rollupPagesByLocation,
  summarizeGoogleAiRows,
  type GenerativeAiQueryBody,
  type SearchAnalyticsResponse
} from './index.ts';
import type { OAuthConnection } from './index.ts';

const conn: OAuthConnection = {
  tenantId: 't_hvac',
  provider: 'google_search_console',
  accountId: 'gsc-owner',
  scopes: [SEARCH_CONSOLE_READONLY_SCOPE],
  accessToken: 'tok_test',
  clientOwnedAccount: true
};

const site = classifySearchConsoleProperty({ siteUrl: 'sc-domain:example-hvac.com', permissionLevel: 'siteFullUser' });
const now = () => new Date('2026-12-10T12:00:00Z');

function transportReturning(pages: SearchAnalyticsResponse[]) {
  const calls: GenerativeAiQueryBody[] = [];
  let i = 0;
  const transport = async (_siteUrl: string, body: GenerativeAiQueryBody) => {
    calls.push(body);
    return pages[i++] ?? { rows: [] };
  };
  return { transport, calls };
}

describe('Search Console property discovery', () => {
  it('keeps the exact Google identifier and reads platform name and handle', () => {
    const yt = classifySearchConsoleProperty({
      siteUrl: 'sc-creator-profile:youtube.com/@examplehvac',
      permissionLevel: 'siteOwner',
      platformProperty: { platform: 'youtube', handle: '@examplehvac' }
    });
    assert.equal(yt.kind, 'platform');
    assert.equal(yt.platform, 'youtube');
    assert.equal(yt.handle, '@examplehvac');
    assert.equal(yt.siteUrl, 'sc-creator-profile:youtube.com/@examplehvac');
    assert.equal(yt.verified, true);
  });

  it('handles a missing handle, unknown platform, prefix and unverified properties', () => {
    const tt = classifySearchConsoleProperty({ siteUrl: 'sc-creator-profile:tiktok.com/user/xyz', permissionLevel: 'siteOwner', platformProperty: { platform: 'tiktok' } });
    assert.equal(tt.handle, null);
    const odd = classifySearchConsoleProperty({ siteUrl: 'sc-creator-profile:new.example/abc', permissionLevel: 'siteOwner' });
    assert.equal(odd.platform, 'unknown');
    const prefix = classifySearchConsoleProperty({ siteUrl: 'https://www.example-hvac.com/', permissionLevel: 'siteUnverifiedUser' });
    assert.equal(prefix.kind, 'url_prefix');
    assert.equal(prefix.platform, null);
    assert.equal(prefix.verified, false);
  });
});

describe('Google AI query builder', () => {
  it('sets scope generativeAi and accepts web, webMultimodal and discover', () => {
    for (const type of ['web', 'webMultimodal', 'discover'] as const) {
      const r = buildGenerativeAiQuery({ startDate: '2026-11-01', endDate: '2026-11-28', type });
      assert.equal(r.ok, true);
      if (r.ok) {
        assert.equal(r.body.scope, 'generativeAi');
        assert.equal(r.body.type, type);
        assert.deepEqual(r.body.dimensions, ['page']);
      }
    }
  });

  it('refuses query-level requests and unsupported search types', () => {
    const q = buildGenerativeAiQuery({ startDate: '2026-11-01', endDate: '2026-11-28', dimensions: ['query'] });
    assert.equal(q.ok, false);
    if (!q.ok) assert.match(q.reason, /query-level/);
    const img = buildGenerativeAiQuery({ startDate: '2026-11-01', endDate: '2026-11-28', type: 'image' as never });
    assert.equal(img.ok, false);
    const dup = buildGenerativeAiQuery({ startDate: '2026-11-01', endDate: '2026-11-28', dimensions: ['page', 'page'] });
    assert.equal(dup.ok, false);
    const big = buildGenerativeAiQuery({ startDate: '2026-11-01', endDate: '2026-11-28', rowLimit: 30000 });
    assert.equal(big.ok, false);
  });

  it('clamps to 2026-05-18 and to a profile verification date, and flags windows before history', () => {
    const early = buildGenerativeAiQuery({ startDate: '2026-04-01', endDate: '2026-06-01' });
    assert.equal(early.ok, true);
    if (early.ok) {
      assert.equal(early.body.startDate, '2026-05-18');
      assert.match(early.notes[0], /shortened/);
    }
    const profile = buildGenerativeAiQuery({ startDate: '2026-11-01', endDate: '2026-11-28', propertyHistoryStart: '2026-11-15' });
    assert.equal(profile.ok && profile.body.startDate, '2026-11-15');
    const before = buildGenerativeAiQuery({ startDate: '2026-03-01', endDate: '2026-04-30' });
    assert.equal(before.ok, false);
    if (!before.ok) assert.equal(before.state, 'outside_available_history');
  });
});

describe('Google AI performance fetch states', () => {
  const window = { startDate: '2026-11-10', endDate: '2026-12-07' };

  it('returns named unavailable states without numbers', async () => {
    const none = await fetchGenerativeAiPerformance({ connection: null, property: site, window, now });
    assert.equal(none.status, 'unavailable');
    assert.equal(none.state, 'not_connected');
    assert.deepEqual(none.rows, []);

    const scope = await fetchGenerativeAiPerformance({ connection: { ...conn, scopes: ['openid'] }, property: site, window, now });
    assert.equal(scope.state, 'missing_scope');

    const unverified = await fetchGenerativeAiPerformance({
      connection: conn,
      property: { ...site, verified: false, permissionLevel: 'siteUnverifiedUser' },
      window,
      now
    });
    assert.equal(unverified.state, 'property_not_verified');

    const noTransport = await fetchGenerativeAiPerformance({ connection: conn, property: site, window, now });
    assert.equal(noTransport.state, 'transport_not_configured');
  });

  it('treats a successful empty response as verified with no impressions, not as an error', async () => {
    const { transport } = transportReturning([{ rows: [] }]);
    const snap = await fetchGenerativeAiPerformance({ connection: conn, property: site, window, transport, now });
    assert.equal(snap.status, 'verified');
    assert.equal(snap.state, 'no_impressions_reported');
    assert.equal(snap.stateLabel, 'No Google AI impressions reported for this period');
    assert.equal(snap.window?.startDate, '2026-11-10');
  });

  it('maps 401/403 to access_revoked and other failures to refresh_failed', async () => {
    const revoked = await fetchGenerativeAiPerformance({
      connection: conn, property: site, window, now,
      transport: async () => { throw Object.assign(new Error('forbidden'), { status: 403 }); }
    });
    assert.equal(revoked.state, 'access_revoked');
    assert.equal(revoked.status, 'unavailable');
    const failed = await fetchGenerativeAiPerformance({
      connection: conn, property: site, window, now,
      transport: async () => { throw Object.assign(new Error('backend'), { status: 500 }); }
    });
    assert.equal(failed.state, 'refresh_failed');
  });

  it('paginates until a short page and records aggregation type', async () => {
    const full = Array.from({ length: 2 }, (_, i) => ({ keys: [`https://example-hvac.com/p${i}`], clicks: 1, impressions: 10 }));
    const { transport, calls } = transportReturning([
      { rows: full, responseAggregationType: 'byPage' },
      { rows: [{ keys: ['https://example-hvac.com/last'], clicks: 2, impressions: 20 }], responseAggregationType: 'byPage' }
    ]);
    const snap = await fetchGenerativeAiPerformance({ connection: conn, property: site, window, transport, rowLimit: 2, now });
    assert.equal(snap.state, 'reported');
    assert.equal(snap.rows.length, 3);
    assert.equal(calls.length, 2);
    assert.equal(calls[1].startRow, 2);
    assert.equal(snap.responseAggregationType, 'byPage');
  });

  it('adds profile-specific limitations for platform properties', async () => {
    const ig = classifySearchConsoleProperty({ siteUrl: 'sc-creator-profile:instagram.com/examplehvac', permissionLevel: 'siteOwner', platformProperty: { platform: 'instagram' } });
    const snap = await fetchGenerativeAiPerformance({ connection: conn, property: ig, window, now, propertyHistoryStart: '2026-11-20', transport: transportReturning([{ rows: [] }]).transport });
    assert.equal(snap.window?.startDate, '2026-11-20');
    assert.ok(snap.limitations.some((l) => /not reach or watch time/.test(l)));
  });
});

describe('Google AI totals, comparisons and rollups', () => {
  it('computes rolled-up CTR as total clicks / total impressions', () => {
    const t = summarizeGoogleAiRows([{ clicks: 1, impressions: 10 }, { clicks: 0, impressions: 990 }]);
    assert.equal(t.ctr, 0.001);
    assert.equal(summarizeGoogleAiRows([]).ctr, null);
  });

  it('builds 28-day windows against the previous complete 28 days', () => {
    const w = defaultComparisonWindows('2026-12-10T12:00:00Z');
    assert.deepEqual(w.current, { startDate: '2026-11-10', endDate: '2026-12-07' });
    assert.deepEqual(w.previous, { startDate: '2026-10-13', endDate: '2026-11-09' });
  });

  async function snapWith(rows: Array<{ keys: string[]; clicks: number; impressions: number }>, siteUrl = site.siteUrl, window = { startDate: '2026-11-10', endDate: '2026-12-07' }) {
    return fetchGenerativeAiPerformance({
      connection: conn, property: { ...site, siteUrl }, window, now,
      transport: transportReturning([{ rows }]).transport
    });
  }

  it('flags low volume instead of reporting a percentage swing', async () => {
    const curr = await snapWith([{ keys: ['/a'], clicks: 2, impressions: 40 }]);
    const prev = await snapWith([{ keys: ['/a'], clicks: 1, impressions: 20 }]);
    const cmp = compareGoogleAiWindows(curr, prev);
    assert.equal(cmp.interpretation, 'too_little_volume');
    assert.equal(cmp.impressionsChangePct, null);
    assert.equal(cmp.current?.impressions, 40);

    const big = compareGoogleAiWindows(
      await snapWith([{ keys: ['/a'], clicks: 30, impressions: 1500 }]),
      await snapWith([{ keys: ['/a'], clicks: 20, impressions: 1000 }])
    );
    assert.equal(big.interpretation, 'compare');
    assert.equal(big.impressionsChangePct, 50);
  });

  it('refuses to compare different properties', async () => {
    const a = await snapWith([{ keys: ['/a'], clicks: 30, impressions: 1500 }]);
    const b = await snapWith([{ keys: ['/a'], clicks: 30, impressions: 1500 }], 'sc-domain:other.com');
    assert.equal(compareGoogleAiWindows(a, b).interpretation, 'not_comparable');
  });

  it('counts a shared brand profile once and refuses to mix scopes or search types', async () => {
    const shared = await snapWith([{ keys: ['/v'], clicks: 5, impressions: 100 }], 'sc-creator-profile:youtube.com/@brand');
    const branch = await snapWith([{ keys: ['/a'], clicks: 1, impressions: 50 }]);
    const roll = combineGoogleAiSnapshots([shared, branch, shared]);
    assert.equal(roll.totals.impressions, 150);
    assert.equal(roll.includedSiteUrls.length, 2);

    const discover = { ...branch, searchType: 'discover' as const };
    assert.throws(() => combineGoogleAiSnapshots([branch, discover]), /different scopes or search types/);

    const missing = await fetchGenerativeAiPerformance({ connection: null, property: site, window: { startDate: '2026-11-10', endDate: '2026-12-07' }, now });
    const withGap = combineGoogleAiSnapshots([branch, missing]);
    assert.equal(withGap.excluded.length, 1);
  });

  it('assigns pages to branches by confirmed prefix and keeps unmatched pages shared', () => {
    const rows = [
      { keys: ['https://brand.com/decatur/furnace-repair'], clicks: 3, impressions: 100 },
      { keys: ['https://brand.com/marietta/ac-repair'], clicks: 1, impressions: 40 },
      { keys: ['https://brand.com/blog/heat-pump-guide'], clicks: 2, impressions: 60 }
    ];
    const r = rollupPagesByLocation(rows, { decatur: ['https://brand.com/decatur/'], marietta: ['https://brand.com/marietta/'] });
    assert.equal(r.byLocation.decatur.impressions, 100);
    assert.equal(r.byLocation.marietta.clicks, 1);
    assert.equal(r.shared.impressions, 60);
    assert.deepEqual(r.sharedPages, ['https://brand.com/blog/heat-pump-guide']);
  });

  it('replaces a re-pulled window instead of double counting', () => {
    const stored = [
      { keys: ['2026-12-01'], clicks: 1, impressions: 10 },
      { keys: ['2026-12-05'], clicks: 1, impressions: 10 }
    ];
    const incoming = [{ keys: ['2026-12-05'], clicks: 2, impressions: 12 }];
    const once = replaceWindowRows(stored, incoming, { startDate: '2026-12-05', endDate: '2026-12-07' });
    const twice = replaceWindowRows(once, incoming, { startDate: '2026-12-05', endDate: '2026-12-07' });
    assert.deepEqual(twice, once);
    assert.equal(summarizeGoogleAiRows(twice).impressions, 22);
  });
});
