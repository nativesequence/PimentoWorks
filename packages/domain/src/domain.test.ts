import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBusinessTwinSnapshot,
  analyzeMultiLocationRollup,
  buildAssistantServiceCatalog,
  calculateEnterpriseIncentive,
  CLIENT_AUTOMATION_CATALOG,
  LAYER_C_EXCLUDED_SUMMARY,
  getAutomationsForTier,
  getAutomationsForVertical,
  getAutomationCatalogSummary
} from './index.ts';
import { FORBIDDEN_V1_ACTIONS } from '../../policy/src/index.ts';

describe('Stage 3 Living Business Twin', () => {
  it('calibrates Section 05 forecast from actual CRM leads -> booked -> collected job margins', () => {
    const twin = buildBusinessTwinSnapshot({
      tenantId: 't_hvac_decatur',
      jobs: [
        { jobId: 'j1', tenantId: 't_hvac_decatur', locationId: 'loc1', sourceChannel: 'gbp', leadCreatedAt: '2026-07-02T10:00:00Z', bookedAt: '2026-07-02T11:00:00Z', completedAt: '2026-07-03T15:00:00Z', collectedRevenueUsd: 1000, directJobCostUsd: 500, monthKey: '2026-07' },
        { jobId: 'j2', tenantId: 't_hvac_decatur', locationId: 'loc1', sourceChannel: 'google_ads', leadCreatedAt: '2026-08-05T10:00:00Z', bookedAt: '2026-08-05T12:00:00Z', completedAt: '2026-08-06T15:00:00Z', collectedRevenueUsd: 1400, directJobCostUsd: 700, monthKey: '2026-08' },
        { jobId: 'j3', tenantId: 't_hvac_decatur', locationId: 'loc1', sourceChannel: 'gbp', leadCreatedAt: '2026-08-10T10:00:00Z', collectedRevenueUsd: 0, directJobCostUsd: 0, monthKey: '2026-08' },
        { jobId: 'j4', tenantId: 't_hvac_decatur', locationId: 'loc1', sourceChannel: 'gbp', leadCreatedAt: '2026-08-14T10:00:00Z', collectedRevenueUsd: 0, directJobCostUsd: 0, monthKey: '2026-08' }
      ],
      monthlyOpportunities: 30,
      captureRatePct: 50,
      monthlyJobCapacity: 6,
      retainerMonthly: 3000,
      currentVendorStackMonthly: 3400
    });

    assert.equal(twin.observedCloseRatePct, 50);
    assert.equal(twin.observedAvgJobValueUsd, 1200);
    assert.equal(twin.observedContributionMarginPct, 50);
    // Potential = 30 * 50% * 50% = 7.5 jobs -> capped at 6 jobs!
    assert.equal(twin.calibratedForecast.isCapacityCapped, true);
    assert.equal(twin.calibratedForecast.bookedIncrementalJobs, 6);
    assert.equal(twin.calibratedForecast.modeledContributionProfitMonthly, 3600);
  });
});

describe('Stage 4 Multi-Location Rollup & Territory Cannibalization', () => {
  it('detects overlapping service radii on shared keywords between nearby branches', () => {
    const rollup = analyzeMultiLocationRollup(
      't_parent_ga',
      [
        { id: 'loc_decatur', tenantId: 't_parent_ga', name: 'Decatur Branch', city: 'Decatur', state: 'GA', lat: 33.7748, lng: -84.2963, serviceRadiusMiles: 8, primaryKeyword: 'ac repair near me', monthlyJobCapacity: 15 },
        { id: 'loc_tucker', tenantId: 't_parent_ga', name: 'Tucker Branch', city: 'Tucker', state: 'GA', lat: 33.8545, lng: -84.2171, serviceRadiusMiles: 8, primaryKeyword: 'ac repair near me', monthlyJobCapacity: 12 }
      ],
      []
    );
    assert.equal(rollup.locationCount, 2);
    assert.equal(rollup.totalMonthlyJobCapacity, 27);
    assert.equal(rollup.cannibalizationAlerts.length, 1);
    assert.equal(rollup.cannibalizationAlerts[0].severity, 'high');
    assert.ok(rollup.cannibalizationAlerts[0].overlapMiles > 8);
  });
});

