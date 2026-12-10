import type { AuthorityLevel, OfferTier } from '../../schemas/src/index.ts';

export type AutomationAuthority = AuthorityLevel | 'CRM_NATIVE';

export type AutomationCategory =
  | 'Speed-to-Lead & Intake'
  | 'Estimate & Pipeline Recovery'
  | 'Reputation & Reviews'
  | 'Field Proof & GEO'
  | '24/7 Revenue Guardrails'
  | 'Attribution & Briefs';

export type AutomationTierKey = 'foundation_sprint' | 'growth' | 'expansion';

export type AutomationVerticalKey = 'all' | 'hvac' | 'roofing' | 'dental' | 'auto';

export interface ClientAutomationWorkflow {
  id: string;
  number: string;
  actionType: string;
  title: string;
  category: AutomationCategory;
  layer: 'Layer A' | 'Layer B';
  authority: AutomationAuthority;
  authorityBadge: string;
  tier: AutomationTierKey;
  tierLabel: string;
  trigger: string;
  action: string;
  humanGate: string;
  outcome: string;
  verticals: AutomationVerticalKey[];
  hipaaSafeMode: boolean;
}

export interface LayerCExclusionItem {
  actionType: string;
  title: string;
  riskReason: string;
}

export const LAYER_C_EXCLUDED_SUMMARY: ReadonlyArray<LayerCExclusionItem> = [
  {
    actionType: 'ai_voice_receptionist',
    title: '24/7 AI Voice Receptionists',
    riskReason: 'High mishandled-emergency risk, caller drop-off, and state two-party recording consent exposure.'
  },
  {
    actionType: 'missed_call_sms_bot',
    title: 'Automated Missed-Call SMS Text-Back Bots',
    riskReason: 'Requires explicit A2P 10DLC carrier verification and TCPA written consent to avoid $500-$1,500 per-text fines.'
  },
  {
    actionType: 'outbound_quote_followup_bot',
    title: 'Unsupervised Outbound Quote Follow-Up Bots',
    riskReason: 'Replaces unapproved cold/automated texts with human-in-the-loop L2 estimate drafts or native CRM opt-in rails.'
  },
  {
    actionType: 'outbound_reactivation_blast',
    title: 'Automated Past-Customer SMS Promo Blasts',
    riskReason: 'Triggers carrier spam blocks and customer unsubscribes when blasted without verified campaign consent.'
  },
  {
    actionType: 'crm_two_way_dispatch_write',
    title: 'Autonomous Two-Way CRM Dispatch Write-Back & PHI Medical Bots',
    riskReason: 'Zero unapproved calendar overwrites or PHI leakage outside BAA-covered medical/dental PMS systems.'
  }
];

