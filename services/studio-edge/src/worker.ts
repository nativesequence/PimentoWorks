/**
 * Pimento Works Edge Gateway (Stages 1A + Tier 3 Frontier Edge)
 * 1. Serves redacted prospect report.json and screenshot artifacts from private R2
 *    behind HMAC-SHA256 expiring signed invite tokens with X-Robots-Tag: noindex, nofollow.
 * 2. Streams passive SSRF-safe 8-second live mini-checkups over Server-Sent Events (/api/live-checkup).
 * 3. Serves and injects consented regional Local Growth Index benchmarks with strict k >= 10 suppression.
 * 4. Takes Studio plan claims and self-serve checkup requests (D1 + email alert + Turnstile).
 * 5. Records private-link read receipts (signed links only, with on-page notice and opt-out).
 * 6. Answers checkup questions from the report only, with citations and a daily budget cap.
 * 7. Sends Growth Room decision alerts over Web Push (VAPID, payload-less).
 * 8. Answers Growth Room questions from the client's own account records (shared AI budget).
 * 9. Adds a passive phone test to the live checkup on Cloudflare Browser Run (daily run cap).
 */

import { handleInquiry, type IntakeEnv } from './intake.ts';
import { handleTrack, handleActivity, type TrackEnv } from './track.ts';
import { handleAsk, type AskEnv, type AskClient } from './ask.ts';
import { handleGrowthAsk } from './growth-ask.ts';
import { browserRunner, phoneFailure, phoneVerdicts, reservePhoneTest, type PhoneRunner, type PhoneTestEnv, type PhoneTestResult } from './phone-test.ts';
import { handlePushKey, handlePushSend, handlePushSubscribe, handlePushUnsubscribe, type PushEnv } from './push.ts';
import { resolveOrigin } from './http.ts';

export interface SignedTokenPayload {
  tenantId: string;
  reportId: string;
  exp: number; // Unix epoch seconds
}

export interface R2ObjectLike {
  body: ReadableStream | string | Uint8Array | null;
  httpMetadata?: { contentType?: string };
  text(): Promise<string>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface R2BucketLike {
  get(key: string): Promise<R2ObjectLike | null>;
}

export interface RegionalBenchmarkRow {
  vertical: string;
  region: string;
  interventionType: string;
  cohortSize: number;
  medianConversionLiftPct: number | null;
  medianCostPerBookedJobUsd: number | null;
}

export interface WorkerEnv extends IntakeEnv, Omit<TrackEnv, 'STUDIO_REPORTS_BUCKET'>, Omit<AskEnv, 'STUDIO_REPORTS_BUCKET'>, PushEnv, Omit<PhoneTestEnv, 'DB'> {
  /** Optional until R2 is switched on; private report links answer "not found" without it. */
  STUDIO_REPORTS_BUCKET?: R2BucketLike;
  STUDIO_SIGNING_SECRET: string;
  ALLOWED_ORIGIN?: string;
  BENCHMARKS_JSON?: string;
}

export interface RequestDeps {
  askClient?: (apiKey: string) => AskClient;
  /** Replaces the Browser Run phone test, for tests. */
  phoneRunner?: PhoneRunner;
}

export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

const SAFE_SEGMENT = /^[a-zA-Z0-9_-]{1,64}$/;
const ALLOWED_ARTIFACTS = new Set([
  'mobile-390x844.png',
  'desktop-1440x900.png'
]);

const DEFAULT_EDGE_BENCHMARKS: RegionalBenchmarkRow[] = [
  {
    vertical: 'hvac',
    region: 'Metro Atlanta, GA',
    interventionType: 'Foundation Sprint (Mobile CRO + GBP/NAP)',
    cohortSize: 14,
    medianConversionLiftPct: 24.5,
    medianCostPerBookedJobUsd: 62
  },
  {
    vertical: 'dental',
    region: 'Metro Atlanta, GA',
    interventionType: 'Local Maps + Review Velocity Playbook',
    cohortSize: 11,
    medianConversionLiftPct: 19.0,
    medianCostPerBookedJobUsd: 78
  },
  {
    vertical: 'roofing',
    region: 'Metro Atlanta, GA',
    interventionType: 'GEO Service Pages & Schema',
    cohortSize: 6,
    medianConversionLiftPct: 31.2,
    medianCostPerBookedJobUsd: 95
  }
];

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function hmacSha256(secret: string, message: string): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return new Uint8Array(sig);
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function signStudioToken(
  payload: SignedTokenPayload,
  secret: string
): Promise<string> {
  if (!SAFE_SEGMENT.test(payload.tenantId) || !SAFE_SEGMENT.test(payload.reportId)) {
    throw new Error('Invalid tenantId or reportId format');
  }
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = toBase64Url(await hmacSha256(secret, body));
  return `${body}.${sig}`;
}

export async function verifyStudioToken(
  token: string,
  secret: string,
  nowEpochSec = Math.floor(Date.now() / 1000)
): Promise<SignedTokenPayload | null> {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sigPart] = parts;
  if (!body || !sigPart) return null;

