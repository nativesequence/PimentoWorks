import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  signStudioToken,
  verifyStudioToken,
  handleStudioRequest,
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

    // Valid report fetch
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

    // Valid allowlisted screenshot artifact
    const imgRes = await handleStudioRequest(
      new Request(`https://studio.pimentoworks.com/api/artifact/mobile-390x844.png?token=${tokenA}`),
      env,
      1900000000
    );
    assert.equal(imgRes.status, 200);
    assert.equal(imgRes.headers.get('X-Robots-Tag'), 'noindex, nofollow');
    assert.equal(imgRes.headers.get('Content-Type'), 'image/png');

    // Path traversal attempt must return 403
    const traversalRes = await handleStudioRequest(
      new Request(
        `https://studio.pimentoworks.com/api/artifact/..%2F..%2Ftenant_b%2Freports%2Frep_2%2Freport.redacted.json?token=${tokenA}`
      ),
      env,
      1900000000
    );
    assert.equal(traversalRes.status, 403);
    assert.equal(traversalRes.headers.get('X-Robots-Tag'), 'noindex, nofollow');

    // Missing/expired token must return 401
    const unauthRes = await handleStudioRequest(
      new Request('https://studio.pimentoworks.com/api/report?token=invalid'),
      env,
      1900000000
    );
    assert.equal(unauthRes.status, 401);
  });
});
