// Outreach Studio client: one lit-html render tree, hash routing, a hibernating WebSocket live feed,
// a command palette, and view transitions between sections.
import { html, nothing, render } from 'lit-html';
import { live } from 'lit-html/directives/live.js';
import { openDrawer } from './actions.ts';
import type { LiveEvent, StudioState } from './lib.ts';
import { api, openUrl, usd } from './lib.ts';
import { refresh, S, setRenderer, softRefresh, toast, update, type View } from './store.ts';
import { composerView, ensureComposer, onResearchEvent } from './views/composer.ts';
import { insightsView, loadLedger } from './views/insights.ts';
import { prospectsView } from './views/prospects.ts';
import { drawer, roomsView, sendDialog } from './views/rooms.ts';
import { loadSettingsExtras, settingsView, tabKeys } from './views/settings.ts';
import { todayView } from './views/today.ts';

const NAV: Array<{ id: View; label: string; key: string; icon: string }> = [
  { id: 'today', label: 'Today', key: 't', icon: 'M4 12h4l3-8 4 16 3-8h2' },
  { id: 'prospects', label: 'Prospects', key: 'p', icon: 'M4 6h16M4 12h16M4 18h10' },
  { id: 'compose', label: 'Compose', key: 'c', icon: 'M5 19l4-1 10-10-3-3L6 15l-1 4zM14 6l3 3' },
  { id: 'rooms', label: 'Rooms', key: 'r', icon: 'M4 20V8l8-5 8 5v12H4zM10 20v-6h4v6' },
  { id: 'insights', label: 'Insights', key: 'i', icon: 'M5 20V11M12 20V4M19 20v-7' },
  { id: 'setup', label: 'Settings', key: 's', icon: 'M12 9a3 3 0 100 6 3 3 0 000-6zM4 12h2M18 12h2M12 4v2M12 18v2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M6.3 17.7l1.4-1.4M16.3 7.7l1.4-1.4' },
];

const icon = (d: string) => html`<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d=${d} /></svg>`;

// ---------- routing ----------

