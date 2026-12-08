import { html, nothing } from 'lit-html';
import { repeat } from 'lit-html/directives/repeat.js';
import { ACTION_LABELS, openDrawer, runQueueAction } from '../actions.ts';
import type { LiveEvent, QueueItem, StudioState } from '../lib.ts';
import { ago, pct, stamp, usd, width } from '../lib.ts';
import { busy, navigate, S } from '../store.ts';

const BUCKETS: Array<{ id: QueueItem['bucket']; label: string }> = [
  { id: 'overdue', label: 'Overdue' },
  { id: 'due_now', label: 'Due now' },
  { id: 'today', label: 'Later today' },
  { id: 'upcoming', label: 'Upcoming' },
];

const STEP_TONE: Record<string, string> = {
  bounced: 'bad',
  fulfill_01: 'hot',
  book_02: 'hot',
  reply: 'hot',
  respin: 'warn',
  warm: 'warm',
};

function queueRow(q: QueueItem, st: StudioState) {
  const tone = STEP_TONE[q.step] ?? '';
  const primary = q.actions[0];
  const rest = q.actions.slice(1);
  const scheduled = q.step.endsWith('_scheduled');
  return html`<li class="q-row ${tone}">
    <button class="q-main" @click=${() => openDrawer(q.specimenId)} aria-label="Open ${q.company}">
      <span class="q-id mono">${q.specimenId}</span>
      <span class="q-co">${q.company}${q.firstName ? html` <span class="mute">/ ${q.firstName}</span>` : nothing}</span>
      <span class="q-label">${q.label}</span>
      <span class="q-detail">${scheduled ? `Sends ${stamp(q.dueAt, st.timezone)}` : q.detail}</span>
    </button>
    <span class="q-due mono" title=${new Date(q.dueAt).toLocaleString()}>${ago(q.dueAt, S.clock)}</span>
    <span class="q-actions">
      ${primary
        ? html`<button class="btn ${tone === 'bad' ? '' : 'primary'} sm" ?disabled=${busy(`send:${q.specimenId}:${primary.slice(-1)}`)} @click=${() => runQueueAction(primary, q)}>${ACTION_LABELS[primary] ?? primary}</button>`
        : nothing}
      ${rest.map((a) => html`<button class="btn ghost sm" @click=${() => runQueueAction(a, q)}>${ACTION_LABELS[a] ?? a}</button>`)}
    </span>
  </li>`;
}

export function feedItem(e: LiveEvent) {
  const icon: Record<string, string> = {
    engaged: '●',
    view: '○',
    reply: '↩',
    sent: '→',
    copy_jsonld: '⧉',
    download: '↓',
    bounced: '×',
    opt_out: '⊘',
    research_done: '✓',
    late_hit: '◌',
  };
  return html`<li class="feed-item t-${e.type}">
    <span class="feed-icon" aria-hidden="true">${icon[e.type] ?? '·'}</span>
    <span class="feed-msg">${e.company ? html`<b>${e.company}</b> ` : nothing}${e.message}</span>
    <time class="mono mute" datetime=${new Date(e.at).toISOString()}>${ago(e.at, S.clock)}</time>
  </li>`;
}

export function funnelBars(f: StudioState['funnel']) {
  const steps: Array<[string, number]> = [
    ['Rooms', f.published],
    ['Sent', f.sent],
    ['Opened', f.opened],
    ['Engaged', f.engaged],
    ['Replied', f.replied],
    ['Booked', f.booked],
    ['Won', f.won],
  ];
  const max = Math.max(1, f.published);
  return html`<ol class="funnel">
    ${steps.map(
      ([label, n], i) => html`<li>
        <span class="f-label">${label}</span>
        <span class="f-bar"><span ${width(Math.max(2, (n / max) * 100))}></span></span>
        <span class="f-n mono">${n}${i > 0 && steps[i - 1][1] ? html`<small class="mute"> ${pct(n, steps[i - 1][1])}%</small>` : nothing}</span>
      </li>`,
    )}
  </ol>`;
}

