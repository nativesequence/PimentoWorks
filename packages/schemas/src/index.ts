import { z } from 'zod';

export const SCHEMA_VERSION = '1.0.0' as const;

export const EpistemicStatusSchema = z.enum([
  'demo',
  'observed',
  'modeled',
  'verified',
  'unavailable'
]);
export type EpistemicStatus = z.infer<typeof EpistemicStatusSchema>;

export const PillarIdSchema = z.enum([
  'maps',
  'reviews',
  'web',
  'nap',
  'geo',
  'social'
]);
export type PillarId = z.infer<typeof PillarIdSchema>;

export const EvidenceRecordSchema = z.object({
  id: z.string().min(1),
  pillar: PillarIdSchema,
  title: z.string().min(1),
  status: EpistemicStatusSchema,
  source: z.string().min(1),
  collectedAt: z.string().datetime(),
  collectionMethod: z.string().min(1),
  limitations: z.string().min(1),
  costUsd: z.number().min(0).default(0),
  rawArtifactKey: z.string().min(1).optional(),
  errorReason: z.string().min(1).optional()
});
export type EvidenceRecord = z.infer<typeof EvidenceRecordSchema>;

export const CompetitorSnapshotSchema = z.object({
  name: z.string().min(1),
  rating: z.number().min(0).max(5).nullable().optional(),
  reviewCount: z.number().int().min(0).nullable().optional(),
  placeId: z.string().min(1).optional(),
  note: z.string().optional()
});
export type CompetitorSnapshot = z.infer<typeof CompetitorSnapshotSchema>;

export const MarketCellSchema = z.object({
  index: z.number().int().min(0).max(24),
  row: z.number().int().min(0).max(4),
  col: z.number().int().min(0).max(4),
  label: z.string().min(1),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  keyword: z.string().min(1),
  rank: z.number().int().min(1).max(100).nullable(),
  topCompetitors: z.array(CompetitorSnapshotSchema).max(5),
  status: EpistemicStatusSchema,
  collectedAt: z.string().datetime()
});
export type MarketCell = z.infer<typeof MarketCellSchema>;

export const OpportunitySchema = z.object({
  id: z.string().min(1),
  pillar: PillarIdSchema,
  phase: z.enum(['30', '60', '90']),
  title: z.string().min(1),
  rationale: z.string().min(1),
  effort: z.enum(['low', 'medium', 'high']).default('medium'),
  impact: z.enum(['low', 'medium', 'high']).default('high')
});
export type Opportunity = z.infer<typeof OpportunitySchema>;

export const ForecastInputsSchema = z.object({
  avgJobValue: z.number().positive(),
  monthlyOpportunities: z.number().min(0),
  closeRatePct: z.number().min(0).max(100),
  captureRatePct: z.number().min(0).max(100),
  monthlyJobCapacity: z.number().min(0),
  contributionMarginPct: z.number().min(0).max(100),
  retainerMonthly: z.number().min(0),
  currentVendorStackMonthly: z.number().min(0)
});
export type ForecastInputs = z.infer<typeof ForecastInputsSchema>;

export const ForecastOutputsSchema = z.object({
  potentialIncrementalJobs: z.number().min(0),
  bookedIncrementalJobs: z.number().min(0),
  isCapacityCapped: z.boolean(),
  modeledGrossRevenueMonthly: z.number().min(0),
  modeledContributionProfitMonthly: z.number().min(0),
  vendorStackSavingsMonthly: z.number().min(0),
  netMonthlyImpact: z.number(),
  contributionPerJob: z.number().min(0),
  jobsToCoverRetainer: z.number().int().min(1).nullable()
});
export type ForecastOutputs = z.infer<typeof ForecastOutputsSchema>;

export const ScenarioSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  status: z.literal('modeled'),
  selectedOpportunityIds: z.array(z.string().min(1)),
  offerTier: z.enum(['growth', 'expansion', 'enterprise']).default('growth'),
  foundationSprintOneTimeUsd: z.number().min(2500).max(4500).default(3500),
  mediaSpendMonthlySeparateUsd: z.number().min(0).default(0),
  inputs: ForecastInputsSchema,
  outputs: ForecastOutputsSchema
});
export type Scenario = z.infer<typeof ScenarioSchema>;

export const PillarScoreSchema = z.object({
  id: PillarIdSchema,
  name: z.string().min(1),
  status: EpistemicStatusSchema,
  score: z.number().min(0).max(100).nullable(),
  summary: z.string().min(1),
  unavailableReason: z.string().optional()
});
export type PillarScore = z.infer<typeof PillarScoreSchema>;