function parseHash(): { view: View; param: string } {
  const [raw, ...rest] = location.hash.replace(/^#\/?/, '').split('/');
  // #setup is the Settings route (claude.ai and some hosts reserve #settings); old links still work.
  const v = raw === 'settings' ? 'setup' : raw;
  const view = (NAV.some((n) => n.id === v) ? v : 'today') as View;
  return { view, param: decodeURIComponent(rest.join('/')) };
}

async function onRoute(): Promise<void> {
  const { view, param } = parseHash();
  const changed = view !== S.view;
  const go = () => {
    S.view = view;
    S.param = param;
    renderNow();
  };
  if (changed && document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(go);
  else go();
  if (changed) document.getElementById('main')?.focus({ preventScroll: true });
  if (view === 'compose' && param) await ensureComposer(param);
  if (view === 'rooms' && param) await openDrawer(param);
  if (view === 'insights') void loadLedger();
  if (view === 'setup') void loadSettingsExtras();
}

// ---------- live feed ----------

let ws: WebSocket | null = null;
let backoff = 1000;
let pingTimer = 0;

function connectLive(): void {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${proto}://${location.host}/api/live`);
  S.live = 'connecting';
  ws.onopen = () => {
    S.live = 'live';
    backoff = 1000;
    clearInterval(pingTimer);
    pingTimer = window.setInterval(() => ws?.readyState === 1 && ws.send('ping'), 25_000);
    update();
  };
  ws.onmessage = (m) => {
    if (m.data === 'pong') return;
    let e: LiveEvent;
    try {
      e = JSON.parse(String(m.data)) as LiveEvent;
    } catch {
      return;
    }
    if (e.type === 'hello') return;
    S.liveFeed = [e, ...S.liveFeed].slice(0, 40);
    if (e.type === 'reply') toast(`${e.company ?? 'Someone'} replied: ${e.message}`, 'info');
    if (e.type === 'engaged') toast(e.message, 'info');
    const pid = (e.data as { prospectId?: string } | undefined)?.prospectId;
    if (pid && (e.type === 'research_done' || e.type === 'research')) onResearchEvent(pid, e.type === 'research_done');
    softRefresh();
  };
  ws.onclose = () => {
    S.live = 'offline';
    clearInterval(pingTimer);
    update();
    setTimeout(connectLive, backoff);
    backoff = Math.min(backoff * 2, 30_000);
  };
}

// ---------- command palette ----------

interface Cmd {
  label: string;
  hint?: string;
  run: () => void;
}

function commands(st: StudioState | null): Cmd[] {
  const out: Cmd[] = NAV.map((n) => ({ label: `Go to ${n.label}`, hint: `g ${n.key}`, run: () => (location.hash = `#${n.id}`) }));
  out.push(
    { label: 'New room', hint: 'n', run: () => (location.hash = '#compose') },
    { label: 'Import prospects', run: () => (location.hash = '#prospects') },
    { label: 'Sync Gmail now', run: () => void api('/api/gmail/sync', { body: {} }).then(() => toast('Gmail synced'), (e: Error) => toast(e.message, 'error')).then(refresh) },
    { label: 'Run due work now', run: () => void api('/api/run', { body: {} }).then(() => toast('Ran due work')).then(refresh) },
    { label: 'Export CSV', run: () => openUrl('/api/export.csv') },
    { label: 'Sign out', run: () => openUrl('/auth/logout') },
  );
  for (const s of st?.specimens ?? []) out.push({ label: `${s.id} ${s.company}`, hint: s.state, run: () => (location.hash = `#rooms/${s.id}`) });
  for (const p of st?.prospects ?? []) if (p.status !== 'published') out.push({ label: `Compose ${p.company}`, hint: p.status, run: () => (location.hash = `#compose/${p.id}`) });
  return out;
}

function filtered(): Cmd[] {
  const q = S.palette.q.trim().toLowerCase();
  const all = commands(S.state);
  if (!q) return all.slice(0, 12);
  const words = q.split(/\s+/);
  return all.filter((c) => words.every((w) => c.label.toLowerCase().includes(w))).slice(0, 12);
}

function openPalette(): void {
  S.palette = { open: true, q: '', idx: 0 };
  renderNow();
  const d = document.getElementById('palette') as HTMLDialogElement;
  if (!d.open) d.showModal();
  (d.querySelector('input') as HTMLInputElement).focus();
}

function closePalette(): void {
  S.palette.open = false;
  (document.getElementById('palette') as HTMLDialogElement | null)?.close();
  update();
}

function palette() {
  const list = S.palette.open ? filtered() : [];
  const idx = Math.min(S.palette.idx, Math.max(0, list.length - 1));
  const run = (c: Cmd) => {
    closePalette();
    c.run();
  };
  return html`<dialog id="palette" class="palette" aria-label="Command palette" @close=${() => (S.palette.open = false)} @click=${(e: MouseEvent) => e.target === e.currentTarget && closePalette()}>
    <div class="palette-box">
      <input
        type="text"
        role="combobox"
        aria-expanded="true"
        aria-controls="palette-list"
        aria-activedescendant=${list.length ? `cmd-${idx}` : ''}
        placeholder="Jump to a room, prospect or action"
        .value=${live(S.palette.q)}
        @input=${(e: Event) => ((S.palette.q = (e.target as HTMLInputElement).value), (S.palette.idx = 0), update())}
        @keydown=${(e: KeyboardEvent) => {
          if (e.key === 'ArrowDown') (e.preventDefault(), (S.palette.idx = Math.min(idx + 1, list.length - 1)), update());
          else if (e.key === 'ArrowUp') (e.preventDefault(), (S.palette.idx = Math.max(idx - 1, 0)), update());
          else if (e.key === 'Enter' && list[idx]) (e.preventDefault(), run(list[idx]));
        }}
      />
      <ul id="palette-list" role="listbox">
        ${list.map(
          (c, i) => html`<li id=${`cmd-${i}`} role="option" aria-selected=${i === idx} class=${i === idx ? 'on' : ''} @click=${() => run(c)} @mousemove=${() => i !== idx && ((S.palette.idx = i), update())}>
            <span>${c.label}</span>${c.hint ? html`<kbd>${c.hint}</kbd>` : nothing}
          </li>`,
        )}
        ${S.palette.open && !list.length ? html`<li class="mute">No matches</li>` : nothing}
      </ul>
    </div>
  </dialog>`;
}

// ---------- keyboard ----------

let gPending = 0;
document.addEventListener('keydown', (e) => {
  const t = e.target as HTMLElement;
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    return S.palette.open ? closePalette() : openPalette();
  }
  if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === '/') {
    e.preventDefault();
    return openPalette();
  }
  if (e.key === 'n') return void (location.hash = '#compose');
  if (e.key === 'g') {
    gPending = Date.now();
    return;
  }
  if (gPending && Date.now() - gPending < 1200) {
    const n = NAV.find((x) => x.key === e.key);
    gPending = 0;
    if (n) location.hash = `#${n.id}`;
  }
});

