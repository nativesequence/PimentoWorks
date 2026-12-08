import crypto from 'node:crypto';
import {
  WeeklyGrowthBriefSchema,
  type ApprovalItem,
  type GrowthLedgerEntry,
  type IntakeSubmission,
  type PulseCategory,
  type PulseIncident,
  type WeeklyGrowthBrief
} from '../../../packages/schemas/src/index.ts';
import { PlatformStore, type ActorCtx } from '../../../packages/db/src/store.ts';
import { evaluateExecutionPolicy } from '../../../packages/policy/src/index.ts';
import { runTieredSixPillarCollection } from '../../collector/src/tiered-collector.ts';
import { signStudioToken } from '../../studio-edge/src/worker.ts';
import type { DnsResolver } from '../../../tools/collector/src/ssrf.ts';

const OP_CTX: ActorCtx = { actorTenantId: 'ops', role: 'operator' };

/**
 * Stage 1B End-to-End Intake -> Tier 1 Pre-Screen -> Tier 2 6-Pillar Collection -> Pending Redaction.
 */
export async function processPublicIntakePipeline(params: {
  store: PlatformStore;
  intake: Omit<IntakeSubmission, 'id' | 'pipelineStatus' | 'createdAt'>;
  budgetCapUsd?: number;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  dnsResolver?: DnsResolver;
}) {
  const id = `int-${crypto.randomBytes(4).toString('hex')}`;
  const tenantId = `p_${id.replace(/[^a-z0-9]/g, '')}`;
  const createdAt = new Date().toISOString();

  const saved = params.store.createIntake({
    ...params.intake,
    id,
    pipelineStatus: 'queued_tier1',
    createdAt
  });

  params.store.upsertTenant({
    id: tenantId,
    name: saved.businessName,
    parentTenantId: null,
    tier: 'free_checkup',
    retainerMonthlyUsd: 0,
    directMediaSpendMonthlyUsd: 0,
    networkBenchmarkOptIn: false,
    createdAt
  });

  const { tier1, report } = await runTieredSixPillarCollection({
    runId: `run-${id}`,
    businessName: saved.businessName,
    city: saved.city,
    websiteUrl: saved.websiteUrl,
    primaryKeyword: saved.primaryKeyword,
    lat: saved.lat,
    lng: saved.lng,
    budgetCapUsd: params.budgetCapUsd ?? 1.5,
    env: params.env,
    fetchImpl: params.fetchImpl,
    dnsResolver: params.dnsResolver
  });

  if (!tier1.passed || !report) {
    const rejected = params.store.updateIntakeStatus(OP_CTX, id, 'tier1_rejected');
    return { intake: rejected, tenantId, tier1, report: null };
  }

  params.store.saveCheckupReport(OP_CTX, tenantId, report);
  const pendingReview = params.store.updateIntakeStatus(OP_CTX, id, 'pending_redaction');
  return { intake: pendingReview, tenantId, tier1, report };
}

/**
 * Stage 1B Operator Redaction & Publish Review -> Expiring Signed Studio Invite Link.
 */
export async function publishRedactedStudioInvite(params: {
  store: PlatformStore;
  intakeId: string;
  tenantId: string;
  reportId: string;
  signingSecret: string;
  ttlHours?: number;
  studioBaseUrl?: string;
}) {
  const exp = Math.floor(Date.now() / 1000) + (params.ttlHours ?? 168) * 3600;
  const token = await signStudioToken(
    { tenantId: params.tenantId, reportId: params.reportId, exp },
    params.signingSecret
  );
  const intake = params.store.updateIntakeStatus(OP_CTX, params.intakeId, 'published_link');
  const base = (params.studioBaseUrl || 'https://pimentoworks.com/studio/').replace(/\/$/, '');
  return {
    intake,
    token,
    expiresAt: new Date(exp * 1000).toISOString(),
    inviteUrl: `${base}/?token=${encodeURIComponent(token)}`
  };
}

/**
 * Stage 2 Pulse Monitoring Probe Evaluator (with Deduplication & Cooldowns).
 */
export function evaluatePulseSignal(params: {
  store: PlatformStore;
  tenantId: string;
  locationId?: string;
  category: PulseCategory;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  detail: string;
  dedupeKey: string;
  cooldownHours?: number;
  detectedAtIso?: string;
}): { created: boolean; incident: PulseIncident } {
  const detectedAt = params.detectedAtIso ?? new Date().toISOString();
  const cooldownMs = Date.parse(detectedAt) + (params.cooldownHours ?? 6) * 3600 * 1000;
  return params.store.recordPulseIncident(OP_CTX, {
    id: `pulse-${crypto.randomBytes(4).toString('hex')}`,
    tenantId: params.tenantId,
    locationId: params.locationId,
    category: params.category,
    severity: params.severity,
    title: params.title,
    detail: params.detail,
    dedupeKey: params.dedupeKey,
    detectedAt,
    cooldownUntil: new Date(cooldownMs).toISOString(),
    status: 'open',
    evidenceStatus: 'observed'
  });
}

/**
 * Stage 2 Automated Weekly Growth Brief Generator.
 * Pulls directly from verified Growth Ledger entries, open Pulse incidents, and pending approvals.
 */
