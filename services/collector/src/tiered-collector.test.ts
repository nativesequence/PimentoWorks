import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { runTier1PreScreen, runTieredSixPillarCollection } from './tiered-collector.ts';

describe('Stage 1B Tiered 6-Pillar Collector', () => {
  it('blocks private/SSRF targets in Tier 1 pre-screen at $0 cost before Tier 2 runs', async () => {
    const res = await runTieredSixPillarCollection({
      runId: 'run-ssrf-test',
      businessName: 'Internal Metadata',
      city: 'Atlanta, GA',
      websiteUrl: 'http://169.254.169.254/latest/meta-data/',
      primaryKeyword: 'hvac',
      lat: 33.77,
      lng: -84.29
    });
    assert.equal(res.tier1.passed, false);
    assert.equal(res.tier1.costUsd, 0);
    assert.equal(res.report, null);
  });

  it('runs Tier 1 pre-screen then Tier 2 across all 6 pillars with explicit surface labeling and budget control', async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('pagespeedonline')) {
        return new Response(
          JSON.stringify({
            lighthouseResult: { categories: { performance: { score: 0.55 } }, audits: { 'largest-contentful-paint': { numericValue: 4100 } } }
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('<html><head><title>Atlanta Roofers</title></head><body><h1>Roofing</h1></body></html>', { status: 200 });
    };

    const res = await runTieredSixPillarCollection({
      runId: 'run-tier2-full',
      businessName: 'Atlanta Roofers',
      city: 'Marietta, GA',
      websiteUrl: 'https://atlantaroofers.example',
      primaryKeyword: 'roof repair marietta ga',
      lat: 33.9526,
      lng: -84.5499,
      budgetCapUsd: 0.5,
      env: {
        DIRECTORY_NAP_API_KEY: 'nap-key',
        AI_DISCOVERY_API_KEY: 'ai-key',
        AD_TRANSPARENCY_API_KEY: 'ads-key'
      },
      fetchImpl: mockFetch,
      dnsResolver: async () => [{ address: '93.184.216.34' }],
      liveAiProber: async (prompt) => [
        {
          surface: 'perplexity_sonar',
          prompt,
          cited: false,
          responseExcerpt: 'Top Marietta roofers include Cobb Roof Co.',
          sources: ['yelp.com'],
          collectedAt: new Date().toISOString()
        }
      ]
    });

    assert.equal(res.tier1.passed, true);
    assert.ok(res.report);
    assert.equal(res.report.pillars.length, 6);
    assert.equal(res.report.evidenceRecords.length, 6);
    assert.equal(res.report.pillars.find((p) => p.id === 'nap')?.status, 'observed');
    assert.equal(res.report.pillars.find((p) => p.id === 'geo')?.status, 'observed');
    assert.equal(res.report.pillars.find((p) => p.id === 'social')?.status, 'observed');
    assert.equal(res.report.pillars.find((p) => p.id === 'maps')?.status, 'unavailable');
    assert.ok(res.report.costLedger.totalSpentUsd <= 0.5);
  });

  it('identifies Tier 1 fit signals cheaply on reachable websites', async () => {
    const t1 = await runTier1PreScreen({
      websiteUrl: 'https://clean-site.example',
      dnsResolver: async () => [{ address: '93.184.216.34' }],
      fetchImpl: async () => new Response('<html><head><title>Test</title></head><body>Hi</body></html>', { status: 200 })
    });
    assert.equal(t1.passed, true);
    assert.ok(t1.fitSignals.includes('Missing GA4/GTM conversion tags'));
  });
});