export const CLIENT_AUTOMATION_CATALOG: ReadonlyArray<ClientAutomationWorkflow> = [
  {
    id: 'auto-01',
    number: '01',
    actionType: 'internal_lead_triage_alert',
    title: 'Instant Internal Lead Triage Alert',
    category: 'Speed-to-Lead & Intake',
    layer: 'Layer B',
    authority: 'L1_RECOMMEND',
    authorityBadge: 'Internal Alert (L1)',
    tier: 'growth',
    tierLabel: 'Growth',
    trigger: 'New website form or tracked inbound phone inquiry.',
    action: 'Pings Slack, Microsoft Teams, or staff email under 10 seconds with service request, zip fit, and marketing channel.',
    humanGate: 'Internal staff calls or confirms directly; zero external bots contact the prospect.',
    outcome: 'Cuts lead response delay from hours to minutes.',
    verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'],
    hipaaSafeMode: true
  },
  {
    id: 'auto-02',
    number: '02',
    actionType: 'crm_native_workflow_config',
    title: 'CRM-Native Lead Capture & Deduplication',
    category: 'Speed-to-Lead & Intake',
    layer: 'Layer B',
    authority: 'CRM_NATIVE',
    authorityBadge: 'CRM-Native Rail',
    tier: 'foundation_sprint',
    tierLabel: 'Foundation Sprint',
    trigger: 'Qualified booking or estimate form submission.',
    action: 'Routes clean lead fields, UTM parameters, and GCLID attribution directly into Jobber, ServiceTitan, Housecall Pro, HubSpot, or Pipedrive.',
    humanGate: 'Runs inside client-owned CRM permissions.',
    outcome: 'Eliminates manual re-typing and orphaned leads.',
    verticals: ['all', 'hvac', 'roofing', 'auto'],
    hipaaSafeMode: false
  },
  {
    id: 'auto-03',
    number: '03',
    actionType: 'overnight_triage_call_sheet',
    title: '7:30 AM Overnight Triage Call Sheet',
    category: 'Speed-to-Lead & Intake',
    layer: 'Layer B',
    authority: 'L1_RECOMMEND',
    authorityBadge: 'Internal Digest (L1)',
    tier: 'growth',
    tierLabel: 'Growth',
    trigger: 'Daily weekday morning run at 7:30 AM local time.',
    action: 'Compiles overnight forms, web requests, and call logs into one ranked morning callback list by zip code and job type.',
    humanGate: 'Office staff places prioritized callbacks immediately on opening.',
    outcome: 'Captures after-hours shoppers before competitors wake up.',
    verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'],
    hipaaSafeMode: true
  },
  {
    id: 'auto-04',
    number: '04',
    actionType: 'unanswered_call_escalation',
    title: 'Unanswered Ad-Call Internal Escalation',
    category: 'Speed-to-Lead & Intake',
    layer: 'Layer B',
    authority: 'L1_RECOMMEND',
    authorityBadge: 'Internal Alert (L1)',
    tier: 'growth',
    tierLabel: 'Growth',
    trigger: 'Paid search or Maps call rings unanswered past 25 seconds.',
    action: 'Alerts owner or backup dispatcher internally with caller number and campaign source.',
    humanGate: 'Real team member calls back; zero automated caller texts.',
    outcome: 'Saves wasted paid clicks without violating SMS carrier rules.',
    verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'],
    hipaaSafeMode: true
  },
  {
    id: 'auto-05',
    number: '05',
    actionType: 'unclosed_estimate_watchdog_draft',
    title: 'Unclosed Estimate Watchdog',
    category: 'Estimate & Pipeline Recovery',
    layer: 'Layer B',
    authority: 'L2_PREPARE',
    authorityBadge: 'Human-Approved (L2)',
    tier: 'expansion',
    tierLabel: 'Expansion / Workflow Sprint',
    trigger: 'Open quote untouched for 48h, 7d, and 14d (read-only CRM scan).',
    action: 'Surfaces stalled pipeline dollar total and queues personalized 1-click follow-up drafts.',
    humanGate: 'Owner or estimator clicks approve/send on every follow-up.',
    outcome: 'Recovers forgotten $10k-$50k+ open quote pipelines.',
    verticals: ['all', 'hvac', 'roofing', 'auto'],
    hipaaSafeMode: false
  },
  {
    id: 'auto-06',
    number: '06',
    actionType: 'high_ticket_stall_alert',
    title: 'High-Ticket Job Stall Alert',
    category: 'Estimate & Pipeline Recovery',
    layer: 'Layer B',
    authority: 'L1_RECOMMEND',
    authorityBadge: 'Owner Alert (L1)',
    tier: 'expansion',
    tierLabel: 'Expansion / Workflow Sprint',
    trigger: 'Quoted replacement, remodel, or roof project above dollar threshold idle 72+ hours.',
    action: 'Sends high-priority owner notification highlighting job margin tier and days elapsed.',
    humanGate: 'Owner makes a personal high-trust check-in call.',
    outcome: 'Protects highest-margin replacement jobs from stalling.',
    verticals: ['all', 'hvac', 'roofing'],
    hipaaSafeMode: false
  },
  {
    id: 'auto-07',
    number: '07',
    actionType: 'crm_native_quote_booking_setup',
    title: 'CRM-Native Quote & Booking Activation',
    category: 'Estimate & Pipeline Recovery',
    layer: 'Layer B',
    authority: 'CRM_NATIVE',
    authorityBadge: 'CRM-Native Rail',
    tier: 'foundation_sprint',
    tierLabel: 'Foundation Sprint',
    trigger: '30-day Foundation Sprint onboarding audit.',
    action: 'Enables built-in digital quote approvals, online scheduling windows, and native "on my way" alerts in Jobber/Housecall Pro/ServiceTitan.',
    humanGate: 'Executed natively inside the software the client already owns.',
    outcome: 'Captures features included in existing SaaS subscriptions.',
    verticals: ['all', 'hvac', 'roofing', 'auto'],
    hipaaSafeMode: false
  },
  {
    id: 'auto-08',
    number: '08',
    actionType: 'crm_native_previsit_prep',
    title: 'Pre-Appointment Prep & No-Show Reduction',
    category: 'Estimate & Pipeline Recovery',
    layer: 'Layer B',
    authority: 'CRM_NATIVE',
    authorityBadge: 'CRM-Native Rail',
    tier: 'growth',
    tierLabel: 'Growth',
    trigger: 'Confirmed job or patient appointment scheduled in CRM/PMS.',
    action: 'Configures opt-in confirmation, parking/prep instructions, or tech arrival bio inside the client CRM or HIPAA-covered Dentrix/Weave rail.',
    humanGate: 'Respects native customer opt-in status and healthcare BAA boundaries.',
    outcome: 'Reduces day-of cancellations and wasted truck/chair time.',
    verticals: ['all', 'hvac', 'dental', 'auto'],
    hipaaSafeMode: true
  },
  {
    id: 'auto-09',
    number: '09',
    actionType: 'crm_native_post_invoice_review',
    title: 'Post-Invoice Review Trigger',
    category: 'Reputation & Reviews',
    layer: 'Layer B',
    authority: 'CRM_NATIVE',
    authorityBadge: 'CRM-Native Rail',
    tier: 'foundation_sprint',
    tierLabel: 'Foundation Sprint',
    trigger: 'Completed visit or paid invoice status in CRM/PMS.',
    action: 'Connects completed jobs to compliant CRM review requests plus branch/tech QR review cards.',
    humanGate: 'Fires through client-owned compliant opt-in messaging rails.',
    outcome: 'Sustains steady monthly 5-star Google review velocity.',
    verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'],
    hipaaSafeMode: true
  },
  {
    id: 'auto-10',
    number: '10',
    actionType: 'review_reply_copilot_draft',
    title: 'AI Review-Reply Co-Pilot',
    category: 'Reputation & Reviews',
    layer: 'Layer B',
    authority: 'L2_PREPARE',
    authorityBadge: 'Human-Approved (L2)',
    tier: 'growth',
    tierLabel: 'Growth',
    trigger: 'New Google, Yelp, or Facebook review detected.',
    action: 'Drafts a warm response referencing neighborhood/service (strictly non-confirming HIPAA templates for dental/medical).',
    humanGate: 'Requires 1-click owner/operator approval before publishing.',
    outcome: 'Maintains 100% review reply coverage in owner voice.',
    verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'],
    hipaaSafeMode: true
  },
  {
    id: 'auto-11',
    number: '11',
    actionType: 'low_star_recovery_brief',
    title: '1-3 Star Service-Recovery Escalation',
    category: 'Reputation & Reviews',
    layer: 'Layer B',
    authority: 'L2_PREPARE',
    authorityBadge: 'Alert + Draft (L2)',
    tier: 'growth',
    tierLabel: 'Growth',
    trigger: 'Any 1-star to 3-star public review lands.',
    action: 'Escalates immediately to owner/GM with calm public reply draft and private service-recovery call script.',
    humanGate: 'Owner reviews both public draft and private outreach.',
    outcome: 'De-escalates unhappy customers fast and limits score drag.',
    verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'],
    hipaaSafeMode: true
  },
  {
    id: 'auto-12',
    number: '12',
    actionType: 'tech_review_leaderboard',
    title: 'Tech & Staff 5-Star Mention Leaderboard',
    category: 'Reputation & Reviews',
    layer: 'Layer B',
    authority: 'L1_RECOMMEND',
    authorityBadge: 'Internal Digest (L1)',
    tier: 'expansion',
    tierLabel: 'Expansion / Workflow Sprint',
    trigger: 'Weekly Friday rollup of new 5-star reviews.',
    action: 'Counts verified technician, advisor, or hygienist name mentions across public reviews.',
    humanGate: 'Internal team recognition only.',
    outcome: 'Automates review incentive spiff tracking for crews.',
    verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'],
    hipaaSafeMode: true
  },
  {
    id: 'auto-13',
    number: '13',
    actionType: 'field_photo_gbp_pipeline_draft',
    title: 'Field-Photo-to-GBP & Social Pipeline',
    category: 'Field Proof & GEO',
    layer: 'Layer B',
    authority: 'L2_PREPARE',
    authorityBadge: 'Human-Approved (L2)',
    tier: 'expansion',
    tierLabel: 'Expansion / Workflow Sprint',
    trigger: 'Technician submits job photo + 1-sentence note in crew channel.',
    action: 'Strips EXIF GPS & PII, formats localized neighborhood proof copy, and queues GBP post, social post, and site project snippet.',
    humanGate: '1-click owner approval required before any asset publishes.',
    outcome: 'Turns daily fieldwork into Map Pack freshness & social proof.',
    verticals: ['all', 'hvac', 'roofing', 'auto'],
    hipaaSafeMode: false
  },
  {
    id: 'auto-14',
    number: '14',
    actionType: 'seasonal_campaign_draft',
    title: 'Seasonal Demand & Weather Campaign Drafting',
    category: 'Field Proof & GEO',
    layer: 'Layer B',
    authority: 'L2_PREPARE',
    authorityBadge: 'Human-Approved (L2)',
    tier: 'expansion',
    tierLabel: 'Expansion / Workflow Sprint',
    trigger: 'Regional heatwaves, freeze warnings, hail storms, pollen surges, or Q4 dental benefits window.',
    action: 'Pre-stages seasonal GBP offer updates, landing-page callout banners, and FAQ schema additions.',
    humanGate: 'Approved by owner before seasonal promotion goes live.',
    outcome: 'Captures peak local demand weeks faster than manual agencies.',
    verticals: ['all', 'hvac', 'roofing', 'dental'],
    hipaaSafeMode: true
  },
  {
    id: 'auto-15',
    number: '15',
    actionType: 'competitor_geo_shift_radar',
    title: 'Competitor & AI-Search Shift Radar',
    category: 'Field Proof & GEO',
    layer: 'Layer A',
    authority: 'L0_OBSERVE',
    authorityBadge: '24/7 Guardrail (L0)',
    tier: 'growth',
    tierLabel: 'Growth',
    trigger: 'Scheduled 5x5 geo-grid, competitor review, grounded AI answer samples, and (where connected) the client\'s Search Console Google AI report.',
    action: 'Tracks pin movement, rival ad launches, sampled ChatGPT/Claude/Gemini/Perplexity/Google AI citation shifts (Observed), and Google AI impressions and clicks by page (Verified), kept as separate evidence.',
    humanGate: 'Read-only evidence logging; converts deltas into Growth Plan actions.',
    outcome: 'Turns Maps and AI search movement into dated, sourced evidence for the next Growth Plan action.',
    verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'],
    hipaaSafeMode: true
  },
  {
    id: 'auto-16',
    number: '16',
    actionType: 'pulse_uptime_form_watch',
    title: '24/7 Website Uptime, SSL & Synthetic Form Watch',
    category: '24/7 Revenue Guardrails',
    layer: 'Layer A',
    authority: 'L0_OBSERVE',
    authorityBadge: '24/7 Guardrail (L0)',
    tier: 'foundation_sprint',
    tierLabel: 'Foundation Sprint',
    trigger: 'Scheduled post-close health probes (authorized client sites only).',
    action: 'Tests page availability, TLS expiry, mobile LCP speed, and end-to-end contact form delivery.',
    humanGate: 'Authorized post-close client checks only (never on prospects).',
    outcome: 'Catches silent broken quote forms within minutes.',
    verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'],
    hipaaSafeMode: true
  },
  {
    id: 'auto-17',
    number: '17',
    actionType: 'pulse_tag_integrity_monitor',
    title: 'GA4, Call-Tracking & Ad Pixel Health Monitor',
    category: '24/7 Revenue Guardrails',
    layer: 'Layer A',
    authority: 'L0_OBSERVE',
    authorityBadge: '24/7 Guardrail (L0)',
    tier: 'foundation_sprint',
    tierLabel: 'Foundation Sprint',
    trigger: 'Scheduled tag verification and post-deploy check.',
    action: 'Detects dropped GA4 events, broken GTM containers, or missing call-tracking script swaps.',
    humanGate: 'Alert-only monitoring with fast operator repair.',
    outcome: 'Prevents attribution blind spots after plugin or CMS edits.',
    verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'],
    hipaaSafeMode: true
  },
  {
    id: 'auto-18',
    number: '18',
    actionType: 'gbp_description_update',
    title: 'Google Business Profile Edit & Suspension Shield',
    category: '24/7 Revenue Guardrails',
    layer: 'Layer A',
    authority: 'L2_PREPARE',
    authorityBadge: 'Guardrail + Rollback (L2)',
    tier: 'foundation_sprint',
    tierLabel: 'Foundation Sprint',
    trigger: 'Suggested public GBP category, hours, URL, or phone edit detected.',
    action: 'Fires deduplicated Pulse alert and prepares verified JSON rollback diff.',
    humanGate: 'Logged to append-only Growth Ledger with rollback snapshot.',
    outcome: 'Stops competitor sabotage and surprise profile edits.',
    verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'],
    hipaaSafeMode: true
  },
  {
    id: 'auto-19',
    number: '19',
    actionType: 'negative_keyword_hygiene',
    title: 'Weekly Negative-Keyword & Ad Waste Sweep',
    category: '24/7 Revenue Guardrails',
    layer: 'Layer A',
    authority: 'L3_EXECUTE',
    authorityBadge: 'Policy-Capped ($0 Delta)',
    tier: 'growth',
    tierLabel: 'Growth',
    trigger: 'Weekly Google Ads search-term waste scan.',
    action: 'Isolates non-buying queries (DIY tutorials, job seekers, out-of-territory towns, parts lookup) under $0 spend-delta rollback guardrails.',
    humanGate: 'Dry-run verified, $0 spend-delta cap, full snapshot rollback.',
    outcome: 'Keeps paid search budgets focused on high-intent buyers.',
    verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'],
    hipaaSafeMode: true
  },
  {
    id: 'auto-20',
    number: '20',
    actionType: 'crew_capacity_ad_pacing_draft',
    title: 'Crew-Capacity Ad Pacing Watchdog',
    category: '24/7 Revenue Guardrails',
    layer: 'Layer B',
    authority: 'L2_PREPARE',
    authorityBadge: 'Human-Approved (L2)',
    tier: 'expansion',
    tierLabel: 'Expansion / Workflow Sprint',
    trigger: 'Weekly schedule/bay fullness exceeds capacity threshold.',
    action: 'Stages budget reallocation from low-margin tune-ups toward high-ticket installs or smart pacing throttle.',
    humanGate: 'Spend changes require explicit owner sign-off.',
    outcome: 'Prevents burning ad budget when crews are booked out.',
    verticals: ['all', 'hvac', 'roofing', 'auto'],
    hipaaSafeMode: false
  },
  {
    id: 'auto-21',
    number: '21',
    actionType: 'closed_loop_crm_attribution_sync',
    title: 'Closed-Loop Read-Only CRM Attribution Sync',
    category: 'Attribution & Briefs',
    layer: 'Layer B',
    authority: 'L0_OBSERVE',
    authorityBadge: 'Read-Only Sync (L0)',
    tier: 'expansion',
    tierLabel: 'Expansion',
    trigger: 'Scheduled read-only job export from CRM/PMS.',
    action: 'Links ad clicks, Map Pack calls, and form leads to booked jobs and collected revenue in non-PHI mode.',
    humanGate: '100% read-only; never mutates CRM job or patient records.',
    outcome: 'Proves exact cost per booked job and contribution profit.',
    verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'],
    hipaaSafeMode: true
  },
  {
    id: 'auto-22',
    number: '22',
    actionType: 'monday_executive_brief',
    title: 'Monday Executive Brief & Ask Pimento Room',
    category: 'Attribution & Briefs',
    layer: 'Layer A',
    authority: 'L1_RECOMMEND',
    authorityBadge: 'Weekly Brief (L1)',
    tier: 'growth',
    tierLabel: 'Growth',
    trigger: 'Weekly Monday morning automated compilation.',
    action: 'Sends 2-minute executive brief covering shipped Ledger work, spend split (0% markup), open Pulse items, and top priority, paired with Ask Pimento.',
    humanGate: 'Every claim cites verified Evidence or Growth Ledger IDs.',
    outcome: 'Replaces noisy 40-page agency PDFs with clarity.',
    verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'],
    hipaaSafeMode: true
  },
  {
    id: 'auto-23',
    number: '23',
    actionType: 'recurring_maintenance_recall_digest',
    title: 'Recurring Maintenance & Recall Digest',
    category: 'Estimate & Pipeline Recovery',
    layer: 'Layer B',
    authority: 'L2_PREPARE',
    authorityBadge: 'Human-Approved (L2)',
    tier: 'expansion',
    tierLabel: 'Expansion / Workflow Sprint',
    trigger: 'Customer reaches a 6- or 12-month service interval in the CRM.',
    action: 'Surfaces due-for-service accounts in the Growth Room with 1-click approval to fire the native CRM reminder rail (non-PHI).',
    humanGate: 'Nothing is sent until the owner approves; reminders run only on the client CRM opt-in rail.',
    outcome: 'Turns one-time repairs into repeat bookings.',
    verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'],
    hipaaSafeMode: true
  },
  {
    id: 'auto-24',
    number: '24',
    actionType: 'gbp_qa_watchdog_draft',
    title: 'Google Q&A & Maps Question Watchdog',
    category: 'Reputation & Reviews',
    layer: 'Layer B',
    authority: 'L2_PREPARE',
    authorityBadge: 'Human-Approved (L2)',
    tier: 'growth',
    tierLabel: 'Growth',
    trigger: 'New public question posted on the Google Business Profile.',
    action: 'Alerts the manager immediately and drafts a verified, keyword-clean answer for 1-click publishing.',
    humanGate: 'Owner approves every public answer before it posts; HIPAA-safe wording never confirms patient status.',
    outcome: 'Captures high-intent Maps shoppers before rivals answer.',
    verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'],
    hipaaSafeMode: true
  },
  {
    id: 'auto-25',
    number: '25',
    actionType: 'citation_nap_drift_guardrail',
    title: 'Citation & Directory NAP Drift Guardrail',
    category: '24/7 Revenue Guardrails',
    layer: 'Layer A',
    authority: 'L0_OBSERVE',
    authorityBadge: '24/7 Guardrail (L0)',
    tier: 'foundation_sprint',
    tierLabel: 'Foundation Sprint',
    trigger: 'Weekly parity scan across Apple Maps, Bing, Yelp, and GBP.',
    action: 'Flags mismatched phone numbers, addresses, or holiday hours and logs exact fix steps in the Growth Ledger.',
    humanGate: 'Observe-only; listing fixes are made by a person.',
    outcome: 'Protects Map Pack trust and stops misrouted calls.',
    verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'],
    hipaaSafeMode: true
  },
  {
    id: 'auto-26',
    number: '26',
    actionType: 'missed_call_hour_audit_brief',
    title: 'Unanswered Call & Peak-Hour Leak Audit',
    category: 'Attribution & Briefs',
    layer: 'Layer A',
    authority: 'L1_RECOMMEND',
    authorityBadge: 'Weekly Brief (L1)',
    tier: 'growth',
    tierLabel: 'Growth',
    trigger: 'Weekly read-only call-tracking and answer-rate rollup.',
    action: 'Breaks down missed vs answered calls by hour, day, and ad campaign so the owner can fix staffing gaps.',
    humanGate: 'Read-only internal brief; zero text-back or voice bots contact callers.',
    outcome: 'Plugs front-desk leak hours with zero extra ad spend.',
    verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'],
    hipaaSafeMode: true
  }
];

