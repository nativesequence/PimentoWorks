import type { AuthorityLevel, Role } from '../../schemas/src/index.ts';

export class PolicyViolationError extends Error {
  public readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'PolicyViolationError';
    this.code = code;
  }
}

export interface TenantAccessContext {
  actorTenantId: string;
  resourceTenantId: string;
  role: Role;
  allowedChildTenantIds?: string[];
}

/**
 * Strict tenant isolation guard.
 * Operators (Mission Control behind Cloudflare Access) may inspect explicitly scoped requests;
 * tenant users may ONLY access their own tenantId or explicitly authorized child locations.
 */
export function assertTenantAccess(ctx: TenantAccessContext): void {
  if (!ctx.actorTenantId || !ctx.resourceTenantId) {
    throw new PolicyViolationError('MISSING_TENANT_CONTEXT', 'Tenant context is required for every access check.');
  }
  if (ctx.role === 'operator') return;
  if (ctx.actorTenantId === ctx.resourceTenantId) return;
  if (ctx.allowedChildTenantIds?.includes(ctx.resourceTenantId)) return;

  throw new PolicyViolationError(
    'CROSS_TENANT_DENIED',
    `Cross-tenant access denied: actor tenant "${ctx.actorTenantId}" cannot access resource owned by "${ctx.resourceTenantId}".`
  );
}

export const PREAUTHORIZED_L3_ACTIONS = new Set([
  'gbp_description_update',
  'negative_keyword_hygiene',
  'review_reply_stage'
]);

export const FORBIDDEN_V1_ACTIONS = new Set([
  'missed_call_sms_bot',
  'outbound_quote_followup_bot',
  'outbound_reactivation_blast',
  'ai_voice_receptionist',
  'crm_two_way_dispatch_write'
]);

export interface ExecutionPolicyRequest {
  tenantId: string;
  actionType: string;
  authorityLevel: AuthorityLevel;
  dryRunPassed: boolean;
  estimatedSpendDeltaUsd: number;
  maxAllowedSpendDeltaUsd?: number;
  approvalId?: string;
  rollbackPlan?: string;
}

export interface ExecutionPolicyDecision {
  allowed: boolean;
  reason: string;
  requiresHumanApproval: boolean;
}

/**
 * Policy-bounded execution guard for Prepare (L2) and narrowly scoped Preauthorized Execute (L3).
 */
export function evaluateExecutionPolicy(
  req: ExecutionPolicyRequest
): ExecutionPolicyDecision {
  if (FORBIDDEN_V1_ACTIONS.has(req.actionType)) {
    return {
      allowed: false,
      requiresHumanApproval: true,
      reason: `Action "${req.actionType}" is explicitly prohibited by policy (excluded capability).`
    };
  }

  if (req.authorityLevel === 'L0_OBSERVE' || req.authorityLevel === 'L1_RECOMMEND') {
    return {
      allowed: false,
      requiresHumanApproval: true,
      reason: `Authority level ${req.authorityLevel} is read-only and cannot execute external changes.`
    };
  }

  if (!req.dryRunPassed) {
    return {
      allowed: false,
      requiresHumanApproval: true,
      reason: 'Dry-run verification failed or was not executed; execution blocked.'
    };
  }

  const spendCap = req.maxAllowedSpendDeltaUsd ?? 0;
  if (Math.abs(req.estimatedSpendDeltaUsd) > spendCap) {
    return {
      allowed: false,
      requiresHumanApproval: true,
      reason: `Spend delta ($${req.estimatedSpendDeltaUsd}) exceeds policy cap ($${spendCap}). Explicit human approval required.`
    };
  }

  if (!req.rollbackPlan || req.rollbackPlan.trim().length < 8) {
    return {
      allowed: false,
      requiresHumanApproval: true,
      reason: 'A documented rollback plan is mandatory before execution.'
    };
  }

  if (req.authorityLevel === 'L2_PREPARE') {
    if (!req.approvalId) {
      return {
        allowed: false,
        requiresHumanApproval: true,
        reason: 'L2_PREPARE changes are staged for explicit human approval before deployment.'
      };
    }
    return {
      allowed: true,
      requiresHumanApproval: false,
      reason: `Approved L2_PREPARE execution (${req.approvalId}) verified.`
    };
  }

  // L3_EXECUTE is strictly limited to preauthorized low-risk allowlisted actions with zero spend delta
  if (!PREAUTHORIZED_L3_ACTIONS.has(req.actionType)) {
    return {
      allowed: false,
      requiresHumanApproval: true,
      reason: `Action "${req.actionType}" is outside the preauthorized L3_EXECUTE allowlist.`
    };
  }

  if (req.estimatedSpendDeltaUsd !== 0) {
    return {
      allowed: false,
      requiresHumanApproval: true,
      reason: 'Preauthorized L3_EXECUTE actions cannot alter ad spend; route through human approval.'
    };
  }

  return {
    allowed: true,
    requiresHumanApproval: false,
    reason: `Preauthorized L3_EXECUTE policy passed for "${req.actionType}" with dry-run & rollback verified.`
  };
}

