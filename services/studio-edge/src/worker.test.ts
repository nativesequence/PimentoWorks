import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  signStudioToken,
  verifyStudioToken,
  handleStudioRequest,
  validatePublicEdgeUrl,
  injectRegionalBenchmarksHtml,
  type WorkerEnv
} from './worker.ts';

const SECRET = 'test-signing-secret-32-bytes-minimum-length';

function createMockBucket(files: Record<string, string | Uint8Array>) {
  return {
    async get(key: string) {
      const val = files[key];
      if (val === undefined) return null;
      return {
        body: val,
        async text() {
          return typeof val === 'string' ? val : new TextDecoder().decode(val);
        },
        async arrayBuffer(): Promise<ArrayBuffer> {
          const bytes = typeof val === 'string' ? new TextEncoder().encode(val) : val;
          const copy = new Uint8Array(bytes.byteLength);
          copy.set(bytes);
          return copy.buffer;
        }
      };
    }
  };
}

describe('Studio Edge Signed Token Gateway', () => {
  it('signs and verifies valid non-expired tenant-scoped tokens', async () => {
    const token = await signStudioToken(
      { tenantId: 'atl_hvac_01', reportId: 'rep_2026_001', exp: 2000000000 },
      SECRET
    );
    const claims = await verifyStudioToken(token, SECRET, 1900000000);
    assert.deepEqual(claims, {
      tenantId: 'atl_hvac_01',
      reportId: 'rep_2026_001',
      exp: 2000000000
    });
  });

  it('rejects expired and tampered tokens', async () => {
    const token = await signStudioToken(
      { tenantId: 'atl_hvac_01', reportId: 'rep_2026_001', exp: 1800000000 },
      SECRET
    );
    assert.equal(await verifyStudioToken(token, SECRET, 1800000001), null);
    assert.equal(await verifyStudioToken(token + 'tamper', SECRET, 1700000000), null);
  });

  it('serves tenant-isolated redacted JSON with X-Robots-Tag: noindex, nofollow and blocks path traversal', async () => {
    const env: WorkerEnv = {
      STUDIO_SIGNING_SECRET: SECRET,
      ALLOWED_ORIGIN: 'https://pimentoworks.com',
      STUDIO_REPORTS_BUCKET: createMockBucket({
        'tenants/tenant_a/reports/rep_1/report.redacted.json': JSON.stringify({
          schemaVersion: '1.0.0',
          runId: 'rep_1'
        }),
        'tenants/tenant_a/reports/rep_1/mobile-390x844.png': new Uint8Array([137, 80, 78, 71]),
        'tenants/tenant_b/reports/rep_2/report.redacted.json': JSON.stringify({
          secret: 'other-tenant'
        })
      })
    };

    const tokenA = await signStudioToken(
      { tenantId: 'tenant_a', reportId: 'rep_1', exp: 2000000000 },
      SECRET
    );

    const res = await handleStudioRequest(
      new Request(`https://studio.pimentoworks.com/api/report?token=${tokenA}`),
      env,
      1900000000
    );
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('X-Robots-Tag'), 'noindex, nofollow');
    assert.equal(res.headers.get('Cache-Control'), 'private, no-store');
    const json = (await res.json()) as { runId: string };
    assert.equal(json.runId, 'rep_1');

    const imgRes = await handleStudioRequest(
      new Request(`https://studio.pimentoworks.com/api/artifact/mobile-390x844.png?token=${tokenA}`),
      env,
      1900000000
    );
    assert.equal(imgRes.status, 200);
    assert.equal(imgRes.headers.get('X-Robots-Tag'), 'noindex, nofollow');
    assert.equal(imgRes.headers.get('Content-Type'), 'image/png');

    const traversalRes = await handleStudioRequest(
      new Request(
        `https://studio.pimentoworks.com/api/artifact/..%2F..%2Ftenant_b%2Freports%2Frep_2%2Freport.redacted.json?token=${tokenA}`
      ),
      env,
      1900000000
    );
    assert.equal(traversalRes.status, 403);
    assert.equal(traversalRes.headers.get('X-Robots-Tag'), 'noindex, nofollow');

    const unauthRes = await handleStudioRequest(
      new Request('https://studio.pimentoworks.com/api/report?token=invalid'),
      env,
      1900000000
    );
    assert.equal(unauthRes.status, 401);
  });
});