const TIER_RANK: Record<AutomationTierKey, number> = {
  foundation_sprint: 1,
  growth: 2,
  expansion: 3
};

export function getAutomationsForTier(tier: OfferTier): ClientAutomationWorkflow[] {
  if (tier === 'free_checkup') return [];
  const targetRank =
    tier === 'foundation_sprint' ? 1 : tier === 'growth' ? 2 : 3;
  return CLIENT_AUTOMATION_CATALOG.filter((wf) => TIER_RANK[wf.tier] <= targetRank);
}

export function getAutomationsForVertical(vertical: AutomationVerticalKey): ClientAutomationWorkflow[] {
  if (vertical === 'all') return [...CLIENT_AUTOMATION_CATALOG];
  return CLIENT_AUTOMATION_CATALOG.filter((wf) => wf.verticals.includes(vertical));
}

export function getAutomationCatalogSummary() {
  const byCategory: Record<string, number> = {};
  for (const wf of CLIENT_AUTOMATION_CATALOG) {
    byCategory[wf.category] = (byCategory[wf.category] || 0) + 1;
  }
  return {
    totalWorkflows: CLIENT_AUTOMATION_CATALOG.length,
    layerACount: CLIENT_AUTOMATION_CATALOG.filter((w) => w.layer === 'Layer A').length,
    layerBCount: CLIENT_AUTOMATION_CATALOG.filter((w) => w.layer === 'Layer B').length,
    hipaaSafeCount: CLIENT_AUTOMATION_CATALOG.filter((w) => w.hipaaSafeMode).length,
    excludedLayerCCount: LAYER_C_EXCLUDED_SUMMARY.length,
    byCategory
  };
}