  try {
    const expectedSig = await hmacSha256(secret, body);
    const actualSig = fromBase64Url(sigPart);
    if (!constantTimeEqual(expectedSig, actualSig)) return null;

    const parsed = JSON.parse(
      new TextDecoder().decode(fromBase64Url(body))
    ) as SignedTokenPayload;

    if (
      !parsed ||
      typeof parsed.tenantId !== 'string' ||
      typeof parsed.reportId !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (!SAFE_SEGMENT.test(parsed.tenantId) || !SAFE_SEGMENT.test(parsed.reportId)) {
      return null;
    }
    if (parsed.exp <= nowEpochSec) return null;

    return parsed;
  } catch {
    return null;
  }
}

/* ---------- Edge SSRF Protection (No node:dns required on Cloudflare Workers) ---------- */

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

export function validatePublicEdgeUrl(rawInput: string): { ok: true; url: URL } | { ok: false; reason: string } {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 512) {
    return { ok: false, reason: 'Provide a valid public http(s) website URL.' };
  }
  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return { ok: false, reason: 'Malformed URL.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, reason: 'Only http and https URLs are allowed.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'URLs containing embedded credentials are blocked.' };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || !host.includes('.')) {
    if (host === 'localhost' || host === '::1' || host === '::') {
      return { ok: false, reason: 'Loopback and localhost targets are blocked by SSRF policy.' };
    }
    return { ok: false, reason: 'Provide a fully qualified public domain name.' };
  }

  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    return { ok: false, reason: 'Private or internal hostnames are blocked by SSRF policy.' };
  }

  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) && isPrivateIPv4(host)) {
    return { ok: false, reason: 'Private, loopback, or cloud metadata IPv4 targets are blocked.' };
  }

  if (
    host.includes(':') &&
    (host === '::1' || host === '::' || host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80'))
  ) {
    return { ok: false, reason: 'Private or link-local IPv6 targets are blocked.' };
  }

  return { ok: true, url: parsed };
}

/* ---------- Passive HTML Mini-Audit (Strictly Read-Only, Zero Form Submits) ---------- */

export interface PassiveMiniCheckupResult {
  url: string;
  finalUrl: string;
  httpStatus: number;
  ttfbMs: number;
  https: boolean;
  title: string | null;
  hasViewportMeta: boolean;
  hasTelCta: boolean;
  hasFormElement: boolean;
  hasLocalBusinessSchema: boolean;
  hasGa4OrGtm: boolean;
  hasOpenGraph: boolean;
  collectedAt: string;
}