describe('Tier 3 Edge Live Mini-Checkup (SSE) & Regional Benchmarks', () => {
  it('blocks SSRF targets on /api/live-checkup before any outbound fetch', async () => {
    assert.equal(validatePublicEdgeUrl('http://127.0.0.1:8080').ok, false);
    assert.equal(validatePublicEdgeUrl('http://169.254.169.254/latest/meta-data').ok, false);
    assert.equal(validatePublicEdgeUrl('http://192.168.1.5/admin').ok, false);
    assert.equal(validatePublicEdgeUrl('file:///etc/passwd').ok, false);
    assert.equal(validatePublicEdgeUrl('https://user:pass@example.com').ok, false);

    const env: WorkerEnv = {
      STUDIO_SIGNING_SECRET: SECRET,
      STUDIO_REPORTS_BUCKET: createMockBucket({})
    };

    const res = await handleStudioRequest(
      new Request('https://studio.pimentoworks.com/api/live-checkup?url=http://169.254.169.254'),
      env,
      1900000000,
      async () => {
        throw new Error('Fetcher should never be called for SSRF targets');
      }
    );
    assert.equal(res.status, 400);
    assert.equal(res.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  });

  it('streams passive HTML mini-checkup events over SSE with explicit epistemic boundaries', async () => {
    const env: WorkerEnv = {
      STUDIO_SIGNING_SECRET: SECRET,
      STUDIO_REPORTS_BUCKET: createMockBucket({})
    };

    const sampleHtml = `
      <!doctype html>
      <html>
        <head>
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <meta property="og:title" content="Decatur Air Pros" />
          <title>Decatur Air Pros | HVAC Repair</title>
          <script type="application/ld+json">{"@type":"HVACBusiness","name":"Decatur Air Pros"}</script>
          <script src="https://www.googletagmanager.com/gtag/js?id=G-ABC12345"></script>
        </head>
        <body>
          <a href="tel:+16785550199">Call Now</a>
          <form action="/book"><input name="phone" /></form>
        </body>
      </html>
    `;

    const res = await handleStudioRequest(
      new Request('https://studio.pimentoworks.com/api/live-checkup?url=decaturair.example'),
      env,
      1900000000,
      async () =>
        new Response(sampleHtml, {
          status: 200,
          headers: { 'Content-Type': 'text/html' }
        })
    );

    assert.equal(res.status, 200);
    assert.equal(res.headers.get('X-Robots-Tag'), 'noindex, nofollow');
    assert.match(res.headers.get('Content-Type') || '', /text\/event-stream/);

    const streamText = await res.text();
    assert.match(streamText, /"stage":"ssrf_check"/);
    assert.match(streamText, /"stage":"fetch_html"/);
    assert.match(streamText, /"stage":"conversion_ux"/);
    assert.match(streamText, /"stage":"structured_data"/);
    assert.match(streamText, /"hasLocalBusinessSchema":true/);
    assert.match(streamText, /"hasTelCta":true/);
    assert.match(streamText, /"hasGa4OrGtm":true/);
    assert.match(streamText, /Unavailable until a full Tier 2 Checkup Studio run/);
  });

  it('enforces k >= 10 small-cohort privacy suppression on /api/edge/benchmarks and HTML injection', async () => {
    const env: WorkerEnv = {
      STUDIO_SIGNING_SECRET: SECRET,
      STUDIO_REPORTS_BUCKET: createMockBucket({})
    };

    const res = await handleStudioRequest(
      new Request('https://studio.pimentoworks.com/api/edge/benchmarks?region=Metro%20Atlanta'),
      env,
      1900000000
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      benchmarks: Array<{
        vertical: string;
        suppressed: boolean;
        medianConversionLiftPct: number | null;
        medianCostPerBookedJobUsd: number | null;
      }>;
    };
    const hvac = body.benchmarks.find((b) => b.vertical === 'hvac');
    const roofing = body.benchmarks.find((b) => b.vertical === 'roofing');
    assert.ok(hvac && !hvac.suppressed && hvac.medianConversionLiftPct === 24.5);
    assert.ok(roofing && roofing.suppressed && roofing.medianConversionLiftPct === null && roofing.medianCostPerBookedJobUsd === null);

    const html = '<span id="edgeRegionBadge">Static</span><table><tbody id="indexBody"><tr></tr></tbody></table>';
    const injected = injectRegionalBenchmarksHtml(html, 'Metro Atlanta, GA', [
      { vertical: 'hvac', region: 'Metro Atlanta', interventionType: 'Foundation Sprint', cohortSize: 12, medianConversionLiftPct: 22, medianCostPerBookedJobUsd: 58 },
      { vertical: 'roofing', region: 'Metro Atlanta', interventionType: 'GEO Pages', cohortSize: 5, medianConversionLiftPct: 40, medianCostPerBookedJobUsd: 90 }
    ]);
    assert.match(injected, /Edge Cohort: Metro Atlanta, GA \(k >= 10 enforced\)/);
    assert.match(injected, /\+22\.0%/);
    assert.doesNotMatch(injected, /\+40\.0%/);
    assert.match(injected, /Suppressed \(k &lt; 10\)/);
  });
});