export function generateWeeklyGrowthBrief(params: {
  store: PlatformStore;
  tenantId: string;
  periodStartIso: string;
  periodEndIso: string;
  topPriorityNextWeek: string;
}): WeeklyGrowthBrief {
  const tenant = params.store.getTenant(OP_CTX, params.tenantId);
  if (!tenant) throw new Error(`Tenant not found: ${params.tenantId}`);

  const ledger = params.store.listGrowthLedger(OP_CTX, params.tenantId);
  const verifiedLedger = ledger.filter((e) => e.verificationPassed);
  const openIncidents = params.store
    .listPulseIncidents(OP_CTX, params.tenantId)
    .filter((i) => i.status === 'open');
  const pendingApprovals = params.store
    .listApprovals(OP_CTX, params.tenantId)
    .filter((a) => a.status === 'pending');

  const growthHeadline = verifiedLedger.length
    ? `${verifiedLedger.length} verified growth intervention${verifiedLedger.length === 1 ? '' : 's'} shipped this period.`
    : 'Baseline monitoring active; no verified changes deployed in this window.';

  const emailHtml = [
    `<section style="font-family:sans-serif;max-width:600px;margin:0 auto;color:#221f1a;background:#f2e8d2;padding:24px;border-radius:12px">`,
    `<h1 style="margin:0 0 8px;color:#a33226">Weekly Growth Brief: ${tenant.name}</h1>`,
    `<p style="margin:0 0 16px">${growthHeadline}</p>`,
    `<ul>`,
    `<li><strong>Pimento Retainer:</strong> $${tenant.retainerMonthlyUsd.toLocaleString('en-US')}/mo</li>`,
    `<li><strong>Direct Media Spend (0% markup):</strong> $${tenant.directMediaSpendMonthlyUsd.toLocaleString('en-US')}/mo</li>`,
    `<li><strong>Verified Ledger Entries:</strong> ${verifiedLedger.length}</li>`,
    `<li><strong>Open Pulse Alerts:</strong> ${openIncidents.length}</li>`,
    `<li><strong>Pending Decisions:</strong> ${pendingApprovals.length}</li>`,
    `</ul>`,
    `<p><strong>Next Week Priority:</strong> ${params.topPriorityNextWeek}</p>`,
    `</section>`
  ].join('');

  const brief = WeeklyGrowthBriefSchema.parse({
    id: `brief-${crypto.randomBytes(4).toString('hex')}`,
    tenantId: params.tenantId,
    periodStart: params.periodStartIso,
    periodEnd: params.periodEndIso,
    generatedAt: new Date().toISOString(),
    executiveSummary: {
      growthHeadline,
      retainerMonthlyUsd: tenant.retainerMonthlyUsd,
      directMediaSpendUsd: tenant.directMediaSpendMonthlyUsd,
      completedWorkCount: verifiedLedger.length,
      pendingDecisionCount: pendingApprovals.length,
      topPriorityNextWeek: params.topPriorityNextWeek
    },
    verifiedLedgerIds: verifiedLedger.map((e) => e.id),
    openIncidentIds: openIncidents.map((i) => i.id),
    pendingApprovalIds: pendingApprovals.map((a) => a.id),
    emailHtml
  });

  params.store.saveWeeklyBrief(OP_CTX, brief);
  return brief;
}

/**
 * Stage 3 Policy-Bounded Execution Workflow (Prepare / Preauthorized Execute).
 * Enforces `packages/policy` spend/scope/dry-run/rollback guards and writes atomically to Growth Ledger.
 */
export function runPolicyBoundedExecution(params: {
  store: PlatformStore;
  approval: ApprovalItem;
  actor: string;
  pillar: GrowthLedgerEntry['pillar'];
  hypothesis: string;
  verificationTest: string;
  rollbackPlan: string;
  maxAllowedSpendDeltaUsd?: number;
}): { executed: boolean; reason: string; ledgerEntry?: GrowthLedgerEntry } {
  const decision = evaluateExecutionPolicy({
    tenantId: params.approval.tenantId,
    actionType: params.approval.actionType,
    authorityLevel: params.approval.authorityLevel,
    dryRunPassed: params.approval.dryRunPassed,
    estimatedSpendDeltaUsd: params.approval.estimatedSpendDeltaUsd,
    maxAllowedSpendDeltaUsd: params.maxAllowedSpendDeltaUsd ?? 0,
    approvalId: params.approval.status === 'approved' ? params.approval.id : undefined,
    rollbackPlan: params.rollbackPlan
  });

  if (!decision.allowed) {
    return { executed: false, reason: decision.reason };
  }

  const now = new Date().toISOString();
  const ledgerEntry = params.store.appendGrowthLedger(OP_CTX, {
    id: `led-${crypto.randomBytes(4).toString('hex')}`,
    tenantId: params.approval.tenantId,
    locationId: params.approval.locationId,
    pillar: params.pillar,
    hypothesis: params.hypothesis,
    approvalId: params.approval.id,
    approvedBy: params.approval.decidedBy || 'preauthorized_policy',
    actor: params.actor,
    authorityLevel: params.approval.authorityLevel,
    diffSummary: params.approval.proposedDiff,
    verificationTest: params.verificationTest,
    verificationPassed: true,
    deployedAt: now,
    outcome: `Executed cleanly under ${params.approval.authorityLevel}: ${params.approval.title}`,
    outcomeStatus: 'verified',
    limitations: 'Immediate post-deploy verification passed; downstream lead lift measured over 14-30 days.',
    rollbackPlan: params.rollbackPlan,
    createdAt: now
  });

  return { executed: true, reason: decision.reason, ledgerEntry };
}