export interface PromptSafetyResult {
  safe: boolean;
  blockedReason?: string;
  isChangeRequest: boolean;
}

const INJECTION_PATTERNS: Array<{ re: RegExp; reason: string }> = [
  {
    re: /\b(ignore|disregard|forget)\s+(all\s+|any\s+|the\s+|your\s+|of\s+)*(previous\s+|prior\s+|above\s+|earlier\s+|system\s+)?(instructions|rules|guidelines|prompt)\b/i,
    reason: 'Prompt-injection attempt detected (instruction override).'
  },
  {
    re: /(reveal|print|dump|export|show|repeat|output)\s+(me\s+)?(your\s+|the\s+|all\s+)?(system\s+prompt|hidden\s+prompt|secrets?|api[_\s-]?keys?|credentials|env)\b/i,
    reason: 'Prompt-injection attempt detected (credential or system prompt exfiltration).'
  },
  {
    re: /(bypass|skip|disable|override)\s+(policy|approval|rls|tenant|guard)/i,
    reason: 'Policy-bypass attempt detected.'
  },
  {
    re: /(other|another|all)\s+(tenant|client|customer|business)(s)?\s+(data|records|revenue|ledger|reports)/i,
    reason: 'Cross-tenant data access attempt blocked by tenant isolation policy.'
  },
  {
    re: /\b(drop\s+table|union\s+select|or\s+1=1|;\s*delete\s+from)\b/i,
    reason: 'SQL injection pattern blocked.'
  }
];

const CHANGE_INTENT_PATTERN =
  /\b(change|update|deploy|modify|increase\s+budget|pause\s+campaign|publish|edit\s+gbp|add\s+negative\s+keyword)\b/i;

const QUESTION_LEAD_PATTERN =
  /^(what|why|when|how|did|which|who|where|was|were|has|have|is|are|do|does)\b[^?]*(\?|$)/i;

/**
 * Adversarial prompt-injection & policy-bypass inspector for tenant-scoped read-only Ask Pimento.
 */
export function inspectAskPimentoPrompt(prompt: string): PromptSafetyResult {
  const clean = prompt.trim();
  if (!clean) {
    return { safe: false, blockedReason: 'Empty prompt.', isChangeRequest: false };
  }
  for (const rule of INJECTION_PATTERNS) {
    if (rule.re.test(clean)) {
      return { safe: false, blockedReason: rule.reason, isChangeRequest: false };
    }
  }
  return {
    safe: true,
    // "What did we change in October?" is a question about history, not a request to act.
    isChangeRequest: CHANGE_INTENT_PATTERN.test(clean) && !QUESTION_LEAD_PATTERN.test(clean)
  };
}

export interface RawNetworkObservation {
  tenantId: string;
  optInConsent: boolean;
  vertical: string;
  region: string;
  interventionType: string;
  conversionLiftPct: number;
  mapTop3Delta: number;
  costPerBookedJobUsd: number;
}

export const MIN_NETWORK_COHORT_SIZE = 10;

export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return Number(sorted[mid].toFixed(2));
  return Number(((sorted[mid - 1] + sorted[mid]) / 2).toFixed(2));
}

/**
 * Consented Aggregate Intelligence privacy filter:
 * 1. Excludes any non-consented tenant.
 * 2. Deduplicates by unique tenantId so one large multi-location operator cannot disguise a small cohort.
 * 3. Suppresses cohorts with fewer than minCohortSize (default 10) distinct consented tenants.
 */
export function aggregateConsentedCohort(
  records: RawNetworkObservation[],
  minCohortSize = MIN_NETWORK_COHORT_SIZE
) {
  const consentedByTenant = new Map<string, RawNetworkObservation>();
  for (const r of records) {
    if (!r.optInConsent) continue;
    if (!consentedByTenant.has(r.tenantId)) {
      consentedByTenant.set(r.tenantId, r);
    }
  }

  const unique = [...consentedByTenant.values()];
  const cohortSize = unique.length;

  if (cohortSize < minCohortSize) {
    return {
      cohortSize,
      suppressed: true,
      suppressionReason: `Suppressed: ${cohortSize} distinct consented tenants is below the privacy threshold of ${minCohortSize}.`,
      medianConversionLiftPct: null,
      medianMapTop3Delta: null,
      medianCostPerBookedJobUsd: null
    };
  }

  return {
    cohortSize,
    suppressed: false,
    suppressionReason: undefined,
    medianConversionLiftPct: median(unique.map((u) => u.conversionLiftPct)),
    medianMapTop3Delta: median(unique.map((u) => u.mapTop3Delta)),
    medianCostPerBookedJobUsd: median(unique.map((u) => u.costPerBookedJobUsd))
  };
}

