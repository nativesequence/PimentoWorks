import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PlatformStore } from '../../../packages/db/src/store.ts';
import {
  processPublicIntakePipeline,
  publishRedactedStudioInvite,
  evaluatePulseSignal,
  generateWeeklyGrowthBrief,
  runPolicyBoundedExecution
} from './index.ts';
import { verifyStudioToken } from '../../studio-edge/src/worker.ts';

describe('Stage 1B -> Stage 3 End-to-End Workflows', () => {
  it('runs public intake -> Tier 1/2 collection -> redaction publish -> expiring signed Studio link', async () => {
    const store = new PlatformStore();
    const res = await processPublicIntakePipeline({
      store,
      intake: {
        businessName: 'Buckhead Heating & Air',
        city: 'Atlanta, GA',
        websiteUrl: 'https://buckheadair.example',
        primaryKeyword: 'ac repair atlanta',
        vertical: 'Home services',
        locationsBracket: '1 location',
        contactName: 'Sam Owner',
        contactEmail: 'sam@buckheadair.example',
        goals: ['Google Maps Top 3', 'GA4 & job-level attribution'],
        currentMonthlySpendUsd: 3400,
        lat: 33.8484,
        lng: -84.3733
      },
      env: {},
      dnsResolver: async () => [{ address: '93.184.216.34' }],
      fetchImpl: async (u) => {
        if (String(u).includes('pagespeedonline')) {
          return new Response(JSON.stringify({ lighthouseResult: { categories: { performance: { score: 0.6 } }, audits: { 'largest-contentful-paint': { numericValue: 3200 } } } }), { status: 200 });
        }
        return new Response('<html><head><meta name="viewport" content="width=device-width"></head><body><a href="tel:4045550111">Call</a></body></html>', { status: 200 });
      }
    });

    assert.equal(res.tier1.passed, true);
    assert.equal(res.intake.pipelineStatus, 'pending_redaction');
    assert.ok(res.report);

    const secret = 'workflow-signing-secret-0123456789abcdef';
    const published = await publishRedactedStudioInvite({
      store,
      intakeId: res.intake.id,
      tenantId: res.tenantId,
      reportId: res.report.runId,
      signingSecret: secret
    });

    assert.equal(published.intake.pipelineStatus, 'published_link');
    const verified = await verifyStudioToken(published.token, secret);
    assert.equal(verified?.tenantId, res.tenantId);
  });

  it('runs Pulse deduplication, policy-bounded L3 execution -> Growth Ledger, and Weekly Growth Brief generation', () => {
    const store = new PlatformStore();
    const opCtx = { actorTenantId: 'ops', role: 'operator' as const };
    store.upsertTenant({
      id: 't_decatur_hvac',
      name: 'Peachtree Comfort HVAC',
      parentTenantId: null,
      tier: 'growth',
      retainerMonthlyUsd: 3000,
      directMediaSpendMonthlyUsd: 1800,
      networkBenchmarkOptIn: true,
      createdAt: '2026-12-01T00:00:00.000Z'
    });

    // Pulse incident + cooldown dedupe
    const p1 = evaluatePulseSignal({
      store,
      tenantId: 't_decatur_hvac',
      category: 'low_star_review',
      severity: 'warning',
      title: 'New 2-star Google review detected',
      detail: 'Customer noted late technician arrival window.',
      dedupeKey: 'review-2star-991',
      detectedAtIso: '2026-12-07T12:00:00.000Z'
    });
    const p2 = evaluatePulseSignal({
      store,
      tenantId: 't_decatur_hvac',
      category: 'low_star_review',
      severity: 'warning',
      title: 'New 2-star Google review detected',
      detail: 'Duplicate within cooldown.',
      dedupeKey: 'review-2star-991',
      detectedAtIso: '2026-12-07T13:00:00.000Z'
    });
    assert.equal(p1.created, true);
    assert.equal(p2.created, false);

    // Stage 3 Policy-bounded L3 execution (allowed)
    const approval = store.addApproval(opCtx, {
      id: 'apr-negkw-1',
      tenantId: 't_decatur_hvac',
      actionType: 'negative_keyword_hygiene',
      authorityLevel: 'L3_EXECUTE',
      title: 'Add 14 non-buying DIY negative keywords',
      proposedDiff: '+[diy ac capacitor], +[hvac jobs hiring], +[free refrigerant]',
      estimatedSpendDeltaUsd: 0,
      dryRunPassed: true,
      dryRunNotes: 'Validated zero overlap with converting search terms',
      status: 'approved',
      createdAt: '2026-12-07T10:00:00.000Z',
      decidedBy: 'preauthorized_policy'
    });

    const exec = runPolicyBoundedExecution({
      store,
      approval,
      actor: 'pimento-policy-runner',
      pillar: 'social',
      hypothesis: 'Blocking DIY/job-seeker queries trims wasted Google Ads spend.',
      verificationTest: 'Confirmed negative list attached to Decatur Emergency campaign.',
      rollbackPlan: 'Remove 14 negative keywords from campaign shared list.'
    });
    assert.equal(exec.executed, true);
    assert.ok(exec.ledgerEntry);

    // Policy-bypass attempt: L2_PREPARE without approval must be blocked
    const pendingApr = store.addApproval(opCtx, {
      id: 'apr-lp-2',
      tenantId: 't_decatur_hvac',
      actionType: 'landing_page_deploy',
      authorityLevel: 'L2_PREPARE',
      title: 'Deploy Avondale Estates heat pump page',
      proposedDiff: 'Create /heat-pump-repair-avondale-estates',
      estimatedSpendDeltaUsd: 0,
      dryRunPassed: true,
      dryRunNotes: 'Lighthouse mobile score 96',
      status: 'pending',
      createdAt: '2026-12-07T11:00:00.000Z'
    });
    const blocked = runPolicyBoundedExecution({
      store,
      approval: pendingApr,
      actor: 'pimento-policy-runner',
      pillar: 'web',
      hypothesis: 'Dedicated town page improves relevance',
      verificationTest: 'Playwright check',
      rollbackPlan: 'Unpublish route'
    });
    assert.equal(blocked.executed, false);

    // Generate Weekly Growth Brief directly from Ledger + Pulse + Approvals
    const brief = generateWeeklyGrowthBrief({
      store,
      tenantId: 't_decatur_hvac',
      periodStartIso: '2026-12-01T00:00:00.000Z',
      periodEndIso: '2026-12-07T23:59:59.000Z',
      topPriorityNextWeek: 'Approve Avondale Estates landing page and reply to 2-star review.'
    });

    assert.equal(brief.verifiedLedgerIds.length, 1);
    assert.equal(brief.openIncidentIds.length, 1);
    assert.equal(brief.pendingApprovalIds.length, 1);
    assert.match(brief.emailHtml, /Direct Media Spend \(0% markup\)/);
  });
});
