/* Private-link read receipts.
   Only signed private Studio links (valid HMAC token) are recorded; the public demo is never tracked.
   The page shows a notice and an opt-out, and does not send anything when Global Privacy Control
   is on. We store a random per-tab session id, the report id, coarse section dwell times and the
   times of first and last activity: no IP address, no cookies, no fingerprinting. */

import { verifyStudioToken, type R2BucketLike } from './worker.ts';
import { clean, isAdmin, json, notify, readJsonBody, type D1Like, type EmailBindingLike } from './http.ts';

export interface TrackEnv {
  DB?: D1Like;
  NOTIFY?: EmailBindingLike;
  NOTIFY_FROM?: string;
  NOTIFY_TO?: string;
  STUDIO_SIGNING_SECRET: string;
  /** Optional until R2 is switched on; private report links answer "not found" without it. */
  STUDIO_REPORTS_BUCKET?: R2BucketLike;
  ADMIN_KEY?: string;
  STUDIO_PUBLIC_URL?: string;
}

export const SECTION_LABELS: Record<string, string> = {
  hero: 'the leak meter',
  replay: 'the customer search replay',
  skyline: 'the map skyline',
  rival: 'the rival comparison',
  ai: 'the AI answers',
  xray: 'the site x-ray',
  plan: 'the plan and the money',
  ask: 'the Q&A',
  claim: 'the claim form',
  quick: 'the 2-minute version'
};

const SID = /^[a-z0-9]{12,40}$/i;
const HOT_TOTAL_MS = 5 * 60_000;
const HOT_SECTION_MS = 60_000;
const OPEN_ALERT_QUIET_MS = 6 * 3600_000;

interface SessionRow {
  sid: string;
  report_id: string;
  tenant_id: string;
  started_at: string;
  last_at: string;
  total_ms: number;
  sections: string;
  alerted_open: number;
  alerted_hot: number;
}

const fmtMin = (ms: number) => {
  const s = Math.round(ms / 1000);
  return s >= 60 ? `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s` : `${s}s`;
};

async function businessNameFor(env: TrackEnv, tenantId: string, reportId: string): Promise<string> {
  try {
    const obj = await env.STUDIO_REPORTS_BUCKET?.get(`tenants/${tenantId}/reports/${reportId}/report.redacted.json`);
    if (!obj) return reportId;
    const parsed = JSON.parse(await obj.text()) as { business?: { name?: string } };
    return clean(parsed.business?.name, 120) || reportId;
  } catch {
    return reportId;
  }
}