export const WebsiteFindingSchema = z.object({
  title: z.string().min(1),
  status: EpistemicStatusSchema,
  detail: z.string().min(1)
});

export const WebsiteAuditSchema = z.object({
  finalUrl: z.string().url().optional(),
  httpStatus: z.number().int().optional(),
  mobileLabLcpMs: z.number().min(0).nullable().optional(),
  mobileFieldLcpMs: z.number().min(0).nullable().optional(),
  mobilePerformanceScore: z.number().min(0).max(100).nullable().optional(),
  hasTelLink: z.boolean().optional(),
  hasFormElement: z.boolean().optional(),
  hasLocalBusinessSchema: z.boolean().optional(),
  hasGa4Tag: z.boolean().optional(),
  hasGtmTag: z.boolean().optional(),
  hasGoogleAdsTag: z.boolean().optional(),
  hasMetaPixel: z.boolean().optional(),
  bannerNote: z.string().optional(),
  fieldNote: z.string().optional(),
  issues: z.array(z.string()).default([]),
  findings: z.array(WebsiteFindingSchema).default([])
});
export type WebsiteAudit = z.infer<typeof WebsiteAuditSchema>;

export const NapCheckSchema = z.object({
  dir: z.string().min(1),
  note: z.string().min(1),
  ok: z.boolean()
});

export const CostLedgerEntrySchema = z.object({
  adapter: z.string().min(1),
  provider: z.string().min(1),
  calls: z.number().int().min(0),
  costUsd: z.number().min(0),
  status: z.enum(['ok', 'unavailable', 'error', 'budget_exceeded']),
  note: z.string().optional()
});
export type CostLedgerEntry = z.infer<typeof CostLedgerEntrySchema>;

export const CheckupReportSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  runId: z.string().min(1),
  dataOrigin: z.enum(['demo', 'observed']),
  collectedAt: z.string().datetime(),
  business: z.object({
    name: z.string().min(1),
    city: z.string().min(1),
    websiteUrl: z.string().url().optional(),
    primaryKeyword: z.string().min(1),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    schemaType: z.string().default('LocalBusiness')
  }),
  summary: z.object({
    working: z.string().min(1),
    broken: z.string().min(1),
    quickWin: z.string().min(1)
  }),
  pillars: z.array(PillarScoreSchema).min(1),
  evidenceRecords: z.array(EvidenceRecordSchema).min(1),
  marketCells: z.array(MarketCellSchema).default([]),
  opportunities: z.array(OpportunitySchema).default([]),
  websiteAudit: WebsiteAuditSchema.optional(),
  napChecks: z.array(NapCheckSchema).default([]),
  geoProbes: z.array(z.any()).default([]),
  defaultForecastInputs: ForecastInputsSchema.partial().optional(),
  scenarios: z.array(ScenarioSchema).default([]),
  artifacts: z.object({
    mobileScreenshotUrl: z.string().min(1).optional(),
    desktopScreenshotUrl: z.string().min(1).optional()
  }).default({}),
  quickWins: z.object({
    gbpDescription: z.string().optional(),
    reviewTemplates: z.string().optional()
  }).optional(),
  costLedger: z.object({
    budgetCapUsd: z.number().min(0),
    totalSpentUsd: z.number().min(0),
    entries: z.array(CostLedgerEntrySchema)
  })
}).superRefine((report, ctx) => {
  if (report.dataOrigin === 'demo') {
    for (const rec of report.evidenceRecords) {
      if (rec.status === 'observed' || rec.status === 'verified') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Demo report cannot contain ${rec.status} evidence record (${rec.id})`,
          path: ['evidenceRecords']
        });
      }
    }
    for (const pillar of report.pillars) {
      if (pillar.status === 'observed' || pillar.status === 'verified') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Demo report cannot contain ${pillar.status} pillar (${pillar.id})`,
          path: ['pillars']
        });
      }
    }
  }
  if (report.marketCells.length > 0 && report.marketCells.length !== 25) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `marketCells must either be empty (unavailable) or contain exactly 25 cells, received ${report.marketCells.length}`,
      path: ['marketCells']
    });
  }
  if (report.costLedger.totalSpentUsd > report.costLedger.budgetCapUsd + 1e-6) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'totalSpentUsd cannot exceed budgetCapUsd',
      path: ['costLedger', 'totalSpentUsd']
    });
  }
});

export type CheckupReport = z.infer<typeof CheckupReportSchema>;

export { calculateForecast } from './forecast.ts';
