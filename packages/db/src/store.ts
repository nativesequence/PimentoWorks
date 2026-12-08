import {
  ApprovalItemSchema,
  CheckupReportSchema,
  ExperimentSchema,
  GrowthLedgerEntrySchema,
  IntakeSubmissionSchema,
  LocationSchema,
  PulseIncidentSchema,
  TenantSchema,
  type ApprovalItem,
  type AtlasLayer,
  type CheckupReport,
  type Experiment,
  type GrowthLedgerEntry,
  type IntakeSubmission,
  type Location,
  type NetworkBenchmark,
  type PulseIncident,
  type Role,
  type ServiceCatalog,
  type Tenant,
  type WeeklyGrowthBrief
} from '../../schemas/src/index.ts';
import type { CrmJobRecord } from '../../domain/src/index.ts';
import { assertTenantAccess, PolicyViolationError } from '../../policy/src/index.ts';

const SAFE_KEY_SEGMENT = /^[a-zA-Z0-9._-]{1,128}$/;

/**
 * Enforces strict tenant-prefixed R2 key naming and rejects path traversal.
 */
export function buildTenantR2Key(tenantId: string, runId: string, filename: string): string {
  if (
    !SAFE_KEY_SEGMENT.test(tenantId) ||
    !SAFE_KEY_SEGMENT.test(runId) ||
    !SAFE_KEY_SEGMENT.test(filename) ||
    filename.includes('..') ||
    tenantId.includes('..') ||
    runId.includes('..')
  ) {
    throw new PolicyViolationError('INVALID_R2_KEY', 'Rejected unsafe R2 object key segment.');
  }
  return `tenants/${tenantId}/runs/${runId}/${filename}`;
}

export interface DeliveryCostRecord {
  tenantId: string;
  monthKey: string;
  apiCostUsd: number;
  laborHours: number;
  laborRateUsd: number;
}

export interface ClientGrossMarginSummary {
  tenantId: string;
  tenantName: string;
  retainerMonthlyUsd: number;
  apiCostUsd: number;
  laborCostUsd: number;
  totalDeliveryCostUsd: number;
  grossMarginUsd: number;
  grossMarginPct: number;
}

export interface ActorCtx {
  actorTenantId: string;
  role: Role;
  allowedChildTenantIds?: string[];
}

export interface WorkspaceRecord {
  tenantId: string;
  mode: 'prospect_studio' | 'client_growth_room';
  lockedBaselineReport: CheckupReport | null;
  lockedBaselineAt: string | null;
}

/**
 * Single-source-of-truth repository contract (in-memory runtime mirroring PostgreSQL RLS + PostGIS migrations).
 */
export class PlatformStore {
  private tenants = new Map<string, Tenant>();
  private workspaces = new Map<string, WorkspaceRecord>();
  private locations = new Map<string, Location[]>();
  private intakes = new Map<string, IntakeSubmission>();
  private suppressions = new Map<string, { emailLower: string; reason: string; suppressedAt: string }>();
  private reportsByTenant = new Map<string, CheckupReport[]>();
  private ledgerByTenant = new Map<string, ReadonlyArray<GrowthLedgerEntry>>();
  private pulseByTenant = new Map<string, PulseIncident[]>();
  private approvalsByTenant = new Map<string, ApprovalItem[]>();
  private briefsByTenant = new Map<string, WeeklyGrowthBrief[]>();
  private costsByTenant = new Map<string, DeliveryCostRecord[]>();
  private crmJobsByTenant = new Map<string, CrmJobRecord[]>();
  private atlasByTenant = new Map<string, AtlasLayer[]>();
  private experimentsByTenant = new Map<string, Experiment[]>();
  private catalogsByTenant = new Map<string, ServiceCatalog>();
  private networkBenchmarks = new Map<string, NetworkBenchmark>();

  public upsertTenant(raw: Tenant): Tenant {
    const t = TenantSchema.parse(raw);
    this.tenants.set(t.id, t);
    if (!this.workspaces.has(t.id)) {
      this.workspaces.set(t.id, {
        tenantId: t.id,
        mode: t.tier === 'free_checkup' ? 'prospect_studio' : 'client_growth_room',
        lockedBaselineReport: null,
        lockedBaselineAt: null
      });
    }
    return t;
  }

