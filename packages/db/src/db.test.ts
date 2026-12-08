import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { PlatformStore, buildTenantR2Key } from './store.ts';
import { PolicyViolationError } from '../../policy/src/index.ts';
import { SCHEMA_VERSION } from '../../schemas/src/index.ts';

describe('PostgreSQL + PostGIS Versioned Migrations', () => {
  it('enforces RLS, PostGIS Geography, append-only ledger trigger, and small-cohort suppression constraint', async () => {
    const dir = path.resolve(process.cwd(), 'packages/db/migrations');
    const files = (await fs.readdir(dir)).sort();
    assert.equal(files.length, 5);

    const sqlAll = (
      await Promise.all(files.map((f) => fs.readFile(path.join(dir, f), 'utf8')))
    ).join('\n');

    assert.match(sqlAll, /CREATE EXTENSION IF NOT EXISTS postgis/i);
    assert.match(sqlAll, /GEOGRAPHY\(Point, 4326\)/);
    assert.match(sqlAll, /FORCE ROW LEVEL SECURITY/);
    assert.match(sqlAll, /prevent_growth_ledger_mutation/);
    assert.match(sqlAll, /BEFORE UPDATE OR DELETE ON growth_ledger/);
    assert.match(sqlAll, /chk_small_cohort_suppressed/);
  });
});

