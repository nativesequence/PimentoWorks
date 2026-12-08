import { PlatformStore, type ActorCtx } from './store.ts';
import { SCHEMA_VERSION } from '../../schemas/src/index.ts';
import {
  buildBusinessTwinSnapshot,
  analyzeMultiLocationRollup,
  buildAssistantServiceCatalog,
  calculateEnterpriseIncentive,
  CLIENT_AUTOMATION_CATALOG,
  LAYER_C_EXCLUDED_SUMMARY,
  getAutomationsForTier
} from '../../domain/src/index.ts';
import {
  buildAtlasLayer,
  buildNetworkBenchmark,
  backtestForecasts,
  summarizeExperiments,
  answerAskPimento
} from '../../intelligence/src/index.ts';
import { evaluateExecutionPolicy } from '../../policy/src/index.ts';

const OP: ActorCtx = { actorTenantId: 'ops', role: 'operator' };

function randHex(bytes = 4): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return [...arr].map((b) => b.toString(16).padStart(2, '0')).join('');
}

let cachedStore: PlatformStore | null = null;

export function getBrowserDemoStore(): PlatformStore {
  if (cachedStore) return cachedStore;
  const store = new PlatformStore();

  store.upsertTenant({
    id: 't_peachtree_hvac',
    name: 'Peachtree Comfort HVAC',
    parentTenantId: null,
    tier: 'expansion',
    retainerMonthlyUsd: 6000,
    directMediaSpendMonthlyUsd: 3200,
    networkBenchmarkOptIn: true,
    createdAt: '2026-09-01T12:00:00.000Z'
  });

  store.upsertTenant({
    id: 't_magnolia_dental',
    name: 'Magnolia Family Dental',
    parentTenantId: null,
    tier: 'growth',
    retainerMonthlyUsd: 3250,
    directMediaSpendMonthlyUsd: 1600,
    networkBenchmarkOptIn: true,
    createdAt: '2026-10-01T12:00:00.000Z'
  });

  store.addLocation(OP, {
    id: 'loc_decatur',
    tenantId: 't_peachtree_hvac',
    name: 'Decatur HQ',
    city: 'Decatur',
    state: 'GA',
    lat: 33.7748,
    lng: -84.2963,
    serviceRadiusMiles: 8,
    primaryKeyword: 'ac repair near me',
    websiteUrl: 'https://peachtreecomfort.example',
    monthlyJobCapacity: 14
  });
  store.addLocation(OP, {
    id: 'loc_tucker',
    tenantId: 't_peachtree_hvac',
    name: 'Tucker / Northlake Branch',
    city: 'Tucker',
    state: 'GA',
    lat: 33.8545,
    lng: -84.2171,
    serviceRadiusMiles: 8,
    primaryKeyword: 'ac repair near me',
    websiteUrl: 'https://peachtreecomfort.example/tucker',
    monthlyJobCapacity: 11
  });

  store.saveCheckupReport(OP, 't_peachtree_hvac', {
    schemaVersion: SCHEMA_VERSION,
    runId: 'run-baseline-2026-09',
    dataOrigin: 'observed',
    collectedAt: '2026-09-05T14:00:00.000Z',
    business: {
      name: 'Peachtree Comfort HVAC',
      city: 'Decatur, GA',
      websiteUrl: 'https://peachtreecomfort.example',
      primaryKeyword: 'ac repair near me',
      lat: 33.7748,
      lng: -84.2963,
      schemaType: 'HVACBusiness'
    },
    summary: {
      working: '4.7-star rating across Decatur with strong emergency demand.',
      broken: '4.8s mobile LCP, 14 NAP mismatches, and zero GA4 conversion tracking.',
      quickWin: 'Repair mobile conversion UX, install GA4 call/form tracking, and sync 14 directories.'
    },
    pillars: [
      { id: 'maps', name: 'Google Maps & GBP', status: 'observed', score: 54, summary: '4 of 25 pins in Top 3 at baseline' },
      { id: 'web', name: 'Website & GA4', status: 'observed', score: 48, summary: '4.8s Lab LCP; zero GA4 conversion tags' },
      { id: 'reviews', name: 'Reviews & Velocity', status: 'observed', score: 66, summary: '4.7 stars; 2 new reviews in 90d' },
      { id: 'nap', name: 'Listings & NAP', status: 'observed', score: 44, summary: '14 directory conflicts' },
      { id: 'geo', name: 'AI Search (GEO)', status: 'unavailable', score: null, summary: 'AI surface probe added in month 2', unavailableReason: 'Optional at baseline' },
      { id: 'social', name: 'Social & Active Ads', status: 'observed', score: 62, summary: 'Active Google Ads without conversion tags' }
    ],
    evidenceRecords: [
      { id: 'ev-web-base', pillar: 'web', title: 'Baseline Mobile Speed & Passive DOM Audit', status: 'observed', source: 'PageSpeed Insights + Playwright', collectedAt: '2026-09-05T14:00:00.000Z', collectionMethod: 'Passive GET + headless 390x844 capture', limitations: 'Lab 4G throttling', costUsd: 0 },
      { id: 'ev-maps-base', pillar: 'maps', title: 'Baseline 5x5 Map Pack Geo-Grid', status: 'observed', source: 'DataForSEO Maps Live API', collectedAt: '2026-09-05T14:01:00.000Z', collectionMethod: '25-point 1.5mi grid around Decatur HQ', limitations: 'Rankings vary by exact GPS point', costUsd: 0.05 },
      { id: 'ev-geo-base', pillar: 'geo', title: 'Baseline AI Search Surface Probe', status: 'unavailable', source: 'Grounded AI Search Probe', collectedAt: '2026-09-05T14:02:00.000Z', collectionMethod: 'Skipped at initial baseline', limitations: 'Not enabled at baseline run', costUsd: 0 }
    ],
    marketCells: [],
    opportunities: [],
    napChecks: [],
    geoProbes: [],
    scenarios: [],
    artifacts: {},
    costLedger: { budgetCapUsd: 1.5, totalSpentUsd: 0.082, entries: [] }
  });
  store.transitionToGrowthRoom(OP, 't_peachtree_hvac', 'expansion', 6000);

  store.appendGrowthLedger(OP, {
    id: 'led-001',
    tenantId: 't_peachtree_hvac',
    locationId: 'loc_decatur',
    pillar: 'web',
    hypothesis: 'Replacing 2.6MB hero slider and adding above-fold tap-to-call + GA4 events lifts mobile conversion rate.',
    approvalId: 'apr-001',
    approvedBy: 'owner@peachtreecomfort.example',
    actor: 'christian@pimentoworks.com',
    authorityLevel: 'L2_PREPARE',
    diffSummary: 'Compressed mobile hero to WebP (LCP 4.8s -> 1.2s), added sticky tap-to-call CTA, wired GA4 call & form conversion events.',
    verificationTest: 'Playwright 390x844 LCP check + GA4 DebugView event verification',
    verificationPassed: true,
    deployedAt: '2026-09-18T16:30:00.000Z',
    outcome: 'Mobile LCP verified at 1.2s; 34 tracked calls and 19 form leads logged in first 30 days.',
    outcomeStatus: 'demo',
    limitations: 'Direct repeat callers bypassing website excluded from GA4 session count.',
    rollbackPlan: 'Revert deploy tag web-v2026-09-18 via Cloudflare Pages rollback.',
    createdAt: '2026-09-18T16:30:00.000Z'
  });

  store.appendGrowthLedger(OP, {
    id: 'led-002',
    tenantId: 't_peachtree_hvac',
    locationId: 'loc_decatur',
    pillar: 'nap',
    hypothesis: 'Resolving 14 conflicting suite and phone records across Apple, Yelp, and Bing strengthens Map Pack authority.',
    approvalId: 'apr-002',
    approvedBy: 'owner@peachtreecomfort.example',
    actor: 'christian@pimentoworks.com',
    authorityLevel: 'L2_PREPARE',
    diffSummary: 'Updated canonical NAP across Apple Business Connect, Bing Places, Yelp, and Nextdoor; added 8 secondary HVAC GBP categories.',
    verificationTest: 'Re-crawled 14 directories and confirmed 100% NAP match',
    verificationPassed: true,
    deployedAt: '2026-10-04T15:00:00.000Z',
    outcome: 'Decatur 5x5 Top-3 coverage rose from 4/25 to 15/25 pins on November re-scan.',
    outcomeStatus: 'demo',
    limitations: 'External competitor review velocity also affects monthly grid movement.',
    rollbackPlan: 'Restore previous GBP category JSON export stored in R2.',
    createdAt: '2026-10-04T15:00:00.000Z'
  });

  store.recordPulseIncident(OP, {
    id: 'pulse-101',
    tenantId: 't_peachtree_hvac',
    locationId: 'loc_decatur',
    category: 'low_star_review',
    severity: 'warning',
    title: 'New 2-star Google review on Decatur HQ profile',
    detail: 'Homeowner cited a 45-minute afternoon dispatch delay. Draft owner reply staged for approval.',
    dedupeKey: 'gbp-review-2star-decatur-nov29',
    detectedAt: '2026-12-06T18:10:00.000Z',
    cooldownUntil: '2026-12-07T06:10:00.000Z',
    status: 'open',
    evidenceStatus: 'demo'
  });

  store.addApproval(OP, {
    id: 'apr-pending-1',
    tenantId: 't_peachtree_hvac',
    locationId: 'loc_tucker',
    actionType: 'gbp_description_update',
    authorityLevel: 'L3_EXECUTE',
    title: 'Publish validated GBP description & heat-pump services on Tucker Branch',
    proposedDiff: 'Update Tucker GBP description to highlight licensed heat pump diagnostics and Tucker/Northlake coverage.',
    estimatedSpendDeltaUsd: 0,
    dryRunPassed: true,
    dryRunNotes: 'Schema & 750-char GBP limit check passed; zero policy violations.',
    status: 'pending',
    createdAt: '2026-12-07T14:00:00.000Z'
  });

  store.addApproval(OP, {
    id: 'apr-pending-2',
    tenantId: 't_peachtree_hvac',
    locationId: 'loc_decatur',
    actionType: 'negative_keyword_hygiene',
    authorityLevel: 'L3_EXECUTE',
    title: 'Add 18 non-buying DIY & job-seeker negative keywords to Google Ads',
    proposedDiff: '+[hvac apprentice jobs], +[diy capacitor wiring], +[free ac unit grant] (18 terms)',
    estimatedSpendDeltaUsd: 0,
    dryRunPassed: true,
    dryRunNotes: 'Verified 0 historical conversions matched these 18 terms ($310/mo wasted spend identified).',
    status: 'pending',
    createdAt: '2026-12-07T15:30:00.000Z'
  });

  store.addApproval(OP, {
    id: 'apr-l2-estimate',
    tenantId: 't_peachtree_hvac',
    locationId: 'loc_decatur',
    actionType: 'unclosed_estimate_watchdog_draft',
    authorityLevel: 'L2_PREPARE',
    title: 'Approve 4 unclosed Decatur install quote follow-up drafts ($18,400 open > 48h)',
    proposedDiff: 'Queue 4 owner-signed personalized estimate check-in emails for open Trane/Carrier replacement quotes (zero unsupervised SMS bots).',
    estimatedSpendDeltaUsd: 0,
    dryRunPassed: true,
    dryRunNotes: 'Read-only Jobber quote scan passed; human click-to-send required for all 4 follow-ups.',
    status: 'pending',
    createdAt: '2026-12-08T07:00:00.000Z'
  });

  store.addApproval(OP, {
    id: 'apr-l2-photo',
    tenantId: 't_peachtree_hvac',
    locationId: 'loc_tucker',
    actionType: 'field_photo_gbp_pipeline_draft',
    authorityLevel: 'L2_PREPARE',
    title: 'Publish field-photo GBP post: Heat Pump Install in Avondale Estates (EXIF/PII stripped)',
    proposedDiff: 'EXIF GPS & customer plate redacted -> publish 1 localized GBP project update + Tucker service card snippet.',
    estimatedSpendDeltaUsd: 0,
    dryRunPassed: true,
    dryRunNotes: 'EXIF GPS coordinates removed; zero customer PII found in overlay or caption.',
    status: 'pending',
    createdAt: '2026-12-08T08:15:00.000Z'
  });

  store.saveWeeklyBrief(OP, {
    id: 'brief-demo-1',
    tenantId: 't_peachtree_hvac',
    periodStart: '2026-12-01T00:00:00.000Z',
    periodEnd: '2026-12-07T23:59:59.000Z',
    generatedAt: '2026-12-08T00:00:00.000Z',
    executiveSummary: {
      growthHeadline: '2 verified growth interventions shipped this period.',
      retainerMonthlyUsd: 6000,
      directMediaSpendUsd: 3200,
      completedWorkCount: 2,
      pendingDecisionCount: 2,
      topPriorityNextWeek: 'Approve Tucker GBP update and 18 negative keywords; reply to 2-star Decatur review.'
    },
    verifiedLedgerIds: ['led-001', 'led-002'],
    openIncidentIds: ['pulse-101'],
    pendingApprovalIds: ['apr-pending-1', 'apr-pending-2'],
    emailHtml: '<p>Weekly Growth Brief</p>'
  });

  store.recordDeliveryCost(OP, { tenantId: 't_peachtree_hvac', monthKey: '2026-12', apiCostUsd: 38.4, laborHours: 14, laborRateUsd: 95 });
  store.recordDeliveryCost(OP, { tenantId: 't_magnolia_dental', monthKey: '2026-12', apiCostUsd: 19.2, laborHours: 7.5, laborRateUsd: 95 });

  store.addCrmJobs(OP, 't_peachtree_hvac', [
    { jobId: 'job-901', tenantId: 't_peachtree_hvac', locationId: 'loc_decatur', sourceChannel: 'google_maps', leadCreatedAt: '2026-10-03T09:00:00.000Z', bookedAt: '2026-10-03T10:00:00.000Z', completedAt: '2026-10-04T14:00:00.000Z', collectedRevenueUsd: 920, directJobCostUsd: 460, monthKey: '2026-10' },
    { jobId: 'job-902', tenantId: 't_peachtree_hvac', locationId: 'loc_decatur', sourceChannel: 'google_ads', leadCreatedAt: '2026-10-12T11:00:00.000Z', bookedAt: '2026-10-12T11:45:00.000Z', completedAt: '2026-10-13T16:00:00.000Z', collectedRevenueUsd: 1650, directJobCostUsd: 825, monthKey: '2026-10' },
    { jobId: 'job-903', tenantId: 't_peachtree_hvac', locationId: 'loc_tucker', sourceChannel: 'google_maps', leadCreatedAt: '2026-11-06T08:30:00.000Z', bookedAt: '2026-11-06T09:15:00.000Z', completedAt: '2026-11-07T13:00:00.000Z', collectedRevenueUsd: 1180, directJobCostUsd: 590, monthKey: '2026-11' },
    { jobId: 'job-904', tenantId: 't_peachtree_hvac', locationId: 'loc_decatur', sourceChannel: 'google_ads', leadCreatedAt: '2026-11-14T15:00:00.000Z', collectedRevenueUsd: 0, directJobCostUsd: 0, monthKey: '2026-11' },
    { jobId: 'job-905', tenantId: 't_peachtree_hvac', locationId: 'loc_tucker', sourceChannel: 'google_maps', leadCreatedAt: '2026-11-19T12:00:00.000Z', collectedRevenueUsd: 0, directJobCostUsd: 0, monthKey: '2026-11' }
  ]);

  store.saveAtlasLayer(OP, buildAtlasLayer({
    id: 'atlas_demand_atl',
    tenantId: 't_peachtree_hvac',
    region: 'Metro Atlanta, GA (DeKalb & Gwinnett)',
    layerType: 'search_demand',
    source: 'Licensed Local Search Demand Feed',
    freshnessIso: '2026-12-01T00:00:00.000Z',
    resolution: '1.5mi PostGIS hex / ZIP centroid',
    cells: [
      { cellId: 'c_decatur', label: 'Decatur 30030', lat: 33.7748, lng: -84.2963, value: 1420, unit: 'searches/mo' },
      { cellId: 'c_avondale', label: 'Avondale Estates 30002', lat: 33.7715, lng: -84.2671, value: 610, unit: 'searches/mo' },
      { cellId: 'c_tucker', label: 'Tucker 30084', lat: 33.8545, lng: -84.2171, value: 1190, unit: 'searches/mo' },
      { cellId: 'c_lithonia_east', label: 'East DeKalb Rural Edge', lat: 33.712, lng: -84.085, value: null, unit: 'searches/mo' }
    ],
    gapReasonIfMissing: 'monthly query volume below licensed reporting floor'
  }));

  store.saveAtlasLayer(OP, buildAtlasLayer({
    id: 'atlas_profit_atl',
    tenantId: 't_peachtree_hvac',
    region: 'Metro Atlanta, GA (DeKalb & Gwinnett)',
    layerType: 'job_profitability',
    source: 'Read-Only CRM Job Margin Rollup (PHI-Excluded)',
    freshnessIso: '2026-12-07T00:00:00.000Z',
    resolution: 'ZIP-level collected job contribution',
    cells: [
      { cellId: 'p_decatur', label: 'Decatur 30030', lat: 33.7748, lng: -84.2963, value: 642, unit: 'avg contribution $/job' },
      { cellId: 'p_tucker', label: 'Tucker 30084', lat: 33.8545, lng: -84.2171, value: 590, unit: 'avg contribution $/job' },
      { cellId: 'p_stone_mtn', label: 'Stone Mountain 30083', lat: 33.808, lng: -84.17, value: null, unit: 'avg contribution $/job' }
    ],
    gapReasonIfMissing: 'fewer than 5 completed jobs in trailing 90 days'
  }));

  store.saveExperiment(OP, {
    id: 'exp-001',
    tenantId: 't_peachtree_hvac',
    title: 'Upfront Diagnostic Pricing Badge Above Mobile Fold',
    hypothesis: 'Showing "$89 diagnostic applied to repair" above mobile fold lifts qualified call & form rate.',
    baselineMetric: '3.4% mobile visitor-to-lead CVR',
    controlWindow: '21-day pre/post holdout across Decatur landing pages',
    attributionLimits: 'Mild autumn temperature drop reduced emergency cooling volume by ~12%.',
    status: 'won',
    verifiedResult: 'Mobile CVR rose to 4.7% (+38% relative lift) with steady close rate.',
    evidenceStatus: 'demo',
    startedAt: '2026-10-05T00:00:00.000Z',
    completedAt: '2026-10-26T00:00:00.000Z'
  });

  store.saveExperiment(OP, {
    id: 'exp-002',
    tenantId: 't_peachtree_hvac',
    title: 'Broad-Match "Air Conditioning" Ad Group Expansion',
    hypothesis: 'Broad match paired with tCPA bidding captures incremental mid-funnel installs.',
    baselineMetric: '$68 cost per booked job',
    controlWindow: '14-day split budget test ($600 test cap)',
    attributionLimits: 'Short 14-day learning window.',
    status: 'failed',
    verifiedResult: 'Cost per booked job climbed to $114 due to DIY part queries. Paused & rolled back.',
    evidenceStatus: 'demo',
    startedAt: '2026-11-01T00:00:00.000Z',
    completedAt: '2026-11-15T00:00:00.000Z'
  });

  const consentedHvacObs = Array.from({ length: 14 }, (_, i) => ({
    tenantId: `t_net_hvac_${i}`,
    optInConsent: true,
    vertical: 'hvac',
    region: 'southeast_us',
    interventionType: 'foundation_sprint_cro_gbp',
    conversionLiftPct: 21 + (i % 9),
    mapTop3Delta: 6 + (i % 5),
    costPerBookedJobUsd: 54 + (i % 12)
  }));
  store.saveNetworkBenchmark(buildNetworkBenchmark({
    benchmarkId: 'bm_se_hvac_foundation',
    vertical: 'hvac',
    region: 'southeast_us',
    interventionType: 'foundation_sprint_cro_gbp',
    observations: consentedHvacObs
  }));

  const smallRoofingObs = Array.from({ length: 6 }, (_, i) => ({
    tenantId: `t_net_roof_${i}`,
    optInConsent: true,
    vertical: 'roofing',
    region: 'metro_atlanta',
    interventionType: 'geo_service_pages',
    conversionLiftPct: 19,
    mapTop3Delta: 4,
    costPerBookedJobUsd: 145
  }));
  store.saveNetworkBenchmark(buildNetworkBenchmark({
    benchmarkId: 'bm_atl_roofing_geo',
    vertical: 'roofing',
    region: 'metro_atlanta',
    interventionType: 'geo_service_pages',
    observations: smallRoofingObs
  }));

  store.saveServiceCatalog(OP, buildAssistantServiceCatalog({
    tenantId: 't_peachtree_hvac',
    providerName: 'Peachtree Comfort HVAC',
    areaServed: ['Decatur, GA', 'Avondale Estates, GA', 'Tucker, GA', 'Oakhurst, GA'],
    authorizedBookingEndpoint: 'https://api.pimentoworks.com/v1/tenants/t_peachtree_hvac/booking-slots',
    offers: [
      {
        sku: 'ac-diagnostic',
        name: 'Same-Day AC Repair Diagnostic',
        description: 'Licensed Georgia technician cooling diagnostic with written upfront repair pricing.',
        minPrice: 89,
        maxPrice: 129,
        unitText: 'visit',
        availabilityWindow: 'Mon-Sat 07:00-19:00 ET'
      },
      {
        sku: 'heat-pump-tune',
        name: 'Seasonal Heat Pump Inspection & Tune-Up',
        description: '21-point coil, refrigerant pressure, and airflow efficiency inspection.',
        minPrice: 119,
        maxPrice: 149,
        unitText: 'visit',
        availabilityWindow: 'Mon-Fri 08:00-17:00 ET'
      }
    ]
  }));

  store.createIntake({
    id: 'int-atl-001',
    businessName: 'Eastside Plumbing & Drain',
    city: 'Decatur, GA',
    websiteUrl: 'https://eastsideplumbing.example',
    primaryKeyword: 'emergency plumber decatur ga',
    vertical: 'Home services',
    locationsBracket: '1 location',
    contactName: 'Jordan Lee',
    contactEmail: 'jordan@eastsideplumbing.example',
    goals: ['Google Maps Top 3', 'Website conversion & mobile speed'],
    currentMonthlySpendUsd: 3600,
    lat: 33.7748,
    lng: -84.2963,
    pipelineStatus: 'pending_redaction',
    createdAt: '2026-12-07T11:20:00.000Z'
  });

  store.suppressEmail('optout@example-roofing.test', 'Unsubscribed via outreach footer');

  cachedStore = store;
  return store;
}

