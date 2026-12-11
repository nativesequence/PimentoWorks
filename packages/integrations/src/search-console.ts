/**
 * Google Search Console: Google AI (generative AI) performance reporting.
 *
 * Source: Search Console API announcement, 2026-12-09
 * (https://developers.google.com/search/blog/2026/12/search-console-api-ai-platforms)
 * and the Search Analytics API reference
 * (https://developers.google.com/webmaster-tools/v1/searchanalytics/query).
 *
 * What Google reports with `scope: "generativeAi"`:
 *  - clicks, impressions and CTR from Google AI features (AI Overviews, AI Mode,
 *    and generative AI features in Discover), for `type` web, webMultimodal or discover.
 *  - history from 2026-05-18 for websites; from the verification date for
 *    platform properties (YouTube, Instagram, TikTok, X).
 *  - no query dimension and no average position.
 *
 * Rules enforced here (POLICIES.md section 6):
 *  - a successful request with no rows is `no_impressions_reported`, never a red zero
 *    and never an `unavailable` error;
 *  - every failure is an explicit, named state with a reason (zero silent fallbacks);
 *  - the generative AI subset is never added to an `overall` total;
 *  - the same property counts once in a rollup (shared brand profiles);
 *  - re-pulling a window replaces that window instead of double counting.
 */
import type { EpistemicStatus } from '../../schemas/src/index.ts';
import type { OAuthConnection } from './index.ts';

export const SEARCH_CONSOLE_READONLY_SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly';
export const GENERATIVE_AI_HISTORY_START = '2026-05-18';
export const PLATFORM_PROPERTY_PREFIX = 'sc-creator-profile:';
export const DOMAIN_PROPERTY_PREFIX = 'sc-domain:';
export const MAX_ROW_LIMIT = 25000;
export const DEFAULT_ROW_LIMIT = 1000;

export type GenerativeAiSearchType = 'web' | 'webMultimodal' | 'discover';
export const GENERATIVE_AI_SEARCH_TYPES: readonly GenerativeAiSearchType[] = ['web', 'webMultimodal', 'discover'];

export type GenerativeAiDimension = 'page' | 'country' | 'device' | 'date';
const ALLOWED_DIMENSIONS: readonly GenerativeAiDimension[] = ['page', 'country', 'device', 'date'];

export type PlatformName = 'youtube' | 'instagram' | 'tiktok' | 'x';
const KNOWN_PLATFORMS: readonly PlatformName[] = ['youtube', 'instagram', 'tiktok', 'x'];

export type SearchScope = 'overall' | 'generativeAi';

/** Raw entry as returned by the Sites API (sites.list / sites.get). */
export interface SearchConsoleSiteEntry {
  siteUrl: string;
  permissionLevel: string;
  platformProperty?: { platform?: string; handle?: string };
}

export interface SearchConsoleProperty {
  /** Exact identifier returned by Google. Never rewritten. */
  siteUrl: string;
  kind: 'domain' | 'url_prefix' | 'platform';
  platform: PlatformName | 'unknown' | null;
  handle: string | null;
  permissionLevel: string;
  verified: boolean;
}

export function classifySearchConsoleProperty(entry: SearchConsoleSiteEntry): SearchConsoleProperty {
  const siteUrl = entry.siteUrl;
  const isPlatform = siteUrl.startsWith(PLATFORM_PROPERTY_PREFIX);
  let platform: SearchConsoleProperty['platform'] = null;
  if (isPlatform) {
    const raw = String(entry.platformProperty?.platform || '').toLowerCase();
    platform = (KNOWN_PLATFORMS as readonly string[]).includes(raw) ? (raw as PlatformName) : 'unknown';
  }
  return {
    siteUrl,
    kind: isPlatform ? 'platform' : siteUrl.startsWith(DOMAIN_PROPERTY_PREFIX) ? 'domain' : 'url_prefix',
    platform,
    handle: isPlatform ? entry.platformProperty?.handle || null : null,
    permissionLevel: entry.permissionLevel,
    verified: entry.permissionLevel !== 'siteUnverifiedUser'
  };
}

