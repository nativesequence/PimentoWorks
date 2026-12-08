import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  fetchFirstPartyMetrics,
  buildDataManagerOfflineConversion,
  normalizeReadOnlyCrmRecords
} from './index.ts';

describe('Scoped First-Party OAuth Integrations', () => {
  it('returns explicit unavailable when OAuth account is unconnected or missing scopes', async () => {
    const unconnected = await fetchFirstPartyMetrics(null, 'google_analytics_4');
    assert.equal(unconnected.status, 'unavailable');
    assert.equal(unconnected.data, null);
    assert.match(unconnected.unavailableReason || '', /not active/);

    const missingScope = await fetchFirstPartyMetrics(
      {
        tenantId: 't_1',
        provider: 'google_analytics_4',
        accountId: 'GA4-123',
        scopes: ['openid'],
        accessToken: 'tok_test',
        clientOwnedAccount: true
      },
      'google_analytics_4'
    );
    assert.equal(missingScope.status, 'unavailable');
    assert.match(missingScope.unavailableReason || '', /Missing required OAuth scope/);
  });

  it('returns verified metrics when authorized client-owned OAuth connection succeeds', async () => {
    const res = await fetchFirstPartyMetrics(
      {
        tenantId: 't_1',
        provider: 'google_analytics_4',
        accountId: 'GA4-123',
        scopes: ['https://www.googleapis.com/auth/analytics.readonly'],
        accessToken: 'tok_live',
        clientOwnedAccount: true
      },
      'google_analytics_4',
      async () => ({
        trackedLeads30d: 62,
        bookedConversions30d: 29,
        directMediaSpend30dUsd: 2400,
        impressions30d: 18400
      })
    );
    assert.equal(res.status, 'verified');
    assert.equal(res.data?.bookedConversions30d, 29);
    assert.equal(res.clientOwnedAccount, true);
  });

  it('builds Data Manager offline conversion events requiring gclid or hashed email', () => {
    assert.throws(() =>
      buildDataManagerOfflineConversion({
        tenantId: 't_1',
        conversionActionResource: 'customers/123/conversionActions/456',
        completedAtIso: '2026-12-01T15:00:00Z',
        collectedRevenueUsd: 980,
        jobId: 'job_99'
      })
    );

    const ev = buildDataManagerOfflineConversion({
      tenantId: 't_1',
      conversionActionResource: 'customers/123/conversionActions/456',
      completedAtIso: '2026-12-01T15:00:00Z',
      collectedRevenueUsd: 980,
      jobId: 'job_99',
      gclid: 'EAIaIQobChMI123'
    });
    assert.equal(ev.conversionValueUsd, 980);
    assert.equal(ev.currencyCode, 'USD');
  });
});

describe('Read-Only Practice/Field-Service CRM Sync (PHI Exclusion)', () => {
  it('strips all PHI fields from Dentrix payloads while keeping commercial attribution metrics', () => {
    const synced = normalizeReadOnlyCrmRecords({
      tenantId: 't_dental_1',
      provider: 'dentrix',
      connection: {
        tenantId: 't_dental_1',
        provider: 'dentrix',
        accountId: 'dentrix-alpha',
        scopes: ['read:production'],
        accessToken: 'tok_ro',
        clientOwnedAccount: true,
        readOnlyCrm: true
      },
      rawRows: [
        {
          jobId: 'appt_501',
          locationId: 'loc_alpharetta',
          sourceChannel: 'google_maps',
          leadCreatedAt: '2026-11-10T10:00:00Z',
          bookedAt: '2026-11-10T10:30:00Z',
          completedAt: '2026-11-12T14:00:00Z',
          collectedRevenueUsd: 1150,
          directJobCostUsd: 420,
          monthKey: '2026-11',
          patientName: 'Jane Doe',
          dob: '1984-05-12',
          diagnosisCode: 'K02.9',
          insuranceMemberId: 'MEM9999'
        }
      ]
    });

    assert.equal(synced.status, 'verified');
    assert.equal(synced.phiFieldsStrippedCount, 4);
    assert.equal(synced.records.length, 1);
    const serialized = JSON.stringify(synced.records[0]);
    assert.equal(serialized.includes('Jane Doe'), false);
    assert.equal(serialized.includes('1984-05-12'), false);
    assert.equal(serialized.includes('K02.9'), false);
    assert.equal(synced.records[0].collectedRevenueUsd, 1150);
  });
});