export async function handleTrack(request: Request, env: TrackEnv, origin: string, now = new Date()): Promise<Response> {
  const body = await readJsonBody(request, 8_000);
  if (!body) return json(400, { status: 'error', error: 'Bad beacon' }, origin);
  const claims = await verifyStudioToken(clean(body.token, 2000), env.STUDIO_SIGNING_SECRET, Math.floor(now.getTime() / 1000));
  if (!claims) return json(401, { status: 'error', error: 'Only private checkup links are recorded.' }, origin);
  const sid = clean(body.sid, 40);
  if (!SID.test(sid)) return json(400, { status: 'error', error: 'Bad session id' }, origin);
  if (!env.DB) return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': origin } });

  const events = Array.isArray(body.events) ? body.events.slice(0, 40) : [];
  const nowIso = now.toISOString();
  const existing = await env.DB.prepare('SELECT * FROM view_sessions WHERE sid = ?').bind(sid).first<SessionRow>();
  if (existing && existing.report_id !== claims.reportId) return json(409, { status: 'error', error: 'Session belongs to another report' }, origin);

  const sections: Record<string, number> = existing ? JSON.parse(existing.sections || '{}') : {};
  let added = 0;
  for (const ev of events) {
    if (!ev || typeof ev !== 'object') continue;
    const e = ev as Record<string, unknown>;
    if (e.t !== 'dwell') continue;
    const section = clean(e.section, 16);
    if (!(section in SECTION_LABELS)) continue;
    const ms = Math.min(Math.max(Number(e.ms) || 0, 0), 60_000); // one beacon can add at most 60s per event
    sections[section] = (sections[section] || 0) + ms;
    added += ms;
  }
  const total = (existing?.total_ms || 0) + added;

  if (!existing) {
    await env.DB.prepare(
      'INSERT INTO view_sessions (sid, report_id, tenant_id, started_at, last_at, total_ms, sections, alerted_open, alerted_hot) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0)'
    )
      .bind(sid, claims.reportId, claims.tenantId, nowIso, nowIso, total, JSON.stringify(sections))
      .run();
  } else {
    await env.DB.prepare('UPDATE view_sessions SET last_at = ?, total_ms = ?, sections = ? WHERE sid = ?')
      .bind(nowIso, total, JSON.stringify(sections), sid)
      .run();
  }

  const link = env.STUDIO_PUBLIC_URL ? `\nOpen the activity view: ${env.STUDIO_PUBLIC_URL.replace(/\/$/, '')}/pipeline/` : '';
  let alertedOpen = existing?.alerted_open === 1;
  let alertedHot = existing?.alerted_hot === 1;

  if (!alertedOpen) {
    const quietSince = new Date(now.getTime() - OPEN_ALERT_QUIET_MS).toISOString();
    const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM view_sessions WHERE report_id = ? AND alerted_open = 1 AND last_at > ?')
      .bind(claims.reportId, quietSince)
      .first<{ n: number }>();
    alertedOpen = true;
    if (!recent || Number(recent.n) === 0) {
      const biz = await businessNameFor(env, claims.tenantId, claims.reportId);
      await notify(env.NOTIFY, env.NOTIFY_FROM, env.NOTIFY_TO, `Opened: ${biz} is looking at their checkup`, `${biz} opened their private checkup at ${nowIso}.${link}`);
    }
    await env.DB.prepare('UPDATE view_sessions SET alerted_open = 1 WHERE sid = ?').bind(sid).run();
  }

  const hotSection = Object.entries(sections).find(([key, ms]) => key !== 'hero' && ms >= HOT_SECTION_MS && (key === 'rival' || key === 'plan' || key === 'claim'));
  if (!alertedHot && (total >= HOT_TOTAL_MS || hotSection)) {
    alertedHot = true;
    const biz = await businessNameFor(env, claims.tenantId, claims.reportId);
    const top = Object.entries(sections).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, ms]) => `${SECTION_LABELS[k]} (${fmtMin(ms)})`).join(', ');
    await notify(
      env.NOTIFY,
      env.NOTIFY_FROM,
      env.NOTIFY_TO,
      `Good time to call: ${biz} has spent ${fmtMin(total)} on their checkup`,
      `${biz} has spent ${fmtMin(total)} reading their checkup. Most time on: ${top}.${link}`
    );
    await env.DB.prepare('UPDATE view_sessions SET alerted_hot = 1 WHERE sid = ?').bind(sid).run();
  }

  return json(200, { ok: true }, origin);
}

/** Owner-only activity feed for the /pipeline/ page. Requires `Authorization: Bearer <ADMIN_KEY>`. */
export async function handleActivity(request: Request, env: TrackEnv & { DB?: D1Like }, origin: string): Promise<Response> {
  if (!isAdmin(request, env.ADMIN_KEY)) return json(401, { status: 'error', error: 'Owner key required' }, origin);
  if (!env.DB) return json(503, { status: 'unavailable', error: 'No database bound' }, origin);
  const sessions = await env.DB.prepare(
    'SELECT sid, report_id, tenant_id, started_at, last_at, total_ms, sections FROM view_sessions ORDER BY last_at DESC LIMIT 100'
  ).all();
  const inquiries = await env.DB.prepare(
    'SELECT id, kind, created_at, business, contact_name, email, phone, website, channel, source FROM inquiries ORDER BY created_at DESC LIMIT 100'
  ).all();
  return json(200, { sessions: sessions.results, inquiries: inquiries.results, sectionLabels: SECTION_LABELS }, origin);
}
