import {
  calculateForecast,
  ServiceCatalogSchema,
  EnterpriseIncentiveContractSchema,
  type ForecastInputs,
  type ForecastOutputs,
  type Location,
  type ServiceCatalog,
  type EnterpriseIncentiveContract
} from '../../schemas/src/index.ts';

export interface CrmJobRecord {
  jobId: string;
  tenantId: string;
  locationId: string;
  sourceChannel: string;
  leadCreatedAt: string;
  bookedAt?: string;
  completedAt?: string;
  collectedRevenueUsd: number;
  directJobCostUsd: number;
  monthKey: string; // YYYY-MM
}

export interface BusinessTwinSnapshot {
  tenantId: string;
  observedLeadCount: number;
  observedBookedCount: number;
  observedCompletedCount: number;
  observedCloseRatePct: number;
  observedAvgJobValueUsd: number;
  observedContributionMarginPct: number;
  observedMonthlyCollectedRevenueUsd: number;
  seasonalityIndexByMonth: Record<string, number>;
  calibratedForecast: ForecastOutputs;
}

/**
 * Stage 3 Living Business Twin:
 * Connects leads -> booked jobs -> completed/collected revenue and calibrates
 * deterministic Section 05 forecasts using actual close rates, margins, seasonality, and capacity.
 */
export function buildBusinessTwinSnapshot(params: {
  tenantId: string;
  jobs: CrmJobRecord[];
  monthlyOpportunities: number;
  captureRatePct: number;
  monthlyJobCapacity: number;
  retainerMonthly: number;
  currentVendorStackMonthly: number;
}): BusinessTwinSnapshot {
  const tenantJobs = params.jobs.filter((j) => j.tenantId === params.tenantId);
  const observedLeadCount = tenantJobs.length;
  const booked = tenantJobs.filter((j) => Boolean(j.bookedAt));
  const completed = tenantJobs.filter((j) => Boolean(j.completedAt) && j.collectedRevenueUsd > 0);

  const observedCloseRatePct =
    observedLeadCount > 0 ? Number(((booked.length / observedLeadCount) * 100).toFixed(1)) : 35;

  const totalCollected = completed.reduce((s, j) => s + j.collectedRevenueUsd, 0);
  const totalDirectCost = completed.reduce((s, j) => s + j.directJobCostUsd, 0);
  const observedAvgJobValueUsd =
    completed.length > 0 ? Number((totalCollected / completed.length).toFixed(2)) : 750;
  const observedContributionMarginPct =
    totalCollected > 0
      ? Number((((totalCollected - totalDirectCost) / totalCollected) * 100).toFixed(1))
      : 45;

  // Seasonality index across distinct months present in history
  const revByMonth = new Map<string, number>();
  for (const j of completed) {
    revByMonth.set(j.monthKey, (revByMonth.get(j.monthKey) ?? 0) + j.collectedRevenueUsd);
  }
  const monthCount = Math.max(1, revByMonth.size);
  const meanMonthlyRev = totalCollected / monthCount;
  const seasonalityIndexByMonth: Record<string, number> = {};
  for (const [m, rev] of revByMonth.entries()) {
    seasonalityIndexByMonth[m] = meanMonthlyRev > 0 ? Number((rev / meanMonthlyRev).toFixed(2)) : 1;
  }

  const forecastInputs: ForecastInputs = {
    avgJobValue: Math.max(1, observedAvgJobValueUsd),
    monthlyOpportunities: params.monthlyOpportunities,
    closeRatePct: Math.min(100, Math.max(0, observedCloseRatePct)),
    captureRatePct: params.captureRatePct,
    monthlyJobCapacity: params.monthlyJobCapacity,
    contributionMarginPct: Math.min(100, Math.max(0, observedContributionMarginPct)),
    retainerMonthly: params.retainerMonthly,
    currentVendorStackMonthly: params.currentVendorStackMonthly
  };

  return {
    tenantId: params.tenantId,
    observedLeadCount,
    observedBookedCount: booked.length,
    observedCompletedCount: completed.length,
    observedCloseRatePct,
    observedAvgJobValueUsd,
    observedContributionMarginPct,
    observedMonthlyCollectedRevenueUsd: Number(meanMonthlyRev.toFixed(2)),
    seasonalityIndexByMonth,
    calibratedForecast: calculateForecast(forecastInputs)
  };
}

/**
 * Haversine distance in statute miles between two lat/lng coordinates.
 */
export function haversineMiles(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 3958.7613;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Number((2 * R * Math.asin(Math.sqrt(a))).toFixed(2));
}

export interface TerritoryCannibalizationAlert {
  locationAId: string;
  locationAName: string;
  locationBId: string;
  locationBName: string;
  distanceMiles: number;
  combinedRadiusMiles: number;
  overlapMiles: number;
  sharedPrimaryKeyword: boolean;
  severity: 'low' | 'medium' | 'high';
  recommendation: string;
}

export interface MultiLocationRollup {
  parentTenantId: string;
  locationCount: number;
  totalMonthlyJobCapacity: number;
  totalMonthlyCollectedRevenueUsd: number;
  blendedCloseRatePct: number;
  cannibalizationAlerts: TerritoryCannibalizationAlert[];
}

/**
 * Stage 4 Multi-Location Rollup & Territory Cannibalization Analyzer.
 */