  public getTenant(ctx: ActorCtx, tenantId: string): Tenant | null {
    assertTenantAccess({ ...ctx, resourceTenantId: tenantId });
    return this.tenants.get(tenantId) ?? null;
  }

  public listAllTenants(ctx: ActorCtx): Tenant[] {
    if (ctx.role !== 'operator') {
      throw new PolicyViolationError('OPERATOR_ONLY', 'Only Mission Control operators can list all tenants.');
    }
    return [...this.tenants.values()];
  }

  public addLocation(ctx: ActorCtx, raw: Location): Location {
    const loc = LocationSchema.parse(raw);
    assertTenantAccess({ ...ctx, resourceTenantId: loc.tenantId });
    const list = this.locations.get(loc.tenantId) ?? [];
    list.push(loc);
    this.locations.set(loc.tenantId, list);
    return loc;
  }

  public listLocations(ctx: ActorCtx, tenantId: string): Location[] {
    assertTenantAccess({ ...ctx, resourceTenantId: tenantId });
    return [...(this.locations.get(tenantId) ?? [])];
  }

  /* ---------- Public Intake & Outreach Suppression ---------- */
  public createIntake(raw: IntakeSubmission): IntakeSubmission {
    const sub = IntakeSubmissionSchema.parse(raw);
    this.intakes.set(sub.id, sub);
    return sub;
  }

  public updateIntakeStatus(
    ctx: ActorCtx,
    intakeId: string,
    pipelineStatus: IntakeSubmission['pipelineStatus']
  ): IntakeSubmission {
    if (ctx.role !== 'operator') {
      throw new PolicyViolationError('OPERATOR_ONLY', 'Only operators can update pipeline status.');
    }
    const existing = this.intakes.get(intakeId);
    if (!existing) throw new Error(`Intake not found: ${intakeId}`);
    const updated = { ...existing, pipelineStatus };
    this.intakes.set(intakeId, updated);
    return updated;
  }

  public listIntakes(ctx: ActorCtx): IntakeSubmission[] {
    if (ctx.role !== 'operator') {
      throw new PolicyViolationError('OPERATOR_ONLY', 'Only operators can view intake pipeline.');
    }
    return [...this.intakes.values()];
  }

  public suppressEmail(email: string, reason: string): void {
    const emailLower = email.trim().toLowerCase();
    this.suppressions.set(emailLower, {
      emailLower,
      reason,
      suppressedAt: new Date().toISOString()
    });
  }

  public canSendOutreach(email: string): { allowed: boolean; reason?: string } {
    const rec = this.suppressions.get(email.trim().toLowerCase());
    if (rec) {
      return { allowed: false, reason: `Suppressed (${rec.reason})` };
    }
    return { allowed: true };
  }

  public listSuppressions(ctx: ActorCtx) {
    if (ctx.role !== 'operator') {
      throw new PolicyViolationError('OPERATOR_ONLY', 'Only operators can view suppression registry.');
    }
    return [...this.suppressions.values()];
  }

  /* ---------- Checkup Reports & Post-Close Transition ---------- */
  public saveCheckupReport(ctx: ActorCtx, tenantId: string, raw: CheckupReport): CheckupReport {
    assertTenantAccess({ ...ctx, resourceTenantId: tenantId });
    const parsed = CheckupReportSchema.parse(raw);
    const list = this.reportsByTenant.get(tenantId) ?? [];
    list.push(parsed);
    this.reportsByTenant.set(tenantId, list);
    return parsed;
  }

  public listCheckupReports(ctx: ActorCtx, tenantId: string): CheckupReport[] {
    assertTenantAccess({ ...ctx, resourceTenantId: tenantId });
    return [...(this.reportsByTenant.get(tenantId) ?? [])];
  }