// ---------- shell ----------

function header(st: StudioState | null) {
  const title = NAV.find((n) => n.id === S.view)?.label ?? '';
  return html`<header class="topbar">
    <h1 class="view-title">${title}</h1>
    <span class="grow"></span>
    ${st
      ? html`<span class="pill ${st.gmail.connected ? 'ok' : 'warn'}" title=${st.gmail.connected ? `Gmail: ${st.gmail.email}` : 'Gmail not connected'}>${st.gmail.connected ? 'Gmail' : 'No Gmail'}</span>
          <span class="pill mono" title="AI spend today">${usd(st.budget.spentToday)}</span>
          <span class="live-dot ${S.live}" title="Live feed ${S.live}"><span class="sr">Live feed ${S.live}</span></span>`
      : nothing}
    <button class="btn ghost sm kbd-btn" @click=${openPalette} aria-label="Open command palette"><kbd>⌘K</kbd></button>
  </header>`;
}

function nav(st: StudioState | null) {
  const badge = (id: View) => {
    if (!st) return nothing;
    if (id === 'today') {
      const n = st.queue.filter((q) => q.bucket === 'overdue' || q.bucket === 'due_now').length;
      return n ? html`<span class="badge">${n}</span>` : nothing;
    }
    if (id === 'prospects') {
      const n = st.prospects.filter((p) => p.status === 'ready').length;
      return n ? html`<span class="badge soft">${n}</span>` : nothing;
    }
    return nothing;
  };
  return html`<nav class="rail" aria-label="Sections">
    <a class="brandmark" href="#today" aria-label="Pimento Works Outreach Studio home"><svg class="mark" viewBox="0 0 100 100" aria-hidden="true"><path class="heart" d="M50 94C27 77 6 62 6 39 6 23 18 13 31 13c8 0 14 3 19 9 5-6 11-10 20-10 14 0 24 11 24 26 0 23-21 39-44 56z" /><path class="stem" d="M50 27C47 13 53 6 64 3" /></svg><span class="wordmark"><span class="w1">pimento</span> <span class="w2">works</span><i>.</i><small>Outreach Studio</small></span></a>
    <ul>
      ${NAV.map(
        (n) => html`<li><a href=${`#${n.id}`} aria-current=${S.view === n.id ? 'page' : 'false'} class=${S.view === n.id ? 'on' : ''} @click=${() => n.id === 'compose' && S.view === 'compose' && S.param && (location.hash = '#compose')}>${icon(n.icon)}<span class="nav-l">${n.label}</span>${badge(n.id)}</a></li>`,
      )}
    </ul>
    <div class="rail-foot">${st ? html`<span class="small mute" title=${st.me}>${st.me}</span>` : nothing}</div>
  </nav>`;
}

function body(st: StudioState) {
  switch (S.view) {
    case 'prospects':
      return prospectsView(st);
    case 'compose':
      return composerView(st);
    case 'rooms':
      return roomsView(st);
    case 'insights':
      return insightsView(st);
    case 'setup':
      return settingsView(st);
    default:
      return todayView(st);
  }
}

function app() {
  const st = S.state;
  return html`
    <a class="skip" href="#main">Skip to content</a>
    ${nav(st)}
    <div class="shell">
      ${header(st)}
      <main id="main" tabindex="-1" class="view v-${S.view}">
        ${st
          ? body(st)
          : S.loadError
            ? html`<div class="empty"><p>${S.loadError}</p><button class="btn" @click=${refresh}>Retry</button></div>`
            : html`<div class="empty"><span class="spinner"></span></div>`}
      </main>
    </div>
    ${st ? drawer(st) : nothing} ${st ? sendDialog(st) : nothing} ${palette()}
    <ol class="toasts" aria-live="polite">${S.toasts.map((t) => html`<li class="toast ${t.kind}" role=${t.kind === 'error' ? 'alert' : 'status'}>${t.text}</li>`)}</ol>
  `;
}

function renderNow(): void {
  render(app(), document.body);
}

setRenderer(renderNow);
window.addEventListener('hashchange', () => void onRoute());
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void refresh());
setInterval(() => {
  S.clock = Date.now();
  update();
}, 30_000);

// Escape on the drawer is handled natively by <dialog>; keep tablists keyboard friendly everywhere.
document.addEventListener('keydown', (e) => {
  const list = (e.target as HTMLElement).closest?.<HTMLElement>('[role=tablist]');
  if (list && !list.classList.contains('tabs')) tabKeys(e, list);
});

renderNow();
void refresh().then(() => void onRoute());
connectLive();
