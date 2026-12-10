import { z } from 'zod';
import { EpistemicStatusSchema, PillarIdSchema } from './primitives.ts';

export const AuthorityLevelSchema = z.enum(['L0_OBSERVE', 'L1_RECOMMEND', 'L2_PREPARE', 'L3_EXECUTE']);
export type AuthorityLevel = z.infer<typeof AuthorityLevelSchema>;

export const RoleSchema = z.enum(['owner', 'manager', 'viewer', 'operator', 'system']);
export type Role = z.infer<typeof RoleSchema>;

export const OfferTierSchema = z.enum(['free_checkup', 'foundation_sprint', 'growth', 'expansion', 'enterprise']);
export type OfferTier = z.infer<typeof OfferTierSchema>;

export const TenantSchema = z.object({
  id: z.string().regex(/^[a-z0-9_-]{3,64}$/),
  name: z.string().min(1),
  parentTenantId: z.string().regex(/^[a-z0-9_-]{3,64}$/).nullable().default(null),
  tier: OfferTierSchema,
  retainerMonthlyUsd: z.number().min(0),
  directMediaSpendMonthlyUsd: z.number().min(0).default(0),
  networkBenchmarkOptIn: z.boolean().default(false),
  createdAt: z.string().datetime()
});
export type Tenant = z.infer<typeof TenantSchema>;

export const LocationSchema = z.object({
  id: z.string().min(1),
  tenantId: z.string().min(1),
  name: z.string().min(1),
  city: z.string().min(1),
  state: z.string().length(2),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  serviceRadiusMiles: z.number().positive().default(10),
  primaryKeyword: z.string().min(1),
  websiteUrl: z.string().url().optional(),
  monthlyJobCapacity: z.number().int().min(0).default(15)
});
export type Location = z.infer<typeof LocationSchema>;

export const IntakeSubmissionSchema = z.object({
  id: z.string().min(1),
  businessName: z.string().min(1),
  city: z.string().min(1),
  websiteUrl: z.string().url().optional(),
  primaryKeyword: z.string().min(1),
  vertical: z.string().min(1),
  locationsBracket: z.enum(['1 location', '2 to 5 locations', '6+ locations']),
  contactName: z.string().min(1),
  contactEmail: z.string().email(),
  contactPhone: z.string().optional(),
  goals: z.array(z.string().min(1)).min(1),
  currentMonthlySpendUsd: z.number().min(0),
  lat: z.number().min(-90).max(90).default(33.7748),
  lng: z.number().min(-180).max(180).default(-84.2963),
  pipelineStatus: z.enum([
    'queued_tier1',
    'tier1_passed',
    'tier1_rejected',
    'queued_tier2',
    'pending_redaction',
    'published_link',
    'walkthrough_booked',
    'converted_client'
  ]).default('queued_tier1'),
  createdAt: z.string().datetime()
});
export type IntakeSubmission = z.infer<typeof IntakeSubmissionSchema>;

export const GrowthLedgerEntrySchema = z.object({
  id: z.string().min(1),
  tenantId: z.string().min(1),
  locationId: z.string().min(1).optional(),
  pillar: PillarIdSchema,
  hypothesis: z.string().min(1),
  approvalId: z.string().min(1),
  approvedBy: z.string().min(1),
  actor: z.string().min(1),
  authorityLevel: AuthorityLevelSchema,
  diffSummary: z.string().min(1),
  verificationTest: z.string().min(1),
  verificationPassed: z.boolean(),
  deployedAt: z.string().datetime(),
  outcome: z.string().min(1),
  outcomeStatus: EpistemicStatusSchema,
  limitations: z.string().min(1),
  rollbackPlan: z.string().min(1),
  createdAt: z.string().datetime()
});
export type GrowthLedgerEntry = z.infer<typeof GrowthLedgerEntrySchema>;

export const PulseCategorySchema = z.enum([
  'uptime',
  'synthetic_form',
  'tag_integrity',
  'low_star_review',
  'gbp_edit',
  'cpa_anomaly'
]);
export type PulseCategory = z.infer<typeof PulseCategorySchema>;

