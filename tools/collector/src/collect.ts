import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  SCHEMA_VERSION,
  CheckupReportSchema,
  type CheckupReport,
  type Opportunity
} from '../../../packages/schemas/src/index.ts';
import { CostTracker } from './cost-tracker.ts';
import { collectWebsitePillar } from './adapters/website.ts';
import { collectMaps5x5Pillar } from './adapters/maps.ts';
import { collectReputationPillar } from './adapters/reputation.ts';
import type { DnsResolver } from './ssrf.ts';

export interface CollectProspectInput {
  businessName: string;
  city: string;
  websiteUrl?: string;
  primaryKeyword: string;
  lat: number;
  lng: number;
  schemaType?: string;
  spacingMiles?: number;
  budgetCapUsd?: number;
  outDir?: string;
  captureScreenshots?: boolean;
  skipPageSpeed?: boolean;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  dnsResolver?: DnsResolver;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'prospect';
}

export async function collectProspectCheckup(
  input: CollectProspectInput
): Promise<{ report: CheckupReport; reportPath?: string }> {
  const env = input.env ?? process.env;
  const budgetCapUsd =
    input.budgetCapUsd ??
    (Number(env.COLLECTOR_MAX_BUDGET_USD) || 1.5);
  const costTracker = new CostTracker(budgetCapUsd);
  const runId = `run-${new Date().toISOString().slice(0, 10)}-${crypto.randomBytes(3).toString('hex')}`;
  const collectedAt = new Date().toISOString();

  if (input.outDir) {
    await fs.mkdir(input.outDir, { recursive: true });
  }

  // Run adapters with partial-success isolation
  const [webRes, mapsRes, repRes] = await Promise.all([
    collectWebsitePillar({
      websiteUrl: input.websiteUrl,
      outDir: input.outDir,
      captureScreenshots: input.captureScreenshots ?? false,
      pageSpeedApiKey: env.PAGESPEED_API_KEY,
      skipPageSpeed: input.skipPageSpeed ?? false,
      costTracker,
      fetchImpl: input.fetchImpl,
      dnsResolver: input.dnsResolver
    }),
    collectMaps5x5Pillar({
      businessName: input.businessName,
      keyword: input.primaryKeyword,
      centerLat: input.lat,
      centerLng: input.lng,
      spacingMiles: input.spacingMiles ?? 1.5,
      dataForSeoLogin: env.DATAFORSEO_LOGIN,
      dataForSeoPassword: env.DATAFORSEO_PASSWORD,
      costTracker,
      fetchImpl: input.fetchImpl
    }),
    collectReputationPillar({
      businessName: input.businessName,
      city: input.city,
      googlePlacesApiKey: env.GOOGLE_PLACES_API_KEY,
      costTracker,
      fetchImpl: input.fetchImpl
    })
  ]);

  // Build prioritized opportunities strictly from observed findings
  const opportunities: Opportunity[] = [];
  if (webRes.status === 'observed') {
    if (!webRes.websiteAudit.hasGa4Tag && !webRes.websiteAudit.hasGtmTag) {
      opportunities.push({
        id: 'web',
        pillar: 'web',
        phase: '30',
        title: 'Deploy GA4 & call/form conversion tracking',
        rationale: 'No GA4 or GTM container was detected in the observed public HTML.',
        effort: 'low',
        impact: 'high'
      });
    }
    if (!webRes.websiteAudit.hasLocalBusinessSchema) {
      opportunities.push({
        id: 'geo',
        pillar: 'geo',
        phase: '60',
        title: 'Publish LocalBusiness JSON-LD & neighborhood service pages',
        rationale: 'No LocalBusiness structured schema was detected on the homepage.',
        effort: 'medium',
        impact: 'high'
      });
    }
  }
  if (mapsRes.status === 'observed' && (mapsRes.score ?? 100) < 60) {
    opportunities.push({
      id: 'maps',
      pillar: 'maps',
      phase: '30',
      title: 'Expand 5x5 Map Pack Top-3 coverage & GBP categories',
      rationale: `${mapsRes.summary}.`,
      effort: 'medium',
      impact: 'high'
    });
  }
  if (repRes.status === 'observed') {
    opportunities.push({
      id: 'reviews',
      pillar: 'reviews',
      phase: '60',
      title: 'Launch guided post-job review velocity playbook',
      rationale: `Observed reputation baseline: ${repRes.summary}.`,
      effort: 'low',
      impact: 'medium'
    });
  }

  const evidenceRecords = [
    webRes.evidence,
    mapsRes.evidence,
    repRes.evidence,
    {
      id: 'ev-geo-1',
      pillar: 'geo' as const,
      title: 'AI Search Visibility (GEO) Probe',
      status: 'unavailable' as const,
      source: 'Grounded AI Search Probe (Optional Stage 1A)',
      collectedAt,
      collectionMethod: 'Optional API-grounded buyer prompt check (not executed in lean run)',
      limitations: 'AI surface probing was not enabled for this run. Zero synthetic responses generated.',
      costUsd: 0
    }
  ];

  const pillars = [
    {
      id: 'maps' as const,
      name: 'Google Maps & GBP',
      status: mapsRes.status,
      score: mapsRes.score,
      summary: mapsRes.summary,
      unavailableReason: mapsRes.unavailableReason
    },
    {
      id: 'reviews' as const,
      name: 'Reviews & Velocity',
      status: repRes.status,
      score: repRes.score,
      summary: repRes.summary,
      unavailableReason: repRes.unavailableReason
    },
    {
      id: 'web' as const,
      name: 'Website & GA4',
      status: webRes.status,
      score: webRes.score,
      summary: webRes.summary,
      unavailableReason: webRes.unavailableReason
    },
    {
      id: 'nap' as const,
      name: 'Listings & NAP',
      status: repRes.napChecks.length ? ('observed' as const) : ('unavailable' as const),
      score: null,
      summary: repRes.napChecks.length
        ? 'Google Business Profile snapshot captured; third-party directory crawl deferred to Stage 1B.'
        : 'Directory NAP check unavailable until Google Places / directory adapter is configured.',
      unavailableReason: repRes.napChecks.length ? undefined : 'Requires configured directory/Places source'
    },
    {
      id: 'geo' as const,
      name: 'AI Search (GEO)',
      status: 'unavailable' as const,
      score: null,
      summary: 'Grounded AI probe not executed in this run',
      unavailableReason: 'Optional grounded AI probe disabled'
    },
    {
      id: 'social' as const,
      name: 'Social & Active Ads',
      status: 'unavailable' as const,
      score: null,
      summary: 'Public Social & Ad Transparency adapter scheduled for Stage 1B',
      unavailableReason: 'Stage 1B pillar adapter'
    }
  ];

  const report = CheckupReportSchema.parse({
    schemaVersion: SCHEMA_VERSION,
    runId,
    dataOrigin: 'observed',
    collectedAt,
    business: {
      name: input.businessName,
      city: input.city,
      websiteUrl: input.websiteUrl,
      primaryKeyword: input.primaryKeyword,
      lat: input.lat,
      lng: input.lng,
      schemaType: input.schemaType || 'LocalBusiness'
    },
    summary: {
      working:
        webRes.status === 'observed'
          ? `Observed public website reachable (${webRes.summary}).`
          : 'Collector run completed with explicit partial-success reporting.',
      broken:
        webRes.websiteAudit.issues[0] ||
        mapsRes.unavailableReason ||
        'Inspect observed evidence cards below.',
      quickWin:
        opportunities[0]?.title ||
        'Review observed findings in the Studio before configuring Foundation Sprint tasks.'
    },
    pillars,
    evidenceRecords,
    marketCells: mapsRes.marketCells,
    opportunities,
    websiteAudit: webRes.websiteAudit,
    napChecks: repRes.napChecks,
    geoProbes: [],
    defaultForecastInputs: {
      avgJobValue: 750,
      monthlyOpportunities: 24,
      closeRatePct: 35,
      captureRatePct: 45,
      monthlyJobCapacity: 12,
      contributionMarginPct: 45,
      retainerMonthly: 3000,
      currentVendorStackMonthly: 3250
    },
    scenarios: [],
    artifacts: webRes.artifacts,
    quickWins: {
      gbpDescription: `${input.businessName} serves homeowners and businesses across ${input.city} for ${input.primaryKeyword}. Review and tailor service guarantees, hours, and license details before publishing.`,
      reviewTemplates: `5-STAR REPLY:\n"Thank you for choosing ${input.businessName} in ${input.city}! We appreciate your trust."\n\nRECOVERY REPLY:\n"Thank you for sharing this feedback with ${input.businessName}. Please reach out to our office directly so we can make this right."`
    },
    costLedger: costTracker.toLedger()
  });

  let reportPath: string | undefined;
  if (input.outDir) {
    reportPath = path.join(input.outDir, 'report.json');
    await fs.writeFile(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  }

  return { report, reportPath };
}