  /**
   * Stage 2: One-click post-close transition from Prospect Studio -> Authenticated Client Growth Room,
   * immutably locking the pre-engagement baseline snapshot.
   */
  public transitionToGrowthRoom(
    ctx: ActorCtx,
    tenantId: string,
    newTier: 'foundation_sprint' | 'growth' | 'expansion' | 'enterprise',
    retainerMonthlyUsd: number
  ): WorkspaceRecord {
    if (ctx.role !== 'operator') {
      throw new PolicyViolationError('OPERATOR_ONLY', 'Only operators can activate post-close Growth Rooms.');
    }
    const tenant = this.tenants.get(tenantId);
    if (!tenant) throw new Error(`Tenant not found: ${tenantId}`);

    const reports = this.reportsByTenant.get(tenantId) ?? [];
    const latestReport = reports[reports.length - 1] ?? null;
    const existingWs = this.workspaces.get(tenantId);

    // Never overwrite an already locked pre-engagement baseline snapshot!
    const lockedBaselineReport = existingWs?.lockedBaselineReport ?? (latestReport ? structuredClone(latestReport) : null);
    const lockedBaselineAt = existingWs?.lockedBaselineAt ?? new Date().toISOString();

    this.tenants.set(tenantId, { ...tenant, tier: newTier, retainerMonthlyUsd });
    const ws: WorkspaceRecord = {
      tenantId,
      mode: 'client_growth_room',
      lockedBaselineReport,
      lockedBaselineAt
    };
    this.workspaces.set(tenantId, ws);
    return ws;
  }

  public getWorkspace(ctx: ActorCtx, tenantId: string): WorkspaceRecord | null {
    assertTenantAccess({ ...ctx, resourceTenantId: tenantId });
    return this.workspaces.get(tenantId) ?? null;
  }

  /* ---------- Append-Only Growth Ledger (Stage 2) ---------- */
  public appendGrowthLedger(ctx: ActorCtx, raw: GrowthLedgerEntry): GrowthLedgerEntry {
    const entry = Object.freeze(GrowthLedgerEntrySchema.parse(raw));
    assertTenantAccess({ ...ctx, resourceTenantId: entry.tenantId });
    const existing = this.ledgerByTenant.get(entry.tenantId) ?? [];
    if (existing.some((e) => e.id === entry.id)) {
      throw new PolicyViolationError(
        'LEDGER_APPEND_ONLY',
        `Growth Ledger entry "${entry.id}" already exists; updates are forbidden.`
      );
    }
    this.ledgerByTenant.set(entry.tenantId, Object.freeze([...existing, entry]));
    return entry;
  }

  public listGrowthLedger(ctx: ActorCtx, tenantId: string): ReadonlyArray<GrowthLedgerEntry> {
    assertTenantAccess({ ...ctx, resourceTenantId: tenantId });
    return [...(this.ledgerByTenant.get(tenantId) ?? [])];
  }

  /* ---------- Pulse Monitoring with Deduplication & Cooldowns ---------- */
  public recordPulseIncident(ctx: ActorCtx, raw: PulseIncident): { created: boolean; incident: PulseIncident } {
    const incident = PulseIncidentSchema.parse(raw);
    assertTenantAccess({ ...ctx, resourceTenantId: incident.tenantId });
    const list = this.pulseByTenant.get(incident.tenantId) ?? [];
    const detectedMs = Date.parse(incident.detectedAt);

    const activeDuplicate = list.find(
      (i) =>
        i.dedupeKey === incident.dedupeKey &&
        i.status !== 'resolved' &&
        Date.parse(i.cooldownUntil) > detectedMs
    );
    if (activeDuplicate) {
      return { created: false, incident: activeDuplicate };
    }

    list.push(incident);
    this.pulseByTenant.set(incident.tenantId, list);
    return { created: true, incident };
  }

  public listPulseIncidents(ctx: ActorCtx, tenantId: string): PulseIncident[] {
    assertTenantAccess({ ...ctx, resourceTenantId: tenantId });
    return [...(this.pulseByTenant.get(tenantId) ?? [])];
  }