export const PulseIncidentSchema = z.object({
  id: z.string().min(1),
  tenantId: z.string().min(1),
  locationId: z.string().min(1).optional(),
  category: PulseCategorySchema,
  severity: z.enum(['info', 'warning', 'critical']),
  title: z.string().min(1),
  detail: z.string().min(1),
  dedupeKey: z.string().min(1),
  detectedAt: z.string().datetime(),
  cooldownUntil: z.string().datetime(),
  status: z.enum(['open', 'acknowledged', 'resolved']).default('open'),
  evidenceStatus: EpistemicStatusSchema
});
export type PulseIncident = z.infer<typeof PulseIncidentSchema>;

export const ApprovalItemSchema = z.object({
  id: z.string().min(1),
  tenantId: z.string().min(1),
  locationId: z.string().min(1).optional(),
  actionType: z.enum([
    'gbp_description_update',
    'negative_keyword_hygiene',
    'review_reply_stage',
    'landing_page_deploy',
    'budget_reallocation',
    'unclosed_estimate_watchdog_draft',
    'field_photo_gbp_pipeline_draft',
    'review_reply_copilot_draft',
    'seasonal_campaign_draft',
    'crew_capacity_ad_pacing_draft',
    'recurring_maintenance_recall_digest',
    'gbp_qa_watchdog_draft'
  ]),
  authorityLevel: AuthorityLevelSchema,
  title: z.string().min(1),
  proposedDiff: z.string().min(1),
  estimatedSpendDeltaUsd: z.number().default(0),
  dryRunPassed: z.boolean(),
  dryRunNotes: z.string().min(1),
  status: z.enum(['pending', 'approved', 'rejected', 'executed']).default('pending'),
  createdAt: z.string().datetime(),
  decidedAt: z.string().datetime().optional(),
  decidedBy: z.string().optional()
});
export type ApprovalItem = z.infer<typeof ApprovalItemSchema>;

export const WeeklyGrowthBriefSchema = z.object({
  id: z.string().min(1),
  tenantId: z.string().min(1),
  periodStart: z.string().datetime(),
  periodEnd: z.string().datetime(),
  generatedAt: z.string().datetime(),
  executiveSummary: z.object({
    growthHeadline: z.string().min(1),
    retainerMonthlyUsd: z.number().min(0),
    directMediaSpendUsd: z.number().min(0),
    completedWorkCount: z.number().int().min(0),
    pendingDecisionCount: z.number().int().min(0),
    topPriorityNextWeek: z.string().min(1)
  }),
  verifiedLedgerIds: z.array(z.string()),
  openIncidentIds: z.array(z.string()),
  pendingApprovalIds: z.array(z.string()),
  emailHtml: z.string().min(1)
});
export type WeeklyGrowthBrief = z.infer<typeof WeeklyGrowthBriefSchema>;

export const ExperimentSchema = z.object({
  id: z.string().min(1),
  tenantId: z.string().min(1),
  title: z.string().min(1),
  hypothesis: z.string().min(1),
  baselineMetric: z.string().min(1),
  controlWindow: z.string().min(1),
  attributionLimits: z.string().min(1),
  status: z.enum(['running', 'won', 'failed', 'inconclusive']),
  verifiedResult: z.string().min(1),
  evidenceStatus: EpistemicStatusSchema,
  startedAt: z.string().datetime(),
  completedAt: z.string().datetime().optional()
});
export type Experiment = z.infer<typeof ExperimentSchema>;

export const AtlasLayerTypeSchema = z.enum([
  'search_demand',
  'competitor_density',
  'review_velocity',
  'territory_coverage',
  'seasonality',
  'job_profitability'
]);

