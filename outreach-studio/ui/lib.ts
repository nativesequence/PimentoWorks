// Shared client plumbing: API calls, formatting, store and render scheduling.
import { Directive, directive, type ElementPart, type PartInfo, PartType } from 'lit-html/directive.js';
import { noChange } from 'lit-html';
import type { Brand, CheckupReport, EmailCopy, EngineReading, LiveEvent, Offer, PlacesReading, Prospect, QueueItem, Settings, SiteScan, SpecimenContent, Touch } from '../src/core/types.ts';

export type { Brand, CheckupReport, EmailCopy, EngineReading, LiveEvent, Offer, PlacesReading, Prospect, QueueItem, Settings, SiteScan, SpecimenContent, Touch };

export class ApiError extends Error {
  status: number;
  data: Record<string, unknown>;
  constructor(status: number, message: string, data: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export async function api<T = Record<string, unknown>>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const hasBody = opts.body !== undefined;
  const res = await fetch(path, {
    method: opts.method ?? (hasBody ? 'POST' : 'GET'),
    headers: hasBody ? { 'content-type': 'application/json' } : {},
    body: hasBody ? JSON.stringify(opts.body) : undefined,
    credentials: 'same-origin',
  });
  if (res.status === 401) {
    location.href = '/auth/login';
    throw new ApiError(401, 'Signed out', {});
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new ApiError(res.status, String(data.error ?? `HTTP ${res.status}`), data);
  return data as T;
}

export interface SpecimenSummary {
  id: string;
  slug: string;
  company: string;
  firstName: string | null;
  email: string | null;
  domain: string | null;
  brand: string;
  offer: string;
  state: 'live' | 'archived';
  publishedAt: number;
  expiresAt: number;
  archivedAt: number | null;
  outcome: string;
  done: boolean;
  snoozedUntil: number | null;
  touch1SentAt: number | null;
  touch2SentAt: number | null;
  touch3SentAt: number | null;
  repliedAt: number | null;
  replyCommand: string | null;
  replyIntent: string | null;
  replySnippet: string | null;
  bouncedAt: number | null;
  unsubscribedAt: number | null;
  oooUntil: number | null;
  views: number;
  humanReads: number;
  suspectHits: number;
  copies: number;
  downloads: number;
  lateHits: number;
  maxScroll: number;
  dwellMs: number;
  lastHumanAt: number | null;
  lastViewAt: number | null;
  headline: string;
  subject: string;
  roomUrl: string;
  previewUrl: string;
}

export interface Funnel {
  published: number;
  sent: number;
  opened: number;
  engaged: number;
  replied: number;
  booked: number;
  won: number;
  byOffer: Array<{ offer: string; published: number; sent: number; engaged: number; replied: number; booked: number }>;
  bySubject: Array<{ offer: string; variant: number; subject: string; sent: number; engaged: number; replied: number }>;
}

export interface Budget {
  dailyCap: number;
  monthlyCap: number;
  runCap: number;
  spentToday: number;
  spentMonth: number;
}

export type ProspectRow = Prospect & { flags: string[] };

export interface StudioState {
  me: string;
  now: number;
  timezone: string;
  roomBase: string;
  settings: Settings;
  integrations: Record<string, boolean>;
  credentials?: Record<string, { configured: boolean; stored: boolean }>;
  gmail: { connected: boolean; email?: string; connectedAt?: number; lastSyncAt?: number | null; lastSyncError?: string | null };
  budget: Budget;
  queue: QueueItem[];
  funnel: Funnel;
  activity: LiveEvent[];
  specimens: SpecimenSummary[];
  prospects: ProspectRow[];
  suppressionCount: number;
  nextIds: Record<string, string>;
  sentToday: number;
  lastSync: { at: number; source?: string; replies?: number; sent?: number } | null;
}

export interface Research {
  scan: SiteScan | null;
  places?: PlacesReading | null;
  engines: EngineReading[];
  synthesis: { fit?: { score: number; reasons: string[] } } | null;
  synthesisError: string | null;
  costUsd: number;
}

export interface Draft {
  prospect: Prospect;
  content: SpecimenContent;
  copy: EmailCopy;
  nextId: string;
  research: Research;
  flags: string[];
}

export interface SpecimenDetail {
  specimen: { id: string; notes: string; copy: EmailCopy; content: SpecimenContent; replyDraft: string | null; subjectVariant: number; gmailThreadId: string | null };
  summary: SpecimenSummary;
  events: Array<{ at: number; type: string; data: Record<string, unknown> }>;
  touches: Touch[];
}

// ---------- formatting ----------

const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

export function ago(ts: number | null | undefined, now = Date.now()): string {
  if (!ts) return '';
  const d = ts - now;
  const abs = Math.abs(d);
  if (abs < 45_000) return d < 0 ? 'just now' : 'in a moment';
  if (abs < 3_600_000) return rtf.format(Math.round(d / 60_000), 'minute');
  if (abs < 86_400_000) return rtf.format(Math.round(d / 3_600_000), 'hour');
  return rtf.format(Math.round(d / 86_400_000), 'day');
}

export function stamp(ts: number | null | undefined, tz?: string): string {
  if (!ts) return '';
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: tz }).format(ts);
}

export function countdown(ts: number, now = Date.now()): string {
  const d = ts - now;
  if (d <= 0) return 'expired';
  const h = Math.floor(d / 3_600_000);
  const m = Math.floor((d % 3_600_000) / 60_000);
  return h >= 48 ? `${Math.floor(h / 24)}d ${h % 24}h` : `${h}h ${String(m).padStart(2, '0')}m`;
}

export const usd = (n: number | undefined | null) => `$${(n ?? 0).toFixed(n && n < 1 ? 3 : 2)}`;
export const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

export function toLocalInput(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Same dash rule the server enforces: no en, em or horizontal-bar dashes in copy. */
export function countDashes(s: string): number {
  return (s.match(/[\u2013\u2014\u2015]/g) ?? []).length;
}

/** Navigates through a real anchor click, so embedders (and the demo) can intercept it like any link. */
export function openUrl(url: string): void {
  const a = document.createElement('a');
  a.href = url;
  document.body.append(a);
  a.click();
  a.remove();
}

export function download(name: string, text: string, type = 'text/plain'): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyText(text: string): Promise<void> {
  await navigator.clipboard.writeText(text);
}

// ---------- CSP-safe inline sizing ----------
// lit-html's styleMap writes a style attribute on first render, which the Studio CSP (style-src 'self') blocks.
// This element directive sets the width through CSSOM instead, which CSP allows.

class WidthDirective extends Directive {
  constructor(info: PartInfo) {
    super(info);
    if (info.type !== PartType.ELEMENT) throw new Error('width() must be used on an element');
  }
  render(_pct: number) {
    return noChange;
  }
  override update(part: ElementPart, [pct]: [number]) {
    (part.element as HTMLElement).style.setProperty('width', `${Math.max(0, Math.min(100, pct))}%`);
    return noChange;
  }
}
export const width = directive(WidthDirective);