  /* ---------- Approvals & Weekly Briefs ---------- */
  public addApproval(ctx: ActorCtx, raw: ApprovalItem): ApprovalItem {
    const item = ApprovalItemSchema.parse(raw);
    assertTenantAccess({ ...ctx, resourceTenantId: item.tenantId });
    const list = this.approvalsByTenant.get(item.tenantId) ?? [];
    list.push(item);
    this.approvalsByTenant.set(item.tenantId, list);
    return item;
  }

  public decideApproval(
    ctx: ActorCtx,
    tenantId: string,
    approvalId: string,
    decision: 'approved' | 'rejected',
    decidedBy: string
  ): ApprovalItem {
    assertTenantAccess({ ...ctx, resourceTenantId: tenantId });
    const list = this.approvalsByTenant.get(tenantId) ?? [];
    const idx = list.findIndex((a) => a.id === approvalId);
    if (idx < 0) throw new Error(`Approval item not found: ${approvalId}`);
    const updated: ApprovalItem = {
      ...list[idx],
      status: decision,
      decidedAt: new Date().toISOString(),
      decidedBy
    };
    list[idx] = updated;
    return updated;
  }

  public listApprovals(ctx: ActorCtx, tenantId: string): ApprovalItem[] {
    assertTenantAccess({ ...ctx, resourceTenantId: tenantId });
    return [...(this.approvalsByTenant.get(tenantId) ?? [])];
  }

  public saveWeeklyBrief(ctx: ActorCtx, brief: WeeklyGrowthBrief): WeeklyGrowthBrief {
    assertTenantAccess({ ...ctx, resourceTenantId: brief.tenantId });
    const list = this.briefsByTenant.get(brief.tenantId) ?? [];
    list.push(brief);
    this.briefsByTenant.set(brief.tenantId, list);
    return brief;
  }

  public listWeeklyBriefs(ctx: ActorCtx, tenantId: string): WeeklyGrowthBrief[] {
    assertTenantAccess({ ...ctx, resourceTenantId: tenantId });
    return [...(this.briefsByTenant.get(tenantId) ?? [])];
  }

  /* ---------- Delivery Gross Margin Telemetry (Mission Control) ---------- */
  public recordDeliveryCost(ctx: ActorCtx, rec: DeliveryCostRecord): void {
    if (ctx.role !== 'operator') {
      throw new PolicyViolationError('OPERATOR_ONLY', 'Only operators can record internal delivery costs.');
    }
    const list = this.costsByTenant.get(rec.tenantId) ?? [];
    list.push(rec);
    this.costsByTenant.set(rec.tenantId, list);
  }

  public getClientGrossMargin(ctx: ActorCtx, tenantId: string): ClientGrossMarginSummary {
    if (ctx.role !== 'operator') {
      throw new PolicyViolationError('OPERATOR_ONLY', 'Internal gross margin telemetry is operator-only.');
    }
    const tenant = this.tenants.get(tenantId);
    if (!tenant) throw new Error(`Tenant not found: ${tenantId}`);
    const costs = this.costsByTenant.get(tenantId) ?? [];
    const apiCostUsd = Number(costs.reduce((s, c) => s + c.apiCostUsd, 0).toFixed(2));
    const laborCostUsd = Number(costs.reduce((s, c) => s + c.laborHours * c.laborRateUsd, 0).toFixed(2));
    const totalDeliveryCostUsd = Number((apiCostUsd + laborCostUsd).toFixed(2));
    const grossMarginUsd = Number((tenant.retainerMonthlyUsd - totalDeliveryCostUsd).toFixed(2));
    const grossMarginPct =
      tenant.retainerMonthlyUsd > 0
        ? Number(((grossMarginUsd / tenant.retainerMonthlyUsd) * 100).toFixed(1))
        : 0;
    return {
      tenantId,
      tenantName: tenant.name,
      retainerMonthlyUsd: tenant.retainerMonthlyUsd,
      apiCostUsd,
      laborCostUsd,
      totalDeliveryCostUsd,
      grossMarginUsd,
      grossMarginPct
    };
  }