describe('PlatformStore Security, Append-Only Ledger & Post-Close Transition', () => {
  it('enforces cross-tenant negative security checks across all tenant-scoped reads and exports', () => {
    const store = new PlatformStore();
    store.upsertTenant({ id: 't_alpha', name: 'Alpha HVAC', parentTenantId: null, tier: 'growth', retainerMonthlyUsd: 3000, directMediaSpendMonthlyUsd: 1500, networkBenchmarkOptIn: false, createdAt: '2026-12-01T00:00:00.000Z' });
    store.upsertTenant({ id: 't_beta', name: 'Beta Plumbing', parentTenantId: null, tier: 'growth', retainerMonthlyUsd: 3500, directMediaSpendMonthlyUsd: 1000, networkBenchmarkOptIn: false, createdAt: '2026-12-01T00:00:00.000Z' });

    const alphaCtx = { actorTenantId: 't_alpha', role: 'owner' as const };
    assert.throws(() => store.getTenant(alphaCtx, 't_beta'), PolicyViolationError);
    assert.throws(() => store.listGrowthLedger(alphaCtx, 't_beta'), PolicyViolationError);
    assert.throws(() => store.exportClientData(alphaCtx, 't_beta'), PolicyViolationError);
    assert.throws(() => store.listAllTenants(alphaCtx), PolicyViolationError);
    assert.throws(() => store.getClientGrossMargin(alphaCtx, 't_alpha'), PolicyViolationError);
  });

  it('rejects duplicate/mutated Growth Ledger entries (append-only) and unsafe R2 keys', () => {
    const store = new PlatformStore();
    store.upsertTenant({ id: 't_alpha', name: 'Alpha HVAC', parentTenantId: null, tier: 'growth', retainerMonthlyUsd: 3000, directMediaSpendMonthlyUsd: 1000, networkBenchmarkOptIn: false, createdAt: '2026-12-01T00:00:00.000Z' });
    const opCtx = { actorTenantId: 'ops', role: 'operator' as const };

    const entry = {
      id: 'led-001',
      tenantId: 't_alpha',
      pillar: 'maps' as const,
      hypothesis: 'Adding secondary GBP categories lifts map coverage',
      approvalId: 'apr-1',
      approvedBy: 'owner@alpha.example',
      actor: 'christian@pimentoworks.com',
      authorityLevel: 'L2_PREPARE' as const,
      diffSummary: 'Added Heat Pump & Ductless categories to GBP',
      verificationTest: 'GBP profile inspection',
      verificationPassed: true,
      deployedAt: '2026-12-02T12:00:00.000Z',
      outcome: 'Published live; monitoring 5x5 grid',
      outcomeStatus: 'verified' as const,
      limitations: 'Ranking impact takes 14-30 days',
      rollbackPlan: 'Remove added secondary categories',
      createdAt: '2026-12-02T12:00:00.000Z'
    };

    store.appendGrowthLedger(opCtx, entry);
    assert.throws(() => store.appendGrowthLedger(opCtx, entry), /append-only|already exists/i);

    assert.equal(buildTenantR2Key('t_alpha', 'run_1', 'report.redacted.json'), 'tenants/t_alpha/runs/run_1/report.redacted.json');
    assert.throws(() => buildTenantR2Key('t_alpha', 'run_1', '../other.json'), PolicyViolationError);
  });

  it('locks pre-engagement baseline snapshot on post-close transition, deduplicates Pulse incidents, tracks suppression & gross margin, and exports full client history', () => {
    const store = new PlatformStore();
    const opCtx = { actorTenantId: 'ops', role: 'operator' as const };
    const ownerCtx = { actorTenantId: 't_alpha', role: 'owner' as const };

    store.upsertTenant({ id: 't_alpha', name: 'Alpha HVAC', parentTenantId: null, tier: 'free_checkup', retainerMonthlyUsd: 0, directMediaSpendMonthlyUsd: 0, networkBenchmarkOptIn: true, createdAt: '2026-12-01T00:00:00.000Z' });
    store.saveCheckupReport(opCtx, 't_alpha', {
      schemaVersion: SCHEMA_VERSION,
      runId: 'run-baseline',
      dataOrigin: 'observed',
      collectedAt: '2026-12-01T00:00:00.000Z',
      business: { name: 'Alpha HVAC', city: 'Decatur, GA', primaryKeyword: 'ac repair', lat: 33.77, lng: -84.29, schemaType: 'HVACBusiness' },
      summary: { working: 'SSL ok', broken: 'No GA4', quickWin: 'Install GA4' },
      pillars: [{ id: 'web', name: 'Website & GA4', status: 'observed', score: 50, summary: 'No GA4' }],
      evidenceRecords: [{ id: 'ev1', pillar: 'web', title: 'Web', status: 'observed', source: 'HTTP', collectedAt: '2026-12-01T00:00:00.000Z', collectionMethod: 'GET', limitations: 'Lab only', costUsd: 0 }],
      marketCells: [],
      opportunities: [],
      napChecks: [],
      geoProbes: [],
      scenarios: [],
      artifacts: {},
      costLedger: { budgetCapUsd: 1.5, totalSpentUsd: 0, entries: [] }
    });

    const ws = store.transitionToGrowthRoom(opCtx, 't_alpha', 'growth', 3000);
    assert.equal(ws.mode, 'client_growth_room');
    assert.equal(ws.lockedBaselineReport?.runId, 'run-baseline');

    // Pulse dedupe & cooldown
    const first = store.recordPulseIncident(opCtx, {
      id: 'inc-1',
      tenantId: 't_alpha',
      category: 'tag_integrity',
      severity: 'critical',
      title: 'GA4 tag dropped on /decatur',
      detail: 'Missing gtag script',
      dedupeKey: 'ga4-drop-decatur',
      detectedAt: '2026-12-03T10:00:00.000Z',
      cooldownUntil: '2026-12-03T16:00:00.000Z',
      status: 'open',
      evidenceStatus: 'observed'
    });
    const dup = store.recordPulseIncident(opCtx, {
      ...first.incident,
      id: 'inc-2',
      detectedAt: '2026-12-03T11:00:00.000Z'
    });
    assert.equal(first.created, true);
    assert.equal(dup.created, false);

    // Outreach suppression
    store.suppressEmail('NoContact@Example.com', 'Owner opted out');
    assert.equal(store.canSendOutreach('nocontact@example.com').allowed, false);
    assert.equal(store.canSendOutreach('hello@other.com').allowed, true);

    // Delivery gross margin (retainer $3,000 - ($14.50 API + 6h * $95 labor) = $2,415.50 -> 80.5%)
    store.recordDeliveryCost(opCtx, { tenantId: 't_alpha', monthKey: '2026-12', apiCostUsd: 14.5, laborHours: 6, laborRateUsd: 95 });
    const margin = store.getClientGrossMargin(opCtx, 't_alpha');
    assert.equal(margin.grossMarginUsd, 2415.5);
    assert.ok(margin.grossMarginPct > 75);

    // One-click client export
    const exported = store.exportClientData(ownerCtx, 't_alpha');
    assert.equal(exported.tenant?.id, 't_alpha');
    assert.equal(exported.workspace?.lockedBaselineReport?.runId, 'run-baseline');
    assert.equal(exported.pulseIncidents.length, 1);
  });
});
