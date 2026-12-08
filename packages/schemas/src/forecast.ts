import {
  ForecastInputsSchema,
  ForecastOutputsSchema,
  type ForecastInputs,
  type ForecastOutputs
} from './index.ts';

/**
 * Deterministic capacity-aware, contribution-margin-adjusted ROI forecast
 * per MASTER_BRIEF.md Section 05.
 */
export function calculateForecast(rawInputs: ForecastInputs): ForecastOutputs {
  const input = ForecastInputsSchema.parse(rawInputs);

  const potentialIncrementalJobs =
    input.monthlyOpportunities *
    (input.closeRatePct / 100) *
    (input.captureRatePct / 100);

  const bookedIncrementalJobs = Math.min(
    potentialIncrementalJobs,
    input.monthlyJobCapacity
  );
  const isCapacityCapped = potentialIncrementalJobs > input.monthlyJobCapacity;

  const modeledGrossRevenueMonthly = bookedIncrementalJobs * input.avgJobValue;
  const modeledContributionProfitMonthly =
    modeledGrossRevenueMonthly * (input.contributionMarginPct / 100);

  const vendorStackSavingsMonthly = Math.max(
    0,
    input.currentVendorStackMonthly - input.retainerMonthly
  );
  const netMonthlyImpact =
    modeledContributionProfitMonthly +
    vendorStackSavingsMonthly -
    input.retainerMonthly;

  const contributionPerJob =
    input.avgJobValue * (input.contributionMarginPct / 100);
  const jobsToCoverRetainer =
    contributionPerJob > 0 && input.retainerMonthly > 0
      ? Math.ceil(input.retainerMonthly / contributionPerJob)
      : null;

  return ForecastOutputsSchema.parse({
    potentialIncrementalJobs: Number(potentialIncrementalJobs.toFixed(4)),
    bookedIncrementalJobs: Number(bookedIncrementalJobs.toFixed(4)),
    isCapacityCapped,
    modeledGrossRevenueMonthly: Number(modeledGrossRevenueMonthly.toFixed(2)),
    modeledContributionProfitMonthly: Number(
      modeledContributionProfitMonthly.toFixed(2)
    ),
    vendorStackSavingsMonthly: Number(vendorStackSavingsMonthly.toFixed(2)),
    netMonthlyImpact: Number(netMonthlyImpact.toFixed(2)),
    contributionPerJob: Number(contributionPerJob.toFixed(2)),
    jobsToCoverRetainer
  });
}
