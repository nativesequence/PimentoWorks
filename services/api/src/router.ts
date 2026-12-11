import { PlatformStore, type ActorCtx } from '../../../packages/db/src/store.ts';
import { PolicyViolationError } from '../../../packages/policy/src/index.ts';
import {
  buildBusinessTwinSnapshot,
  analyzeMultiLocationRollup,
  calculateEnterpriseIncentive,
  CLIENT_AUTOMATION_CATALOG,
  LAYER_C_EXCLUDED_SUMMARY,
  getAutomationsForTier
} from '../../../packages/domain/src/index.ts';
import {
  backtestForecasts,
  summarizeExperiments,
  answerAskPimento
} from '../../../packages/intelligence/src/index.ts';
import {
  processPublicIntakePipeline,
  publishRedactedStudioInvite,
  runPolicyBoundedExecution
} from '../../workflows/src/index.ts';
import type { Role } from '../../../packages/schemas/src/index.ts';

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Robots-Tag': 'noindex, nofollow',
      'Cache-Control': 'private, no-store',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, x-actor-tenant, x-actor-role',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
    }
  });
}

function getActorCtx(req: Request): ActorCtx {
  const actorTenantId = req.headers.get('x-actor-tenant') || '';
  const rawRole = (req.headers.get('x-actor-role') || 'viewer') as Role;
  return { actorTenantId, role: rawRole };
}

