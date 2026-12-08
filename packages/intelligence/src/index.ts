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

/* ------------------------------------------------------------------ */
/* Ask Pimento: plain-English answers                                  */
/* ------------------------------------------------------------------ */

import { plainEnglish } from './plain.ts';
export { plainEnglish };

const sentence = (s: string) => {
  const t = s.trim().replace(/[.;,\s]+$/, '');
  return t ? `${t.charAt(0).toUpperCase()}${t.slice(1)}.` : '';
};
const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const dayLabel = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
const listJoin = (items: string[]) =>
  items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

const PILLAR_CHECKS: Record<string, string> = {
  web: 'website check',
  maps: 'map scan',
  nap: 'listings check',
  reviews: 'review check',
  geo: 'AI search check',
  social: 'ads check'
};
const evidenceLabel = (e: EvidenceRecord) =>
  e.status === 'unavailable'
    ? `${sentence(PILLAR_CHECKS[e.pillar] || e.title).slice(0, -1)} (not run yet)`
    : `${/baseline/i.test(e.title) ? 'Starting' : 'Latest'} ${PILLAR_CHECKS[e.pillar] || plainEnglish(e.title)}, ${dayLabel(e.collectedAt)}`;
/** Splits "Did X, added Y; wired Z" into separate past-tense steps. */
const steps = (s: string) => s.split(/[;,]\s+(?=(?:[a-z]+ed|[A-Z][a-z]+ed)\b)/).map((x) => x.trim()).filter(Boolean);

const PILLAR_WORDS: Record<string, string> = {
  web: 'website',
  maps: 'Google Maps',
  nap: 'business listings',
  reviews: 'reviews',
  geo: 'AI search',
  social: 'ads and social'
};

/** Which parts of the account a question is about. Empty means "in general". */
const TOPICS: Array<{ re: RegExp; pillars: string[] }> = [
  { re: /web\s?site|\bsite\b|speed|load|mobile|page|\bforms?\b|track|analytics|\bcalls?\b|phone/i, pillars: ['web'] },
  { re: /\bmaps?\b|rank|coverage|top\s?(3|three)|listing|director|profile|\bgbp\b|\bnap\b|local pack/i, pillars: ['maps', 'nap'] },
  { re: /review|stars?\b|rating/i, pillars: ['reviews'] },
  { re: /\bai\b|chatgpt|gemini|perplexity|assistant|\bgeo\b/i, pillars: ['geo'] },
  { re: /\bads?\b|budget|campaign|keyword|social|meta|facebook/i, pillars: ['social'] }
];
const ASKS_UNKNOWNS = /unknown|unavailable|missing|not (yet )?(know|measured|tracked)|gaps?\b|can.?t (see|tell)/i;