export function todayView(st: StudioState) {
  const live = st.specimens.filter((s) => s.state === 'live');
  const replies = st.queue.filter((q) => ['fulfill_01', 'book_02', 'reply'].includes(q.step)).length;
  const warm = st.specimens.filter((s) => s.lastHumanAt && S.clock - s.lastHumanAt < 86_400_000).length;
  const ready = st.prospects.filter((p) => p.status === 'ready').length;
  const feed = [...S.liveFeed, ...st.activity].filter((e, i, a) => a.findIndex((x) => x.at === e.at && x.type === e.type && x.message === e.message) === i).slice(0, 40);
  const cap = st.settings.dailySendCap;
  return html`
    <section class="kpis" aria-label="Today at a glance">
      <div class="kpi"><span class="k-n mono">${st.sentToday}<small>/${cap}</small></span><span class="k-l">sent today</span></div>
      <div class="kpi"><span class="k-n mono">${live.length}</span><span class="k-l">live rooms</span></div>
      <div class="kpi ${replies ? 'hot' : ''}"><span class="k-n mono">${replies}</span><span class="k-l">replies to handle</span></div>
      <div class="kpi ${warm ? 'warm' : ''}"><span class="k-n mono">${warm}</span><span class="k-l">read in last 24h</span></div>
      <div class="kpi"><span class="k-n mono">${ready}</span><span class="k-l">ready to compose</span></div>
      <div class="kpi"><span class="k-n mono">${usd(st.budget.spentToday)}<small>/${usd(st.budget.dailyCap)}</small></span><span class="k-l">AI spend today</span></div>
    </section>

    ${!st.gmail.connected
      ? html`<div class="banner warn" role="status">Gmail is not connected, so sends, drafts and reply sync are off. <a href="#settings" @click=${() => (S.settingsTab = 'gmail')}>Connect Gmail</a></div>`
      : st.gmail.lastSyncError
        ? html`<div class="banner bad" role="status">Last Gmail sync failed: ${st.gmail.lastSyncError}</div>`
        : nothing}

    <div class="today-grid">
      <section class="panel" aria-labelledby="q-h">
        <header class="panel-h">
          <h2 id="q-h">Queue</h2>
          <span class="mute">${st.queue.length} item${st.queue.length === 1 ? '' : 's'}</span>
        </header>
        ${st.queue.length === 0
          ? html`<div class="empty">
              <p>Nothing needs you right now.</p>
              <p class="mute">${ready ? html`${ready} researched prospect${ready > 1 ? 's are' : ' is'} ready. <a href="#prospects">Compose a room</a>` : html`<a href="#prospects">Import prospects</a> to start a run.`}</p>
            </div>`
          : BUCKETS.map((b) => {
              const items = st.queue.filter((q) => q.bucket === b.id);
              if (!items.length) return nothing;
              return html`<h3 class="bucket b-${b.id}">${b.label} <span class="mono">${items.length}</span></h3>
                <ul class="queue">${repeat(items, (q) => `${q.specimenId}:${q.step}`, (q) => queueRow(q, st))}</ul>`;
            })}
      </section>

      <aside class="side-stack">
        <section class="panel" aria-labelledby="feed-h">
          <header class="panel-h">
            <h2 id="feed-h">Live</h2>
            <span class="live-dot ${S.live}" title="Live feed ${S.live}"><span class="sr">${S.live}</span></span>
          </header>
          ${feed.length ? html`<ul class="feed" aria-live="polite">${repeat(feed, (e) => `${e.at}:${e.type}:${e.message}`, feedItem)}</ul>` : html`<p class="empty mute">Room visits, replies and sends stream in here.</p>`}
        </section>
        <section class="panel" aria-labelledby="fn-h">
          <header class="panel-h"><h2 id="fn-h">Funnel</h2><button class="btn ghost sm" @click=${() => navigate('#insights')}>Insights</button></header>
          ${funnelBars(st.funnel)}
        </section>
      </aside>
    </div>
  `;
}
