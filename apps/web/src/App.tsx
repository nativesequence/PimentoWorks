import React, { useEffect, useState } from 'react';
import { formatUsd } from '../../../packages/design-system/src/index.ts';
import {
  getBrowserDemoStore,
  getBrowserGrowthRoomOverview,
  runBrowserAskPimento
} from '../../../packages/db/src/browser-demo.ts';

type TabKey = 'exec' | 'ledger' | 'intel' | 'ask' | 'scale' | 'auto';

interface AutomationWorkflowItem {
  id: string;
  number: string;
  actionType: string;
  title: string;
  category: string;
  layer: string;
  authority: string;
  authorityBadge: string;
  tier: string;
  tierLabel: string;
  trigger: string;
  action: string;
  humanGate: string;
  outcome: string;
  hipaaSafeMode: boolean;
}

interface LayerCExclusionItem {
  actionType: string;
  title: string;
  riskReason: string;
}

interface GrowthRoomData {
  tenant: {
    id: string;
    name: string;
    tier: string;
    retainerMonthlyUsd: number;
    directMediaSpendMonthlyUsd: number;
  };
  workspace: {
    mode: string;
    lockedBaselineAt: string | null;
    lockedBaselineReport: { runId: string; collectedAt: string; summary: { broken: string } } | null;
  } | null;
  executive5Questions: {
    growth: string;
    spendSplit: { pimentoRetainerMonthlyUsd: number; directMediaSpendMonthlyUsd: number; adSpendMarkupPct: number };
    completedWorkCount: number;
    pendingDecisions: Array<{ id: string; title: string; proposedDiff: string; authorityLevel: string; dryRunNotes: string; status: string }>;
    roiAndPriorities: { calibratedContributionMonthlyUsd: number; backtestSummary: string; topPriority: string };
  };
  growthLedger: ReadonlyArray<{
    id: string;
    pillar: string;
    hypothesis: string;
    approvedBy: string;
    authorityLevel: string;
    diffSummary: string;
    verificationTest: string;
    verificationPassed: boolean;
    outcome: string;
    outcomeStatus: string;
    limitations: string;
    rollbackPlan: string;
    deployedAt: string;
  }>;
  pulseIncidents: Array<{ id: string; category: string; severity: string; title: string; detail: string; status: string; cooldownUntil: string }>;
  weeklyBriefs: Array<{ id: string; periodStart: string; periodEnd: string; executiveSummary: { growthHeadline: string; topPriorityNextWeek: string } }>;
  businessTwin: {
    observedCloseRatePct: number;
    observedAvgJobValueUsd: number;
    observedContributionMarginPct: number;
    calibratedForecast: { bookedIncrementalJobs: number; isCapacityCapped: boolean; modeledContributionProfitMonthly: number };
  };
  forecastBacktest: { periodsEvaluated: number; jobsMae: number; contributionMaeUsd: number; contributionMapePct: number; biasDirection: string; accuracyBandNote: string };
  atlasLayers: Array<{
    id: string;
    region: string;
    layerType: string;
    source: string;
    freshnessIso: string;
    resolution: string;
    coveragePct: number;
    gapDisclosure: string;
    cells: Array<{ cellId: string; label: string; value: number | null; unit: string; hasGap: boolean }>;
  }>;
  experiments: {
    total: number;
    won: number;
    failed: number;
    allVisible: Array<{ id: string; title: string; hypothesis: string; baselineMetric: string; controlWindow: string; attributionLimits: string; status: string; verifiedResult: string }>;
  };
  multiLocation: {
    locationCount: number;
    totalMonthlyJobCapacity: number;
    cannibalizationAlerts: Array<{ locationAName: string; locationBName: string; overlapMiles: number; severity: string; recommendation: string }>;
  };
  serviceCatalog: Record<string, unknown> | null;
  enterpriseIncentivePreview: { eligible: boolean; reason: string; baseRetainerMonthlyUsd: number; outcomeIncentiveUsd: number; totalMonthlyFeeUsd: number };
  activeAutomationCount: number;
  automationCatalog: ReadonlyArray<AutomationWorkflowItem>;
  layerCExclusions: ReadonlyArray<LayerCExclusionItem>;
}

interface AskAnswer {
  question: string;
  answer: string;
  citedEvidenceIds: string[];
  citedLedgerIds: string[];
  unknownsDisclosed: string[];
  routedToApproval: boolean;
  blockedByPolicy: boolean;
  policyReason?: string;
}

