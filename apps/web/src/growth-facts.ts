/* Turns a Growth Room account into short, numbered, named records for the AI answers.
   Each record has an id the answer can cite and a plain label the owner sees as the source,
   like "Website change, September 18". Demo accounts say Demo Data in the first record, which
   the edge requires before it will answer about records sent from a page. */
import { plainEnglish } from '../../../packages/intelligence/src/plain.ts';
import { MAP_SCANS, NEXT_SCAN, WEEKS, top3 } from './timeline.ts';
import { DEMO_LEADS, OUTCOME_LABEL, isMissed } from './leads.ts';
import type { GrowthRoomData } from './App.tsx';

export interface GrowthFact { id: string; label: string; text: string }
export interface BacktestMonth { monthKey: string; label: string; modeled: number; actual: number }

const PILLAR: Record<string, string> = { web: 'Website', maps: 'Google Maps', nap: 'Listings', reviews: 'Reviews', geo: 'AI search', social: 'Ads and social' };
const day = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
const shortDay = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
const usd = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
const np = (s: string) => String(s || '').replace(/[.\s]+$/, '');
const BIAS: Record<string, string> = { over_forecast: 'forecasting a little high', under_forecast: 'forecasting a little low', balanced: 'no lean either way' };
const cut = (s: string, n = 680) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function buildGrowthFacts(data: GrowthRoomData, opts: { isDemo: boolean; backtest: BacktestMonth[]; leadMarks?: Record<string, string> }): GrowthFact[] {
  const out: GrowthFact[] = [];
  const add = (id: string, label: string, text: string) => out.push({ id, label, text: cut(plainEnglish(text)) });
  const t = data.tenant;

  add('A1', 'Your account', `${opts.isDemo ? 'Demo Data: a fictional sample business with sample numbers. ' : ''}Business: ${t.name}. Plan: ${t.tier.charAt(0).toUpperCase()}${t.tier.slice(1).replace(/_/g, ' ')}. Pimento Works fee ${usd(t.retainerMonthlyUsd)} a month. Ad spend ${usd(t.directMediaSpendMonthlyUsd)} a month, paid directly to Google and Meta from the owner's own accounts with 0% markup.`);
  // The starting point is dated by when it was measured, not when it was filed.
  const base = data.workspace?.lockedBaselineReport?.collectedAt || data.workspace?.lockedBaselineAt;
  if (base) add('A2', `Starting point, ${shortDay(base)}`, `Starting point measured on ${day(base)}. What was broken then: ${np(data.workspace?.lockedBaselineReport?.summary.broken || 'not recorded')}.`);
  (data.locations || []).forEach((l, i) => add(`A${3 + i}`, 'Locations', `Location ${l.name}: room for about ${l.monthlyJobCapacity} jobs a month.`));

  data.growthLedger.forEach((l, i) => {
    add(`L${i + 1}`, `${PILLAR[l.pillar] || 'Account'} change, ${shortDay(l.deployedAt)}`,
      `On ${day(l.deployedAt)}: ${np(l.diffSummary)}. Why: ${np(l.hypothesis)}. Check: ${np(l.verificationTest)} (${l.verificationPassed ? 'passed' : 'failed'}). Result so far: ${np(l.outcome)}. Limits: ${np(l.limitations)}. Undo plan on file.`);
  });

  WEEKS.forEach((w, i) => {
    add(`W${i + 1}`, `Week of ${shortDay(w.weekOf)}`, w.trackedCalls === null
      ? `Week of ${day(w.weekOf)}: calls and forms were not being counted yet (tracking started September 18). Phone load time ${w.mobileLcpSec} seconds. ${w.napConflicts} listing mismatches.`
      : `Week of ${day(w.weekOf)}: ${w.trackedCalls} tracked calls and ${w.trackedForms} tracked form requests. Phone load time ${w.mobileLcpSec} seconds. ${w.napConflicts} listing mismatches.`);
  });

  MAP_SCANS.forEach((s, i) => add(`M${i + 1}`, `Google Maps scan, ${shortDay(s.date)}`, `${s.label} on ${day(s.date)}: in the top three at ${top3(s.grid)} of 25 spots around the shop.`));
  add(`M${MAP_SCANS.length + 1}`, 'Next Google Maps scan', `The next map scan is scheduled for ${day(NEXT_SCAN)}. Map positions are only measured on scan dates.`);

  opts.backtest.forEach((m, i) => {
    const name = new Date(`${m.monthKey}-15T12:00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    add(`F${i + 1}`, `Forecast check, ${name}`, `${name}: forecast ${usd(m.modeled)} profit after job costs from tracked leads; actual from job records ${usd(m.actual)}. After the ${usd(t.retainerMonthlyUsd + t.directMediaSpendMonthlyUsd)} of fee and ad spend, ${usd(m.actual - t.retainerMonthlyUsd - t.directMediaSpendMonthlyUsd)} was left.`);
  });
  const fb = data.forecastBacktest;
  add(`F${opts.backtest.length + 1}`, 'Forecast accuracy', `Across ${fb.periodsEvaluated} months, forecasts missed by ${fb.contributionMapePct}% on average (${usd(fb.contributionMaeUsd)}), ${BIAS[fb.biasDirection] || fb.biasDirection.replace(/_/g, ' ')}.`);
  const bt = data.businessTwin;
  add(`F${opts.backtest.length + 2}`, 'Your numbers', `Observed close rate ${bt.observedCloseRatePct}%, average job ${usd(bt.observedAvgJobValueUsd)}, margin after job costs ${bt.observedContributionMarginPct}%. Current forecast: ${bt.calibratedForecast.bookedIncrementalJobs} extra booked jobs and ${usd(bt.calibratedForecast.modeledContributionProfitMonthly)} a month${bt.calibratedForecast.isCapacityCapped ? ', limited by crew capacity' : ''}.`);

  data.experiments.allVisible.forEach((x, i) => add(`T${i + 1}`, `Test: ${cut(x.title, 60)}`, `Test "${x.title}": ${np(x.hypothesis)}. Status: ${x.status === 'won' ? 'worked and was kept' : x.status === 'failed' ? 'did not work and was rolled back' : x.status}. Measured: ${np(x.baselineMetric)}, ${np(x.controlWindow)}. Result: ${np(x.verifiedResult)}. Limits: ${np(x.attributionLimits)}.`));

  const approvals = data.approvals || data.executive5Questions.pendingDecisions;
  approvals.forEach((a, i) => add(`D${i + 1}`, a.status === 'pending' ? 'Decision waiting for you' : 'Decision made', `${a.status === 'pending' ? 'Waiting for the owner' : `Decided: ${a.status}${a.decidedBy ? ` by ${a.decidedBy}` : ''}`}: ${np(a.title)}. Proposed: ${np(a.proposedDiff)}.${a.estimatedSpendDeltaUsd ? ` Changes ad spend by ${usd(a.estimatedSpendDeltaUsd)} a month.` : ''} Dry run: ${np(a.dryRunNotes)}.`));

  data.pulseIncidents.forEach((p, i) => add(`P${i + 1}`, 'Alert', `${np(p.title)} (${p.severity}, ${p.status}${p.detectedAt ? `, ${day(p.detectedAt)}` : ''}): ${np(p.detail)}.`));

  const last = WEEKS[WEEKS.length - 1];
  const marks = opts.leadMarks || {};
  const outcome = (id: string, o: string) => marks[id] || o;
  const missed = DEMO_LEADS.filter(isMissed).length;
  const counts = Object.entries(OUTCOME_LABEL).map(([k, label]) => `${DEMO_LEADS.filter((l) => outcome(l.id, l.outcome) === k).length} ${label.toLowerCase()}`).join(', ');
  const bySource = Object.entries(DEMO_LEADS.reduce<Record<string, number>>((m, l) => ({ ...m, [l.source]: (m[l.source] || 0) + 1 }), {})).map(([s, n]) => `${s} ${n}`).join(', ');
  if (opts.isDemo) add('I1', `Lead inbox, week of ${shortDay(last.weekOf)}`, `Week of ${day(last.weekOf)}: ${DEMO_LEADS.filter((l) => l.kind === 'call').length} calls (${missed} missed) and ${DEMO_LEADS.filter((l) => l.kind === 'form').length} form requests. Outcomes so far: ${counts}. By source: ${bySource}.`);

  return out.slice(0, 250);
}
