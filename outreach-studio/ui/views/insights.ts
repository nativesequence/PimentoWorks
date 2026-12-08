import { html, nothing } from 'lit-html';
import type { StudioState } from '../lib.ts';
import { api, pct, stamp, usd, width } from '../lib.ts';
import { offerName, S, update } from '../store.ts';
import { funnelBars } from './today.ts';

let loading = false;
export async function loadLedger(): Promise<void> {
  if (loading) return;
  loading = true;
  try {
    S.ledger = await api<NonNullable<typeof S.ledger>>('/api/ledger');
  } finally {
    loading = false;
    update();
  }
}

function meter(spent: number, cap: number, label: string) {
  const p = Math.min(100, pct(spent, cap));
  return html`<div class="meter ${p >= 90 ? 'bad' : p >= 70 ? 'warn' : ''}">
    <div class="meter-h"><span>${label}</span><span class="mono">${usd(spent)} / ${usd(cap)}</span></div>
    <div class="meter-bar" role="meter" aria-valuemin="0" aria-valuemax=${cap} aria-valuenow=${spent} aria-label=${label}><span ${width(p)}></span></div>
  </div>`;
}

export function insightsView(st: StudioState) {
  const f = st.funnel;
  const rows = (S.ledger?.rows ?? []) as Array<{ at: number; provider: string; model: string; purpose: string; ref: string; status: string; costUsd: number; note: string | null }>;
  const byPurpose = rows.reduce<Record<string, number>>((a, r) => ((a[r.purpose] = (a[r.purpose] ?? 0) + Number(r.costUsd)), a), {});
  return html`<div class="insights">
    <section class="panel" aria-labelledby="if-h">
      <header class="panel-h"><h2 id="if-h">Funnel</h2><span class="mute small">Rooms retained in the window</span></header>
      ${funnelBars(f)}
      <p class="mute small">Opened counts any room visit; Engaged counts only confirmed human reads, JSON-LD copies or downloads. Email opens are not tracked at all.</p>
    </section>

    <section class="panel" aria-labelledby="io-h">
      <header class="panel-h"><h2 id="io-h">By offer</h2></header>
      ${f.byOffer.length
        ? html`<div class="table-wrap"><table class="table">
            <thead><tr><th>Offer</th><th>Rooms</th><th>Sent</th><th>Engaged</th><th>Replied</th><th>Booked</th><th>Reply rate</th></tr></thead>
            <tbody>${f.byOffer.map((o) => html`<tr><td>${offerName(o.offer)}</td><td class="mono">${o.published}</td><td class="mono">${o.sent}</td><td class="mono">${o.engaged}</td><td class="mono">${o.replied}</td><td class="mono">${o.booked}</td><td class="mono">${pct(o.replied, o.sent)}%</td></tr>`)}</tbody>
          </table></div>`
        : html`<p class="mute">No rooms yet.</p>`}
    </section>

    <section class="panel" aria-labelledby="is-h">
      <header class="panel-h"><h2 id="is-h">Subject lines (A/B)</h2></header>
      ${f.bySubject.length
        ? html`<div class="table-wrap"><table class="table">
            <thead><tr><th>Subject</th><th>Offer</th><th>Sent</th><th>Engaged</th><th>Replied</th><th>Reply rate</th></tr></thead>
            <tbody>${f.bySubject.map((r) => html`<tr><td>${r.subject} <span class="mute mono">v${r.variant + 1}</span></td><td>${offerName(r.offer)}</td><td class="mono">${r.sent}</td><td class="mono">${r.engaged}</td><td class="mono">${r.replied}</td><td class="mono">${pct(r.replied, r.sent)}%</td></tr>`)}</tbody>
          </table></div>
          <p class="mute small">Small samples swing hard. Treat a variant as a winner only after 20+ sends each.</p>`
        : html`<p class="mute">Send some touch 01s to compare subject lines.</p>`}
    </section>

    <section class="panel" aria-labelledby="il-h">
      <header class="panel-h"><h2 id="il-h">AI spend</h2><button class="btn ghost sm" @click=${loadLedger}>Refresh</button></header>
      ${meter(st.budget.spentToday, st.budget.dailyCap, 'Today')}
      ${meter(st.budget.spentMonth, st.budget.monthlyCap, 'This month')}
      <p class="mute small">Per-prospect research is capped at ${usd(st.budget.runCap)}. When a cap is reached, calls stop and readings say "unavailable" with the reason. Nothing is guessed or filled in.</p>
      ${Object.keys(byPurpose).length ? html`<ul class="chips">${Object.entries(byPurpose).map(([k, v]) => html`<li class="chip">${k} <span class="mono">${usd(v)}</span></li>`)}</ul>` : nothing}
      ${rows.length
        ? html`<div class="table-wrap"><table class="table small">
            <thead><tr><th>When</th><th>Provider</th><th>Model</th><th>Purpose</th><th>Status</th><th>Cost</th></tr></thead>
            <tbody>${rows.slice(0, 80).map((r) => html`<tr><td class="mono">${stamp(r.at, st.timezone)}</td><td>${r.provider}</td><td class="mono">${r.model}</td><td>${r.purpose}</td><td><span class="label l-${r.status === 'ok' ? 'ok' : 'error'}">${r.status}</span>${r.note ? html` <span class="mute">${r.note}</span>` : nothing}</td><td class="mono">${usd(r.costUsd)}</td></tr>`)}</tbody>
          </table></div>`
        : html`<p class="mute small">${S.ledger ? 'No AI calls yet.' : 'Loading ledger'}</p>`}
    </section>
  </div>`;
}