const TENANT_ID = 't_peachtree_hvac';
const HEADERS = { 'x-actor-tenant': TENANT_ID, 'x-actor-role': 'owner', 'Content-Type': 'application/json' };

export function App() {
  const [tab, setTab] = useState<TabKey>('exec');
  const [data, setData] = useState<GrowthRoomData | null>(null);
  const [isStaticDemo, setIsStaticDemo] = useState(false);
  const [question, setQuestion] = useState('What changed on our website and what is still unavailable?');
  const [askReply, setAskReply] = useState<AskAnswer | null>(null);
  const [exportMsg, setExportMsg] = useState('');
  const [autoCatFilter, setAutoCatFilter] = useState('all');
  const [autoTierFilter, setAutoTierFilter] = useState('all');

  const loadOverview = async () => {
    try {
      const res = await fetch(`/api/growth-room/${TENANT_ID}/overview`, { headers: HEADERS });
      const ct = res.headers.get('content-type') || '';
      if (!res.ok || !ct.includes('application/json')) throw new Error('static');
      const json = (await res.json()) as GrowthRoomData;
      setData(json);
      setIsStaticDemo(false);
    } catch {
      setData(getBrowserGrowthRoomOverview(TENANT_ID) as GrowthRoomData);
      setIsStaticDemo(true);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const decideApproval = async (approvalId: string, decision: 'approved' | 'rejected') => {
    if (isStaticDemo) {
      getBrowserDemoStore().decideApproval(
        { actorTenantId: TENANT_ID, role: 'owner' },
        TENANT_ID,
        approvalId,
        decision,
        'owner@peachtreecomfort.example'
      );
      setData(getBrowserGrowthRoomOverview(TENANT_ID) as GrowthRoomData);
      return;
    }
    await fetch(`/api/growth-room/${TENANT_ID}/approvals/${approvalId}/decide`, {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify({ decision, decidedBy: 'owner@peachtreecomfort.example' })
    });
    await loadOverview();
  };

  const submitAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isStaticDemo) {
      setAskReply(runBrowserAskPimento(TENANT_ID, question));
      return;
    }
    const res = await fetch(`/api/growth-room/${TENANT_ID}/ask`, {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify({ question })
    });
    setAskReply((await res.json()) as AskAnswer);
  };

  const handleExport = async () => {
    const payload = isStaticDemo
      ? getBrowserDemoStore().exportClientData({ actorTenantId: TENANT_ID, role: 'owner' }, TENANT_ID)
      : await (await fetch(`/api/growth-room/${TENANT_ID}/export`, { headers: HEADERS })).json();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${TENANT_ID}-pimento-export.json`;
    a.click();
    URL.revokeObjectURL(url);
    setExportMsg(`Exported full client history (${payload.growthLedger?.length ?? 0} ledger entries, locked baseline, reports & catalog).`);
  };

  const tabs: Array<{ id: TabKey; label: string }> = [
    { id: 'exec', label: '01 Executive 5-Question View' },
    { id: 'ledger', label: '02 Growth Ledger, Pulse & Briefs' },
    { id: 'intel', label: '03 Living Twin, Atlas & Experiments' },
    { id: 'ask', label: '04 Ask Pimento (Read-Only)' },
    { id: 'scale', label: '05 Multi-Location & Enterprise Catalog' },
    { id: 'auto', label: '06 Safe Automations (22)' }
  ];

  return (
    <>
      <div className="pw-bar" aria-hidden="true" />
      <main className="pw-wrap">
        <header className="pw-header">
          <div className="pw-brand">
            <a href="../" style={{ textDecoration: 'none' }}><strong>pimento works<i>.</i></strong></a>
            <span className={`badge ${isStaticDemo ? 'badge--demo' : 'badge--verified'}`}>
              {isStaticDemo ? 'Static Preview · Demo Data' : 'Client Growth Room'}
            </span>
            {data && <span className="badge badge--observed">Tenant: {data.tenant.name}</span>}
          </div>
          <div className="pw-actions">
            <a className="btn" href="../studio/" style={{ textDecoration: 'none' }}>Studio</a>
            <a className="btn" href="../ops/" style={{ textDecoration: 'none' }}>Mission Control</a>
            <a className="btn" href="../fieldnotes/" style={{ textDecoration: 'none' }}>Fieldnotes</a>
            <button type="button" className="btn btn--gold" onClick={handleExport}>
              Export JSON
            </button>
          </div>
        </header>

        {exportMsg && (
          <div className="card card--soft" role="status" style={{ marginBottom: '1rem', borderColor: 'var(--pine)' }}>
            <span className="dim">{exportMsg}</span>
          </div>
        )}

        <nav className="tabs" role="tablist" aria-label="Growth Room workbenches">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`tab ${tab === t.id ? 'is-on' : ''}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>

        {data && tab === 'exec' && (
          <section aria-label="Executive 5-question overview" className="list">
            <div className="grid-5">
              <article className="card">
                <span className="muted">1. GROWTH VS BASELINE</span>
                <div className="kpi">{data.executive5Questions.completedWorkCount} Shipped</div>
                <p className="dim">{data.executive5Questions.growth}</p>
                <span className="badge badge--verified">Baseline Locked ({data.workspace?.lockedBaselineReport?.runId})</span>
              </article>

              <article className="card">
                <span className="muted">2. SPEND SPLIT (0% MARKUP)</span>
                <div className="kpi">{formatUsd(data.executive5Questions.spendSplit.pimentoRetainerMonthlyUsd)}/mo</div>
                <p className="dim">Direct media spend: {formatUsd(data.executive5Questions.spendSplit.directMediaSpendMonthlyUsd)}/mo paid direct to platforms.</p>
                <span className="badge badge--observed">Client-Owned Accounts</span>
              </article>

              <article className="card">
                <span className="muted">3. COMPLETED WORK</span>
                <div className="kpi">{data.growthLedger.length} Ledger</div>
                <p className="dim">Every deployment verified with rollback plan in append-only Postgres Ledger.</p>
                <span className="badge badge--verified">100% Verified Tests</span>
              </article>

              <article className="card">
                <span className="muted">4. PENDING DECISIONS</span>
                <div className="kpi">{data.executive5Questions.pendingDecisions.length} Open</div>
                <p className="dim">Dry-run verified items awaiting owner review below.</p>
                <span className="badge badge--modeled">Human-in-the-Loop</span>
              </article>

              <article className="card">
                <span className="muted">5. CALIBRATED ROI &amp; PRIORITY</span>
                <div className="kpi">{formatUsd(data.executive5Questions.roiAndPriorities.calibratedContributionMonthlyUsd)}/mo</div>
                <p className="dim">{data.executive5Questions.roiAndPriorities.backtestSummary}</p>
                <span className="badge badge--modeled">Capacity-Capped</span>
              </article>
            </div>

            <article className="card">
              <div className="card__head">
                <h2>Pending Decisions (Approve or Reject)</h2>
                <span className="badge badge--modeled">Policy &amp; Dry-Run Checked</span>
              </div>
              {data.executive5Questions.pendingDecisions.length === 0 ? (
                <p className="dim">All pending items decided. Zero open blockers.</p>
              ) : (
                <div className="list">
                  {data.executive5Questions.pendingDecisions.map((apr) => (
                    <div key={apr.id} className="row">
                      <div style={{ maxWidth: '52ch' }}>
                        <strong>{apr.title}</strong>
                        <p className="dim" style={{ marginTop: '0.25rem' }}>{apr.proposedDiff}</p>
                        <p className="muted" style={{ marginTop: '0.25rem' }}>Dry run: {apr.dryRunNotes}</p>
                      </div>
                      <div className="pw-actions">
                        <span className="badge badge--observed">{apr.authorityLevel}</span>
                        <button type="button" className="btn btn--pine" onClick={() => decideApproval(apr.id, 'approved')}>Approve</button>
                        <button type="button" className="btn" onClick={() => decideApproval(apr.id, 'rejected')}>Reject</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </article>
          </section>
        )}

        {data && tab === 'ledger' && (
          <section className="list" aria-label="Growth Ledger, Pulse Monitoring, and Weekly Briefs">
            <article className="card">
              <div className="card__head">
                <h2>Append-Only Growth Ledger</h2>
                <span className="badge badge--verified">Immutable Audit Trail</span>
              </div>
              <div className="list">
                {data.growthLedger.map((entry) => (
                  <div key={entry.id} className="row">
                    <div style={{ flex: 1 }}>
                      <div className="card__head">
                        <strong>{entry.id} · {entry.diffSummary}</strong>
                        <span className="badge badge--verified">{entry.outcomeStatus}</span>
                      </div>
                      <p className="dim" style={{ marginTop: '0.35rem' }}><strong>Hypothesis:</strong> {entry.hypothesis}</p>
                      <p className="dim"><strong>Outcome:</strong> {entry.outcome}</p>
                      <p className="muted"><strong>Verification:</strong> {entry.verificationTest} · <strong>Approved by:</strong> {entry.approvedBy} · <strong>Rollback:</strong> {entry.rollbackPlan}</p>
                      <p className="muted"><strong>Limitations:</strong> {entry.limitations}</p>
                    </div>
                  </div>
                ))}
              </div>
            </article>

            <div className="grid-2">
              <article className="card">
                <div className="card__head">
                  <h3>Pulse Guardrail Alerts</h3>
                  <span className="badge badge--warn">{data.pulseIncidents.length} Logged</span>
                </div>
                <div className="list">
                  {data.pulseIncidents.map((inc) => (
                    <div key={inc.id} className="row">
                      <div>
                        <strong>{inc.title}</strong>
                        <p className="dim">{inc.detail}</p>
                        <p className="muted">Category: {inc.category} · Cooldown until {inc.cooldownUntil.slice(0, 16)}Z</p>
                      </div>
                      <span className="badge badge--warn">{inc.severity}</span>
                    </div>
                  ))}
                </div>
              </article>

              <article className="card">
                <div className="card__head">
                  <h3>Latest Weekly Growth Brief</h3>
                  <span className="badge badge--observed">Auto-Generated</span>
                </div>
                {data.weeklyBriefs.map((b) => (
                  <div key={b.id} className="card card--soft">
                    <strong>{b.executiveSummary.growthHeadline}</strong>
                    <p className="dim">Next week priority: {b.executiveSummary.topPriorityNextWeek}</p>
                    <span className="muted">Window: {b.periodStart.slice(0, 10)} to {b.periodEnd.slice(0, 10)}</span>
                  </div>
                ))}
              </article>
            </div>
          </section>
        )}

        {data && tab === 'intel' && (
          <section className="list" aria-label="Living Business Twin, Layered Atlas, and Controlled Experiments">
            <div className="grid-2">
              <article className="card">
                <div className="card__head">
                  <h2>Living Business Twin (CRM-Calibrated)</h2>
                  <span className="badge badge--verified">PHI Excluded</span>
                </div>
                <div className="grid-3">
                  <div className="card card--soft"><span className="muted">Observed Close Rate</span><div className="kpi">{data.businessTwin.observedCloseRatePct}%</div></div>
                  <div className="card card--soft"><span className="muted">Avg Collected Job</span><div className="kpi">{formatUsd(data.businessTwin.observedAvgJobValueUsd)}</div></div>
                  <div className="card card--soft"><span className="muted">Observed Margin</span><div className="kpi">{data.businessTwin.observedContributionMarginPct}%</div></div>
                </div>
                <p className="dim">{data.forecastBacktest.accuracyBandNote}</p>
              </article>

              <article className="card">
                <div className="card__head">
                  <h2>Controlled Experiment Registry</h2>
                  <span className="badge badge--observed">{data.experiments.won} Won · {data.experiments.failed} Failed</span>
                </div>
                <p className="muted">Failed tests remain permanently visible so we never repeat losing plays.</p>
                <div className="list">
                  {data.experiments.allVisible.map((exp) => (
                    <div key={exp.id} className="row">
                      <div>
                        <strong>{exp.title}</strong>
                        <p className="dim">{exp.verifiedResult}</p>
                        <p className="muted">Window: {exp.controlWindow} · Limits: {exp.attributionLimits}</p>
                      </div>
                      <span className={`badge ${exp.status === 'won' ? 'badge--verified' : 'badge--warn'}`}>{exp.status}</span>
                    </div>
                  ))}
                </div>
              </article>
            </div>

            <article className="card">
              <div className="card__head">
                <h2>Layered PostGIS Atlas (Explicit Gap Visualization)</h2>
                <span className="badge badge--observed">{data.atlasLayers.length} Active Layers</span>
              </div>
              <div className="grid-2">
                {data.atlasLayers.map((layer) => (
                  <div key={layer.id} className="card card--soft">
                    <div className="card__head">
                      <h3>{layer.layerType.replace('_', ' ').toUpperCase()}</h3>
                      <span className="badge badge--observed">{layer.coveragePct}% Coverage</span>
                    </div>
                    <p className="muted">Source: {layer.source} · Resolution: {layer.resolution}</p>
                    <p className="dim">{layer.gapDisclosure}</p>
                    <div className="table-wrap">
                      <table>
                        <thead><tr><th>Area</th><th>Value</th><th>Status</th></tr></thead>
                        <tbody>
                          {layer.cells.map((c) => (
                            <tr key={c.cellId}>
                              <td>{c.label}</td>
                              <td className="mono">{c.value === null ? 'Gap' : `${c.value} ${c.unit}`}</td>
                              <td><span className={`badge ${c.hasGap ? 'badge--unavailable' : 'badge--observed'}`}>{c.hasGap ? 'Gap' : 'Populated'}</span></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            </article>
          </section>
        )}

        {data && tab === 'ask' && (
          <section className="card" aria-label="Ask Pimento read-only assistant">
            <div className="card__head">
              <h2>Ask Pimento (Tenant-Scoped Read-Only)</h2>
              <span className="badge badge--verified">Cites Evidence &amp; Ledger IDs</span>
            </div>
            <p className="dim">Ask questions grounded strictly in your verified Evidence and Growth Ledger. Any requested change is routed to standard human approvals; adversarial injection and cross-tenant queries are blocked.</p>
            <form className="ask-form" onSubmit={submitAsk}>
              <label htmlFor="askInput" className="muted" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden' }}>Ask Pimento a question</label>
              <input
                id="askInput"
                className="ask-input"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about recent changes, cost per job, or unknown gaps..."
              />
              <button type="submit" className="btn btn--primary">Ask Pimento</button>
            </form>

            {askReply && (
              <div className="card card--soft" aria-live="polite">
                <div className="card__head">
                  <strong>Grounded Response</strong>
                  {askReply.blockedByPolicy ? (
                    <span className="badge badge--warn">Blocked by Policy</span>
                  ) : askReply.routedToApproval ? (
                    <span className="badge badge--modeled">Routed to Approvals</span>
                  ) : (
                    <span className="badge badge--verified">Grounded Read-Only</span>
                  )}
                </div>
                <p>{askReply.answer}</p>
                {askReply.policyReason && <p className="muted">Policy reason: {askReply.policyReason}</p>}
                <p className="mono muted">
                  Cited Evidence: {askReply.citedEvidenceIds.join(', ') || 'None'} | Cited Ledger: {askReply.citedLedgerIds.join(', ') || 'None'}
                </p>
                {askReply.unknownsDisclosed.length > 0 && (
                  <p className="muted">Unknowns disclosed: {askReply.unknownsDisclosed.join(' | ')}</p>
                )}
              </div>
            )}
          </section>
        )}

        {data && tab === 'scale' && (
          <section className="list" aria-label="Multi-location rollups, Service Catalog, and Enterprise incentives">
            <div className="grid-2">
              <article className="card">
                <div className="card__head">
                  <h2>Multi-Location Territory Cannibalization</h2>
                  <span className="badge badge--observed">{data.multiLocation.locationCount} Branches · {data.multiLocation.totalMonthlyJobCapacity} Cap/Mo</span>
                </div>
                {data.multiLocation.cannibalizationAlerts.map((a, idx) => (
                  <div key={idx} className="row">
                    <div>
                      <strong>{a.locationAName} &harr; {a.locationBName} ({a.overlapMiles} mi overlap)</strong>
                      <p className="dim">{a.recommendation}</p>
                    </div>
                    <span className="badge badge--warn">{a.severity}</span>
                  </div>
                ))}
              </article>

              <article className="card">
                <div className="card__head">
                  <h2>Enterprise Hybrid Outcome Governance</h2>
                  <span className={`badge ${data.enterpriseIncentivePreview.eligible ? 'badge--verified' : 'badge--unavailable'}`}>
                    {data.enterpriseIncentivePreview.eligible ? 'CRM Attribution Clean' : 'Base Retainer Only'}
                  </span>
                </div>
                <p className="dim">{data.enterpriseIncentivePreview.reason}</p>
                <div className="grid-3">
                  <div className="card card--soft"><span className="muted">Base Retainer</span><div className="kpi">{formatUsd(data.enterpriseIncentivePreview.baseRetainerMonthlyUsd)}</div></div>
                  <div className="card card--soft"><span className="muted">Verified Incentive</span><div className="kpi">{formatUsd(data.enterpriseIncentivePreview.outcomeIncentiveUsd)}</div></div>
                  <div className="card card--soft"><span className="muted">Total Fee</span><div className="kpi">{formatUsd(data.enterpriseIncentivePreview.totalMonthlyFeeUsd)}</div></div>
                </div>
              </article>
            </div>

            <article className="card">
              <div className="card__head">
                <h2>Assistant-Ready Service Catalog (Schema.org OfferCatalog)</h2>
                <span className="badge badge--observed">Machine-Readable JSON-LD</span>
              </div>
              <pre className="code-box">{JSON.stringify(data.serviceCatalog, null, 2)}</pre>
            </article>
          </section>
        )}

        {data && tab === 'auto' && (
          <section className="list" aria-label="Safe Operational Automations (Layer A and Layer B)">
            <article className="card">
              <div className="card__head">
                <div>
                  <h2>Safe Client Automations Catalog (Option 2)</h2>
                  <p className="dim" style={{ marginTop: '0.2rem' }}>
                    {data.activeAutomationCount} of {data.automationCatalog.length} workflows enabled on your {data.tenant.tier} program. Customer-facing workflows run inside CRM-Native rails or await 1-click L2 owner approval.
                  </p>
                </div>
                <span className="badge badge--verified">Zero Layer C Spam Bots</span>
              </div>

              <div className="pw-actions" style={{ marginBottom: '0.75rem', flexWrap: 'wrap' }}>
                {['all', 'Speed-to-Lead & Intake', 'Estimate & Pipeline Recovery', 'Reputation & Reviews', 'Field Proof & GEO', '24/7 Revenue Guardrails', 'Attribution & Briefs'].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`tab ${autoCatFilter === cat ? 'is-on' : ''}`}
                    onClick={() => setAutoCatFilter(cat)}
                  >
                    {cat === 'all' ? 'All Categories (22)' : cat}
                  </button>
                ))}
              </div>

              <div className="pw-actions" style={{ marginBottom: '1rem', flexWrap: 'wrap' }}>
                {[
                  { key: 'all', label: 'All Tiers' },
                  { key: 'foundation_sprint', label: 'Foundation Sprint' },
                  { key: 'growth', label: 'Growth' },
                  { key: 'expansion', label: 'Expansion / Workflow Sprint' }
                ].map((tr) => (
                  <button
                    key={tr.key}
                    type="button"
                    className={`btn ${autoTierFilter === tr.key ? 'btn--gold' : ''}`}
                    onClick={() => setAutoTierFilter(tr.key)}
                  >
                    {tr.label}
                  </button>
                ))}
              </div>

              <div className="grid-2">
                {data.automationCatalog
                  .filter((wf) => (autoCatFilter === 'all' || wf.category === autoCatFilter) && (autoTierFilter === 'all' || wf.tier === autoTierFilter))
                  .map((wf) => (
                    <div key={wf.id} className="card card--soft">
                      <div className="card__head">
                        <span className="mono muted">#{wf.number} · {wf.layer}</span>
                        <div className="pw-actions">
                          <span className={`badge ${wf.authority === 'L2_PREPARE' ? 'badge--modeled' : 'badge--verified'}`}>{wf.authorityBadge}</span>
                          {wf.hipaaSafeMode && <span className="badge badge--observed">HIPAA Safe</span>}
                        </div>
                      </div>
                      <strong style={{ marginTop: '0.25rem', display: 'block' }}>{wf.title}</strong>
                      <p className="muted" style={{ marginTop: '0.2rem' }}>{wf.category} · {wf.tierLabel}</p>
                      <p className="dim" style={{ marginTop: '0.35rem' }}><strong>Trigger:</strong> {wf.trigger} <strong>Action:</strong> {wf.action}</p>
                      <p className="muted" style={{ marginTop: '0.25rem' }}><strong>Human Gate:</strong> {wf.humanGate}</p>
                      <p className="dim" style={{ marginTop: '0.25rem', color: 'var(--pine)' }}><strong>Outcome:</strong> {wf.outcome}</p>
                    </div>
                  ))}
              </div>
            </article>

            <article className="card">
              <div className="card__head">
                <h2>Layer C Policy Shield (Hard-Blocked in Code)</h2>
                <span className="badge badge--warn">TCPA &amp; HIPAA Guardrail</span>
              </div>
              <p className="dim">The following autonomous consumer-facing bot classes are blocked at the policy engine layer in V1:</p>
              <div className="list">
                {data.layerCExclusions.map((ex) => (
                  <div key={ex.actionType} className="row">
                    <div>
                      <strong>{ex.title}</strong>
                      <p className="muted">{ex.riskReason}</p>
                    </div>
                    <span className="badge badge--warn mono">{ex.actionType}</span>
                  </div>
                ))}
              </div>
            </article>
          </section>
        )}
      </main>
    </>
  );
}