describe('Stage 5 Service Catalog & Enterprise Hybrid Incentive', () => {
  it('builds a valid Schema.org OfferCatalog with authorized booking endpoint', () => {
    const catalog = buildAssistantServiceCatalog({
      tenantId: 't_ent_1',
      providerName: 'Peachtree Comfort HVAC',
      areaServed: ['Decatur, GA', 'Tucker, GA'],
      authorizedBookingEndpoint: 'https://api.pimentoworks.com/booking/v1/t_ent_1',
      offers: [
        {
          sku: 'ac-diag',
          name: 'Same-Day AC Diagnostic',
          description: 'Full cooling system inspection with upfront written repair quote.',
          minPrice: 89,
          maxPrice: 129,
          unitText: 'visit',
          availabilityWindow: 'Mon-Sat 07:00-19:00 ET'
        }
      ]
    });
    assert.equal(catalog['@type'], 'OfferCatalog');
    assert.equal(catalog.bookingAuthScheme, 'oauth2_pkce');
    assert.equal(catalog.itemListElement.length, 1);
  });

  it('gates Enterprise outcome incentive strictly on clean CRM attribution and cap', () => {
    const blocked = calculateEnterpriseIncentive({
      tenantId: 't_ent_1',
      tier: 'enterprise',
      baseRetainerMonthlyUsd: 8500,
      crmAttributionClean: false,
      verifiedBaselineCollectedRevenueMonthlyUsd: 100000,
      verifiedActualCollectedRevenueMonthlyUsd: 140000,
      incrementalOutcomeSharePct: 10,
      monthlyIncentiveCapUsd: 3500
    });
    assert.equal(blocked.eligible, false);
    assert.equal(blocked.outcomeIncentiveUsd, 0);
    assert.equal(blocked.totalMonthlyFeeUsd, 8500);

    const eligible = calculateEnterpriseIncentive({
      tenantId: 't_ent_1',
      tier: 'enterprise',
      baseRetainerMonthlyUsd: 8500,
      crmAttributionClean: true,
      verifiedBaselineCollectedRevenueMonthlyUsd: 100000,
      verifiedActualCollectedRevenueMonthlyUsd: 140000,
      incrementalOutcomeSharePct: 10,
      monthlyIncentiveCapUsd: 3500
    });
    assert.equal(eligible.eligible, true);
    assert.equal(eligible.verifiedIncrementalRevenueUsd, 40000);
    assert.equal(eligible.outcomeIncentiveUsd, 3500); // Capped at $3,500 (10% of $40k = $4k)
    assert.equal(eligible.totalMonthlyFeeUsd, 12000);
  });
});

describe('Option 2 Safe Client Automation Catalog (26 Layer A + Layer B Workflows)', () => {
  it('defines 26 workflows across 6 categories with zero Layer C collisions and strict dental HIPAA safety', () => {
    assert.equal(CLIENT_AUTOMATION_CATALOG.length, 26);
    assert.equal(new Set(CLIENT_AUTOMATION_CATALOG.map((w) => w.id)).size, 26);
    assert.equal(LAYER_C_EXCLUDED_SUMMARY.length, 5);

    const summary = getAutomationCatalogSummary();
    assert.equal(Object.keys(summary.byCategory).length, 6);

    for (const wf of CLIENT_AUTOMATION_CATALOG) {
      assert.equal(
        FORBIDDEN_V1_ACTIONS.has(wf.actionType),
        false,
        `Catalog workflow ${wf.id} must not use forbidden Layer C action ${wf.actionType}`
      );
    }

    const dental = getAutomationsForVertical('dental');
    assert.ok(dental.length >= 12);
    assert.ok(dental.every((w) => w.hipaaSafeMode === true));

    assert.equal(getAutomationsForTier('expansion').length, 26);
    assert.ok(getAutomationsForTier('growth').length < 26);
    assert.ok(getAutomationsForTier('foundation_sprint').length > 0);
  });
});
