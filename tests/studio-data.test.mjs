/* Unit tests for the Studio's sample economics and forecast math (studio/data.js). */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { REPORTS, computeForecast, OFFER_TIERS } from '../studio/data.js';

const forecast = (r, ids, fee = 3000) => {
  const d = r.defaultRoi;
  const total = r.fixes.reduce((t, f) => t + (f.captureAdd || 10), 0);
  const coverage = r.fixes.filter((f) => ids.includes(f.id)).reduce((t, f) => t + (f.captureAdd || 10), 0) / total;
  return computeForecast({
    avgJobValue: d.job, monthlyOpportunities: d.opp, closeRatePct: d.close, captureRatePct: d.capture * coverage,
    monthlyJobCapacity: d.capacity, contributionMarginPct: d.margin, retainerMonthly: fee, currentVendorStackMonthly: 0
  });
};

describe('Sample businesses', () => {
  for (const [key, r] of Object.entries(REPORTS)) {
    it(`${key}: the full plan earns more than the default $3,000 Growth fee, within capacity`, () => {
      const full = forecast(r, r.fixes.map((f) => f.id));
      assert.ok(full.contributionProfitMonthly > OFFER_TIERS.growth.defaultCost, `${key} full plan ${Math.round(full.contributionProfitMonthly)}`);
      assert.ok(full.bookedJobs <= r.defaultRoi.capacity);
      assert.ok(full.bookedJobs >= full.jobsToCoverRetainer, 'modeled jobs cover the fee break-even');
    });
    it(`${key}: the 30-day Sprint pays back within 6 months at the $3,500 midpoint`, () => {
      const sprint = forecast(r, r.fixes.filter((f) => f.phase === '30').map((f) => f.id));
      assert.ok(3500 / sprint.contributionProfitMonthly < 6);
    });
  }
});

describe('Forecast math', () => {
  it('caps booked jobs at capacity and applies contribution margin', () => {
    const f = computeForecast({ avgJobValue: 1000, monthlyOpportunities: 100, closeRatePct: 50, captureRatePct: 50, monthlyJobCapacity: 10, contributionMarginPct: 40, retainerMonthly: 3000, currentVendorStackMonthly: 0 });
    assert.equal(f.potentialJobs, 25);
    assert.equal(f.bookedJobs, 10);
    assert.equal(f.isCapacityCapped, true);
    assert.equal(f.contributionProfitMonthly, 4000);
    assert.equal(f.jobsToCoverRetainer, 8);
  });
});