export function getBrowserGrowthRoomOverview(tenantId: string) {
  const store = getBrowserDemoStore();
  const ctx: ActorCtx = { actorTenantId: tenantId, role: 'owner' };
  const tenant = store.getTenant(ctx, tenantId)!;
  const workspace = store.getWorkspace(ctx, tenantId);
  const locations = store.listLocations(ctx, tenantId);
  const ledger = store.listGrowthLedger(ctx, tenantId);
  const pulse = store.listPulseIncidents(ctx, tenantId);
  const approvals = store.listApprovals(ctx, tenantId);
  const briefs = store.listWeeklyBriefs(ctx, tenantId);
  const crmJobs = store.listCrmJobs(ctx, tenantId);
  const atlasLayers = store.listAtlasLayers(ctx, tenantId);
  const experiments = summarizeExperiments(store.listExperiments(ctx, tenantId));
  const serviceCatalog = store.getServiceCatalog(ctx, tenantId);

  const totalCapacity = locations.reduce((s, l) => s + l.monthlyJobCapacity, 0) || 15;
  const twin = buildBusinessTwinSnapshot({
    tenantId,
    jobs: crmJobs,
    monthlyOpportunities: 36,
    captureRatePct: 50,
    monthlyJobCapacity: totalCapacity,
    retainerMonthly: tenant.retainerMonthlyUsd,
    currentVendorStackMonthly: 6400
  });
  const backtest = backtestForecasts(tenantId, [
    { monthKey: '2026-10', modeledBookedJobs: 22, actualBookedJobs: 21, modeledContributionUsd: 13750, actualContributionUsd: 13125 },
    { monthKey: '2026-11', modeledBookedJobs: 24, actualBookedJobs: 23, modeledContributionUsd: 15000, actualContributionUsd: 14375 }
  ]);
  const multiLocation = analyzeMultiLocationRollup(tenantId, locations, crmJobs);
  const enterpriseIncentivePreview = calculateEnterpriseIncentive({
    tenantId,
    tier: 'enterprise',
    baseRetainerMonthlyUsd: Math.max(8500, tenant.retainerMonthlyUsd),
    crmAttributionClean: crmJobs.length > 0,
    verifiedBaselineCollectedRevenueMonthlyUsd: 80000,
    verifiedActualCollectedRevenueMonthlyUsd: 106000,
    incrementalOutcomeSharePct: 8,
    monthlyIncentiveCapUsd: 2500
  });

  return {
    tenant,
    workspace,
    locations,
    executive5Questions: {
      growth: `${ledger.length} demo interventions logged; 5x5 Top-3 coverage moved from 4/25 to 15/25.`,
      spendSplit: {
        pimentoRetainerMonthlyUsd: tenant.retainerMonthlyUsd,
        directMediaSpendMonthlyUsd: tenant.directMediaSpendMonthlyUsd,
        adSpendMarkupPct: 0
      },
      completedWorkCount: ledger.length,
      pendingDecisions: approvals.filter((a) => a.status === 'pending').slice(0, 4),
      roiAndPriorities: {
        calibratedContributionMonthlyUsd: twin.calibratedForecast.modeledContributionProfitMonthly,
        backtestSummary: backtest.accuracyBandNote,
        topPriority: briefs[briefs.length - 1]?.executiveSummary.topPriorityNextWeek || 'Review pending approvals'
      }
    },
    growthLedger: ledger,
    pulseIncidents: pulse,
    approvals,
    weeklyBriefs: briefs,
    businessTwin: twin,
    forecastBacktest: backtest,
    atlasLayers,
    experiments,
    multiLocation,
    serviceCatalog,
    enterpriseIncentivePreview,
    activeAutomationCount: getAutomationsForTier(tenant.tier).length,
    automationCatalog: CLIENT_AUTOMATION_CATALOG,
    layerCExclusions: LAYER_C_EXCLUDED_SUMMARY
  };
}

