import { PlatformStore, type ActorCtx } from '../../../packages/db/src/store.ts';
import { SCHEMA_VERSION } from '../../../packages/schemas/src/index.ts';
import { buildAtlasLayer, buildNetworkBenchmark } from '../../../packages/intelligence/src/index.ts';
import { buildAssistantServiceCatalog } from '../../../packages/domain/src/index.ts';
import { generateWeeklyGrowthBrief } from '../../workflows/src/index.ts';

const OP: ActorCtx = { actorTenantId: 'ops', role: 'operator' };

/**
 * Seeds a realistic, clearly labeled staging workspace across Stages 1B-5
 * for Mission Control (/ops/) and Client Growth Room (/growth-room/) verification.
 */
export function createSeededStore(): PlatformStore {
  const store = new PlatformStore();

  // Primary Client: Peachtree Comfort HVAC (Growth -> Multi-Location Expansion example)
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

  // Secondary Client (for cross-tenant isolation & portfolio margin view)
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

  // Locations (Decatur + Tucker showing intentional overlap for Stage 4 cannibalization analyzer)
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

  // Pre-engagement baseline report locked on post-close transition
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

  // Append-only Growth Ledger entries (Stage 2)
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
    outcomeStatus: 'verified',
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
    outcomeStatus: 'verified',
    limitations: 'External competitor review velocity also affects monthly grid movement.',
    rollbackPlan: 'Restore previous GBP category JSON export stored in R2.',
    createdAt: '2026-10-04T15:00:00.000Z'
  });

  // Pulse Monitoring Incidents (Stage 2)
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
    evidenceStatus: 'observed'
  });

  // Pending Approvals (1-2 pending decisions for the 5-question executive view)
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

  // Weekly Growth Brief
  generateWeeklyGrowthBrief({
    store,
    tenantId: 't_peachtree_hvac',
    periodStartIso: '2026-12-01T00:00:00.000Z',
    periodEndIso: '2026-12-07T23:59:59.000Z',
    topPriorityNextWeek: 'Approve Tucker GBP update and 18 negative keywords; reply to 2-star Decatur review.'
  });

  // Internal Delivery Costs (Mission Control Gross Margin Dashboard)
  store.recordDeliveryCost(OP, { tenantId: 't_peachtree_hvac', monthKey: '2026-12', apiCostUsd: 38.4, laborHours: 14, laborRateUsd: 95 });
  store.recordDeliveryCost(OP, { tenantId: 't_magnolia_dental', monthKey: '2026-12', apiCostUsd: 19.2, laborHours: 7.5, laborRateUsd: 95 });

  // Stage 3 Read-Only CRM Job History (PHI-free, Jobber/ServiceTitan telemetry)
  store.addCrmJobs(OP, 't_peachtree_hvac', [
    { jobId: 'job-901', tenantId: 't_peachtree_hvac', locationId: 'loc_decatur', sourceChannel: 'google_maps', leadCreatedAt: '2026-10-03T09:00:00.000Z', bookedAt: '2026-10-03T10:00:00.000Z', completedAt: '2026-10-04T14:00:00.000Z', collectedRevenueUsd: 920, directJobCostUsd: 460, monthKey: '2026-10' },
    { jobId: 'job-902', tenantId: 't_peachtree_hvac', locationId: 'loc_decatur', sourceChannel: 'google_ads', leadCreatedAt: '2026-10-12T11:00:00.000Z', bookedAt: '2026-10-12T11:45:00.000Z', completedAt: '2026-10-13T16:00:00.000Z', collectedRevenueUsd: 1650, directJobCostUsd: 825, monthKey: '2026-10' },
    { jobId: 'job-903', tenantId: 't_peachtree_hvac', locationId: 'loc_tucker', sourceChannel: 'google_maps', leadCreatedAt: '2026-11-06T08:30:00.000Z', bookedAt: '2026-11-06T09:15:00.000Z', completedAt: '2026-11-07T13:00:00.000Z', collectedRevenueUsd: 1180, directJobCostUsd: 590, monthKey: '2026-11' },
    { jobId: 'job-904', tenantId: 't_peachtree_hvac', locationId: 'loc_decatur', sourceChannel: 'google_ads', leadCreatedAt: '2026-11-14T15:00:00.000Z', collectedRevenueUsd: 0, directJobCostUsd: 0, monthKey: '2026-11' },
    { jobId: 'job-905', tenantId: 't_peachtree_hvac', locationId: 'loc_tucker', sourceChannel: 'google_maps', leadCreatedAt: '2026-11-19T12:00:00.000Z', collectedRevenueUsd: 0, directJobCostUsd: 0, monthKey: '2026-11' }
  ]);

  // Stage 3 Layered PostGIS Atlas (with explicit metadata & gap cells)
  store.saveAtlasLayer(
    OP,
    buildAtlasLayer({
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
    })
  );

  store.saveAtlasLayer(
    OP,
    buildAtlasLayer({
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
    })
  );

  // Stage 3 Controlled Experiments (keeping failed tests explicitly visible!)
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
    evidenceStatus: 'verified',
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
    evidenceStatus: 'verified',
    startedAt: '2026-11-01T00:00:00.000Z',
    completedAt: '2026-11-15T00:00:00.000Z'
  });

  // Stage 4 Pimento Network Consented Benchmarks (1 published >=10 cohort, 1 suppressed <10 cohort)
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
  store.saveNetworkBenchmark(
    buildNetworkBenchmark({
      benchmarkId: 'bm_se_hvac_foundation',
      vertical: 'hvac',
      region: 'southeast_us',
      interventionType: 'foundation_sprint_cro_gbp',
      observations: consentedHvacObs
    })
  );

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
  store.saveNetworkBenchmark(
    buildNetworkBenchmark({
      benchmarkId: 'bm_atl_roofing_geo',
      vertical: 'roofing',
      region: 'metro_atlanta',
      interventionType: 'geo_service_pages',
      observations: smallRoofingObs
    })
  );

  // Stage 5 Assistant-Ready Machine-Readable Service Catalog
  store.saveServiceCatalog(
    OP,
    buildAssistantServiceCatalog({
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
    })
  );

  // Mission Control Intake Pipeline + Suppression Registry samples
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

  return store;
}
