/* The Outreach Desk: prospects, the human review gate, drafting, approval, sending, replies.
   Authority (POLICIES.md section 4): the desk works at L0 to L2. It observes and prepares on its own;
   every email that reaches a business was approved by a person, word for word. The only actions it
   takes alone are protective ones: suppressing an opt-out or a bounce, stopping a sequence on any
   reply, and pausing all sending when deliverability signals go bad. */

import { clean, cleanMultiline, EMAIL_PATTERN, newId, notify, type D1Like, type EmailBindingLike, type FetchLike } from '../../studio-edge/src/http.ts';
import { aiClassifyReply, aiDraftMiddle, recordSpend, type AiClient, type AiEnv } from './ai.ts';
import { buildBookingReply, buildMime, buildQuickFixesReply, buildSequence, encodeHeader, legalFooter, toHtml, type Draft, type Sender } from './compose.ts';
import { checkSendingDomain, dailyCap, healthGate, type HealthGate } from './deliverability.ts';
import { domainOf, findingsFromReport, operatorFinding, sendableFindings, type CheckupReportLike, type Finding } from './evidence.ts';
import { Gmail, connectedMailbox, fromAddress, headerMap, kvGet, kvSet, plainBody, header, type GmailEnv, type GmailMessage } from './gmail.ts';
import { signStudioToken, signUnsubscribe, studioLink } from './links.ts';
import { isBlocked, lintMessage, type LintIssue } from './lint.ts';
import { actionFor, classifyByRules, stripQuoted, type ReplyIntent } from './replies.ts';
import { discoverPublishedEmails, fitScore, safePublicUrl, searchPlaces } from './sourcing.ts';
import { addBusinessDays, etParts, friendlyDate, inSendWindow, nextSendSlot, utcDay } from './time.ts';

export interface R2PutLike { put(key: string, value: string, opts?: { httpMetadata?: { contentType?: string } }): Promise<unknown> }

export interface DeskEnv extends AiEnv, GmailEnv {
  DB?: D1Like;
  NOTIFY?: EmailBindingLike;
  NOTIFY_FROM?: string;
  NOTIFY_TO?: string;
  OUTREACH_ADMIN_KEY?: string;
  OUTREACH_SIGNING_SECRET: string;
  STUDIO_SIGNING_SECRET?: string;
  STUDIO_PUBLIC_URL?: string;
  STUDIO_EDGE_URL?: string;
  STUDIO_REPORTS_BUCKET?: R2PutLike;
  PROSPECT_TENANT_ID?: string;
  LINK_TTL_DAYS?: string;
  OUTREACH_PUBLIC_URL?: string;
  CONSOLE_URL?: string;
  ALLOWED_ORIGIN?: string;
  SENDER_NAME?: string;
  SENDER_FIRST_NAME?: string;
  SENDER_COMPANY?: string;
  SENDER_CITY?: string;
  OUTREACH_REPLY_TO?: string;
  OUTREACH_SENDING_DOMAIN?: string;
  OUTREACH_DKIM_SELECTOR?: string;
  POSTAL_ADDRESS?: string;
  BOOKING_URL?: string;
  OUTREACH_DAILY_CEILING?: string;
  OUTREACH_PER_TICK?: string;
  SEND_PAUSED?: string;
  PRIORITY_VERTICALS?: string;
  GOOGLE_PLACES_API_KEY?: string;
  PLACES_COST_PER_CALL_USD?: string;
  PLACES_DAILY_BUDGET_USD?: string;
}

export interface Deps {
  fetcher: FetchLike;
  aiClient?: (apiKey: string) => AiClient;
  gmail?: Pick<Gmail, 'send' | 'thread' | 'search' | 'email'>;
}

export class DeskError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const ID = /^[a-z]+_[a-z0-9]{6,40}$/;
const STAGES = ['new', 'researched', 'ready', 'in_sequence', 'replied', 'booked', 'proposal', 'won', 'lost', 'paused', 'suppressed'] as const;
export type Stage = (typeof STAGES)[number];

export interface ProspectRow {
  id: string; created_at: string; updated_at: string; business: string; vertical: string; city: string | null; website: string | null; domain: string | null;
  phone: string | null; place_id: string | null; rating: number | null; review_count: number | null; first_name: string | null; email: string | null; email_source: string | null;
  stage: Stage; fit_score: number | null; fit_reasons: string; keyword: string | null; report_id: string | null; report_origin: string | null; report_collected_at: string | null;
  report_reviewed_at: string | null; report_reviewed_by: string | null; findings: string; link_expires_at: string | null; source: string; notes: string | null;
  snoozed_until: string | null; gmail_thread_id: string | null; last_rfc_message_id: string | null; last_reply_at: string | null;
}

export interface MessageRow {
  id: string; prospect_id: string; touch: 1 | 2 | 3; status: string; subject: string; body_text: string; cited: string; lint: string; author: string;
  ai_model: string | null; ai_cost_usd: number | null; created_at: string; approved_at: string | null; approved_by: string | null; send_after: string | null;
  sent_at: string | null; gmail_message_id: string | null; rfc_message_id: string | null; error: string | null;
}

const db = (env: DeskEnv): D1Like => {
  if (!env.DB) throw new DeskError(503, 'No database bound. Add the D1 binding "DB" and apply services/outreach/schema.sql.');
  return env.DB;
};
const iso = (d: Date | number) => new Date(d).toISOString();
const parse = <T>(s: string | null | undefined, fallback: T): T => {
  try { return s ? (JSON.parse(s) as T) : fallback; } catch { return fallback; }
};
const changes = (r: unknown) => Number((r as { meta?: { changes?: number } })?.meta?.changes ?? 0);

export function sender(env: DeskEnv): Sender {
  const name = env.SENDER_NAME || 'Christian Gregory';
  return { name, firstName: env.SENDER_FIRST_NAME || name.split(' ')[0], company: env.SENDER_COMPANY || 'Pimento Works', city: env.SENDER_CITY || 'Atlanta' };
}

export async function logEvent(env: DeskEnv, prospectId: string, type: string, detail = '', now = new Date()): Promise<void> {
  await db(env).prepare('INSERT INTO outreach_events (prospect_id, at, type, detail) VALUES (?, ?, ?, ?)').bind(prospectId, iso(now), type, clean(detail, 500)).run();
}

export async function getProspect(env: DeskEnv, id: string): Promise<ProspectRow> {
  if (!ID.test(id)) throw new DeskError(400, 'Bad prospect id.');
  const row = await db(env).prepare('SELECT * FROM outreach_prospects WHERE id = ?').bind(id).first<ProspectRow>();
  if (!row) throw new DeskError(404, 'No such prospect.');
  return row;
}

async function touch(env: DeskEnv, id: string, fields: Record<string, unknown>, now = new Date()): Promise<void> {
  const keys = Object.keys(fields);
  const sql = `UPDATE outreach_prospects SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`;
  await db(env).prepare(sql).bind(...keys.map((k) => fields[k] ?? null), iso(now), id).run();
}

/**
 * Owner alerts. Uses the send_email binding when there is one; otherwise sends a plain note from the connected
 * Gmail mailbox to NOTIFY_TO, so alerts work on domains whose mail is hosted by Google (no Email Routing needed).
 */