export function runBrowserAskPimento(tenantId: string, question: string) {
  const store = getBrowserDemoStore();
  const ctx: ActorCtx = { actorTenantId: tenantId, role: 'owner' };
  const reports = store.listCheckupReports(ctx, tenantId);
  return answerAskPimento({
    actorTenantId: tenantId,
    targetTenantId: tenantId,
    question,
    evidenceRecords: reports.flatMap((r) => r.evidenceRecords),
    ledgerEntries: [...store.listGrowthLedger(ctx, tenantId)]
  });
}

export function getBrowserOpsOverview() {
  const store = getBrowserDemoStore();
  const tenants = store.listAllTenants(OP);
  return {
    intakes: store.listIntakes(OP),
    suppressions: store.listSuppressions(OP),
    tenants,
    margins: tenants.map((t) => store.getClientGrossMargin(OP, t.id)),
    pendingApprovals: tenants.flatMap((t) => store.listApprovals(OP, t.id).filter((a) => a.status === 'pending')),
    benchmarks: store.listNetworkBenchmarks(),
    automationStats: {
      totalSafeCatalog: CLIENT_AUTOMATION_CATALOG.length,
      excludedLayerC: LAYER_C_EXCLUDED_SUMMARY.length
    },
    layerCExclusions: LAYER_C_EXCLUDED_SUMMARY
  };
}