export const AtlasLayerSchema = z.object({
  id: z.string().min(1),
  tenantId: z.string().min(1),
  region: z.string().min(1),
  layerType: AtlasLayerTypeSchema,
  source: z.string().min(1),
  freshnessIso: z.string().datetime(),
  resolution: z.string().min(1),
  coveragePct: z.number().min(0).max(100),
  status: EpistemicStatusSchema,
  gapDisclosure: z.string().min(1),
  cells: z.array(
    z.object({
      cellId: z.string().min(1),
      label: z.string().min(1),
      lat: z.number(),
      lng: z.number(),
      value: z.number().nullable(),
      unit: z.string().min(1),
      hasGap: z.boolean()
    })
  )
});
export type AtlasLayer = z.infer<typeof AtlasLayerSchema>;

export const AskPimentoResponseSchema = z.object({
  tenantId: z.string().min(1),
  question: z.string().min(1),
  answer: z.string().min(1),
  citedEvidenceIds: z.array(z.string()),
  citedLedgerIds: z.array(z.string()),
  unknownsDisclosed: z.array(z.string()),
  routedToApproval: z.boolean().default(false),
  blockedByPolicy: z.boolean().default(false),
  policyReason: z.string().optional(),
  /** Plain-language label for each cited id, for display next to the answer. */
  sources: z.array(z.object({ id: z.string().min(1), label: z.string().min(1) })).optional()
});
export type AskPimentoResponse = z.infer<typeof AskPimentoResponseSchema>;

export const NetworkBenchmarkSchema = z.object({
  benchmarkId: z.string().min(1),
  vertical: z.string().min(1),
  region: z.string().min(1),
  interventionType: z.string().min(1),
  cohortSize: z.number().int().min(0),
  suppressed: z.boolean(),
  suppressionReason: z.string().optional(),
  medianConversionLiftPct: z.number().nullable(),
  medianMapTop3Delta: z.number().nullable(),
  medianCostPerBookedJobUsd: z.number().nullable(),
  methodologyNote: z.string().min(1),
  updatedAt: z.string().datetime()
}).superRefine((b, ctx) => {
  if (b.cohortSize < 10 && !b.suppressed) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Small cohorts (< 10 consented businesses) must be suppressed to prevent re-identification',
      path: ['suppressed']
    });
  }
  if (b.suppressed && (b.medianConversionLiftPct !== null || b.medianMapTop3Delta !== null || b.medianCostPerBookedJobUsd !== null)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Suppressed benchmarks must null out aggregate metrics',
      path: ['suppressed']
    });
  }
});
export type NetworkBenchmark = z.infer<typeof NetworkBenchmarkSchema>;

export const ServiceCatalogSchema = z.object({
  '@context': z.literal('https://schema.org'),
  '@type': z.literal('OfferCatalog'),
  tenantId: z.string().min(1),
  providerName: z.string().min(1),
  areaServed: z.array(z.string().min(1)).min(1),
  authorizedBookingEndpoint: z.string().url().optional(),
  bookingAuthScheme: z.enum(['none', 'oauth2_pkce', 'signed_webhook']).default('oauth2_pkce'),
  updatedAt: z.string().datetime(),
  itemListElement: z.array(
    z.object({
      '@type': z.literal('Offer'),
      sku: z.string().min(1),
      name: z.string().min(1),
      description: z.string().min(1),
      priceSpecification: z.object({
        priceCurrency: z.literal('USD'),
        minPrice: z.number().min(0),
        maxPrice: z.number().min(0),
        unitText: z.string().min(1)
      }),
      availabilityWindow: z.string().min(1)
    })
  ).min(1)
});
export type ServiceCatalog = z.infer<typeof ServiceCatalogSchema>;

export const EnterpriseIncentiveContractSchema = z.object({
  tenantId: z.string().min(1),
  tier: z.literal('enterprise'),
  baseRetainerMonthlyUsd: z.number().min(5000),
  crmAttributionClean: z.boolean(),
  verifiedBaselineCollectedRevenueMonthlyUsd: z.number().min(0),
  verifiedActualCollectedRevenueMonthlyUsd: z.number().min(0),
  incrementalOutcomeSharePct: z.number().min(0).max(20),
  monthlyIncentiveCapUsd: z.number().min(0)
});
export type EnterpriseIncentiveContract = z.infer<typeof EnterpriseIncentiveContractSchema>;