export async function alertOwner(env: DeskEnv, deps: Deps | undefined, subject: string, text: string): Promise<boolean> {
  if (await notify(env.NOTIFY, env.NOTIFY_FROM, env.NOTIFY_TO, subject, text).catch(() => false)) return true;
  const to = String(env.NOTIFY_TO || '').trim();
  if (!deps || !EMAIL_PATTERN.test(to)) return false;
  try {
    const gmail = deps.gmail || new Gmail(env, deps.fetcher);
    const from = gmail.email || (await connectedMailbox(env))?.email;
    if (!from) return false;
    const b64 = btoa(Array.from(new TextEncoder().encode(text), (c) => String.fromCharCode(c)).join('')).replace(/.{1,76}/g, '$&\r\n');
    const raw = [`From: ${encodeHeader('Outreach Desk')} <${from}>`, `To: <${to}>`, `Subject: ${encodeHeader(subject.replace(/[\r\n]+/g, ' '))}`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', b64].join('\r\n');
    await gmail.send(raw);
    return true;
  } catch {
    return false;
  }
}

/* ---------- Suppression ---------- */

export async function suppressionFor(env: DeskEnv, email?: string | null, domain?: string | null): Promise<{ key: string; reason: string } | null> {
  const keys = [email?.toLowerCase(), domain?.toLowerCase(), email ? email.toLowerCase().split('@')[1] : null].filter(Boolean) as string[];
  if (!keys.length) return null;
  const row = await db(env).prepare(`SELECT key, reason FROM outreach_suppressions WHERE key IN (${keys.map(() => '?').join(',')}) LIMIT 1`).bind(...keys).first<{ key: string; reason: string }>();
  return row || null;
}

export async function suppress(env: DeskEnv, rawKey: string, reason: string, source: string, now = new Date()): Promise<{ key: string; type: 'email' | 'domain'; prospectsStopped: number }> {
  const key = clean(rawKey, 200).toLowerCase().replace(/^mailto:/, '');
  const type: 'email' | 'domain' = key.includes('@') ? 'email' : 'domain';
  if (type === 'email' ? !EMAIL_PATTERN.test(key) : !/^[a-z0-9.-]+\.[a-z]{2,24}$/.test(key)) throw new DeskError(400, 'Give an email address or a domain.');
  await db(env).prepare('INSERT INTO outreach_suppressions (key, type, reason, source, added_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(key) DO NOTHING')
    .bind(key, type, clean(reason, 200) || 'Do not contact', clean(source, 40) || 'operator', iso(now)).run();
  const affected = await db(env).prepare(type === 'email' ? 'SELECT id FROM outreach_prospects WHERE lower(email) = ?' : 'SELECT id FROM outreach_prospects WHERE domain = ? OR lower(email) LIKE ?')
    .bind(...(type === 'email' ? [key] : [key, `%@${key}`])).all<{ id: string }>();
  for (const { id } of affected.results) {
    await db(env).prepare("UPDATE outreach_messages SET status = 'cancelled', error = 'Suppressed' WHERE prospect_id = ? AND status IN ('draft', 'approved')").bind(id).run();
    await touch(env, id, { stage: 'suppressed' }, now);
    await logEvent(env, id, 'suppressed', reason, now);
  }
  return { key, type, prospectsStopped: affected.results.length };
}

/* ---------- Prospects ---------- */

export interface NewProspect {
  business: string; vertical: string; city?: string; website?: string; phone?: string; placeId?: string; rating?: number; reviewCount?: number;
  firstName?: string; email?: string; emailSource?: string; keyword?: string; source?: string; notes?: string;
}

export async function createProspect(env: DeskEnv, input: NewProspect, now = new Date()): Promise<{ prospect: ProspectRow; created: boolean }> {
  const business = clean(input.business, 120);
  const vertical = clean(input.vertical, 40).toLowerCase();
  if (business.length < 2) throw new DeskError(400, 'Business name is required.');
  if (!vertical) throw new DeskError(400, 'Vertical is required (for example hvac, plumbing, dental).');
  const website = input.website ? safePublicUrl(clean(input.website, 300))?.toString() || null : null;
  if (input.website && !website) throw new DeskError(400, 'Website must be a public http(s) address.');
  const domain = domainOf(website);
  const email = clean(input.email, 200).toLowerCase() || null;
  if (email && !EMAIL_PATTERN.test(email)) throw new DeskError(400, 'That email address does not look right.');
  const placeId = clean(input.placeId, 200) || null;

  const dup = placeId
    ? await db(env).prepare('SELECT * FROM outreach_prospects WHERE place_id = ?').bind(placeId).first<ProspectRow>()
    : domain ? await db(env).prepare('SELECT * FROM outreach_prospects WHERE domain = ? LIMIT 1').bind(domain).first<ProspectRow>() : null;
  if (dup) return { prospect: dup, created: false };

  const suppressed = await suppressionFor(env, email, domain);
  const id = newId('pr');
  const fit = fitScore({ vertical, website, email, rating: input.rating ?? null, reviewCount: input.reviewCount ?? null, findings: [] }, priorityVerticals(env));
  await db(env).prepare(`INSERT INTO outreach_prospects (id, created_at, updated_at, business, vertical, city, website, domain, phone, place_id, rating, review_count, first_name, email, email_source, stage, fit_score, fit_reasons, keyword, source, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(id, iso(now), iso(now), business, vertical, clean(input.city, 80) || null, website, domain || null, clean(input.phone, 40) || null, placeId,
      typeof input.rating === 'number' ? input.rating : null, typeof input.reviewCount === 'number' ? Math.round(input.reviewCount) : null,
      clean(input.firstName, 40) || null, email, email ? clean(input.emailSource, 200) || 'entered by operator' : null,
      suppressed ? 'suppressed' : 'new', fit.score, JSON.stringify(fit.reasons), clean(input.keyword, 80) || null, clean(input.source, 20) || 'manual', cleanMultiline(input.notes, 1000) || null)
    .run();
  await logEvent(env, id, 'created', suppressed ? `On the do-not-contact list (${suppressed.reason})` : `Source: ${clean(input.source, 20) || 'manual'}`, now);
  return { prospect: await getProspect(env, id), created: true };
}

const priorityVerticals = (env: DeskEnv) => (env.PRIORITY_VERTICALS || 'hvac,plumbing,electrical,roofing').split(',').map((s) => s.trim()).filter(Boolean);

export async function updateProspect(env: DeskEnv, id: string, input: Record<string, unknown>, now = new Date()): Promise<ProspectRow> {
  const p = await getProspect(env, id);
  const fields: Record<string, unknown> = {};
  if ('firstName' in input) fields.first_name = clean(input.firstName, 40) || null;
  if ('email' in input) {
    const email = clean(input.email, 200).toLowerCase();
    if (email && !EMAIL_PATTERN.test(email)) throw new DeskError(400, 'That email address does not look right.');
    fields.email = email || null;
    fields.email_source = email ? clean(input.emailSource, 200) || 'entered by operator' : null;
    const sup = await suppressionFor(env, email, p.domain);
    if (sup) fields.stage = 'suppressed';
  }
  if ('notes' in input) fields.notes = cleanMultiline(input.notes, 2000) || null;
  if ('keyword' in input) fields.keyword = clean(input.keyword, 80) || null;
  if ('snoozedUntil' in input) fields.snoozed_until = input.snoozedUntil && Number.isFinite(Date.parse(String(input.snoozedUntil))) ? iso(Date.parse(String(input.snoozedUntil))) : null;
  if ('stage' in input) {
    const stage = String(input.stage) as Stage;
    if (!['booked', 'proposal', 'won', 'lost', 'paused', 'ready', 'replied'].includes(stage)) throw new DeskError(400, 'That stage cannot be set by hand.');
    if (stage === 'ready' && !p.report_reviewed_at) throw new DeskError(409, 'Review the checkup before marking ready.');
    if (p.stage === 'suppressed') throw new DeskError(409, 'This business is on the do-not-contact list.');
    fields.stage = stage;
    if (['booked', 'proposal', 'won', 'lost', 'paused'].includes(stage)) {
      await db(env).prepare("UPDATE outreach_messages SET status = 'cancelled', error = ? WHERE prospect_id = ? AND status IN ('draft', 'approved')").bind(`Stage set to ${stage}`, id).run();
    }
  }
  if (!Object.keys(fields).length) return p;
  await touch(env, id, fields, now);
  await logEvent(env, id, 'updated', Object.keys(fields).join(', '), now);
  return getProspect(env, id);
}

/** Stores a reviewed-or-not CheckupReport and extracts findings. Demo reports are kept but can never be sent. */
export async function attachReport(env: DeskEnv, id: string, report: CheckupReportLike, now = new Date()): Promise<{ prospect: ProspectRow; findings: Finding[]; uploaded: boolean }> {
  const p = await getProspect(env, id);
  if (!report || report.schemaVersion !== '1.0.0' || !report.business?.name) throw new DeskError(400, 'Expected a CheckupReport v1.0.0 (from npm run collect).');
  if (report.dataOrigin !== 'observed' && report.dataOrigin !== 'demo') throw new DeskError(400, 'Report must say dataOrigin observed or demo.');
  const reportId = clean(report.runId, 64).replace(/[^a-zA-Z0-9_-]/g, '_') || newId('rep');
  const findings = findingsFromReport(report);
  let uploaded = false;
  if (env.STUDIO_REPORTS_BUCKET && report.dataOrigin === 'observed') {
    const key = `tenants/${env.PROSPECT_TENANT_ID || 'prospects'}/reports/${reportId}/report.redacted.json`;
    await env.STUDIO_REPORTS_BUCKET.put(key, JSON.stringify(report), { httpMetadata: { contentType: 'application/json' } });
    uploaded = true;
  }
  const fit = fitScore({ vertical: p.vertical, website: p.website, email: p.email, rating: p.rating, reviewCount: p.review_count, findings }, priorityVerticals(env));
  await touch(env, id, {
    report_id: reportId, report_origin: report.dataOrigin, report_collected_at: report.collectedAt || null, report_reviewed_at: null, report_reviewed_by: null,
    findings: JSON.stringify(findings), fit_score: fit.score, fit_reasons: JSON.stringify(fit.reasons), keyword: p.keyword || report.business.primaryKeyword || null,
    stage: p.stage === 'suppressed' ? 'suppressed' : 'researched'
  }, now);
  await db(env).prepare("UPDATE outreach_messages SET status = 'cancelled', error = 'New checkup attached' WHERE prospect_id = ? AND status = 'draft'").bind(id).run();
  await logEvent(env, id, 'report_attached', `${report.dataOrigin} report ${reportId}: ${findings.length} findings${uploaded ? ', uploaded to private R2' : ''}`, now);
  return { prospect: await getProspect(env, id), findings, uploaded };
}

export async function addOperatorFinding(env: DeskEnv, id: string, input: Record<string, unknown>, now = new Date()): Promise<Finding> {
  const p = await getProspect(env, id);
  const f = operatorFinding({ sentence: String(input.sentence || ''), checkYourself: String(input.checkYourself || ''), fix: String(input.fix || ''), method: String(input.method || ''), observedAt: String(input.observedAt || ''), severity: Number(input.severity) });
  if ('error' in f) throw new DeskError(400, f.error);
  const findings = parse<Finding[]>(p.findings, []).filter((x) => x.id !== f.id);
  findings.push(f);
  findings.sort((a, b) => b.severity - a.severity);
  await touch(env, id, { findings: JSON.stringify(findings), report_reviewed_at: null, stage: p.stage === 'ready' ? 'researched' : p.stage }, now);
  await logEvent(env, id, 'finding_added', f.sentence, now);
  return f;
}

/** The human redaction and fact-check gate (POLICIES.md 3.3). Nothing can be drafted for sending before it. */
export async function markReviewed(env: DeskEnv, id: string, by: string, now = new Date()): Promise<ProspectRow> {
  const p = await getProspect(env, id);
  if (p.stage === 'suppressed') throw new DeskError(409, 'This business is on the do-not-contact list.');
  const findings = parse<Finding[]>(p.findings, []);
  if (!sendableFindings(findings).length) throw new DeskError(409, p.report_origin === 'demo' ? 'This is a Demo Data report. Run a live checkup first.' : 'No observed findings to review.');
  await touch(env, id, { report_reviewed_at: iso(now), report_reviewed_by: clean(by, 80) || 'operator', stage: ['new', 'researched'].includes(p.stage) ? 'ready' : p.stage }, now);
  await logEvent(env, id, 'reviewed', `Checkup fact-checked by ${clean(by, 80) || 'operator'}`, now);
  return getProspect(env, id);
}

export async function findContact(env: DeskEnv, id: string, deps: Deps, now = new Date()) {
  const p = await getProspect(env, id);
  if (!p.website) throw new DeskError(409, 'No website on file.');
  const found = await discoverPublishedEmails(p.website, deps.fetcher);
  await logEvent(env, id, 'contact_search', found.emails.length ? `Found ${found.emails.map((e) => e.email).join(', ')}` : found.note || 'No published email found', now);
  return found;
}

/* ---------- Drafting ---------- */

function hostOf(url?: string): string {
  try { return new URL(url || '').hostname; } catch { return ''; }
}
const linkHost = (env: DeskEnv) => hostOf(env.STUDIO_PUBLIC_URL);

function extraNumbers(expiresMs: number): string[] {
  const p = etParts(expiresMs);
  return [String(Number(p.date.slice(8, 10)))];
}

function lintDraft(env: DeskEnv, d: { subject: string; body: string; citedIds: string[] }, findings: Finding[], expiresMs: number, isReply = false): LintIssue[] {
  return lintMessage({
    subject: isReply ? 'Re: reply' : d.subject,
    body: d.body,
    citedIds: d.citedIds,
    findings,
    allowedLinkHosts: [linkHost(env), ...(isReply ? [hostOf(env.BOOKING_URL)] : [])].filter(Boolean),
    extraNumbers: [...extraNumbers(expiresMs), ...findings.flatMap((f) => [...f.fix.matchAll(/\d+(?:\.\d+)?/g)].map((m) => m[0]))],
    requireCitation: !isReply
  });
}

export interface DraftResult {
  messages: Array<MessageRow & { lintIssues: LintIssue[] }>;
  author: 'ai' | 'template';
  aiNote?: string;
}

export async function draftSequence(env: DeskEnv, id: string, opts: { useAi?: boolean }, deps: Deps, now = new Date()): Promise<DraftResult> {
  const p = await getProspect(env, id);
  if (p.stage === 'suppressed') throw new DeskError(409, 'This business is on the do-not-contact list.');
  const sup = await suppressionFor(env, p.email, p.domain);
  if (sup) throw new DeskError(409, `On the do-not-contact list: ${sup.reason}`);
  if (!p.email) throw new DeskError(409, 'No email on file. Use "Find published email" or add one you were given.');
  if (!p.report_reviewed_at) throw new DeskError(409, 'Fact-check the checkup first (Review gate).');
  if (['in_sequence', 'replied', 'booked', 'proposal', 'won'].includes(p.stage)) throw new DeskError(409, `Already ${p.stage.replace('_', ' ')}.`);
  const findings = sendableFindings(parse<Finding[]>(p.findings, []));
  if (!findings.length) throw new DeskError(409, 'No observed findings. Demo Data and missing data are never sent.');
  if (!env.STUDIO_SIGNING_SECRET || !env.STUDIO_PUBLIC_URL || !env.STUDIO_EDGE_URL) throw new DeskError(503, 'Set STUDIO_SIGNING_SECRET, STUDIO_PUBLIC_URL and STUDIO_EDGE_URL so the private checkup link can be made.');
  if (!p.report_id) throw new DeskError(409, 'No checkup report attached.');

  const ttlDays = Math.min(45, Math.max(7, Number(env.LINK_TTL_DAYS || 21)));
  const expiresMs = now.getTime() + ttlDays * 86400_000;
  const token = await signStudioToken(env.PROSPECT_TENANT_ID || 'prospects', p.report_id, Math.floor(expiresMs / 1000), env.STUDIO_SIGNING_SECRET);
  const url = studioLink(env.STUDIO_PUBLIC_URL, env.STUDIO_EDGE_URL, token);
  const expiresOn = friendlyDate(expiresMs);
  const s = sender(env);
  const copyTarget = { id: p.id, business: p.business, firstName: p.first_name };

  let drafts: Draft[] = buildSequence(copyTarget, findings, url, expiresOn, s);
  let author: 'ai' | 'template' = 'template';
  let aiNote: string | undefined;
  let aiModel: string | null = null;
  let aiCost: number | null = null;
  if (opts.useAi) {
    const ai = await aiDraftMiddle(env, { business: p.business, vertical: p.vertical, city: p.city, findings }, deps.aiClient, now);
    if (ai.status === 'ok') {
      const aiDrafts = buildSequence(copyTarget, findings, url, expiresOn, s, ai.middle);
      const issues = lintDraft(env, aiDrafts[0], findings, expiresMs);
      aiCost = ai.costUsd;
      if (isBlocked(issues)) {
        aiNote = `AI draft failed the claim check (${issues.filter((i) => i.severity === 'block').map((i) => i.code).join(', ')}), so the template was used.`;
      } else {
        drafts = aiDrafts;
        author = 'ai';
        aiModel = ai.model;
      }
    } else aiNote = ai.reason;
  }

  await db(env).prepare("UPDATE outreach_messages SET status = 'cancelled', error = 'Redrafted' WHERE prospect_id = ? AND status = 'draft'").bind(id).run();
  for (const d of drafts) {
    const issues = lintDraft(env, d, findings, expiresMs);
    await db(env).prepare(`INSERT INTO outreach_messages (id, prospect_id, touch, status, subject, body_text, cited, lint, author, ai_model, ai_cost_usd, created_at)
      VALUES (?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(newId('msg'), id, d.touch, d.subject, d.body, JSON.stringify(d.citedIds), JSON.stringify(issues), d.touch === 1 ? author : 'template', d.touch === 1 ? aiModel : null, d.touch === 1 ? aiCost : null, iso(now))
      .run();
  }
  await touch(env, id, { link_expires_at: iso(expiresMs) }, now);
  await logEvent(env, id, 'drafted', `${author === 'ai' ? 'AI-assisted' : 'Template'} 3-touch sequence${aiNote ? `. ${aiNote}` : ''}`, now);
  return { messages: await messagesFor(env, id), author, aiNote };
}

export async function messagesFor(env: DeskEnv, id: string): Promise<Array<MessageRow & { lintIssues: LintIssue[] }>> {
  const rows = await db(env).prepare("SELECT * FROM outreach_messages WHERE prospect_id = ? AND status != 'cancelled' ORDER BY touch").bind(id).all<MessageRow>();
  return rows.results.map((m) => ({ ...m, lintIssues: parse<LintIssue[]>(m.lint, []) }));
}

export async function editDraft(env: DeskEnv, messageId: string, input: { subject?: unknown; body?: unknown }, now = new Date()): Promise<MessageRow & { lintIssues: LintIssue[] }> {
  if (!ID.test(messageId)) throw new DeskError(400, 'Bad message id.');
  const m = await db(env).prepare('SELECT * FROM outreach_messages WHERE id = ?').bind(messageId).first<MessageRow>();
  if (!m) throw new DeskError(404, 'No such message.');
  if (m.status !== 'draft') throw new DeskError(409, 'Only drafts can be edited. Cancel and redraft an approved sequence.');
  const p = await getProspect(env, m.prospect_id);
  const subject = clean(input.subject ?? m.subject, 120);
  const body = cleanMultiline(input.body ?? m.body_text, 4000);
  const issues = lintDraft(env, { subject, body, citedIds: parse<string[]>(m.cited, []) }, sendableFindings(parse<Finding[]>(p.findings, [])), Date.parse(p.link_expires_at || iso(now)));
  await db(env).prepare("UPDATE outreach_messages SET subject = ?, body_text = ?, lint = ?, author = 'human' WHERE id = ?").bind(subject, body, JSON.stringify(issues), messageId).run();
  await logEvent(env, m.prospect_id, 'edited', `Touch ${m.touch} edited by hand`, now);
  return { ...m, subject, body_text: body, author: 'human', lint: JSON.stringify(issues), lintIssues: issues };
}

/** One human approval covers the exact words of all three touches. Any reply stops the rest. */
export async function approveSequence(env: DeskEnv, id: string, by: string, now = new Date()): Promise<{ firstSendAt: string; messages: MessageRow[] }> {
  const p = await getProspect(env, id);
  const sup = await suppressionFor(env, p.email, p.domain);
  if (sup || p.stage === 'suppressed') throw new DeskError(409, 'This business is on the do-not-contact list.');
  if (!p.report_reviewed_at) throw new DeskError(409, 'Fact-check the checkup first.');
  const drafts = (await messagesFor(env, id)).filter((m) => m.status === 'draft');
  if (!drafts.length || drafts[0].touch !== 1) throw new DeskError(409, 'Nothing to approve. Draft the sequence first.');
  const findings = sendableFindings(parse<Finding[]>(p.findings, []));
  const expiresMs = Date.parse(p.link_expires_at || '');
  if (!Number.isFinite(expiresMs) || expiresMs < now.getTime() + 3 * 86400_000) throw new DeskError(409, 'The checkup link expires too soon. Redraft to make a fresh link.');
  for (const d of drafts) {
    const issues = lintDraft(env, { subject: d.subject, body: d.body_text, citedIds: parse<string[]>(d.cited, []) }, findings, expiresMs);
    if (isBlocked(issues)) throw new DeskError(422, `Touch ${d.touch} fails the claim check: ${issues.filter((i) => i.severity === 'block').map((i) => i.message).join(' ')}`);
  }
  const first = nextSendSlot(now.getTime(), p.id);
  for (const d of drafts) {
    await db(env).prepare("UPDATE outreach_messages SET status = 'approved', approved_at = ?, approved_by = ?, send_after = ? WHERE id = ? AND status = 'draft'")
      .bind(iso(now), clean(by, 80) || 'operator', d.touch === 1 ? iso(first) : null, d.id).run();
  }
  await touch(env, id, { stage: 'in_sequence' }, now);
  await logEvent(env, id, 'approved', `Sequence approved by ${clean(by, 80) || 'operator'}; touch 1 at ${iso(first)}`, now);
  return { firstSendAt: iso(first), messages: await messagesFor(env, id) };
}

export async function stopSequence(env: DeskEnv, id: string, reason: string, now = new Date()): Promise<number> {
  const r = await db(env).prepare("UPDATE outreach_messages SET status = 'cancelled', error = ? WHERE prospect_id = ? AND status IN ('draft', 'approved')").bind(clean(reason, 200), id).run();
  await logEvent(env, id, 'stopped', reason, now);
  return changes(r);
}

/* ---------- Health and sending ---------- */

export async function healthStats(env: DeskEnv, now = new Date()): Promise<HealthGate & { sentToday: number; cap: number; paused: boolean; pausedReason?: string }> {
  const since = iso(now.getTime() - 30 * 86400_000);
  const sent = await db(env).prepare("SELECT COUNT(*) AS n FROM outreach_messages WHERE status = 'sent' AND sent_at >= ?").bind(since).first<{ n: number }>();
  const intents = await db(env).prepare('SELECT intent, COUNT(*) AS n FROM outreach_replies WHERE received_at >= ? GROUP BY intent').bind(since).all<{ intent: string; n: number }>();
  const by = Object.fromEntries(intents.results.map((r) => [r.intent, Number(r.n)]));
  const gate = healthGate({ sent: Number(sent?.n || 0), bounced: by.bounce || 0, optOuts: by.opt_out || 0, hostile: by.hostile || 0 });
  const dayStart = etDayStartIso(now);
  const today = await db(env).prepare("SELECT COUNT(*) AS n FROM outreach_messages WHERE status IN ('sent', 'sending') AND sent_at >= ?").bind(dayStart).first<{ n: number }>();
  let warm = await kvGet(db(env), 'warmup:start');
  if (!warm) { warm = iso(now); await kvSet(db(env), 'warmup:start', warm, now); }
  const cap = dailyCap(warm, now.getTime(), Number(env.OUTREACH_DAILY_CEILING || 30));
  const paused = ['1', 'true', 'yes'].includes(String(env.SEND_PAUSED || '').trim().toLowerCase());
  return { ...gate, sentToday: Number(today?.n || 0), cap, paused, pausedReason: paused ? 'SEND_PAUSED is on.' : undefined };
}

function etDayStartIso(now: Date): string {
  // Start of the Eastern day, approximated by walking back to Eastern midnight.
  const p = etParts(now.getTime());
  return iso(now.getTime() - p.minutes * 60_000 - now.getUTCSeconds() * 1000);
}

export interface SendReport { sent: string[]; deferred: string[]; failed: Array<{ id: string; error: string }>; skipped?: string }

export async function sendDue(env: DeskEnv, deps: Deps, now = new Date()): Promise<SendReport> {
  const report: SendReport = { sent: [], deferred: [], failed: [] };
  const health = await healthStats(env, now);
  if (health.paused) return { ...report, skipped: health.pausedReason };
  if (!health.ok) {
    const key = `alert:health:${utcDay(now.getTime())}`;
    if (!(await kvGet(db(env), key))) {
      await kvSet(db(env), key, '1', now);
      await alertOwner(env, deps, 'Outreach paused: deliverability', `Sending is paused.\n\n${health.reasons.join('\n')}`);
    }
    return { ...report, skipped: health.reasons.join(' ') };
  }
  if (!env.POSTAL_ADDRESS || !env.OUTREACH_PUBLIC_URL) return { ...report, skipped: 'Set POSTAL_ADDRESS and OUTREACH_PUBLIC_URL. Every email needs a postal address and a working unsubscribe link.' };
  const room = Math.min(health.cap - health.sentToday, Number(env.OUTREACH_PER_TICK || 3));
  if (room <= 0) return { ...report, skipped: `Daily cap of ${health.cap} reached.` };
  if (!inSendWindow(now.getTime())) return { ...report, skipped: 'Outside send window.' };

  const due = await db(env).prepare("SELECT * FROM outreach_messages WHERE status = 'approved' AND send_after IS NOT NULL AND send_after <= ? ORDER BY send_after LIMIT ?").bind(iso(now), room).all<MessageRow>();
  if (!due.results.length) return report;
  const gmail = deps.gmail || new Gmail(env, deps.fetcher);
  const mailbox = await connectedMailbox(env);
  if (!deps.gmail && !mailbox) return { ...report, skipped: 'Gmail is not connected.' };

  for (const m of due.results) {
    const claim = await db(env).prepare("UPDATE outreach_messages SET status = 'sending', sent_at = ? WHERE id = ? AND status = 'approved'").bind(iso(now), m.id).run();
    if (changes(claim) !== 1) continue;
    try {
      const p = await getProspect(env, m.prospect_id);
      const fail = async (why: string, status = 'cancelled') => {
        await db(env).prepare('UPDATE outreach_messages SET status = ?, error = ?, sent_at = NULL WHERE id = ?').bind(status, why, m.id).run();
        await logEvent(env, p.id, 'send_blocked', `Touch ${m.touch}: ${why}`, now);
        report.failed.push({ id: m.id, error: why });
      };
      if (p.stage !== 'in_sequence') { await fail(`Stage is ${p.stage}`); continue; }
      if (!p.email) { await fail('No email on file'); continue; }
      const sup = await suppressionFor(env, p.email, p.domain);
      if (sup) { await fail(`Suppressed: ${sup.reason}`); continue; }
      if (p.snoozed_until && Date.parse(p.snoozed_until) > now.getTime()) {
        await db(env).prepare("UPDATE outreach_messages SET status = 'approved', sent_at = NULL, send_after = ? WHERE id = ?").bind(iso(nextSendSlot(Date.parse(p.snoozed_until), p.id)), m.id).run();
        report.deferred.push(m.id);
        continue;
      }
      const expiresMs = Date.parse(p.link_expires_at || '');
      if (!Number.isFinite(expiresMs) || expiresMs < now.getTime() + 86400_000) { await fail('Checkup link expires within a day'); continue; }
      const findings = sendableFindings(parse<Finding[]>(p.findings, []));
      const issues = lintDraft(env, { subject: m.subject, body: m.body_text, citedIds: parse<string[]>(m.cited, []) }, findings, expiresMs);
      if (isBlocked(issues)) { await fail(`Claim check failed at send time: ${issues.filter((i) => i.severity === 'block').map((i) => i.code).join(', ')}`); continue; }

      const unsub = `${env.OUTREACH_PUBLIC_URL.replace(/\/$/, '')}/u/${await signUnsubscribe(p.id, env.OUTREACH_SIGNING_SECRET)}`;
      const text = `${m.body_text}\n\n${legalFooter(sender(env).company, env.POSTAL_ADDRESS, unsub)}`;
      const fromEmail = gmail.email || mailbox?.email || '';
      const mime = buildMime({
        fromName: sender(env).name,
        fromEmail,
        to: p.email,
        replyTo: env.OUTREACH_REPLY_TO,
        subject: m.subject,
        text,
        html: toHtml(text),
        unsubscribeUrl: unsub,
        unsubscribeMailto: env.OUTREACH_REPLY_TO || fromEmail,
        inReplyTo: m.touch > 1 ? p.last_rfc_message_id || undefined : undefined,
        references: m.touch > 1 ? p.last_rfc_message_id || undefined : undefined,
        prospectRef: `${p.id}/t${m.touch}`
      });
      const sent = await gmail.send(mime, m.touch > 1 ? p.gmail_thread_id || undefined : undefined);
      await db(env).prepare("UPDATE outreach_messages SET status = 'sent', sent_at = ?, gmail_message_id = ?, rfc_message_id = ?, error = NULL WHERE id = ?").bind(iso(now), sent.id, sent.rfcMessageId, m.id).run();
      await touch(env, p.id, { gmail_thread_id: sent.threadId || p.gmail_thread_id, last_rfc_message_id: sent.rfcMessageId || p.last_rfc_message_id }, now);
      if (m.touch < 3) {
        const gap = m.touch === 1 ? 3 : 5;
        await db(env).prepare("UPDATE outreach_messages SET send_after = ? WHERE prospect_id = ? AND touch = ? AND status = 'approved'")
          .bind(iso(nextSendSlot(addBusinessDays(now.getTime(), gap), p.id)), p.id, m.touch + 1).run();
      }
      await logEvent(env, p.id, 'sent', `Touch ${m.touch}: ${m.subject}`, now);
      report.sent.push(m.id);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Send failed';
      await db(env).prepare("UPDATE outreach_messages SET status = 'failed', error = ?, sent_at = NULL WHERE id = ?").bind(clean(msg, 300), m.id).run();
      report.failed.push({ id: m.id, error: msg });
    }
  }
  return report;
}

/* ---------- Replies ---------- */

async function recordReply(env: DeskEnv, p: ProspectRow, msgId: string, receivedAt: Date, intent: ReplyIntent, confidence: number, classifier: string, snippet: string, now: Date, returnDate?: string, deps?: Deps): Promise<boolean> {
  const exists = await db(env).prepare('SELECT id FROM outreach_replies WHERE id = ?').bind(msgId).first();
  if (exists) return false;
  const s = sender(env);
  const findings = sendableFindings(parse<Finding[]>(p.findings, []));
  let draft: Draft | null = null;
  if (intent === 'wants_fixes' && findings.length) draft = buildQuickFixesReply({ id: p.id, business: p.business, firstName: p.first_name }, findings, s);
  if (intent === 'wants_call' && env.BOOKING_URL) draft = buildBookingReply({ id: p.id, business: p.business, firstName: p.first_name }, env.BOOKING_URL, s);
  await db(env).prepare('INSERT INTO outreach_replies (id, prospect_id, received_at, intent, confidence, classifier, snippet, draft_body, draft_cited) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(msgId, p.id, iso(receivedAt), intent, confidence, classifier, clean(snippet, 400), draft?.body || null, JSON.stringify(draft?.citedIds || [])).run();

  const act = actionFor(intent);
  if (act.suppress && p.email) {
    await suppress(env, intent === 'bounce' ? p.email : p.email, act.label, intent === 'bounce' ? 'bounce' : 'reply', now);
  }
  if (intent === 'auto_reply') {
    const back = returnDate ? Date.parse(`${returnDate}T12:00:00Z`) : addBusinessDays(now.getTime(), 5);
    await db(env).prepare("UPDATE outreach_messages SET send_after = ? WHERE prospect_id = ? AND status = 'approved' AND send_after IS NOT NULL AND send_after < ?")
      .bind(iso(nextSendSlot(back, p.id)), p.id, iso(back)).run();
  } else if (act.stopSequence) {
    await db(env).prepare("UPDATE outreach_messages SET status = 'cancelled', error = ? WHERE prospect_id = ? AND status IN ('draft', 'approved')").bind(`Reply: ${intent}`, p.id).run();
  }
  if (act.stage && !act.suppress) await touch(env, p.id, { stage: act.stage, last_reply_at: iso(receivedAt) }, now);
  else await touch(env, p.id, { last_reply_at: iso(receivedAt) }, now);
  await logEvent(env, p.id, `reply_${intent}`, `${act.label} "${clean(snippet, 160)}"`, now);
  if (['wants_fixes', 'wants_call', 'question', 'wrong_person', 'hostile', 'unclear'].includes(intent)) {
    await alertOwner(env, deps, `${p.business} replied: ${intent.replace(/_/g, ' ')}`, `${act.label}\n\n"${clean(snippet, 400)}"\n\nOpen the Outreach Desk to answer.`);
  }
  return true;
}

export async function syncReplies(env: DeskEnv, deps: Deps, now = new Date()): Promise<{ checked: number; recorded: number; errors: string[] }> {
  const out = { checked: 0, recorded: 0, errors: [] as string[] };
  const gmail = deps.gmail || new Gmail(env, deps.fetcher);
  if (!deps.gmail && !(await connectedMailbox(env))) return { ...out, errors: ['Gmail is not connected.'] };
  const since = iso(now.getTime() - 45 * 86400_000);
  const rows = await db(env).prepare("SELECT * FROM outreach_prospects WHERE gmail_thread_id IS NOT NULL AND updated_at >= ? AND stage IN ('in_sequence', 'replied', 'booked', 'proposal', 'paused') LIMIT 60").bind(since).all<ProspectRow>();
  const own = new Set([gmail.email, env.OUTREACH_REPLY_TO].filter(Boolean).map((e) => String(e).toLowerCase()));
  for (const p of rows.results) {
    out.checked++;
    try {
      const thread = await gmail.thread(p.gmail_thread_id as string);
      for (const m of thread.messages || []) {
        const from = fromAddress(m);
        if (!from || own.has(from) || (m.labelIds || []).includes('SENT')) continue;
        if (await db(env).prepare('SELECT id FROM outreach_replies WHERE id = ?').bind(m.id).first()) continue;
        const body = plainBody(m);
        let c = classifyByRules({ from, subject: header(m, 'subject'), body, headers: headerMap(m) }, now);
        if ((c.intent === 'unclear' || c.intent === 'question') && env.ANTHROPIC_API_KEY) {
          const ai = await aiClassifyReply(env, stripQuoted(body), deps.aiClient, now);
          if (ai.status === 'ok' && ai.confidence >= 0.6) c = { intent: ai.intent, confidence: ai.confidence, classifier: 'ai' };
        }
        const when = new Date(Number(m.internalDate) || now.getTime());
        if (await recordReply(env, p, m.id, when, c.intent, c.confidence, c.classifier, stripQuoted(body) || m.snippet || '', now, c.returnDate, deps)) out.recorded++;
      }
    } catch (err) {
      out.errors.push(`${p.business}: ${err instanceof Error ? err.message : 'thread read failed'}`);
    }
  }
  // Bounces arrive in new threads from the mail system, not in ours.
  try {
    const bounces: GmailMessage[] = await gmail.search('from:(mailer-daemon OR postmaster) newer_than:4d', 20);
    for (const b of bounces) {
      if (await db(env).prepare('SELECT id FROM outreach_replies WHERE id = ?').bind(b.id).first()) continue;
      const h = headerMap(b);
      const text = `${h['x-failed-recipients'] || ''}\n${plainBody(b)}`.toLowerCase();
      const emails = [...new Set([...text.matchAll(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,24}/g)].map((x) => x[0]))];
      for (const e of emails.slice(0, 5)) {
        const p = await db(env).prepare('SELECT * FROM outreach_prospects WHERE lower(email) = ?').bind(e).first<ProspectRow>();
        if (p && (await recordReply(env, p, b.id, new Date(Number(b.internalDate) || now.getTime()), 'bounce', 0.99, 'rules', `Delivery failed to ${e}`, now, undefined, deps))) { out.recorded++; break; }
      }
    }
  } catch (err) {
    out.errors.push(`Bounce check: ${err instanceof Error ? err.message : 'failed'}`);
  }
  await kvSet(db(env), 'sync:last', iso(now), now);
  return out;
}

/** Sends a reply draft the operator has read and approved (possibly edited), inside the prospect's thread. */
export async function sendApprovedReply(env: DeskEnv, replyId: string, input: { body?: unknown; by?: unknown }, deps: Deps, now = new Date()): Promise<{ sent: boolean }> {
  const r = await db(env).prepare('SELECT * FROM outreach_replies WHERE id = ?').bind(clean(replyId, 80)).first<{ id: string; prospect_id: string; draft_body: string | null; draft_cited: string; reply_sent_at: string | null }>();
  if (!r) throw new DeskError(404, 'No such reply.');
  if (r.reply_sent_at) throw new DeskError(409, 'Already answered.');
  const p = await getProspect(env, r.prospect_id);
  if (!p.email || !p.gmail_thread_id) throw new DeskError(409, 'No thread to answer in.');
  if (await suppressionFor(env, p.email, p.domain)) throw new DeskError(409, 'This business is on the do-not-contact list.');
  if (!env.POSTAL_ADDRESS || !env.OUTREACH_PUBLIC_URL) throw new DeskError(503, 'Set POSTAL_ADDRESS and OUTREACH_PUBLIC_URL first.');
  const body = cleanMultiline(input.body ?? r.draft_body, 4000);
  if (!body) throw new DeskError(400, 'Write the reply first.');
  const findings = sendableFindings(parse<Finding[]>(p.findings, []));
  const issues = lintDraft(env, { subject: '', body, citedIds: parse<string[]>(r.draft_cited, []) }, findings, Date.parse(p.link_expires_at || iso(now)), true);
  if (isBlocked(issues)) throw new DeskError(422, issues.filter((i) => i.severity === 'block').map((i) => i.message).join(' '));
  const first = await db(env).prepare("SELECT subject FROM outreach_messages WHERE prospect_id = ? AND touch = 1 AND status = 'sent'").bind(p.id).first<{ subject: string }>();
  const gmail = deps.gmail || new Gmail(env, deps.fetcher);
  const unsub = `${env.OUTREACH_PUBLIC_URL.replace(/\/$/, '')}/u/${await signUnsubscribe(p.id, env.OUTREACH_SIGNING_SECRET)}`;
  const text = `${body}\n\n${legalFooter(sender(env).company, env.POSTAL_ADDRESS, unsub)}`;
  const sent = await gmail.send(buildMime({
    fromName: sender(env).name, fromEmail: gmail.email || (await connectedMailbox(env))?.email || '', to: p.email, replyTo: env.OUTREACH_REPLY_TO,
    subject: `Re: ${first?.subject || p.business}`, text, html: toHtml(text), unsubscribeUrl: unsub, unsubscribeMailto: env.OUTREACH_REPLY_TO,
    inReplyTo: p.last_rfc_message_id || undefined, references: p.last_rfc_message_id || undefined, prospectRef: `${p.id}/reply`
  }), p.gmail_thread_id);
  await db(env).prepare('UPDATE outreach_replies SET reply_sent_at = ?, handled_at = ? WHERE id = ?').bind(iso(now), iso(now), r.id).run();
  await touch(env, p.id, { last_rfc_message_id: sent.rfcMessageId || p.last_rfc_message_id }, now);
  await logEvent(env, p.id, 'reply_sent', `Approved by ${clean(input.by, 80) || 'operator'}`, now);
  return { sent: true };
}

export async function markReplyHandled(env: DeskEnv, replyId: string, now = new Date()): Promise<void> {
  await db(env).prepare('UPDATE outreach_replies SET handled_at = ? WHERE id = ?').bind(iso(now), clean(replyId, 80)).run();
}

/* ---------- Sourcing ---------- */

export async function sourceFromPlaces(env: DeskEnv, input: { vertical?: unknown; area?: unknown; query?: unknown }, deps: Deps, now = new Date()) {
  const vertical = clean(input.vertical, 40).toLowerCase();
  const area = clean(input.area, 80) || 'Atlanta, GA';
  if (!vertical) throw new DeskError(400, 'Pick a vertical.');
  const query = clean(input.query, 160) || `${vertical} near ${area}`;
  const cap = Number(env.PLACES_DAILY_BUDGET_USD || '2');
  const costPer = Number(env.PLACES_COST_PER_CALL_USD || '0.035');
  const spent = await db(env).prepare("SELECT usd FROM outreach_spend WHERE day = ? AND kind = 'places'").bind(utcDay(now.getTime())).first<{ usd: number }>();
  const res = await searchPlaces(query, { apiKey: env.GOOGLE_PLACES_API_KEY, costPerCallUsd: costPer, budgetLeftUsd: Math.max(0, cap - Number(spent?.usd || 0)), fetcher: deps.fetcher });
  if (res.costUsd > 0) await recordSpend(db(env), 'places', res.costUsd, now);
  if (res.status !== 'ok') return { status: res.status, reason: res.reason, added: [], skipped: [] };
  const added: ProspectRow[] = [];
  const skipped: Array<{ business: string; why: string }> = [];
  for (const c of res.candidates) {
    if (!c.open) { skipped.push({ business: c.business, why: 'Not operational' }); continue; }
    const r = await createProspect(env, { business: c.business, vertical, city: c.address.split(',').slice(-3, -2)[0]?.trim() || area, website: c.website || undefined, phone: c.phone || undefined, placeId: c.placeId, rating: c.rating ?? undefined, reviewCount: c.reviewCount ?? undefined, source: 'places' }, now);
    if (r.created) added.push(r.prospect); else skipped.push({ business: c.business, why: 'Already in the desk' });
  }
  return { status: 'ok' as const, costUsd: res.costUsd, added, skipped };
}

/* ---------- Views ---------- */

export interface ReadSignal { reportId: string; sessions: number; totalMs: number; lastAt: string; sections: Record<string, number> }

/** Private-checkup reading from the edge Worker's view_sessions (same D1). Missing table means no signals, not an error. */
export async function readSignals(env: DeskEnv, reportIds: string[]): Promise<Map<string, ReadSignal>> {
  const out = new Map<string, ReadSignal>();
  const ids = [...new Set(reportIds.filter(Boolean))].slice(0, 90);
  if (!ids.length) return out;
  try {
    const rows = await db(env).prepare(`SELECT report_id, COUNT(*) AS sessions, SUM(total_ms) AS total_ms, MAX(last_at) AS last_at, GROUP_CONCAT(sections, '|') AS sections FROM view_sessions WHERE report_id IN (${ids.map(() => '?').join(',')}) GROUP BY report_id`)
      .bind(...ids).all<{ report_id: string; sessions: number; total_ms: number; last_at: string; sections: string }>();
    for (const r of rows.results) {
      const sections: Record<string, number> = {};
      for (const chunk of String(r.sections || '').split('|')) for (const [k, v] of Object.entries(parse<Record<string, number>>(chunk, {}))) sections[k] = (sections[k] || 0) + Number(v || 0);
      out.set(r.report_id, { reportId: r.report_id, sessions: Number(r.sessions), totalMs: Number(r.total_ms || 0), lastAt: r.last_at, sections });
    }
  } catch { /* edge schema not applied here */ }
  return out;
}

const summary = (p: ProspectRow) => ({
  id: p.id, business: p.business, vertical: p.vertical, city: p.city, website: p.website, phone: p.phone, email: p.email, emailSource: p.email_source, firstName: p.first_name,
  stage: p.stage, fitScore: p.fit_score, fitReasons: parse<string[]>(p.fit_reasons, []), reportId: p.report_id, reportOrigin: p.report_origin, reviewedAt: p.report_reviewed_at,
  findings: parse<Finding[]>(p.findings, []), linkExpiresAt: p.link_expires_at, updatedAt: p.updated_at, notes: p.notes, lastReplyAt: p.last_reply_at, rating: p.rating, reviewCount: p.review_count
});

export async function today(env: DeskEnv, now = new Date()) {
  const all = await db(env).prepare("SELECT * FROM outreach_prospects WHERE stage NOT IN ('lost', 'won', 'suppressed') ORDER BY fit_score DESC, updated_at DESC LIMIT 300").all<ProspectRow>();
  const drafts = await db(env).prepare("SELECT * FROM outreach_messages WHERE status IN ('draft', 'approved', 'failed') ORDER BY prospect_id, touch").all<MessageRow>();
  const replies = await db(env).prepare("SELECT r.*, p.business FROM outreach_replies r JOIN outreach_prospects p ON p.id = r.prospect_id WHERE r.handled_at IS NULL AND r.intent NOT IN ('auto_reply') ORDER BY r.received_at DESC LIMIT 50").all<Record<string, unknown>>();
  const reads = await readSignals(env, all.results.map((p) => p.report_id || ''));
  const byP = new Map<string, MessageRow[]>();
  for (const m of drafts.results) byP.set(m.prospect_id, [...(byP.get(m.prospect_id) || []), { ...m, lint: m.lint }]);
  const rows = all.results.map((p) => ({ ...summary(p), messages: (byP.get(p.id) || []).map((m) => ({ ...m, lintIssues: parse<LintIssue[]>(m.lint, []), cited: parse<string[]>(m.cited, []) })), reading: p.report_id ? reads.get(p.report_id) || null : null }));
  const hot = rows.filter((r) => r.reading && r.reading.totalMs >= 60_000 && Date.parse(r.reading.lastAt) > now.getTime() - 7 * 86400_000 && !['replied', 'booked', 'proposal'].includes(r.stage));
  return {
    now: iso(now),
    health: await healthStats(env, now),
    mailbox: await connectedMailbox(env),
    lastSync: await kvGet(db(env), 'sync:last'),
    replies: replies.results,
    hot: hot.map((r) => ({ id: r.id, business: r.business, phone: r.phone, reading: r.reading, stage: r.stage })),
    toReview: rows.filter((r) => r.stage === 'researched'),
    toDraft: rows.filter((r) => r.stage === 'ready' && !r.messages.some((m) => m.status === 'draft')),
    toApprove: rows.filter((r) => r.messages.some((m) => m.status === 'draft')),
    scheduled: rows.filter((r) => r.stage === 'in_sequence'),
    failed: rows.filter((r) => r.messages.some((m) => m.status === 'failed')),
    needsContact: rows.filter((r) => !r.email && ['new', 'researched', 'ready'].includes(r.stage)),
    pipeline: await stageCounts(env),
    newProspects: rows.filter((r) => r.stage === 'new')
  };
}

async function stageCounts(env: DeskEnv): Promise<Record<string, number>> {
  const rows = await db(env).prepare('SELECT stage, COUNT(*) AS n FROM outreach_prospects GROUP BY stage').all<{ stage: string; n: number }>();
  const out: Record<string, number> = Object.fromEntries(STAGES.map((s) => [s, 0]));
  for (const r of rows.results) out[r.stage] = Number(r.n);
  return out;
}

export async function prospectDetail(env: DeskEnv, id: string) {
  const p = await getProspect(env, id);
  const events = await db(env).prepare('SELECT at, type, detail FROM outreach_events WHERE prospect_id = ? ORDER BY at DESC, id DESC LIMIT 100').bind(id).all();
  const replies = await db(env).prepare('SELECT * FROM outreach_replies WHERE prospect_id = ? ORDER BY received_at DESC').bind(id).all();
  const reads = await readSignals(env, [p.report_id || '']);
  return { ...summary(p), messages: await messagesFor(env, id), replies: replies.results, events: events.results, reading: p.report_id ? reads.get(p.report_id) || null : null };
}

export async function searchProspects(env: DeskEnv, q: string) {
  const like = `%${clean(q, 80).toLowerCase()}%`;
  const rows = await db(env).prepare('SELECT * FROM outreach_prospects WHERE lower(business) LIKE ? OR domain LIKE ? OR lower(email) LIKE ? ORDER BY updated_at DESC LIMIT 20').bind(like, like, like).all<ProspectRow>();
  return rows.results.map(summary);
}

/** The 30-day funnel, by vertical and by the hook that opened the conversation, so the desk learns which findings start replies. */
export async function metrics(env: DeskEnv, now = new Date()) {
  const since = iso(now.getTime() - 30 * 86400_000);
  const contacted = await db(env).prepare(`SELECT p.id, p.vertical, p.report_id, p.stage, m.cited FROM outreach_messages m JOIN outreach_prospects p ON p.id = m.prospect_id WHERE m.touch = 1 AND m.status = 'sent' AND m.sent_at >= ?`).bind(since).all<{ id: string; vertical: string; report_id: string; stage: string; cited: string }>();
  const replied = await db(env).prepare("SELECT prospect_id, intent FROM outreach_replies WHERE received_at >= ? AND intent NOT IN ('auto_reply', 'bounce')").bind(since).all<{ prospect_id: string; intent: string }>();
  const reads = await readSignals(env, contacted.results.map((c) => c.report_id));
  const replyBy = new Map<string, string[]>();
  for (const r of replied.results) replyBy.set(r.prospect_id, [...(replyBy.get(r.prospect_id) || []), r.intent]);
  const bucket = () => ({ contacted: 0, opened: 0, replied: 0, positive: 0 });
  const byVertical: Record<string, ReturnType<typeof bucket>> = {};
  const byHook: Record<string, ReturnType<typeof bucket>> = {};
  const total = bucket();
  for (const c of contacted.results) {
    const hook = (parse<string[]>(c.cited, [])[0] || 'unknown').replace(/^f_/, '');
    const intents = replyBy.get(c.id) || [];
    const opened = (reads.get(c.report_id)?.totalMs || 0) > 0;
    const positive = intents.some((i) => i === 'wants_call' || i === 'wants_fixes') || ['booked', 'proposal', 'won'].includes(c.stage);
    for (const b of [total, (byVertical[c.vertical] ||= bucket()), (byHook[hook] ||= bucket())]) {
      b.contacted++;
      if (opened) b.opened++;
      if (intents.length) b.replied++;
      if (positive) b.positive++;
    }
  }
  const spend = await db(env).prepare('SELECT kind, SUM(usd) AS usd, SUM(calls) AS calls FROM outreach_spend WHERE day >= ? GROUP BY kind').bind(since.slice(0, 10)).all();
  return { since, total, byVertical, byHook, stages: await stageCounts(env), spend: spend.results, health: await healthStats(env, now) };
}

export async function exportCsv(env: DeskEnv): Promise<string> {
  const rows = await db(env).prepare('SELECT id, business, vertical, city, website, email, email_source, stage, fit_score, report_id, report_reviewed_at, created_at, updated_at, last_reply_at FROM outreach_prospects ORDER BY created_at').all<Record<string, unknown>>();
  const cols = ['id', 'business', 'vertical', 'city', 'website', 'email', 'email_source', 'stage', 'fit_score', 'report_id', 'report_reviewed_at', 'created_at', 'updated_at', 'last_reply_at'];
  const cell = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v);
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return [cols.join(','), ...rows.results.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\n');
}

export async function deliverabilityReport(env: DeskEnv, deps: Deps, now = new Date()) {
  const health = await healthStats(env, now);
  const mailbox = await connectedMailbox(env);
  const domain = env.OUTREACH_SENDING_DOMAIN || (mailbox?.email.split('@')[1] ?? '');
  const dns = domain ? await checkSendingDomain(domain, env.OUTREACH_DKIM_SELECTOR || 'google', deps.fetcher) : [];
  const setup = [
    { name: 'Gmail connected', ok: Boolean(mailbox), detail: mailbox ? mailbox.email : 'Connect the sending mailbox.' },
    { name: 'Postal address in footer', ok: Boolean(env.POSTAL_ADDRESS), detail: env.POSTAL_ADDRESS || 'Set POSTAL_ADDRESS (CAN-SPAM requires a valid physical address).' },
    { name: 'One-click unsubscribe', ok: Boolean(env.OUTREACH_PUBLIC_URL), detail: env.OUTREACH_PUBLIC_URL ? `${env.OUTREACH_PUBLIC_URL}/u/...` : 'Set OUTREACH_PUBLIC_URL.' },
    { name: 'Private checkup links', ok: Boolean(env.STUDIO_SIGNING_SECRET && env.STUDIO_PUBLIC_URL && env.STUDIO_EDGE_URL), detail: 'STUDIO_SIGNING_SECRET, STUDIO_PUBLIC_URL, STUDIO_EDGE_URL' },
    { name: 'Separate sending domain', ok: Boolean(domain) && !/^pimentoworks\.com$/i.test(domain), detail: domain ? (/^pimentoworks\.com$/i.test(domain) ? 'Sending from the main domain risks its reputation. Use a second domain for outreach.' : domain) : 'Unknown until Gmail is connected.' },
    { name: 'Owner alerts', ok: Boolean(env.NOTIFY_TO && (env.NOTIFY || mailbox)), detail: env.NOTIFY_TO ? `${env.NOTIFY_TO} via ${env.NOTIFY ? 'send_email binding' : mailbox ? 'the connected mailbox' : 'nothing yet (connect Gmail)'}` : 'Set NOTIFY_TO to get reply alerts and the 7 AM digest.' }
  ];
  return { domain, dns, setup, health };
}
