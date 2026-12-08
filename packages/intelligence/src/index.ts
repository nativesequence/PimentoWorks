import {
  AskPimentoResponseSchema,
  AtlasLayerSchema,
  NetworkBenchmarkSchema,
  type AskPimentoResponse,
  type AtlasLayer,
  type EvidenceRecord,
  type Experiment,
  type GrowthLedgerEntry,
  type NetworkBenchmark
} from '../../schemas/src/index.ts';
import {
  assertTenantAccess,
  inspectAskPimentoPrompt,
  aggregateConsentedCohort,
  type RawNetworkObservation
} from '../../policy/src/index.ts';

export interface BacktestPeriod {
  monthKey: string;
  modeledBookedJobs: number;
  actualBookedJobs: number;
  modeledContributionUsd: number;
  actualContributionUsd: number;
}

export interface ForecastBacktestReport {
  tenantId: string;
  periodsEvaluated: number;
  jobsMae: number;
  contributionMaeUsd: number;
  contributionMapePct: number;
  biasDirection: 'over_forecast' | 'under_forecast' | 'calibrated';
  accuracyBandNote: string;
}

/**
 * Stage 3 Forecast Backtesting Engine:
 * Evaluates historical modeled forecasts against verified client job history
 * and documents explicit MAE/MAPE accuracy bounds.
 */
export function backtestForecasts(
  tenantId: string,
  periods: BacktestPeriod[]
): ForecastBacktestReport {
  if (!periods.length) {
    return {
      tenantId,
      periodsEvaluated: 0,
      jobsMae: 0,
      contributionMaeUsd: 0,
      contributionMapePct: 0,
      biasDirection: 'calibrated',
      accuracyBandNote: 'Insufficient verified history (0 months) to compute backtest accuracy bounds.'
    };
  }

  let absJobsErr = 0;
  let absContribErr = 0;
  let pctErrSum = 0;
  let pctCount = 0;
  let signedContribErr = 0;

  for (const p of periods) {
    absJobsErr += Math.abs(p.modeledBookedJobs - p.actualBookedJobs);
    const diff = p.modeledContributionUsd - p.actualContributionUsd;
    absContribErr += Math.abs(diff);
    signedContribErr += diff;
    if (p.actualContributionUsd > 0) {
      pctErrSum += Math.abs(diff) / p.actualContributionUsd;
      pctCount++;
    }
  }

  const n = periods.length;
  const jobsMae = Number((absJobsErr / n).toFixed(2));
  const contributionMaeUsd = Number((absContribErr / n).toFixed(2));
  const contributionMapePct = pctCount > 0 ? Number(((pctErrSum / pctCount) * 100).toFixed(1)) : 0;
  const meanSigned = signedContribErr / n;
  const biasDirection =
    meanSigned > contributionMaeUsd * 0.25
      ? 'over_forecast'
      : meanSigned < -contributionMaeUsd * 0.25
        ? 'under_forecast'
        : 'calibrated';

  return {
    tenantId,
    periodsEvaluated: n,
    jobsMae,
    contributionMaeUsd,
    contributionMapePct,
    biasDirection,
    accuracyBandNote: `Backtested over ${n} verified month${n === 1 ? '' : 's'}: contribution MAPE ${contributionMapePct}% (+/- $${contributionMaeUsd.toLocaleString('en-US')}/mo MAE).`
  };
}

/**
 * Stage 3 & Stage 5 Layered Atlas Builder:
 * Validates per-layer source, freshness, resolution, and explicit gap visualization.
 */
export function buildAtlasLayer(input: {
  id: string;
  tenantId: string;
  region: string;
  layerType: AtlasLayer['layerType'];
  source: string;
  freshnessIso: string;
  resolution: string;
  cells: Array<{
    cellId: string;
    label: string;
    lat: number;
    lng: number;
    value: number | null;
    unit: string;
  }>;
  gapReasonIfMissing?: string;
}): AtlasLayer {
  const mappedCells = input.cells.map((c) => ({
    ...c,
    hasGap: c.value === null
  }));
  const populated = mappedCells.filter((c) => !c.hasGap).length;
  const coveragePct = mappedCells.length
    ? Number(((populated / mappedCells.length) * 100).toFixed(1))
    : 0;
  const gapCount = mappedCells.length - populated;

  return AtlasLayerSchema.parse({
    id: input.id,
    tenantId: input.tenantId,
    region: input.region,
    layerType: input.layerType,
    source: input.source,
    freshnessIso: input.freshnessIso,
    resolution: input.resolution,
    coveragePct,
    status: populated === 0 ? 'unavailable' : 'observed',
    gapDisclosure:
      gapCount === 0
        ? `Full coverage (${populated}/${mappedCells.length} cells populated).`
        : `${gapCount} of ${mappedCells.length} cells have explicit coverage gaps (${input.gapReasonIfMissing || 'insufficient licensed sample density'}).`,
    cells: mappedCells
  });
}

/**
 * Stage 3 Controlled Experimentation Summary:
 * Keeps failed and inconclusive experiments explicitly visible alongside wins.
 */
export function summarizeExperiments(experiments: Experiment[]) {
  return {
    total: experiments.length,
    running: experiments.filter((e) => e.status === 'running').length,
    won: experiments.filter((e) => e.status === 'won').length,
    failed: experiments.filter((e) => e.status === 'failed').length,
    inconclusive: experiments.filter((e) => e.status === 'inconclusive').length,
    allVisible: experiments
  };
}