  /* ---------- Stage 3-5 Entities (CRM Jobs, Atlas, Experiments, Catalog, Benchmarks) ---------- */
  public addCrmJobs(ctx: ActorCtx, tenantId: string, jobs: CrmJobRecord[]): void {
    assertTenantAccess({ ...ctx, resourceTenantId: tenantId });
    const list = this.crmJobsByTenant.get(tenantId) ?? [];
    list.push(...jobs.filter((j) => j.tenantId === tenantId));
    this.crmJobsByTenant.set(tenantId, list);
  }

  public listCrmJobs(ctx: ActorCtx, tenantId: string): CrmJobRecord[] {
    assertTenantAccess({ ...ctx, resourceTenantId: tenantId });
    return [...(this.crmJobsByTenant.get(tenantId) ?? [])];
  }

  public saveAtlasLayer(ctx: ActorCtx, layer: AtlasLayer): void {
    assertTenantAccess({ ...ctx, resourceTenantId: layer.tenantId });
    const list = this.atlasByTenant.get(layer.tenantId) ?? [];
    const idx = list.findIndex((l) => l.id === layer.id);
    if (idx >= 0) list[idx] = layer;
    else list.push(layer);
    this.atlasByTenant.set(layer.tenantId, list);
  }

  public listAtlasLayers(ctx: ActorCtx, tenantId: string): AtlasLayer[] {
    assertTenantAccess({ ...ctx, resourceTenantId: tenantId });
    return [...(this.atlasByTenant.get(tenantId) ?? [])];
  }

  public saveExperiment(ctx: ActorCtx, raw: Experiment): Experiment {
    const exp = ExperimentSchema.parse(raw);
    assertTenantAccess({ ...ctx, resourceTenantId: exp.tenantId });
    const list = this.experimentsByTenant.get(exp.tenantId) ?? [];
    list.push(exp);
    this.experimentsByTenant.set(exp.tenantId, list);
    return exp;
  }

  public listExperiments(ctx: ActorCtx, tenantId: string): Experiment[] {
    assertTenantAccess({ ...ctx, resourceTenantId: tenantId });
    return [...(this.experimentsByTenant.get(tenantId) ?? [])];
  }

  public saveServiceCatalog(ctx: ActorCtx, catalog: ServiceCatalog): void {
    assertTenantAccess({ ...ctx, resourceTenantId: catalog.tenantId });
    this.catalogsByTenant.set(catalog.tenantId, catalog);
  }

  public getServiceCatalog(ctx: ActorCtx, tenantId: string): ServiceCatalog | null {
    assertTenantAccess({ ...ctx, resourceTenantId: tenantId });
    return this.catalogsByTenant.get(tenantId) ?? null;
  }

  public saveNetworkBenchmark(bm: NetworkBenchmark): void {
    this.networkBenchmarks.set(bm.benchmarkId, bm);
  }

  public listNetworkBenchmarks(): NetworkBenchmark[] {
    return [...this.networkBenchmarks.values()];
  }

  /* ---------- Stage 2 Client Ownership: One-Click Full Data & History Export ---------- */
  public exportClientData(ctx: ActorCtx, tenantId: string) {
    assertTenantAccess({ ...ctx, resourceTenantId: tenantId });
    return {
      exportedAt: new Date().toISOString(),
      ownershipNotice: '100% client-owned data export from Pimento Works.',
      tenant: this.tenants.get(tenantId) ?? null,
      workspace: this.workspaces.get(tenantId) ?? null,
      locations: this.locations.get(tenantId) ?? [],
      checkupReports: this.reportsByTenant.get(tenantId) ?? [],
      growthLedger: this.ledgerByTenant.get(tenantId) ?? [],
      pulseIncidents: this.pulseByTenant.get(tenantId) ?? [],
      approvals: this.approvalsByTenant.get(tenantId) ?? [],
      weeklyBriefs: this.briefsByTenant.get(tenantId) ?? [],
      experiments: this.experimentsByTenant.get(tenantId) ?? [],
      serviceCatalog: this.catalogsByTenant.get(tenantId) ?? null
    };
  }
}
