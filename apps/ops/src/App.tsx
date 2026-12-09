import React, { useEffect, useState } from 'react';
import { formatUsd } from '../../../packages/design-system/src/index.ts';
import {
  getBrowserDemoStore,
  getBrowserOpsOverview,
  runBrowserOpsPublish,
  runBrowserOpsExecute
} from '../../../packages/db/src/browser-demo.ts';
import { CLIENT_AUTOMATION_CATALOG } from '../../../packages/domain/src/automations.ts';

interface OpsOverview {
  intakes: Array<{ id: string; businessName: string; city: string; contactEmail: string; pipelineStatus: string; currentMonthlySpendUsd: number }>;
  suppressions: Array<{ emailLower: string; reason: string; suppressedAt: string }>;
  margins: Array<{ tenantId: string; tenantName: string; retainerMonthlyUsd: number; apiCostUsd: number; laborCostUsd: number; totalDeliveryCostUsd: number; grossMarginUsd: number; grossMarginPct: number }>;
  pendingApprovals: Array<{ id: string; tenantId: string; title: string; authorityLevel: string; proposedDiff: string; dryRunPassed: boolean }>;
  benchmarks: Array<{ benchmarkId: string; vertical: string; region: string; interventionType: string; cohortSize: number; suppressed: boolean; suppressionReason?: string; medianConversionLiftPct: number | null; medianCostPerBookedJobUsd: number | null }>;
  automationStats?: { totalSafeCatalog: number; excludedLayerC: number };
  layerCExclusions?: ReadonlyArray<{ actionType: string; title: string; riskReason: string }>;
}

const OP_HEADERS = { 'x-actor-tenant': 'ops', 'x-actor-role': 'operator', 'Content-Type': 'application/json' };

