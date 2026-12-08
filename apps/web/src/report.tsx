/* Monthly report: one printable page an owner can hand to an accountant or partner.
   "Save as PDF" uses the browser's print dialog, so nothing is uploaded anywhere. */
import React, { useEffect } from 'react';
import { formatUsd } from '../../../packages/design-system/src/index.ts';
import { plainEnglish } from '../../../packages/intelligence/src/plain.ts';
import { MAP_SCANS, WEEKS, top3 } from './timeline.ts';
import type { GrowthRoomData } from './App.tsx';

const fmt = (iso: string, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }) =>
  new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString('en-US', opts);

export interface ReportMonth { monthKey: string; label: string; modeled: number; actual: number }

export function MonthlyReport({ data, isDemo, month, onClose }: { data: GrowthRoomData; isDemo: boolean; month: ReportMonth; onClose: () => void }) {
  const [y, m] = month.monthKey.split('-').map(Number);
  const monthName = new Date(y, m - 1, 15).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const weeks = WEEKS.filter((w) => w.weekOf.startsWith(month.monthKey) && w.trackedCalls !== null);
  const calls = weeks.reduce((t, w) => t + (w.trackedCalls || 0), 0);
  const forms = weeks.reduce((t, w) => t + (w.trackedForms || 0), 0);
  const baseline = MAP_SCANS[0];
  const scan = [...MAP_SCANS].reverse().find((s) => s.date.slice(0, 7) <= month.monthKey) || baseline;
  const fee = data.tenant.retainerMonthlyUsd;
  const media = data.tenant.directMediaSpendMonthlyUsd;
  const approvals = data.approvals || [];
  const pending = approvals.filter((a) => a.status === 'pending');
  const decided = approvals.filter((a) => a.status !== 'pending');
  const missPct = month.modeled ? Math.round((Math.abs(month.modeled - month.actual) / month.modeled) * 1000) / 10 : 0;
  const title = `${data.tenant.name} - Growth report - ${monthName}`;

  useEffect(() => {
    const prev = document.title;
    document.title = title;
    document.documentElement.classList.add('has-report');
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', onKey);
    return () => { document.title = prev; document.documentElement.classList.remove('has-report'); removeEventListener('keydown', onKey); };
  }, [title, onClose]);

  return (
    <div className="report" role="dialog" aria-modal="true" aria-labelledby="reportTitle">
      <div className="report__bar">
        <span className="mono">Monthly report · {monthName}</span>
        <button type="button" className="btn btn--go" onClick={() => print()}>Save as PDF</button>
        <button type="button" className="btn btn--ghost" onClick={onClose}>Close</button>
      </div>
      <article className="paper">
        <header className="paper__head">
          <div>
            <p className="paper__kicker">Monthly growth report</p>
            <h1 id="reportTitle">{data.tenant.name}</h1>
            <p>{monthName} · Prepared {fmt(new Date().toISOString())} by Pimento Works</p>
          </div>
          {isDemo && <p className="paper__demo">Demo Data<br /><small>Fictional business. Sample numbers.</small></p>}
        </header>

        <section>
          <h2>1. What you paid</h2>
          <table>
            <tbody>
              <tr><td>Pimento Works fee ({data.tenant.tier === 'expansion' ? 'Expansion' : data.tenant.tier === 'growth' ? 'Growth' : data.tenant.tier} plan)</td><td>{formatUsd(fee)}</td></tr>
              <tr><td>Ad spend, paid directly to Google and Meta from your own accounts</td><td>{formatUsd(media)}</td></tr>
              <tr className="total"><td>Total marketing cost</td><td>{formatUsd(fee + media)}</td></tr>
            </tbody>
          </table>
          <p className="note">Pimento Works adds 0% markup to ad spend. Ad charges appear on your own Google and Meta invoices, not ours.</p>
        </section>

        <section>
          <h2>2. What came in</h2>
          <table>
            <tbody>
              <tr><td>Tracked phone calls</td><td>{calls}</td></tr>
              <tr><td>Tracked form requests</td><td>{forms}</td></tr>
              <tr className="total"><td>Tracked leads</td><td>{calls + forms}</td></tr>
              <tr><td>Profit after job costs on jobs from tracked leads, from your job records</td><td>{formatUsd(month.actual)}</td></tr>
              <tr className="total"><td>Left after paying for all marketing</td><td>{formatUsd(month.actual - fee - media)}</td></tr>
              <tr><td>What we forecast for the month</td><td>{formatUsd(month.modeled)} ({missPct}% {month.actual < month.modeled ? 'above' : 'below'} what happened)</td></tr>
            </tbody>
          </table>
          <p className="note">Leads counted for the {weeks.length} weeks starting in {monthName.split(' ')[0]}{weeks.length ? ` (${fmt(weeks[0].weekOf, { month: 'short', day: 'numeric' })} to ${fmt(weeks[weeks.length - 1].weekOf, { month: 'short', day: 'numeric' })})` : ''}. Repeat customers who call your direct line are not included. Profit is revenue minus job costs; it does not subtract overhead or our fee.</p>
        </section>

        <section>
          <h2>3. Where you show up</h2>
          <p>Google Maps: in the top three at <b>{top3(scan.grid)} of 25</b> spots around your shop on the {fmt(scan.date, { month: 'long', day: 'numeric' })} scan, up from <b>{top3(baseline.grid)} of 25</b> at the starting point on {fmt(baseline.date, { month: 'long', day: 'numeric' })}.</p>
        </section>

        <section>
          <h2>4. Changes made, with proof</h2>
          <ul>
            {data.growthLedger.map((l) => (
              <li key={l.id}><b>{fmt(l.deployedAt, { month: 'short', day: 'numeric' })}:</b> {plainEnglish(l.diffSummary)} <i>Checked: {l.verificationPassed ? 'passed' : 'failed'}. Undo plan on file.</i></li>
            ))}
          </ul>
          <p className="note">Tests run this period: {data.experiments.allVisible.map((x) => `${x.title} (${x.status === 'won' ? 'kept' : x.status === 'failed' ? 'did not work, rolled back' : x.status})`).join('; ')}.</p>
        </section>

        <section>
          <h2>5. Decisions</h2>
          <p>{decided.length} decided this period, {pending.length} waiting for the owner{pending.length ? `: ${pending.map((a) => a.title).join('; ')}` : ''}.</p>
        </section>

        <footer className="paper__foot">
          <p>Every figure above links to a dated receipt in the Growth Room, where the full history can be exported at any time. Questions: hello@pimentoworks.com</p>
          {isDemo && <p><b>Demo Data:</b> {data.tenant.name} is a fictional business used to show how the report works.</p>}
        </footer>
      </article>
    </div>
  );
}