export function inspectHtmlPassively(
  html: string,
  meta: { url: string; finalUrl: string; httpStatus: number; ttfbMs: number; collectedAt: string }
): PassiveMiniCheckupResult {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim().slice(0, 140) : null;
  const hasViewportMeta = /<meta[^>]+name=["']viewport["'][^>]*>/i.test(html);
  const hasTelCta = /href=["']tel:[^"']+["']/i.test(html);
  const hasFormElement = /<form[\s>]/i.test(html);
  const hasLocalBusinessSchema =
    /application\/ld\+json/i.test(html) &&
    /"@type"\s*:\s*"?(LocalBusiness|HVACBusiness|Plumber|Dentist|MedicalClinic|Restaurant|Bakery|HomeAndConstructionBusiness|ProfessionalService|RoofingContractor|LegalService|AutoRepair)/i.test(
      html
    );
  const hasGa4OrGtm = /googletagmanager\.com\/(gtag|gtm)\.js|G-[A-Z0-9]{6,}|GTM-[A-Z0-9]{4,}/i.test(html);
  const hasOpenGraph = /<meta[^>]+property=["']og:title["']/i.test(html);

  return {
    url: meta.url,
    finalUrl: meta.finalUrl,
    httpStatus: meta.httpStatus,
    ttfbMs: Math.max(1, Math.round(meta.ttfbMs)),
    https: meta.finalUrl.startsWith('https://'),
    title,
    hasViewportMeta,
    hasTelCta,
    hasFormElement,
    hasLocalBusinessSchema,
    hasGa4OrGtm,
    hasOpenGraph,
    collectedAt: meta.collectedAt
  };
}

function sseChunk(event: string, payload: unknown): Uint8Array {
  return new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
}

/* ---------- Consented Regional Benchmarks with Strict k >= 10 Suppression ---------- */

export function sanitizeBenchmarksWithSuppression(rows: RegionalBenchmarkRow[]) {
  return rows.map((row) => {
    const suppressed = row.cohortSize < 10;
    return {
      vertical: row.vertical,
      region: row.region,
      interventionType: row.interventionType,
      cohortSize: row.cohortSize,
      suppressed,
      privacyStatus: suppressed ? 'Suppressed (k < 10)' : 'Published (k >= 10)',
      medianConversionLiftPct: suppressed ? null : row.medianConversionLiftPct,
      medianCostPerBookedJobUsd: suppressed ? null : row.medianCostPerBookedJobUsd
    };
  });
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function injectRegionalBenchmarksHtml(
  html: string,
  regionLabel: string,
  rows: RegionalBenchmarkRow[]
): string {
  const safeRows = sanitizeBenchmarksWithSuppression(rows);
  const tbodyRows = safeRows
    .map(
      (b) =>
        `<tr><td>${escapeHtml(b.vertical.toUpperCase())} &middot; ${escapeHtml(b.region)}</td>` +
        `<td>${escapeHtml(b.interventionType)}</td>` +
        `<td class="mono">${b.cohortSize} distinct opt-in tenants</td>` +
        `<td><span class="pill ${b.suppressed ? 'pill--supp' : 'pill--ok'}">${escapeHtml(b.privacyStatus)}</span></td>` +
        `<td class="mono">${b.medianConversionLiftPct === null ? 'Suppressed' : `+${b.medianConversionLiftPct.toFixed(1)}%`}</td>` +
        `<td class="mono">${b.medianCostPerBookedJobUsd === null ? 'Suppressed' : `$${Math.round(b.medianCostPerBookedJobUsd)}`}</td></tr>`
    )
    .join('');

  let transformed = html.replace(
    /(<tbody id="indexBody">)[\s\S]*?(<\/tbody>)/,
    `$1${tbodyRows}$2`
  );
  transformed = transformed.replace(
    /(<span id="edgeRegionBadge"[^>]*>)[\s\S]*?(<\/span>)/,
    `$1Edge Cohort: ${escapeHtml(regionLabel)} (k >= 10 enforced)$2`
  );
  return transformed;
}

function buildSecurityHeaders(origin?: string, contentType = 'application/json'): Headers {
  const headers = new Headers();
  headers.set('Content-Type', contentType);
  headers.set('X-Robots-Tag', 'noindex, nofollow');
  headers.set('Cache-Control', 'private, no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  if (origin) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Vary', 'Origin');
  }
  return headers;
}

export async function handleStudioRequest(
  request: Request,
  env: WorkerEnv,
  nowEpochSec = Math.floor(Date.now() / 1000),
  fetcher: FetchLike = fetch,
  deps: RequestDeps = {}
): Promise<Response> {
  const url = new URL(request.url);
  const origin = resolveOrigin(request, env.ALLOWED_ORIGIN);
  const now = new Date(nowEpochSec * 1000);

  if (request.method === 'OPTIONS') {
    const headers = buildSecurityHeaders(origin, 'text/plain');
    headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    headers.set('Access-Control-Max-Age', '86400');
    return new Response(null, { status: 204, headers });
  }

  if (request.method === 'POST') {
    switch (url.pathname) {
      case '/api/claim':
        return handleInquiry(request, env, 'claim', origin, fetcher, now);
      case '/api/lead':
        return handleInquiry(request, env, 'lead', origin, fetcher, now);
      case '/api/track':
        return handleTrack(request, env, origin, now);
      case '/api/ask':
        return handleAsk(request, env, origin, deps.askClient, now);
      case '/api/growth-ask':
        return handleGrowthAsk(request, env, origin, deps.askClient, now);
      case '/api/push/subscribe':
        return handlePushSubscribe(request, env, origin, now);
      case '/api/push/unsubscribe':
        return handlePushUnsubscribe(request, env, origin);
      case '/api/ops/push':
        return handlePushSend(request, env, origin, fetcher, nowEpochSec);
      default:
        return new Response(JSON.stringify({ error: 'Not found' }), { status: 404, headers: buildSecurityHeaders(origin) });
    }
  }

  if (request.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: buildSecurityHeaders(origin)
    });
  }

  if (url.pathname === '/api/push/key') return handlePushKey(env, origin);
  if (url.pathname === '/api/ops/activity') return handleActivity(request, env, origin);

  if (url.pathname === '/api/geo') {
    const cf = (request as Request & { cf?: { city?: string; regionCode?: string; country?: string } }).cf;
    const headers = new Headers({
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Access-Control-Allow-Origin': origin,
      Vary: 'Origin'
    });
    return new Response(
      JSON.stringify({
        city: typeof cf?.city === 'string' ? cf.city : '',
        region: typeof cf?.regionCode === 'string' ? cf.regionCode : '',
        country: typeof cf?.country === 'string' ? cf.country : ''
      }),
      { status: 200, headers }
    );
  }

  /* ---------- Tier 3 #11: Public Edge Consented Benchmarks (k >= 10 Enforced) ---------- */
  if (url.pathname === '/api/edge/benchmarks') {
    let rows = DEFAULT_EDGE_BENCHMARKS;
    if (env.BENCHMARKS_JSON) {
      try {
        const parsed = JSON.parse(env.BENCHMARKS_JSON) as RegionalBenchmarkRow[];
        if (Array.isArray(parsed)) rows = parsed;
      } catch {
        rows = DEFAULT_EDGE_BENCHMARKS;
      }
    }
    const region = url.searchParams.get('region') || 'Metro Atlanta, GA';
    const headers = new Headers({
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff',
      'Access-Control-Allow-Origin': origin,
      Vary: 'Origin'
    });
    return new Response(
      JSON.stringify({
        region,
        privacyRule: 'k >= 10 distinct opt-in tenants required',
        demo: rows === DEFAULT_EDGE_BENCHMARKS,
        benchmarks: sanitizeBenchmarksWithSuppression(rows)
      }),
      { status: 200, headers }
    );
  }

  /* ---------- Tier 3 #10: 8-Second Streaming Passive Mini-Checkup (SSE) ---------- */
  if (url.pathname === '/api/live-checkup') {
    const targetParam = url.searchParams.get('url') || '';
    const check = validatePublicEdgeUrl(targetParam);
    if (!check.ok) {
      return new Response(
        JSON.stringify({ status: 'blocked', error: check.reason }),
        { status: 400, headers: buildSecurityHeaders(origin) }
      );
    }

    const targetUrl = check.url.toString();
    const collectedAt = new Date(nowEpochSec * 1000).toISOString();

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        controller.enqueue(
          sseChunk('step', {
            stage: 'ssrf_check',
            status: 'observed',
            label: 'SSRF & public origin check passed',
            detail: `Validated public HTTP(S) target ${check.url.hostname}. Strictly passive read-only GET.`,
            collectedAt
          })
        );

        const startedAt = Date.now();
        try {
          const res = await fetcher(targetUrl, {
            method: 'GET',
            redirect: 'follow',
            headers: {
              'User-Agent': 'PimentoWorksPassiveInspector/2.0 (+https://pimentoworks.com/fieldnotes/)',
              Accept: 'text/html,application/xhtml+xml'
            },
            signal: AbortSignal.timeout(6500)
          });

          const ttfbMs = Date.now() - startedAt;
          const finalUrl = res.url || targetUrl;
          const finalCheck = validatePublicEdgeUrl(finalUrl);
          if (!finalCheck.ok) {
            controller.enqueue(
              sseChunk('error', {
                stage: 'fetch_html',
                status: 'unavailable',
                label: 'Redirect blocked by SSRF policy',
                detail: finalCheck.reason,
                collectedAt
              })
            );
            controller.close();
            return;
          }

          const rawHtml = (await res.text()).slice(0, 260_000);
          const result = inspectHtmlPassively(rawHtml, {
            url: targetUrl,
            finalUrl,
            httpStatus: res.status,
            ttfbMs,
            collectedAt
          });

          controller.enqueue(
            sseChunk('step', {
              stage: 'fetch_html',
              status: 'observed',
              label: `HTTP ${result.httpStatus} · ${result.ttfbMs}ms TTFB`,
              detail: `${result.https ? 'HTTPS active' : 'No HTTPS redirect'} · Title: ${result.title || 'Missing <title> tag'}`,
              metrics: {
                httpStatus: result.httpStatus,
                ttfbMs: result.ttfbMs,
                https: result.https
              },
              collectedAt
            })
          );

          controller.enqueue(
            sseChunk('step', {
              stage: 'conversion_ux',
              status: 'observed',
              label: result.hasTelCta && result.hasViewportMeta ? 'Mobile CTA & viewport detected' : 'Mobile conversion gaps detected',
              detail: `Viewport meta: ${result.hasViewportMeta ? 'Present' : 'Missing'} · Tap-to-call tel: link: ${result.hasTelCta ? 'Present' : 'Not found'} · Lead form: ${result.hasFormElement ? 'Present (not submitted)' : 'Not detected'}`,
              collectedAt
            })
          );

          controller.enqueue(
            sseChunk('step', {
              stage: 'structured_data',
              status: 'observed',
              label: result.hasLocalBusinessSchema ? 'LocalBusiness JSON-LD found' : 'LocalBusiness JSON-LD missing',
              detail: `GA4 / GTM tag: ${result.hasGa4OrGtm ? 'Detected in HTML' : 'Not detected'} · Open Graph: ${result.hasOpenGraph ? 'Present' : 'Missing'}`,
              collectedAt
            })
          );

          let phone: (PhoneTestResult & ReturnType<typeof phoneVerdicts>) | null = null;
          const gate = await reservePhoneTest(request, env, now);
          if (!gate.ok) {
            controller.enqueue(sseChunk('step', { stage: 'phone_test', status: 'unavailable', label: 'Phone test skipped', detail: gate.reason, collectedAt }));
          } else {
            controller.enqueue(sseChunk('step', { stage: 'phone_test', status: 'running', label: 'Opening your site on a phone-sized screen', detail: 'One page load. We do not tap, type or submit anything.', collectedAt }));
            try {
              const runner = deps.phoneRunner || browserRunner(env.BROWSER!);
              const r = await runner(finalUrl);
              phone = { ...r, ...phoneVerdicts(r) };
              controller.enqueue(sseChunk('step', {
                stage: 'phone_test',
                status: 'observed',
                label: phone.speedText,
                detail: `${phone.callText} · ${phone.fitText}`,
                phone,
                collectedAt
              }));
            } catch (err) {
              controller.enqueue(sseChunk('step', { stage: 'phone_test', status: 'unavailable', label: 'Phone test skipped', detail: phoneFailure(err), collectedAt }));
            }
          }

          controller.enqueue(
            sseChunk('complete', {
              stage: 'complete',
              status: 'observed',
              epistemicNote:
                'Observed passive HTML checks completed. 5x5 Map Pack grid, GBP review velocity, and AI search citations remain Unavailable until a full Tier 2 Checkup Studio run.',
              // The screenshot went out with the phone step; the summary stays small enough to email.
              result: { ...result, phone: phone ? { ...phone, screenshot: undefined } : null }
            })
          );
        } catch (err) {
          controller.enqueue(
            sseChunk('error', {
              stage: 'fetch_html',
              status: 'unavailable',
              label: 'Target site could not be reached passively',
              detail: err instanceof Error ? err.message : 'Network timeout or blocked host',
              collectedAt
            })
          );
        } finally {
          controller.close();
        }
      }
    });

    const sseHeaders = buildSecurityHeaders(origin, 'text/event-stream; charset=utf-8');
    sseHeaders.set('Connection', 'keep-alive');
    return new Response(stream, { status: 200, headers: sseHeaders });
  }

  /* ---------- Stage 1A: Signed-Link Private Studio Gateway ---------- */
  const token = url.searchParams.get('token') || '';
  const claims = await verifyStudioToken(token, env.STUDIO_SIGNING_SECRET, nowEpochSec);
  if (!claims) {
    return new Response(JSON.stringify({ error: 'Invalid or expired invite token' }), {
      status: 401,
      headers: buildSecurityHeaders(origin)
    });
  }

  const prefix = `tenants/${claims.tenantId}/reports/${claims.reportId}`;

  if (url.pathname === '/api/report') {
    const obj = await env.STUDIO_REPORTS_BUCKET?.get(`${prefix}/report.redacted.json`);
    if (!obj) {
      return new Response(JSON.stringify({ error: 'Report not found' }), {
        status: 404,
        headers: buildSecurityHeaders(origin)
      });
    }
    const text = await obj.text();
    return new Response(text, {
      status: 200,
      headers: buildSecurityHeaders(origin, 'application/json; charset=utf-8')
    });
  }

  if (url.pathname.startsWith('/api/artifact/')) {
    const artifactName = decodeURIComponent(url.pathname.slice('/api/artifact/'.length));
    if (!ALLOWED_ARTIFACTS.has(artifactName)) {
      return new Response(JSON.stringify({ error: 'Artifact not allowed' }), {
        status: 403,
        headers: buildSecurityHeaders(origin)
      });
    }
    const obj = await env.STUDIO_REPORTS_BUCKET?.get(`${prefix}/${artifactName}`);
    if (!obj) {
      return new Response(JSON.stringify({ error: 'Artifact not found' }), {
        status: 404,
        headers: buildSecurityHeaders(origin)
      });
    }
    const buf = await obj.arrayBuffer();
    return new Response(buf, {
      status: 200,
      headers: buildSecurityHeaders(origin, 'image/png')
    });
  }

  return new Response(JSON.stringify({ error: 'Not found' }), {
    status: 404,
    headers: buildSecurityHeaders(origin)
  });
}

export default {
  fetch: (request: Request, env: WorkerEnv) => handleStudioRequest(request, env)
};