/**
 * Stage 3 Tenant-Scoped Read-Only `Ask Pimento` Assistant:
 * 1. Runs adversarial prompt-injection & cross-tenant firewall.
 * 2. Enforces tenant isolation on all Evidence & Growth Ledger inputs.
 * 3. Answers in plain English, cites the exact Evidence & Ledger IDs it used, discloses unknowns,
 *    and points change requests to the approval queue (it never changes anything itself).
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
        "I can't help with that one. I only answer questions about your own account, I can't see other businesses, and I can't change any of my rules.",
      citedEvidenceIds: [],
      citedLedgerIds: [],
      unknownsDisclosed: [],
      routedToApproval: false,
      blockedByPolicy: true,
      policyReason: safety.blockedReason
    });
  }

  // Filter strictly to target tenant's own ledger entries, newest first
  const ownLedger = params.ledgerEntries
    .filter((l) => l.tenantId === params.targetTenantId)
    .sort((x, y) => y.deployedAt.localeCompare(x.deployedAt));
  const unavailableEvidence = params.evidenceRecords.filter((e) => e.status === 'unavailable');
  const observedEvidence = params.evidenceRecords.filter(
    (e) => e.status === 'observed' || e.status === 'verified'
  );

  const unknownsDisclosed = unavailableEvidence.map(
    (e) => `${PILLAR_WORDS[e.pillar] ? sentence(PILLAR_WORDS[e.pillar]).slice(0, -1) : e.title} is not measured yet (${plainEnglish(lowerFirst(e.limitations))})`
  );
  if (observedEvidence.length === 0) {
    unknownsDisclosed.push('Nothing has been measured for this account yet.');
  }

  const question = params.question.trim();
  const pillars = new Set(TOPICS.filter((t) => t.re.test(question)).flatMap((t) => t.pillars));
  const onTopic = <T extends { pillar: string }>(rows: T[]) => (pillars.size ? rows.filter((r) => pillars.has(r.pillar)) : rows);
  const wantsUnknowns = ASKS_UNKNOWNS.test(question);
  const wantsHistory = /chang|did|new|recent|done|work|going|improv|why/i.test(question);
  const onlyUnknowns = wantsUnknowns && !pillars.size && !wantsHistory;
  const ledgerHits = onlyUnknowns ? [] : onTopic(ownLedger).slice(0, 2);
  const evidenceHits = onlyUnknowns ? unavailableEvidence.slice(0, 3) : onTopic(observedEvidence).slice(0, 2);
  const sources = [
    ...ledgerHits.map((l) => ({ id: l.id, label: `${PILLAR_WORDS[l.pillar] ? sentence(PILLAR_WORDS[l.pillar]).slice(0, -1) : 'Change'} change, ${dayLabel(l.deployedAt)}` })),
    ...evidenceHits.map((e) => ({ id: e.id, label: evidenceLabel(e) }))
  ];
  const citedLedgerIds = ledgerHits.map((l) => l.id);
  const citedEvidenceIds = evidenceHits.map((e) => e.id);

  if (safety.isChangeRequest) {
    return AskPimentoResponseSchema.parse({
      tenantId: params.targetTenantId,
      question: params.question,
      answer:
        "I can read your account but I can't change it, and nothing changes without your OK. Send this to your account team: it comes back as a card under Your call, with a dry run and an undo plan, and it only goes live if you approve it.",
      citedEvidenceIds,
      citedLedgerIds,
      unknownsDisclosed,
      routedToApproval: true,
      blockedByPolicy: false,
      sources
    });
  }

  const parts: string[] = [];
  const topicWords = listJoin([...pillars].map((p) => PILLAR_WORDS[p]).filter((w, i, all) => w && all.indexOf(w) === i));

  if (!onlyUnknowns) {
    if (ledgerHits.length) {
      ledgerHits.forEach((l, i) => {
        const lead = i === 0 ? `On ${dayLabel(l.deployedAt)}, we` : `Before that, on ${dayLabel(l.deployedAt)}, we`;
        const did = steps(plainEnglish(l.diffSummary).replace(/[.\s]+$/, '')).map(lowerFirst);
        parts.push(`${lead} ${listJoin(did)}.`);
        const result = lowerFirst(plainEnglish(l.outcome)).replace(/[.\s]+$/, '');
        const label =
          l.outcomeStatus === 'verified' || l.outcomeStatus === 'observed'
            ? 'What happened'
            : l.outcomeStatus === 'demo'
              ? 'What happened (sample numbers)'
              : 'What we expect';
        parts.push(`${label}: ${result}.`);
      });
    } else if (pillars.size) {
      parts.push(`We haven't changed anything on your ${topicWords || 'account'} yet.`);
      const gaps = unavailableEvidence.filter((e) => pillars.has(e.pillar));
      parts.push(
        evidenceHits.length
          ? `The latest measurement is the ${listJoin(evidenceHits.map((e) => evidenceLabel(e).replace(/^Starting/, 'starting').replace(/^Latest/, 'latest').replace(/, ([A-Z])/, ' from $1')))}.`
          : gaps.length
            ? `${listJoin(gaps.map((e) => `${PILLAR_WORDS[e.pillar]} is not measured yet (${plainEnglish(lowerFirst(e.limitations))})`))}, so I won't guess.`.replace(/^./, (c) => c.toUpperCase())
            : `There's no ${listJoin([...pillars].map((p) => PILLAR_CHECKS[p]))} on file yet, so I won't guess.`
      );
      evidenceHits.push(...gaps.filter((g) => !evidenceHits.includes(g)));
      sources.push(...gaps.map((e) => ({ id: e.id, label: evidenceLabel(e) })));
      citedEvidenceIds.push(...gaps.map((e) => e.id));
    } else {
      parts.push("Nothing has been changed on your account yet. The first changes show up here, with proof, as soon as you approve them.");
    }
  }

  if (wantsUnknowns || (unknownsDisclosed.length && parts.length === 0)) {
    parts.push(
      unknownsDisclosed.length
        ? `${unknownsDisclosed.length === 1 ? 'One gap right now' : `${unknownsDisclosed.length} gaps right now`}: ${listJoin(unknownsDisclosed)}. We leave ${unknownsDisclosed.length === 1 ? 'it' : 'them'} out of every number rather than guess.`
        : 'Nothing is missing right now. Every source we use is reporting.'
    );
  } else if (ledgerHits.length && [...pillars].some((p) => unavailableEvidence.some((e) => e.pillar === p))) {
    parts.push(`We can't measure ${topicWords} yet, so we don't make claims about it.`);
  }

  return AskPimentoResponseSchema.parse({
    tenantId: params.targetTenantId,
    question: params.question,
    answer: parts.join(' '),
    citedEvidenceIds,
    citedLedgerIds,
    unknownsDisclosed,
    routedToApproval: false,
    blockedByPolicy: false,
    sources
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