export function analyzeMultiLocationRollup(
  parentTenantId: string,
  locations: Location[],
  jobs: CrmJobRecord[]
): MultiLocationRollup {
  const alerts: TerritoryCannibalizationAlert[] = [];

  for (let i = 0; i < locations.length; i++) {
    for (let j = i + 1; j < locations.length; j++) {
      const a = locations[i];
      const b = locations[j];
      const dist = haversineMiles(a.lat, a.lng, b.lat, b.lng);
      const combined = a.serviceRadiusMiles + b.serviceRadiusMiles;
      const overlap = Number((combined - dist).toFixed(2));
      if (overlap > 0) {
        const sameKw =
          a.primaryKeyword.trim().toLowerCase() === b.primaryKeyword.trim().toLowerCase();
        const severity =
          overlap >= Math.min(a.serviceRadiusMiles, b.serviceRadiusMiles) && sameKw
            ? 'high'
            : overlap >= 3
              ? 'medium'
              : 'low';
        alerts.push({
          locationAId: a.id,
          locationAName: a.name,
          locationBId: b.id,
          locationBName: b.name,
          distanceMiles: dist,
          combinedRadiusMiles: combined,
          overlapMiles: overlap,
          sharedPrimaryKeyword: sameKw,
          severity,
          recommendation: sameKw
            ? `Split geo-bid exclusions and assign distinct neighborhood service pages between ${a.name} and ${b.name} (${overlap} mi overlap on "${a.primaryKeyword}").`
            : `Monitor zip-code impression share across the ${overlap} mi overlap corridor.`
        });
      }
    }
  }

  const totalMonthlyJobCapacity = locations.reduce((s, l) => s + l.monthlyJobCapacity, 0);
  const completed = jobs.filter((j) => Boolean(j.completedAt));
  const booked = jobs.filter((j) => Boolean(j.bookedAt));
  const months = new Set(completed.map((j) => j.monthKey));
  const totalRev = completed.reduce((s, j) => s + j.collectedRevenueUsd, 0);

  return {
    parentTenantId,
    locationCount: locations.length,
    totalMonthlyJobCapacity,
    totalMonthlyCollectedRevenueUsd: Number((totalRev / Math.max(1, months.size)).toFixed(2)),
    blendedCloseRatePct: jobs.length ? Number(((booked.length / jobs.length) * 100).toFixed(1)) : 0,
    cannibalizationAlerts: alerts
  };
}

/**
 * Stage 5 Assistant-Ready Machine-Readable Service Catalog (Schema.org OfferCatalog).
 */
export function buildAssistantServiceCatalog(params: {
  tenantId: string;
  providerName: string;
  areaServed: string[];
  authorizedBookingEndpoint?: string;
  offers: Array<{
    sku: string;
    name: string;
    description: string;
    minPrice: number;
    maxPrice: number;
    unitText: string;
    availabilityWindow: string;
  }>;
}): ServiceCatalog {
  return ServiceCatalogSchema.parse({
    '@context': 'https://schema.org',
    '@type': 'OfferCatalog',
    tenantId: params.tenantId,
    providerName: params.providerName,
    areaServed: params.areaServed,
    authorizedBookingEndpoint: params.authorizedBookingEndpoint,
    bookingAuthScheme: params.authorizedBookingEndpoint ? 'oauth2_pkce' : 'none',
    updatedAt: new Date().toISOString(),
    itemListElement: params.offers.map((o) => ({
      '@type': 'Offer',
      sku: o.sku,
      name: o.name,
      description: o.description,
      priceSpecification: {
        priceCurrency: 'USD',
        minPrice: o.minPrice,
        maxPrice: o.maxPrice,
        unitText: o.unitText
      },
      availabilityWindow: o.availabilityWindow
    }))
  });
}

export interface EnterpriseIncentiveResult {
  eligible: boolean;
  reason: string;
  baseRetainerMonthlyUsd: number;
  verifiedIncrementalRevenueUsd: number;
  outcomeIncentiveUsd: number;
  totalMonthlyFeeUsd: number;
}

/**
 * Stage 5 Enterprise Hybrid Base + Verified Incremental Outcome Incentive Calculator.
 * Strictly gated on Enterprise tier + verified clean end-to-end CRM attribution.
 */
export function calculateEnterpriseIncentive(
  raw: EnterpriseIncentiveContract
): EnterpriseIncentiveResult {
  const c = EnterpriseIncentiveContractSchema.parse(raw);
  if (!c.crmAttributionClean) {
    return {
      eligible: false,
      reason: 'Hybrid outcome incentive blocked: end-to-end CRM attribution is not verified clean. Billed at base retainer only.',
      baseRetainerMonthlyUsd: c.baseRetainerMonthlyUsd,
      verifiedIncrementalRevenueUsd: 0,
      outcomeIncentiveUsd: 0,
      totalMonthlyFeeUsd: c.baseRetainerMonthlyUsd
    };
  }

  const incremental = Math.max(
    0,
    c.verifiedActualCollectedRevenueMonthlyUsd - c.verifiedBaselineCollectedRevenueMonthlyUsd
  );
  const rawIncentive = incremental * (c.incrementalOutcomeSharePct / 100);
  const cappedIncentive = Number(Math.min(rawIncentive, c.monthlyIncentiveCapUsd).toFixed(2));

  return {
    eligible: true,
    reason: 'Verified clean CRM attribution active; incremental outcome incentive computed within contractual cap.',
    baseRetainerMonthlyUsd: c.baseRetainerMonthlyUsd,
    verifiedIncrementalRevenueUsd: Number(incremental.toFixed(2)),
    outcomeIncentiveUsd: cappedIncentive,
    totalMonthlyFeeUsd: Number((c.baseRetainerMonthlyUsd + cappedIncentive).toFixed(2))
  };
}

export * from './automations.ts';