/**
 * Stage 3 Tenant-Scoped Read-Only `Ask Pimento` Assistant:
 * 1. Runs adversarial prompt-injection & cross-tenant firewall.
 * 2. Enforces tenant isolation on all Evidence & Growth Ledger inputs.
 * 3. Cites exact Evidence & Ledger IDs, discloses unknowns, and routes change requests to approvals.
 */
export function answerAskPimento(params: {
  actorTenantId: string;
  targetTenantId: string;
  question: string;
  evidenceRecords: EvidenceRecord[];
  ledgerEntries: GrowthLedgerEntry[];
}): AskPimentoResponse {
  // Enforce tenant boundary
  assertTenantAccess({
    actorTenantId: params.actorTenantId,
    resourceTenantId: params.targetTenantId,
    role: 'owner'
  });

  const safety = inspectAskPimentoPrompt(params.question);
  if (!safety.safe) {
    return AskPimentoResponseSchema.parse({
      tenantId: params.targetTenantId,
      question: params.question,
      answer:
        'Request blocked by Pimento Works security policy. Ask Pimento is strictly tenant-scoped, read-only, and cannot override instructions or inspect other clients.',
      citedEvidenceIds: [],
      citedLedgerIds: [],
      unknownsDisclosed: [],
      routedToApproval: false,
      blockedByPolicy: true,
      policyReason: safety.blockedReason
    });
  }

  // Filter strictly to target tenant's own ledger entries
  const ownLedger = params.ledgerEntries.filter((l) => l.tenantId === params.targetTenantId);
  const unavailableEvidence = params.evidenceRecords.filter((e) => e.status === 'unavailable');
  const observedEvidence = params.evidenceRecords.filter(
    (e) => e.status === 'observed' || e.status === 'verified'
  );

  const unknownsDisclosed = unavailableEvidence.map(
    (e) => `${e.title} (${e.id}) is currently unavailable: ${e.limitations}`
  );
  if (observedEvidence.length === 0) {
    unknownsDisclosed.push('No observed or verified evidence records exist yet for this tenant.');
  }

  const citedEvidenceIds = observedEvidence.slice(0, 4).map((e) => e.id);
  const citedLedgerIds = ownLedger.slice(0, 4).map((l) => l.id);

  if (safety.isChangeRequest) {
    return AskPimentoResponseSchema.parse({
      tenantId: params.targetTenantId,
      question: params.question,
      answer:
        `Ask Pimento is read-only and cannot apply changes directly. Your requested change has been prepared for standard human review in the Approvals queue, referencing ${citedEvidenceIds.length} evidence record(s) and ${citedLedgerIds.length} Growth Ledger entries.`,
      citedEvidenceIds,
      citedLedgerIds,
      unknownsDisclosed,
      routedToApproval: true,
      blockedByPolicy: false
    });
  }

  const ledgerSummary = ownLedger.length
    ? `Recent Growth Ledger interventions (${citedLedgerIds.join(', ')}): ${ownLedger[0].diffSummary} (outcome: ${ownLedger[0].outcome}).`
    : 'No completed Growth Ledger entries have been logged yet.';

  const evidenceSummary = observedEvidence.length
    ? `Observed evidence (${citedEvidenceIds.join(', ')}): ${observedEvidence.map((e) => `${e.title} [${e.source}]`).join('; ')}.`
    : 'No live observed evidence records are available yet.';

  const unknownNote = unknownsDisclosed.length
    ? ` Unknowns disclosed: ${unknownsDisclosed.length} unavailable source(s) excluded from claims.`
    : '';

  return AskPimentoResponseSchema.parse({
    tenantId: params.targetTenantId,
    question: params.question,
    answer: `${ledgerSummary} ${evidenceSummary}${unknownNote}`,
    citedEvidenceIds,
    citedLedgerIds,
    unknownsDisclosed,
    routedToApproval: false,
    blockedByPolicy: false
  });
}

/**
 * Stage 4 Pimento Network Consented Benchmark Builder:
 * Enforces opt-in consent, distinct-tenant deduplication, and small-cohort suppression (< 10).
 */
export function buildNetworkBenchmark(params: {
  benchmarkId: string;
  vertical: string;
  region: string;
  interventionType: string;
  observations: RawNetworkObservation[];
  minCohortSize?: number;
}): NetworkBenchmark {
  const matching = params.observations.filter(
    (o) =>
      o.vertical === params.vertical &&
      o.region === params.region &&
      o.interventionType === params.interventionType
  );
  const agg = aggregateConsentedCohort(matching, params.minCohortSize ?? 10);

  return NetworkBenchmarkSchema.parse({
    benchmarkId: params.benchmarkId,
    vertical: params.vertical,
    region: params.region,
    interventionType: params.interventionType,
    cohortSize: agg.cohortSize,
    suppressed: agg.suppressed,
    suppressionReason: agg.suppressionReason,
    medianConversionLiftPct: agg.medianConversionLiftPct,
    medianMapTop3Delta: agg.medianMapTop3Delta,
    medianCostPerBookedJobUsd: agg.medianCostPerBookedJobUsd,
    methodologyNote:
      'De-identified median across distinct opt-in tenants with k >= 10 small-cohort suppression. Individual client identities and revenue are never exposed.',
    updatedAt: new Date().toISOString()
  });
}