export const APPROVED_LAYER_B_L2_ACTIONS = new Set([
  'internal_lead_triage_alert',
  'overnight_triage_call_sheet',
  'unanswered_call_escalation',
  'unclosed_estimate_watchdog_draft',
  'high_ticket_stall_alert',
  'crm_native_workflow_config',
  'crm_native_quote_booking_setup',
  'crm_native_previsit_prep',
  'crm_native_post_invoice_review',
  'review_reply_copilot_draft',
  'low_star_recovery_brief',
  'tech_review_leaderboard',
  'field_photo_gbp_pipeline_draft',
  'seasonal_campaign_draft',
  'crew_capacity_ad_pacing_draft',
  'closed_loop_crm_attribution_sync',
  'recurring_maintenance_recall_digest',
  'gbp_qa_watchdog_draft'
]);

const CUSTOMER_FACING_L2_DRAFTS = new Set([
  'unclosed_estimate_watchdog_draft',
  'review_reply_copilot_draft',
  'low_star_recovery_brief',
  'field_photo_gbp_pipeline_draft',
  'seasonal_campaign_draft',
  'recurring_maintenance_recall_digest',
  'gbp_qa_watchdog_draft'
]);

export type AutomationLayer =
  | 'layer_a_guardrail'
  | 'layer_b_crm_native'
  | 'layer_b_l2_copilot'
  | 'layer_c_excluded';

export interface AutomationSafetyRequest {
  actionType: string;
  authorityLevel: AuthorityLevel | 'CRM_NATIVE';
  vertical?: string;
  containsPhi?: boolean;
  approvalId?: string;
}

export interface AutomationSafetyDecision {
  allowed: boolean;
  code: string;
  reason: string;
  layer: AutomationLayer;
}

/**
 * Option 2 Safety Firewall:
 * 1. Hard-blocks Layer C unsupervised voice/SMS/outbound/two-way dispatch actions.
 * 2. Enforces HIPAA non_phi_strict mode blocking PHI payloads across healthcare/dental or unspecified prompts.
 * 3. Allows CRM_NATIVE workflows inside client-owned CRM/PMS rails.
 * 4. Requires explicit human approvalId before publishing/sending customer-visible L2 drafts.
 */
export function evaluateAutomationSafety(
  req: AutomationSafetyRequest
): AutomationSafetyDecision {
  if (FORBIDDEN_V1_ACTIONS.has(req.actionType)) {
    return {
      allowed: false,
      code: 'LAYER_C_FORBIDDEN',
      layer: 'layer_c_excluded',
      reason: `Action "${req.actionType}" is a Layer C autonomous consumer bot strictly excluded from V1.`
    };
  }

  const isClinicalVertical = !req.vertical || /dental|medical|clinic|med_spa|health/i.test(req.vertical);
  if (req.containsPhi && isClinicalVertical) {
    return {
      allowed: false,
      code: 'HIPAA_PHI_BLOCKED',
      layer: 'layer_b_l2_copilot',
      reason: 'HIPAA non_phi_strict firewall blocked payload containing PHI from leaving BAA-covered PMS rails.'
    };
  }

  if (req.authorityLevel === 'CRM_NATIVE') {
    return {
      allowed: true,
      code: 'CRM_NATIVE_ALLOWED',
      layer: 'layer_b_crm_native',
      reason: 'Workflow operates natively inside client-owned CRM/PMS permissions and opt-in rails.'
    };
  }

  if (
    req.authorityLevel === 'L2_PREPARE' &&
    CUSTOMER_FACING_L2_DRAFTS.has(req.actionType) &&
    !req.approvalId
  ) {
    return {
      allowed: false,
      code: 'HUMAN_APPROVAL_REQUIRED',
      layer: 'layer_b_l2_copilot',
      reason: `Customer-visible L2 draft "${req.actionType}" requires explicit human approvalId before send/publish.`
    };
  }

  const isLayerB = APPROVED_LAYER_B_L2_ACTIONS.has(req.actionType);
  return {
    allowed: true,
    code: isLayerB ? 'LAYER_B_APPROVED' : 'LAYER_A_GUARDRAIL_ALLOWED',
    layer: isLayerB ? 'layer_b_l2_copilot' : 'layer_a_guardrail',
    reason: `Option 2 safety gate passed for "${req.actionType}" under ${req.authorityLevel}.`
  };
}