export interface DateWindow {
  startDate: string; // YYYY-MM-DD (Pacific Time, as Search Console reports dates)
  endDate: string;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

function addDays(day: string, delta: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

/**
 * Default comparison: the last complete `days`-day window against the `days` before it.
 * `lagDays` leaves room for Search Console's reporting delay so the newest,
 * still-changing days are not compared as if they were final.
 */
export function defaultComparisonWindows(
  asOfIso: string,
  opts: { days?: number; lagDays?: number } = {}
): { current: DateWindow; previous: DateWindow } {
  const days = opts.days ?? 28;
  const lagDays = opts.lagDays ?? 3;
  if (!Number.isInteger(days) || days < 1) throw new Error('days must be a positive integer');
  const endDate = addDays(asOfIso.slice(0, 10), -lagDays);
  const startDate = addDays(endDate, -(days - 1));
  const prevEnd = addDays(startDate, -1);
  return {
    current: { startDate, endDate },
    previous: { startDate: addDays(prevEnd, -(days - 1)), endDate: prevEnd }
  };
}

export interface GenerativeAiQueryInput extends DateWindow {
  type?: GenerativeAiSearchType;
  dimensions?: string[];
  rowLimit?: number;
  startRow?: number;
  /** Earliest day the property can have data (e.g. platform verification date). */
  propertyHistoryStart?: string;
}

export interface GenerativeAiQueryBody {
  startDate: string;
  endDate: string;
  type: GenerativeAiSearchType;
  scope: 'generativeAi';
  dimensions: GenerativeAiDimension[];
  rowLimit: number;
  startRow: number;
  dataState: 'final';
}

export type BuildQueryResult =
  | { ok: true; body: GenerativeAiQueryBody; notes: string[] }
  | { ok: false; state: 'invalid_request' | 'outside_available_history'; reason: string };

/**
 * Builds a Search Analytics request body for Google AI data.
 * The `scope` request field is separate from the OAuth read-only permission:
 * both are required.
 */
export function buildGenerativeAiQuery(input: GenerativeAiQueryInput): BuildQueryResult {
  const type = input.type ?? 'web';
  if (!GENERATIVE_AI_SEARCH_TYPES.includes(type)) {
    return { ok: false, state: 'invalid_request', reason: `Google AI data is only available for search types ${GENERATIVE_AI_SEARCH_TYPES.join(', ')}; got "${type}".` };
  }
  if (!ISO_DAY.test(input.startDate) || !ISO_DAY.test(input.endDate)) {
    return { ok: false, state: 'invalid_request', reason: 'startDate and endDate must be YYYY-MM-DD.' };
  }
  if (input.endDate < input.startDate) {
    return { ok: false, state: 'invalid_request', reason: 'endDate is before startDate.' };
  }
  const dimensions = input.dimensions ?? ['page'];
  if (dimensions.includes('query')) {
    return { ok: false, state: 'invalid_request', reason: 'Google does not provide query-level (prompt) data for Google AI results.' };
  }
  const bad = dimensions.filter((d) => !(ALLOWED_DIMENSIONS as readonly string[]).includes(d));
  if (bad.length) {
    return { ok: false, state: 'invalid_request', reason: `Unsupported dimension(s) for Google AI reporting: ${bad.join(', ')}.` };
  }
  if (new Set(dimensions).size !== dimensions.length) {
    return { ok: false, state: 'invalid_request', reason: 'A dimension may only be used once per request.' };
  }
  const rowLimit = input.rowLimit ?? DEFAULT_ROW_LIMIT;
  if (!Number.isInteger(rowLimit) || rowLimit < 1 || rowLimit > MAX_ROW_LIMIT) {
    return { ok: false, state: 'invalid_request', reason: `rowLimit must be between 1 and ${MAX_ROW_LIMIT}.` };
  }
  const startRow = input.startRow ?? 0;
  if (!Number.isInteger(startRow) || startRow < 0) {
    return { ok: false, state: 'invalid_request', reason: 'startRow must be a non-negative integer.' };
  }

  const historyStart = [GENERATIVE_AI_HISTORY_START, input.propertyHistoryStart || '']
    .filter((d) => ISO_DAY.test(d))
    .sort()
    .pop() as string;
  if (input.endDate < historyStart) {
    return {
      ok: false,
      state: 'outside_available_history',
      reason: `Google AI data for this property starts ${historyStart}; the requested window ends ${input.endDate}.`
    };
  }
  const notes: string[] = [];
  let startDate = input.startDate;
  if (startDate < historyStart) {
    notes.push(`Window shortened to start ${historyStart}, the first day Google AI data exists for this property (requested ${startDate}).`);
    startDate = historyStart;
  }
  return {
    ok: true,
    notes,
    body: {
      startDate,
      endDate: input.endDate,
      type,
      scope: 'generativeAi',
      dimensions: dimensions as GenerativeAiDimension[],
      rowLimit,
      startRow,
      dataState: 'final'
    }
  };
}

export interface GenerativeAiRow {
  keys: string[];
  clicks: number;
  impressions: number;
}

export interface SearchAnalyticsResponse {
  rows?: Array<{ keys?: string[]; clicks?: number; impressions?: number; ctr?: number; position?: number }>;
  responseAggregationType?: string;
}

/** Thrown or rejected by a transport; `status` carries the HTTP status when known. */
export interface TransportError extends Error {
  status?: number;
}

export type SearchAnalyticsTransport = (
  siteUrl: string,
  body: GenerativeAiQueryBody,
  conn: OAuthConnection
) => Promise<SearchAnalyticsResponse>;

export type GoogleAiReportState =
  | 'reported'
  | 'no_impressions_reported'
  | 'not_connected'
  | 'missing_scope'
  | 'property_not_verified'
  | 'access_revoked'
  | 'refresh_failed'
  | 'outside_available_history'
  | 'invalid_request'
  | 'transport_not_configured';

/** Plain-English labels for the Growth Room. None of these render as a red zero. */
export const GOOGLE_AI_STATE_LABELS: Record<GoogleAiReportState, string> = {
  reported: 'Reported by Google',
  no_impressions_reported: 'No Google AI impressions reported for this period',
  not_connected: 'Search Console not connected yet',
  missing_scope: 'Read-only Search Console access not granted',
  property_not_verified: 'Property not verified in Search Console',
  access_revoked: 'Access revoked or expired',
  refresh_failed: 'Last refresh failed',
  outside_available_history: 'Outside available history',
  invalid_request: 'Report request not supported',
  transport_not_configured: 'Search Console connection not configured on our side'
};

export interface GoogleAiPerformanceSnapshot {
  provider: 'google_search_console';
  status: EpistemicStatus;
  state: GoogleAiReportState;
  stateLabel: string;
  reason?: string;
  siteUrl: string;
  propertyKind: SearchConsoleProperty['kind'];
  platform: SearchConsoleProperty['platform'];
  handle: string | null;
  searchType: GenerativeAiSearchType;
  scope: 'generativeAi';
  dimensions: string[];
  requestedWindow: DateWindow;
  window: DateWindow | null;
  retrievedAt: string;
  responseAggregationType: string | null;
  rows: GenerativeAiRow[];
  notes: string[];
  limitations: string[];
  clientOwnedAccount: true;
}

export function googleAiLimitations(property: Pick<SearchConsoleProperty, 'kind'>): string[] {
  const base = [
    'Google does not provide the searcher\'s exact question (no query-level data) or an average position for Google AI results.',
    'Impressions and clicks show visibility inside Google AI features. They do not show which neighborhood someone searched from, or whether a booking followed.',
    'Property totals and page tables are counted differently by Google, so page rows may not add up to the property total.',
    'Google AI results are already included in overall Search totals. They are never added on top.'
  ];
  if (property.kind === 'platform') {
    base.push(
      'Profile data covers appearances on Google surfaces only, not reach or watch time on the platform itself.',
      'Google lists impressions for profiles in its Google AI report; clicks may not be reported for every profile.',
      'Profile history starts on the date the profile was verified in Search Console.'
    );
  }
  return base;
}

export interface FetchGenerativeAiInput {
  connection: OAuthConnection | null | undefined;
  property: SearchConsoleProperty;
  window: DateWindow;
  type?: GenerativeAiSearchType;
  dimensions?: string[];
  rowLimit?: number;
  /** For platform properties: the day the profile was verified. */
  propertyHistoryStart?: string;
  transport?: SearchAnalyticsTransport;
  /** Safety cap on pagination. */
  maxPages?: number;
  now?: () => Date;
}

/**
 * Pulls Google AI performance for one property and one window.
 * Returns an explicit state for every outcome; never substitutes numbers.
 */
export async function fetchGenerativeAiPerformance(input: FetchGenerativeAiInput): Promise<GoogleAiPerformanceSnapshot> {
  const now = (input.now ?? (() => new Date()))().toISOString();
  const type = input.type ?? 'web';
  const dims = input.dimensions ?? ['page'];
  const base = {
    provider: 'google_search_console' as const,
    siteUrl: input.property.siteUrl,
    propertyKind: input.property.kind,
    platform: input.property.platform,
    handle: input.property.handle,
    searchType: type,
    scope: 'generativeAi' as const,
    dimensions: dims,
    requestedWindow: input.window,
    retrievedAt: now,
    limitations: googleAiLimitations(input.property),
    clientOwnedAccount: true as const
  };
  const fail = (state: GoogleAiReportState, reason: string, notes: string[] = []): GoogleAiPerformanceSnapshot => ({
    ...base,
    status: 'unavailable',
    state,
    stateLabel: GOOGLE_AI_STATE_LABELS[state],
    reason,
    window: null,
    responseAggregationType: null,
    rows: [],
    notes
  });

  const conn = input.connection;
  if (!conn || !conn.accessToken) {
    return fail('not_connected', 'The client has not connected their Search Console account.');
  }
  if (!conn.scopes.includes(SEARCH_CONSOLE_READONLY_SCOPE)) {
    return fail('missing_scope', `Missing required OAuth scope: ${SEARCH_CONSOLE_READONLY_SCOPE}`);
  }
  if (!input.property.verified) {
    return fail('property_not_verified', `${input.property.siteUrl} is not verified for this account (permission: ${input.property.permissionLevel}).`);
  }

  const built = buildGenerativeAiQuery({
    ...input.window,
    type,
    dimensions: dims,
    rowLimit: input.rowLimit,
    propertyHistoryStart: input.propertyHistoryStart
  });
  if (!built.ok) return fail(built.state, built.reason);

  if (!input.transport) {
    return fail('transport_not_configured', 'Search Console API transport is not configured in this runtime.', built.notes);
  }

  const rows: GenerativeAiRow[] = [];
  let aggregation: string | null = null;
  const maxPages = input.maxPages ?? 20;
  let body = built.body;
  try {
    for (let page = 0; page < maxPages; page++) {
      const res = await input.transport(input.property.siteUrl, body, conn);
      aggregation = res.responseAggregationType ?? aggregation;
      const batch = (res.rows ?? []).map((r) => ({
        keys: r.keys ?? [],
        clicks: Number(r.clicks ?? 0),
        impressions: Number(r.impressions ?? 0)
      }));
      rows.push(...batch);
      if (batch.length < body.rowLimit) break;
      if (page === maxPages - 1) {
        built.notes.push(`Stopped after ${maxPages} pages of ${body.rowLimit} rows; more rows may exist.`);
      }
      body = { ...body, startRow: body.startRow + body.rowLimit };
    }
  } catch (err) {
    const status = (err as TransportError)?.status;
    const message = err instanceof Error ? err.message : String(err);
    if (status === 401 || status === 403) {
      return fail('access_revoked', `Search Console refused access (HTTP ${status}): ${message}`, built.notes);
    }
    return fail('refresh_failed', `Search Console request failed${status ? ` (HTTP ${status})` : ''}: ${message}`, built.notes);
  }

  const state: GoogleAiReportState = rows.length ? 'reported' : 'no_impressions_reported';
  return {
    ...base,
    status: 'verified',
    state,
    stateLabel: GOOGLE_AI_STATE_LABELS[state],
    window: { startDate: built.body.startDate, endDate: built.body.endDate },
    responseAggregationType: aggregation,
    rows,
    notes: built.notes
  };
}

export interface GoogleAiTotals {
  clicks: number;
  impressions: number;
  /** Total clicks / total impressions. Null when there were no impressions. */
  ctr: number | null;
}

/** Rolled-up CTR is total clicks divided by total impressions, never an average of row CTRs. */
export function summarizeGoogleAiRows(rows: Array<Pick<GenerativeAiRow, 'clicks' | 'impressions'>>): GoogleAiTotals {
  const clicks = rows.reduce((s, r) => s + r.clicks, 0);
  const impressions = rows.reduce((s, r) => s + r.impressions, 0);
  return { clicks, impressions, ctr: impressions > 0 ? clicks / impressions : null };
}

export interface GoogleAiComparison {
  interpretation: 'compare' | 'too_little_volume' | 'not_comparable';
  reason?: string;
  current: GoogleAiTotals | null;
  previous: GoogleAiTotals | null;
  impressionsChangePct: number | null;
  clicksChangePct: number | null;
  ctrChangePts: number | null;
}

function pctChange(curr: number, prev: number): number | null {
  return prev > 0 ? ((curr - prev) / prev) * 100 : null;
}

/**
 * Compares two snapshots of the same property, search type and scope.
 * Low-volume accounts get the actual counts with an explicit "too little volume" flag.
 */
export function compareGoogleAiWindows(
  current: GoogleAiPerformanceSnapshot,
  previous: GoogleAiPerformanceSnapshot,
  opts: { minImpressions?: number } = {}
): GoogleAiComparison {
  const empty = { current: null, previous: null, impressionsChangePct: null, clicksChangePct: null, ctrChangePts: null };
  if (current.status !== 'verified' || previous.status !== 'verified') {
    return { ...empty, interpretation: 'not_comparable', reason: 'One or both periods are unavailable.' };
  }
  if (current.siteUrl !== previous.siteUrl || current.searchType !== previous.searchType || current.scope !== previous.scope) {
    return { ...empty, interpretation: 'not_comparable', reason: 'Periods must cover the same property, search type and scope.' };
  }
  if (current.dimensions.join(',') !== previous.dimensions.join(',')) {
    return { ...empty, interpretation: 'not_comparable', reason: 'Periods must use the same breakdown.' };
  }
  const c = summarizeGoogleAiRows(current.rows);
  const p = summarizeGoogleAiRows(previous.rows);
  const minImpressions = opts.minImpressions ?? 100;
  const lowVolume = c.impressions < minImpressions || p.impressions < minImpressions;
  return {
    interpretation: lowVolume ? 'too_little_volume' : 'compare',
    reason: lowVolume ? `Fewer than ${minImpressions} impressions in a period. Showing the counts; widen the window before reading a trend.` : undefined,
    current: c,
    previous: p,
    impressionsChangePct: lowVolume ? null : pctChange(c.impressions, p.impressions),
    clicksChangePct: lowVolume ? null : pctChange(c.clicks, p.clicks),
    ctrChangePts: lowVolume || c.ctr === null || p.ctr === null ? null : (c.ctr - p.ctr) * 100
  };
}

/**
 * Brand or multi-property rollup. Each property counts once (a shared brand
 * profile listed under several locations is not double counted), and snapshots
 * with a different scope or search type are refused rather than added together.
 */
export function combineGoogleAiSnapshots(snapshots: GoogleAiPerformanceSnapshot[]): {
  totals: GoogleAiTotals;
  includedSiteUrls: string[];
  excluded: Array<{ siteUrl: string; reason: string }>;
} {
  const excluded: Array<{ siteUrl: string; reason: string }> = [];
  const seen = new Set<string>();
  const included: GoogleAiPerformanceSnapshot[] = [];
  const first = snapshots.find((s) => s.status === 'verified');
  for (const s of snapshots) {
    if (s.status !== 'verified') {
      excluded.push({ siteUrl: s.siteUrl, reason: s.stateLabel });
      continue;
    }
    if (first && (s.scope !== first.scope || s.searchType !== first.searchType)) {
      throw new Error('Refusing to add Google AI data across different scopes or search types.');
    }
    if (first && (s.window?.startDate !== first.window?.startDate || s.window?.endDate !== first.window?.endDate)) {
      excluded.push({ siteUrl: s.siteUrl, reason: 'Different date window' });
      continue;
    }
    if (seen.has(s.siteUrl)) continue;
    seen.add(s.siteUrl);
    included.push(s);
  }
  return {
    totals: summarizeGoogleAiRows(included.flatMap((s) => s.rows)),
    includedSiteUrls: [...seen],
    excluded
  };
}

/**
 * Expansion: groups page rows by branch using strategist-confirmed URL prefixes.
 * A location page is evidence about a URL, not about where the searcher was.
 * Pages that match no branch are reported as shared, not guessed.
 */
export function rollupPagesByLocation(
  rows: GenerativeAiRow[],
  locationPrefixes: Record<string, string[]>,
  pageKeyIndex = 0
): { byLocation: Record<string, GoogleAiTotals>; shared: GoogleAiTotals; sharedPages: string[] } {
  const prefixes = Object.entries(locationPrefixes)
    .flatMap(([loc, list]) => list.map((p) => ({ loc, p })))
    .sort((a, b) => b.p.length - a.p.length);
  const buckets: Record<string, GenerativeAiRow[]> = {};
  for (const loc of Object.keys(locationPrefixes)) buckets[loc] = [];
  const shared: GenerativeAiRow[] = [];
  for (const row of rows) {
    const page = row.keys[pageKeyIndex] || '';
    const hit = prefixes.find((x) => page.startsWith(x.p));
    if (hit) buckets[hit.loc].push(row);
    else shared.push(row);
  }
  const byLocation: Record<string, GoogleAiTotals> = {};
  for (const [loc, list] of Object.entries(buckets)) byLocation[loc] = summarizeGoogleAiRows(list);
  return { byLocation, shared: summarizeGoogleAiRows(shared), sharedPages: shared.map((r) => r.keys[pageKeyIndex] || '') };
}

/**
 * Stores daily rows safely: re-pulling a window replaces every stored day inside
 * that window (recent Search Console days can change) instead of adding twice.
 * Rows must be keyed by date at `dateKeyIndex`.
 */
export function replaceWindowRows(
  stored: GenerativeAiRow[],
  incoming: GenerativeAiRow[],
  window: DateWindow,
  dateKeyIndex = 0
): GenerativeAiRow[] {
  const inWindow = (r: GenerativeAiRow) => {
    const d = r.keys[dateKeyIndex] || '';
    return d >= window.startDate && d <= window.endDate;
  };
  return [...stored.filter((r) => !inWindow(r)), ...incoming.filter(inWindow)];
}
