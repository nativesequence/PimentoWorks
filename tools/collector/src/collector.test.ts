import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isPrivateOrReservedIp,
  validateUrlSyntax,
  assertSafePublicUrl,
  SsrfValidationError
} from './ssrf.ts';
import { CostTracker } from './cost-tracker.ts';
import { build5x5Grid } from './geo-grid.ts';
import { inspectPassiveHtml } from './adapters/website.ts';
import { collectProspectCheckup } from './collect.ts';
import { CheckupReportSchema } from '../../../packages/schemas/src/index.ts';

describe('SSRF URL & IP Validator', () => {
  it('blocks loopback, RFC1918, cloud metadata, and IPv6 local addresses', () => {
    const blockedIps = [
      '127.0.0.1',
      '10.0.0.5',
      '172.16.0.1',
      '172.31.255.254',
      '192.168.1.10',
      '169.254.169.254',
      '0.0.0.0',
      '::1',
      'fe80::1',
      'fc00::1',
      '::ffff:127.0.0.1'
    ];
    for (const ip of blockedIps) {
      assert.equal(isPrivateOrReservedIp(ip), true, `Expected ${ip} to be blocked`);
    }
    assert.equal(isPrivateOrReservedIp('93.184.216.34'), false);
    assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);
  });

  it('rejects non-HTTP(S) schemes, credentials in URL, localhost, and private DNS resolution', async () => {
    assert.throws(() => validateUrlSyntax('file:///etc/passwd'), SsrfValidationError);
    assert.throws(() => validateUrlSyntax('javascript:alert(1)'), SsrfValidationError);
    assert.throws(() => validateUrlSyntax('https://user:pass@example.com'), SsrfValidationError);
    assert.throws(() => validateUrlSyntax('http://localhost:8080'), SsrfValidationError);
    assert.throws(() => validateUrlSyntax('http://169.254.169.254/latest/meta-data/'), SsrfValidationError);

    await assert.rejects(
      () => assertSafePublicUrl('https://rebind.example', async () => [{ address: '10.0.1.22' }]),
      SsrfValidationError
    );

    const safe = await assertSafePublicUrl('https://pimentoworks.com', async () => [
      { address: '93.184.216.34' }
    ]);
    assert.equal(safe.hostname, 'pimentoworks.com');
  });
});

describe('CostTracker budget enforcement', () => {
  it('tracks per-call USD spend and blocks calls exceeding cap', () => {
    const tracker = new CostTracker(0.1);
    assert.equal(tracker.canSpend(0.05), true);
    tracker.record({ adapter: 'maps', provider: 'dataforseo', calls: 25, costUsd: 0.05, status: 'ok' });
    assert.equal(tracker.totalSpentUsd, 0.05);
    assert.equal(tracker.canSpend(0.06), false);

    tracker.record({ adapter: 'places', provider: 'google', calls: 1, costUsd: 0.06, status: 'ok' });
    const ledger = tracker.toLedger();
    assert.equal(ledger.totalSpentUsd, 0.05);
    assert.equal(ledger.entries[1].status, 'budget_exceeded');
  });
});

describe('5x5 Geo-Grid Coordinate Math', () => {
  it('generates 25 valid coordinates centered on HQ at index 12', () => {
    const grid = build5x5Grid(33.7748, -84.2963, 1.5);
    assert.equal(grid.length, 25);
    assert.equal(grid[12].label, 'HQ Center');
    assert.equal(grid[12].lat, 33.7748);
    assert.equal(grid[12].lng, -84.2963);
    assert.ok(grid[0].lat > grid[12].lat, 'NW corner should be north of HQ');
    assert.ok(grid[0].lng < grid[12].lng, 'NW corner should be west of HQ');
    assert.ok(grid[24].lat < grid[12].lat, 'SE corner should be south of HQ');
    assert.ok(grid[24].lng > grid[12].lng, 'SE corner should be east of HQ');
  });
});

describe('Passive HTML Inspector', () => {
  it('detects CTA tel links, forms, JSON-LD LocalBusiness schema, GA4, GTM, and Meta tags passively', () => {
    const sampleHtml = `
      <!doctype html>
      <html>
        <head>
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>Decatur Comfort Air</title>
          <script async src="https://www.googletagmanager.com/gtag/js?id=G-ABC123456"></script>
          <script type="application/ld+json">{"@type":"HVACBusiness","name":"Decatur Comfort Air"}</script>
        </head>
        <body>
          <a href="tel:+16785550100">Call Now</a>
          <form><input name="name" /></form>
        </body>
      </html>
    `;
    const sig = inspectPassiveHtml(sampleHtml);
    assert.equal(sig.title, 'Decatur Comfort Air');
    assert.equal(sig.hasViewportMeta, true);
    assert.equal(sig.hasTelLink, true);
    assert.equal(sig.formCount, 1);
    assert.equal(sig.hasLocalBusinessSchema, true);
    assert.equal(sig.hasGa4Tag, true);
    assert.equal(sig.hasGtmTag, false);
    assert.equal(sig.hasMetaPixel, false);
  });
});

describe('collectProspectCheckup (partial success & zero silent synthetic fallback)', () => {
  it('assembles a schema-valid CheckupReport marking unconfigured paid adapters explicitly unavailable', async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('pagespeedonline')) {
        return new Response(
          JSON.stringify({
            lighthouseResult: {
              categories: { performance: { score: 0.62 } },
              audits: { 'largest-contentful-paint': { numericValue: 3800 } }
            }
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        '<html><head><meta name="viewport" content="width=device-width"><title>Peachtree Plumbing</title></head><body><a href="tel:6785550199">Call</a></body></html>',
        { status: 200, headers: { 'Content-Type': 'text/html' } }
      );
    };

    const { report } = await collectProspectCheckup({
      businessName: 'Peachtree Plumbing',
      city: 'Decatur, GA',
      websiteUrl: 'https://peachtreeplumbing.example',
      primaryKeyword: 'plumber decatur ga',
      lat: 33.7748,
      lng: -84.2963,
      budgetCapUsd: 1.0,
      env: {}, // Intentionally omit DataForSEO & Google Places keys
      fetchImpl: mockFetch,
      dnsResolver: async () => [{ address: '93.184.216.34' }]
    });

    const validated = CheckupReportSchema.parse(report);
    assert.equal(validated.schemaVersion, '1.0.0');
    assert.equal(validated.dataOrigin, 'observed');
    assert.equal(validated.websiteAudit?.mobileLabLcpMs, 3800);
    assert.equal(validated.websiteAudit?.hasTelLink, true);
    assert.equal(validated.websiteAudit?.hasGa4Tag, false);
    // Paid adapters MUST return unavailable + empty marketCells (zero silent synthetic fallback!)
    const mapsPillar = validated.pillars.find((p) => p.id === 'maps');
    const repPillar = validated.pillars.find((p) => p.id === 'reviews');
    assert.equal(mapsPillar?.status, 'unavailable');
    assert.equal(mapsPillar?.score, null);
    assert.equal(repPillar?.status, 'unavailable');
    assert.equal(validated.marketCells.length, 0);
  });
});