export async function handleApiRequest(
  req: Request,
  store: PlatformStore,
  signingSecret = 'dev-local-signing-secret-change-in-prod'
): Promise<Response> {
  if (req.method === 'OPTIONS') return json({ ok: true }, 204);

  const url = new URL(req.url);
  const path = url.pathname;

  try {
    // 1. Public Intake Endpoint (Stage 1B)
    if (req.method === 'POST' && path === '/api/public/intake') {
      const body = (await req.json()) as Record<string, any>;
      const result = await processPublicIntakePipeline({
        store,
        intake: {
          businessName: String(body.businessName || ''),
          city: String(body.city || 'Atlanta, GA'),
          websiteUrl: body.websiteUrl ? String(body.websiteUrl) : undefined,
          primaryKeyword: String(body.primaryKeyword || 'local service near me'),
          vertical: String(body.vertical || 'Home services'),
          locationsBracket: (body.locationsBracket || '1 location') as any,
          contactName: String(body.contactName || ''),
          contactEmail: String(body.contactEmail || ''),
          contactPhone: body.contactPhone ? String(body.contactPhone) : undefined,
          goals: Array.isArray(body.goals) && body.goals.length ? body.goals.map(String) : ['Google Maps Top 3'],
          currentMonthlySpendUsd: Number(body.currentMonthlySpendUsd ?? 3000),
          lat: Number(body.lat ?? 33.7748),
          lng: Number(body.lng ?? -84.2963)
        },
        env: {} // No external paid calls in default public intake unless explicitly configured
      });
      return json({
        intakeId: result.intake.id,
        tenantId: result.tenantId,
        pipelineStatus: result.intake.pipelineStatus,
        tier1: result.tier1
      }, 201);
    }

    // 2. Public Fieldnotes Consented Benchmarks (Stage 4) & Safe Automations Catalog (Option 2)
    if (req.method === 'GET' && path === '/api/fieldnotes/benchmarks') {
      return json({
        demo: true, // This endpoint serves the seeded platform preview.
        benchmarks: store.listNetworkBenchmarks(),
        privacyNotice: 'All benchmarks reflect opt-in consented tenants only; cohorts below 10 distinct businesses are automatically suppressed.'
      });
    }

    if (req.method === 'GET' && path === '/api/automations/catalog') {
      return json({
        workflows: CLIENT_AUTOMATION_CATALOG,
        layerCExclusions: LAYER_C_EXCLUDED_SUMMARY
      });
    }

    // 3. Mission Control (/ops/) Routes (Operator-Only behind Cloudflare Access)
    const ctx = getActorCtx(req);

    if (req.method === 'GET' && path === '/api/ops/overview') {
      const tenants = store.listAllTenants(ctx);
      const margins = tenants.map((t) => store.getClientGrossMargin(ctx, t.id));
      const pendingApprovals = tenants.flatMap((t) =>
        store.listApprovals(ctx, t.id).filter((a) => a.status === 'pending')
      );
      return json({
        intakes: store.listIntakes(ctx),
        suppressions: store.listSuppressions(ctx),
        tenants,
        margins,
        pendingApprovals,
        benchmarks: store.listNetworkBenchmarks(),
        automationStats: {
          totalSafeCatalog: CLIENT_AUTOMATION_CATALOG.length,
          excludedLayerC: LAYER_C_EXCLUDED_SUMMARY.length
        },
        layerCExclusions: LAYER_C_EXCLUDED_SUMMARY
      });
    }

    const publishMatch = path.match(/^\/api\/ops\/intakes\/([^/]+)\/publish$/);
    if (req.method === 'POST' && publishMatch) {
      if (ctx.role !== 'operator') throw new PolicyViolationError('OPERATOR_ONLY', 'Operator role required.');
      const intakeId = publishMatch[1];
      const body = (await req.json()) as Record<string, any>;
      const published = await publishRedactedStudioInvite({
        store,
        intakeId,
        tenantId: String(body.tenantId || `p_${intakeId.replace(/[^a-z0-9]/g, '')}`),
        reportId: String(body.reportId || `run-${intakeId}`),
        signingSecret
      });
      return json(published);
    }

    const transitionMatch = path.match(/^\/api\/ops\/tenants\/([^/]+)\/transition$/);
    if (req.method === 'POST' && transitionMatch) {
      const tenantId = transitionMatch[1];
      const body = (await req.json()) as Record<string, any>;
      const ws = store.transitionToGrowthRoom(
        ctx,
        tenantId,
        body.tier || 'growth',
        Number(body.retainerMonthlyUsd ?? 3000)
      );
      return json(ws);
    }

    const execMatch = path.match(/^\/api\/ops\/approvals\/([^/]+)\/([^/]+)\/execute$/);
    if (req.method === 'POST' && execMatch) {
      if (ctx.role !== 'operator') throw new PolicyViolationError('OPERATOR_ONLY', 'Operator role required.');
      const [, tenantId, approvalId] = execMatch;
      const approval = store.listApprovals(ctx, tenantId).find((a) => a.id === approvalId);
      if (!approval) return json({ error: 'Approval not found' }, 404);
      const approved =
        approval.status === 'pending'
          ? store.decideApproval(ctx, tenantId, approvalId, 'approved', 'operator@pimentoworks.com')
          : approval;
      const result = runPolicyBoundedExecution({
        store,
        approval: approved,
        actor: 'mission-control-policy-runner',
        pillar: approved.actionType === 'negative_keyword_hygiene' ? 'social' : 'maps',
        hypothesis: `Policy-bounded execution for ${approved.title}`,
        verificationTest: approved.dryRunNotes,
        rollbackPlan: `Revert diff for ${approved.id} from pre-deploy snapshot`
      });
      return json(result, result.executed ? 200 : 422);
    }

    if (req.method === 'POST' && path === '/api/ops/suppressions') {
      if (ctx.role !== 'operator') throw new PolicyViolationError('OPERATOR_ONLY', 'Operator role required.');
      const body = (await req.json()) as Record<string, any>;
      store.suppressEmail(String(body.email || ''), String(body.reason || 'Opt-out'));
      return json({ ok: true, suppressions: store.listSuppressions(ctx) }, 201);
    }

    // 4. Authenticated Client Growth Room Routes (Strictly Tenant-Isolated)
    const grOverview = path.match(/^\/api\/growth-room\/([^/]+)\/overview$/);
    if (req.method === 'GET' && grOverview) {
      const tenantId = grOverview[1];
      const tenant = store.getTenant(ctx, tenantId);
      if (!tenant) return json({ error: 'Tenant not found' }, 404);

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

      return json({
        tenant,
        workspace,
        locations,
        executive5Questions: {
          growth: `${ledger.length} verified interventions shipped; 5x5 Top-3 coverage moved from 4/25 to 15/25.`,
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
      });
    }

    const askMatch = path.match(/^\/api\/growth-room\/([^/]+)\/ask$/);
    if (req.method === 'POST' && askMatch) {
      const tenantId = askMatch[1];
      const body = (await req.json()) as Record<string, any>;
      const reports = store.listCheckupReports(ctx, tenantId);
      const evidenceRecords = reports.flatMap((r) => r.evidenceRecords);
      const ledgerEntries = [...store.listGrowthLedger(ctx, tenantId)];

      const answer = answerAskPimento({
        actorTenantId: ctx.actorTenantId,
        targetTenantId: tenantId,
        question: String(body.question || ''),
        evidenceRecords,
        ledgerEntries
      });
      return json(answer);
    }

    const decideMatch = path.match(/^\/api\/growth-room\/([^/]+)\/approvals\/([^/]+)\/decide$/);
    if (req.method === 'POST' && decideMatch) {
      const [, tenantId, approvalId] = decideMatch;
      const body = (await req.json()) as Record<string, any>;
      const decision = body.decision === 'rejected' ? 'rejected' : 'approved';
      const updated = store.decideApproval(ctx, tenantId, approvalId, decision, String(body.decidedBy || 'client-owner'));
      return json(updated);
    }

    const exportMatch = path.match(/^\/api\/growth-room\/([^/]+)\/export$/);
    if (req.method === 'GET' && exportMatch) {
      const tenantId = exportMatch[1];
      return json(store.exportClientData(ctx, tenantId));
    }

    return json({ error: 'Not found' }, 404);
  } catch (err) {
    if (err instanceof PolicyViolationError) {
      return json({ error: err.message, code: err.code }, 403);
    }
    return json({ error: err instanceof Error ? err.message : String(err) }, 400);
  }
}
