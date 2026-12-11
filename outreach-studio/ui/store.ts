// One mutable store, one render pass per frame. Views read S and call update() after changing it.
import type { Draft, LiveEvent, Settings, SpecimenDetail, SpecimenSummary, StudioState } from './lib.ts';
import { api, ApiError } from './lib.ts';

export type View = 'today' | 'prospects' | 'compose' | 'rooms' | 'insights' | 'setup';

export interface Toast {
  id: number;
  kind: 'ok' | 'error' | 'info';
  text: string;
}

export interface ComposerState {
  prospectId: string;
  draft: Draft | null;
  loading: boolean;
  content: Draft['content'] | null;
  copy: Draft['copy'] | null;
  email: string;
  firstName: string;
  ttlHours: number;
  subjectVariant: number; // -1 = auto rotate
  step: 1 | 2 | 3;
  mode: 'html' | 'text';
  preview: { frameUrl?: string; srcdoc?: string; text: string; subject: string; dashes: number } | null;
  previewTimer: number;
  previewRevision: number;
  jsonLdError: string | null;
  rewriting: string | null;
  published: SpecimenSummary | null;
  gmailDrafts: { roomId: string; status: "loading" | "ready" | "error"; steps: Array<1 | 2 | 3>; summary?: SpecimenSummary } | null;
  tab: 'room' | 'email';
}

export const S = {
  state: null as StudioState | null,
  view: 'today' as View,
  param: '' as string,
  live: 'connecting' as 'connecting' | 'live' | 'offline',
  liveFeed: [] as LiveEvent[],
  toasts: [] as Toast[],
  busy: new Set<string>(),
  loadError: null as string | null,
  composer: null as ComposerState | null,
  newProspect: { company: '', url: '', email: '', firstName: '', brand: '', offer: '' },
  drawer: null as SpecimenDetail | null,
  drawerId: null as string | null,
  palette: { open: false, q: '', idx: 0 },
  prospectQ: '',
  prospectStatus: 'all',
  roomQ: '',
  roomFilter: 'all',
  importText: '',
  importResearch: true,
  importResult: null as null | { created: number; skipped: Array<{ company: string; reason: string }>; queued: number },
  selected: new Set<string>(),
  ledger: null as null | { rows: Array<Record<string, unknown>> },
  deliverability: null as null | { checks: Array<{ id: string; label: string; status: 'pass' | 'warn' | 'fail'; detail: string }> },
  suppression: null as null | Array<{ value: string; kind: string; reason: string; source: string; createdAt: number }>,
  jobs: null as null | Array<{ id: string; kind: string; ref: string; status: string; runAfter: number; attempts: number; error: string | null }>,
  settingsDraft: null as Settings | null,
  settingsTab: 'sequence' as 'sequence' | 'brands' | 'offers' | 'engines' | 'gmail' | 'deliverability' | 'dnc',
  dncInput: '',
  sendDialog: null as null | { id: string; step: 1 | 2 | 3; at: string; company: string },
  clock: Date.now(),
};

let renderFn: () => void = () => {};
let queued = false;

export function setRenderer(fn: () => void): void {
  renderFn = fn;
}

export function update(): void {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    renderFn();
  });
}

let toastSeq = 0;
export function toast(text: string, kind: Toast['kind'] = 'ok'): void {
  const t = { id: ++toastSeq, kind, text };
  S.toasts = [...S.toasts.slice(-3), t];
  update();
  setTimeout(() => {
    S.toasts = S.toasts.filter((x) => x.id !== t.id);
    update();
  }, kind === 'error' ? 9000 : 4500);
}

/** Runs an action with a busy key, surfaces errors as toasts, and refreshes state afterwards. */
export async function act<T>(key: string, fn: () => Promise<T>, okText?: string | ((r: T) => string), refreshAfter = true): Promise<T | null> {
  if (S.busy.has(key)) return null;
  S.busy.add(key);
  update();
  try {
    const r = await fn();
    if (okText) toast(typeof okText === 'function' ? okText(r) : okText);
    if (refreshAfter) await refresh();
    return r;
  } catch (err) {
    toast(err instanceof Error ? err.message : String(err), 'error');
    return null;
  } finally {
    S.busy.delete(key);
    update();
  }
}

export const busy = (key: string) => S.busy.has(key);

let refreshing: Promise<void> | null = null;
export function refresh(): Promise<void> {
  refreshing ??= (async () => {
    try {
      S.state = await api<StudioState>('/api/state');
      S.loadError = null;
      if (S.drawerId) await loadDrawer(S.drawerId, true);
    } catch (err) {
      S.loadError = err instanceof ApiError ? err.message : 'Could not reach the Studio';
    } finally {
      refreshing = null;
      update();
    }
  })();
  return refreshing;
}

let softTimer = 0;
/** Debounced refresh for bursts of live events. */
export function softRefresh(): void {
  clearTimeout(softTimer);
  softTimer = window.setTimeout(() => void refresh(), 350);
}

export async function loadDrawer(id: string, quiet = false): Promise<void> {
  try {
    S.drawer = await api<SpecimenDetail>(`/api/specimens/${encodeURIComponent(id)}`);
    S.drawerId = id;
  } catch (err) {
    if (!quiet) toast(err instanceof Error ? err.message : String(err), 'error');
  }
  update();
}

export function navigate(hash: string): void {
  if (location.hash === hash) return;
  location.hash = hash;
}

export function brandName(id: string): string {
  return S.state?.settings.brands.find((b) => b.id === id)?.name ?? id;
}

export function offerName(id: string): string {
  return S.state?.settings.offers.find((o) => o.id === id)?.short ?? id;
}