export function runBrowserOpsPublish(intakeId: string) {
  const store = getBrowserDemoStore();
  store.updateIntakeStatus(OP, intakeId, 'published_link');
  const token = `demo.${randHex(8)}`;
  const exp = new Date(Date.now() + 7 * 86400 * 1000).toISOString();
  return {
    inviteUrl: `https://nativesequence.github.io/PimentoWorks/studio/?token=${token}`,
    expiresAt: exp
  };
}

export function runBrowserOpsExecute(tenantId: string, approvalId: string) {
  const store = getBrowserDemoStore();
  const existing = store.listApprovals(OP, tenantId).find((a) => a.id === approvalId);
  if (!existing) return { executed: false, reason: 'Approval not found' };
  const approved = existing.status === 'pending'
    ? store.decideApproval(OP, tenantId, approvalId, 'approved', 'operator@pimentoworks.com')
    : existing;
  const decision = evaluateExecutionPolicy({
    tenantId,
    actionType: approved.actionType,
    authorityLevel: approved.authorityLevel,
    dryRunPassed: approved.dryRunPassed,
    estimatedSpendDeltaUsd: approved.estimatedSpendDeltaUsd,
    maxAllowedSpendDeltaUsd: 0,
    approvalId: approved.id,
    rollbackPlan: `Revert diff for ${approved.id}`
  });
  if (!decision.allowed) return { executed: false, reason: decision.reason };
  const now = new Date().toISOString();
  const ledgerEntry = store.appendGrowthLedger(OP, {
    id: `led-${randHex(3)}`,
    tenantId,
    locationId: approved.locationId,
    pillar:
      approved.actionType === 'negative_keyword_hygiene' || approved.actionType === 'field_photo_gbp_pipeline_draft'
        ? 'social'
        : approved.actionType === 'unclosed_estimate_watchdog_draft'
          ? 'web'
          : 'maps',
    hypothesis: `Policy-bounded execution for ${approved.title}`,
    approvalId: approved.id,
    approvedBy: approved.decidedBy || 'preauthorized_policy',
    actor: 'mission-control-policy-runner',
    authorityLevel: approved.authorityLevel,
    diffSummary: approved.proposedDiff,
    verificationTest: approved.dryRunNotes,
    verificationPassed: true,
    deployedAt: now,
    outcome: `Executed cleanly under ${approved.authorityLevel}: ${approved.title}`,
    outcomeStatus: 'demo',
    limitations: 'Interactive browser preview run (no external ad/GBP mutation).',
    rollbackPlan: `Revert diff for ${approved.id}`,
    createdAt: now
  });
  return { executed: true, reason: decision.reason, ledgerEntry };
}
