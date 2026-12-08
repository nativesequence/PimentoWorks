import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  SCHEMA_VERSION,
  CheckupReportSchema,
  calculateForecast
} from './index.ts';

const baseValidObservedReport = () => ({
  schemaVersion: SCHEMA_VERSION,
  runId: 'run-atl-2026-001',
  dataOrigin: 'observed' as const,
  collectedAt: '2026-12-08T04:00:00.000Z',
  business: {
    name: 'Decatur Air & Heat',
    city: 'Decatur, GA',
    websiteUrl: 'https://decaturair.example',
    primaryKeyword: 'ac repair near me',
    lat: 33.7748,
    lng: -84.2963,
    schemaType: 'HVACBusiness'
  },
  summary: {
    working: 'Mobile viewport configured and HTTPS active.',
    broken: 'No GA4 conversion tag or LocalBusiness JSON-LD detected.',
    quickWin: 'Add tap-to-call above the fold and install GA4 conversion events.'
  },
  pillars: [
    {
      id: 'web' as const,
      name: 'Website & GA4',
      status: 'observed' as const,
      score: 52,
      summary: '4.1s Lab LCP, no GA4 tag'
    },
    {
      id: 'maps' as const,
      name: 'Google Maps & GBP',
      status: 'unavailable' as const,
      score: null,
      summary: 'DataForSEO credentials not configured',
      unavailableReason: 'Missing DATAFORSEO_LOGIN'
    }
  ],
  evidenceRecords: [
    {
      id: 'ev-web-1',
      pillar: 'web' as const,
      title: 'Passive Website DOM & PageSpeed Inspection',
      status: 'observed' as const,
      source: 'Passive HTTP GET + PageSpeed Insights',
      collectedAt: '2026-12-08T04:00:00.000Z',
      collectionMethod: 'Read-only HTTP GET; never submits forms',
      limitations: 'Lab LCP measured on simulated Moto G Power 4G throttling',
      costUsd: 0
    }
  ],
  marketCells: [],
  opportunities: [
    {
      id: 'opp-1',
      pillar: 'web' as const,
      phase: '30' as const,
      title: 'Deploy GA4 call & form conversion events',
      rationale: 'No conversion tags found in public HTML',
      effort: 'low' as const,
      impact: 'high' as const
    }
  ],
  napChecks: [],
  geoProbes: [],
  scenarios: [],
  artifacts: {},
  costLedger: {
    budgetCapUsd: 1.5,
    totalSpentUsd: 0,
    entries: [
      {
        adapter: 'website',
        provider: 'passive-http',
        calls: 1,
        costUsd: 0,
        status: 'ok' as const
      }
    ]
  }
});

describe('CheckupReportSchema v1.0.0', () => {
  it('accepts a valid observed CheckupReport with partial unavailable pillars', () => {
    const parsed = CheckupReportSchema.parse(baseValidObservedReport());
    assert.equal(parsed.schemaVersion, '1.0.0');
    assert.equal(parsed.dataOrigin, 'observed');
    assert.equal(parsed.pillars[1].status, 'unavailable');
    assert.equal(parsed.pillars[1].score, null);
  });

  it('rejects a demo report that labels evidence or pillars as observed or verified', () => {
    const badDemo = {
      ...baseValidObservedReport(),
      dataOrigin: 'demo' as const
    };
    assert.throws(() => CheckupReportSchema.parse(badDemo), /Demo report cannot contain observed/);
  });

  it('rejects a partial marketCells grid that is neither 0 nor 25 cells', () => {
    const badGrid = {
      ...baseValidObservedReport(),
      marketCells: [
        {
          index: 0,
          row: 0,
          col: 0,
          label: 'NW Corner',
          lat: 33.8,
          lng: -84.3,
          keyword: 'ac repair',
          rank: 5,
          topCompetitors: [],
          status: 'observed' as const,
          collectedAt: '2026-12-08T04:00:00.000Z'
        }
      ]
    };
    assert.throws(() => CheckupReportSchema.parse(badGrid), /exactly 25 cells/);
  });

  it('rejects reports whose totalSpentUsd exceeds budgetCapUsd', () => {
    const overBudget = baseValidObservedReport();
    overBudget.costLedger.totalSpentUsd = 2.0;
    assert.throws(() => CheckupReportSchema.parse(overBudget), /cannot exceed budgetCapUsd/);
  });
});

describe('calculateForecast (Section 05 deterministic capacity-aware math)', () => {
  it('computes uncapped booked jobs, gross revenue, contribution profit, stack savings, and net impact', () => {
    const out = calculateForecast({
      avgJobValue: 750,
      monthlyOpportunities: 28,
      closeRatePct: 35,
      captureRatePct: 50,
      monthlyJobCapacity: 12,
      contributionMarginPct: 45,
      retainerMonthly: 3000,
      currentVendorStackMonthly: 3500
    });

    assert.equal(out.potentialIncrementalJobs, 4.9);
    assert.equal(out.bookedIncrementalJobs, 4.9);
    assert.equal(out.isCapacityCapped, false);
    assert.equal(out.modeledGrossRevenueMonthly, 3675);
    assert.equal(out.modeledContributionProfitMonthly, 1653.75);
    assert.equal(out.vendorStackSavingsMonthly, 500);
    assert.equal(out.netMonthlyImpact, -846.25);
    assert.equal(out.contributionPerJob, 337.5);
    assert.equal(out.jobsToCoverRetainer, 9);
  });

  it('strictly enforces the monthly job capacity cap min(potential, capacity)', () => {
    const out = calculateForecast({
      avgJobValue: 1000,
      monthlyOpportunities: 60,
      closeRatePct: 50,
      captureRatePct: 50,
      monthlyJobCapacity: 8,
      contributionMarginPct: 50,
      retainerMonthly: 3000,
      currentVendorStackMonthly: 3000
    });

    assert.equal(out.potentialIncrementalJobs, 15);
    assert.equal(out.bookedIncrementalJobs, 8);
    assert.equal(out.isCapacityCapped, true);
    assert.equal(out.modeledGrossRevenueMonthly, 8000);
    assert.equal(out.modeledContributionProfitMonthly, 4000);
    assert.equal(out.vendorStackSavingsMonthly, 0);
    assert.equal(out.netMonthlyImpact, 1000);
    assert.equal(out.jobsToCoverRetainer, 6);
  });

  it('handles zero capacity without inflating revenue or contribution', () => {
    const out = calculateForecast({
      avgJobValue: 900,
      monthlyOpportunities: 40,
      closeRatePct: 40,
      captureRatePct: 50,
      monthlyJobCapacity: 0,
      contributionMarginPct: 50,
      retainerMonthly: 3000,
      currentVendorStackMonthly: 2000
    });

    assert.equal(out.bookedIncrementalJobs, 0);
    assert.equal(out.isCapacityCapped, true);
    assert.equal(out.modeledGrossRevenueMonthly, 0);
    assert.equal(out.modeledContributionProfitMonthly, 0);
    assert.equal(out.vendorStackSavingsMonthly, 0);
    assert.equal(out.netMonthlyImpact, -3000);
  });
});