export function OpsApp() {
  const [data, setData] = useState<OpsOverview | null>(null);
  const [isStaticDemo, setIsStaticDemo] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [suppressEmail, setSuppressEmail] = useState('');
  const [suppressReason, setSuppressReason] = useState('Owner opt-out');

  const load = async () => {
    try {
      const res = await fetch('/api/ops/overview', { headers: OP_HEADERS });
      const ct = res.headers.get('content-type') || '';
      if (!res.ok || !ct.includes('application/json')) throw new Error('static');
      setData((await res.json()) as OpsOverview);
      setIsStaticDemo(false);
    } catch {
      setData(getBrowserOpsOverview() as OpsOverview);
      setIsStaticDemo(true);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const publishInvite = async (intakeId: string) => {
    const out = isStaticDemo
      ? runBrowserOpsPublish(intakeId)
      : ((await (
          await fetch(`/api/ops/intakes/${intakeId}/publish`, {
            method: 'POST',
            headers: OP_HEADERS,
            body: JSON.stringify({})
          })
        ).json()) as { inviteUrl?: string; expiresAt?: string });
    setStatusMsg(`Issued expiring signed Studio link for ${intakeId}: ${out.inviteUrl} (expires ${out.expiresAt})`);
    await load();
  };

  const executeApproval = async (tenantId: string, approvalId: string) => {
    const out = isStaticDemo
      ? runBrowserOpsExecute(tenantId, approvalId)
      : ((await (
          await fetch(`/api/ops/approvals/${tenantId}/${approvalId}/execute`, {
            method: 'POST',
            headers: OP_HEADERS
          })
        ).json()) as { executed?: boolean; reason?: string; ledgerEntry?: { id: string } });
    setStatusMsg(
      out.executed
        ? `Executed ${approvalId} cleanly and appended immutable Growth Ledger entry ${out.ledgerEntry?.id}.`
        : `Blocked by policy: ${out.reason}`
    );
    await load();
  };

  const addSuppression = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suppressEmail.trim()) return;
    if (isStaticDemo) {
      getBrowserDemoStore().suppressEmail(suppressEmail, suppressReason);
    } else {
      await fetch('/api/ops/suppressions', {
        method: 'POST',
        headers: OP_HEADERS,
        body: JSON.stringify({ email: suppressEmail, reason: suppressReason })
      });
    }
    setSuppressEmail('');
    setStatusMsg('Added address to outreach suppression registry.');
    await load();
  };

  return (
    <>
      <div className="pw-bar" aria-hidden="true" />
      <main className="pw-wrap">
        <header className="pw-header">
          <div className="pw-brand">
            <a href="../" style={{ textDecoration: 'none' }}><strong>pimento works<i>.</i></strong></a>
            <span className="badge badge--warn">Mission Control (/ops/)</span>
            <span className={`badge ${isStaticDemo ? 'badge--demo' : 'badge--observed'}`}>
              {isStaticDemo ? 'Static Preview · Demo Data' : 'Cloudflare Access Protected'}
            </span>
          </div>
          <div className="pw-actions">
            <a className="btn" href="../studio/" style={{ textDecoration: 'none' }}>Studio</a>
            <a className="btn" href="../growth-room/" style={{ textDecoration: 'none' }}>Growth Room</a>
            <a className="btn" href="../fieldnotes/" style={{ textDecoration: 'none' }}>Fieldnotes</a>
          </div>
        </header>

        {statusMsg && (
          <div className="card card--soft" role="status" style={{ marginBottom: '1rem', borderColor: 'var(--gold)' }}>
            <span className="dim">{statusMsg}</span>
          </div>
        )}

        {data && (
          <div className="list">
            <div className="grid-2">
              <article className="card">
                <div className="card__head">
                  <h2>Prospect Pipeline &amp; Redaction Review Queue</h2>
                  <span className="badge badge--modeled">{data.intakes.length} Prospects</span>
                </div>
                <div className="list">
                  {data.intakes.map((i) => (
                    <div key={i.id} className="row">
                      <div>
                        <strong>{i.businessName} ({i.city})</strong>
                        <p className="muted">{i.contactEmail} · Current spend: {formatUsd(i.currentMonthlySpendUsd)}/mo</p>
                      </div>
                      <div className="pw-actions">
                        <span className="badge badge--observed">{i.pipelineStatus}</span>
                        {i.pipelineStatus === 'pending_redaction' && (
                          <button type="button" className="btn btn--gold" onClick={() => publishInvite(i.id)}>
                            Approve &amp; Issue Signed Link
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </article>

              <article className="card">
                <div className="card__head">
                  <h2>Per-Client API + Labor Delivery Gross Margin</h2>
                  <span className="badge badge--verified">Portfolio Economics</span>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr><th>Client</th><th>Retainer</th><th>API + Labor</th><th>Gross Margin</th></tr>
                    </thead>
                    <tbody>
                      {data.margins.map((m) => (
                        <tr key={m.tenantId}>
                          <td><strong>{m.tenantName}</strong></td>
                          <td className="mono">{formatUsd(m.retainerMonthlyUsd)}</td>
                          <td className="mono">{formatUsd(m.totalDeliveryCostUsd)}</td>
                          <td className="mono" style={{ color: 'var(--pine)', fontWeight: 700 }}>{formatUsd(m.grossMarginUsd)} ({m.grossMarginPct}%)</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </article>
            </div>

            <div className="grid-2">
              <article className="card">
                <div className="card__head">
                  <h2>Policy-Bounded Execution Queue (L2/L3)</h2>
                  <span className="badge badge--observed">{data.pendingApprovals.length} Ready</span>
                </div>
                {data.pendingApprovals.length === 0 ? (
                  <p className="dim">No pending policy-bounded executions.</p>
                ) : (
                  <div className="list">
                    {data.pendingApprovals.map((a) => (
                      <div key={a.id} className="row">
                        <div style={{ maxWidth: '46ch' }}>
                          <strong>{a.title}</strong>
                          <p className="muted">{a.tenantId} · {a.proposedDiff}</p>
                        </div>
                        <div className="pw-actions">
                          <span className="badge badge--verified">{a.authorityLevel}</span>
                          <button type="button" className="btn btn--pine" onClick={() => executeApproval(a.tenantId, a.id)}>
                            Execute &amp; Log Ledger
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </article>

              <article className="card">
                <div className="card__head">
                  <h2>Outreach Suppression &amp; Opt-Out Registry</h2>
                  <span className="badge badge--warn">{data.suppressions.length} Suppressed</span>
                </div>
                <form className="ask-form" onSubmit={addSuppression}>
                  <input
                    className="ask-input"
                    type="email"
                    required
                    value={suppressEmail}
                    onChange={(e) => setSuppressEmail(e.target.value)}
                    placeholder="Add opt-out email..."
                    aria-label="Email to suppress from outreach"
                  />
                  <input
                    className="ask-input"
                    value={suppressReason}
                    onChange={(e) => setSuppressReason(e.target.value)}
                    aria-label="Suppression reason"
                  />
                  <button type="submit" className="btn btn--primary">Suppress</button>
                </form>
                <div className="list">
                  {data.suppressions.map((s) => (
                    <div key={s.emailLower} className="row">
                      <span className="mono">{s.emailLower}</span>
                      <span className="muted">{s.reason}</span>
                    </div>
                  ))}
                </div>
              </article>
            </div>

            <article className="card">
              <div className="card__head">
                <h2>Pimento Network Consented Benchmarks (k &gt;= 10 Privacy Suppression)</h2>
                <span className="badge badge--verified">De-Identified Only</span>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Cohort</th><th>Distinct Tenants</th><th>Status</th><th>Median CVR Lift</th><th>Median Cost/Job</th></tr>
                  </thead>
                  <tbody>
                    {data.benchmarks.map((b) => (
                      <tr key={b.benchmarkId}>
                        <td>{b.vertical} · {b.region} ({b.interventionType})</td>
                        <td className="mono">{b.cohortSize}</td>
                        <td><span className={`badge ${b.suppressed ? 'badge--unavailable' : 'badge--verified'}`}>{b.suppressed ? 'Suppressed (<10)' : 'Published'}</span></td>
                        <td className="mono">{b.medianConversionLiftPct === null ? 'Suppressed' : `+${b.medianConversionLiftPct}%`}</td>
                        <td className="mono">{b.medianCostPerBookedJobUsd === null ? 'Suppressed' : formatUsd(b.medianCostPerBookedJobUsd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>

            <article className="card">
              <div className="card__head">
                <h2>Safe Automation &amp; Layer C Policy Firewall (Option 2)</h2>
                <span className="badge badge--verified">
                  {data.automationStats?.totalSafeCatalog ?? CLIENT_AUTOMATION_CATALOG.length} Layer A+B Workflows · HIPAA Non-PHI Strict
                </span>
              </div>
              <p className="dim">
                Human-approved Layer B workflows (Unclosed Estimate Watchdog, Field-Photo-to-GBP, Review Co-Pilot) execute through Policy-Bounded Queues above with append-only Growth Ledger audit trails. Layer C consumer voice/SMS bots remain hard-blocked in code:
              </p>
              <div className="list">
                {(data.layerCExclusions ?? []).map((ex) => (
                  <div key={ex.actionType} className="row">
                    <div>
                      <strong>{ex.title}</strong>
                      <p className="muted">{ex.riskReason}</p>
                    </div>
                    <span className="badge badge--warn mono">BLOCKED · {ex.actionType}</span>
                  </div>
                ))}
              </div>
            </article>
          </div>
        )}
      </main>
    </>
  );
}
