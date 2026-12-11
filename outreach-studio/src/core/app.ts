// The Outreach Studio application. One instance lives inside the Workspace Durable Object and owns
// all state (SQLite). The Worker in front of it handles auth and host routing.
import { withoutOpeningAddresses } from './email-copy.ts';
import type { Db } from './db.ts';
import { getMeta, migrate, setMeta } from './db.ts';
import type { AppEnv, EmailCopy, EngineReading, LiveEvent, PlacesReading, Prospect, Settings, SiteScan, Specimen, SpecimenContent, Touch } from './types.ts';
import { brandOf, loadSettings, offerOf, saveSettings, senderFor } from './config.ts';
import { probeEffortOptions, PROBE_PROVIDERS } from './probe-models.ts';
import { AI_KEYS, GMAIL_KEYS, credentialEnv, credentialStatus, writeCredential } from './credentials.ts';
import { effortOptions, isClaudeFable } from './claude-models.ts';
import {
  clip,
  csvCell,
  deepCountDashes,
  deepFixDashes,
  domainOf,
  escapeHtml,
  hmac,
  HttpError,
  json,
  normEmail,
  normUrl,
  randomId,
  safeJson,
  slugify,
} from './util.ts';
import { scanSite, type FetchLike } from './scan.ts';
import { ENGINE_ORDER, probeEngine, rewriteCopy, synthesize, triageReply, type AiCtx, type Synthesis } from './ai.ts';
import { buildContent, buildMarkdown, defaultCopy, hasCheckupReport } from './content.ts';
import { checkupSnapshot } from './checkup.ts';
import { lookupPlaces } from './places.ts';
import { buildMime, buildMimeWithAttachments, renderEmail } from './email.ts';
import {
  authUrl,
  bodyText,
  detectCommand,
  disconnect,
  emailFromHeader,
  exchangeCode,
  failedRecipient,
  Gmail,
  gmailStatus,
  header,
  isAutoReply,
  isBounce,
  looksLikeOptOut,
  parseReturnDate,
  stripQuoted,
  type GmailMessage,
} from './gmail.ts';
import { addEvent, getProspect, getSpecimen, listEvents, patchSpecimen, recentActivity, toProspect, toSpecimen, toTouch } from './store.ts';
import { computeFunnel, computeQueue } from './cadence.ts';
import { classifyHit, deviceClass, visitFromHeaders } from './bots.ts';
import { renderGone, renderRoom, renderUnknown, renderUnsubscribe } from './room.ts';
import { budgetState } from './ledger.ts';
import { addBusinessDays, DAY, HOUR, nextSendWindow, startOfLocalDay, endOfLocalDay, validTimezone } from './time.ts';
import { handleMcp } from './mcp.ts';

export interface AppDeps {
  db: Db;
  env: AppEnv;
  fetch: FetchLike;
  now?: () => number;
  broadcast?: (e: LiveEvent) => void;
  scheduleWake?: (at: number) => void;
}

const SYNC_EVERY_MS = 5 * 60_000;
const ID_RE = /\b([A-Z]{2,4}-\d{3,})\b/;

export class OutreachApp {
  db: Db;
  env: AppEnv;
  fetch: FetchLike;
  now: () => number;
  broadcast: (e: LiveEvent) => void;
  scheduleWake: (at: number) => void;
  private beaconSeen = new Set<string>();
  private previews = new Map<string, string>();

  constructor(deps: AppDeps) {
    this.db = deps.db;
    this.env = deps.env;
    this.fetch = deps.fetch;
    this.now = deps.now ?? (() => Date.now());
    this.broadcast = deps.broadcast ?? (() => undefined);
    this.scheduleWake = deps.scheduleWake ?? (() => undefined);
    migrate(this.db);
  }

  // ---------- basics ----------

  get tz(): string {
    return validTimezone(this.env.TIMEZONE) ?? 'America/New_York';
  }

  settings(): Settings {
    return loadSettings(this.db, this.env);
  }

  signingKey(): string {
    if (this.env.SIGNING_KEY) return this.env.SIGNING_KEY;
    let k = getMeta<string>(this.db, 'local_key');
    if (!k) {
      k = randomId(32);
      setMeta(this.db, 'local_key', k);
    }
    return k;
  }

  async aiCtx(): Promise<AiCtx> {
    return { db: this.db, env: await credentialEnv(this.db, this.env, AI_KEYS), settings: this.settings(), fetch: this.fetch, now: this.now };
  }

  roomUrl(slug: string): string {
    return `${this.env.ROOM_BASE_URL.replace(/\/$/, '')}/${slug}`;
  }

  async previewToken(slug: string): Promise<string> {
    return (await hmac(this.signingKey(), `preview:${slug}`)).slice(0, 22);
  }

  async unsubscribeUrl(specimenId: string): Promise<string> {
    const sig = (await hmac(this.signingKey(), `unsub:${specimenId}`)).slice(0, 22);
    return `${this.env.ROOM_BASE_URL.replace(/\/$/, '')}/u/${specimenId}.${sig}`;
  }

  emit(e: Omit<LiveEvent, 'at'> & { at?: number }): void {
    const ev = { ...e, at: e.at ?? this.now() } as LiveEvent;
    try {
      this.broadcast(ev);
    } catch {
      /* sockets are best effort */
    }
  }

  event(specimenId: string | null, type: string, message: string, data: Record<string, unknown> = {}, company?: string): void {
    addEvent(this.db, specimenId, type, this.now(), { message, ...data });
    this.emit({ type, specimenId: specimenId ?? undefined, company, message, data });
  }

  isSuppressed(email: string | null | undefined, domain?: string | null): { email: boolean; domain: boolean; reason?: string } {
    const e = normEmail(email);
    const d = (domain ?? domainOf(e))?.toLowerCase() ?? null;
    const er = e ? this.db.one<{ reason: string }>("SELECT reason FROM suppression WHERE value = ? AND kind = 'email'", e) : null;
    const dr = d ? this.db.one<{ reason: string }>("SELECT reason FROM suppression WHERE value = ? AND kind = 'domain'", d) : null;
    return { email: !!er, domain: !!dr, reason: er?.reason ?? dr?.reason };
  }

  suppress(value: string, kind: 'email' | 'domain', reason: string, source: string): void {
    const v = kind === 'email' ? normEmail(value) : domainOf(value);
    if (!v) throw new HttpError(400, `invalid ${kind}`);
    this.db.run('INSERT INTO suppression (value, kind, reason, source, created_at) VALUES (?,?,?,?,?) ON CONFLICT(value) DO NOTHING', v, kind, clip(reason, 200), source, this.now());
    this.db.run("UPDATE prospects SET status = 'dnc', updated_at = ? WHERE (email = ? OR domain = ?) AND status IN ('new','researching','ready')", this.now(), v, v);
  }

  nextSpecimenId(prefix: string, commit: boolean): { id: string; num: number } {
    const key = `counter:${prefix}`;
    const current = getMeta<number>(this.db, key) ?? 0;
    const num = current + 1;
    if (commit) setMeta(this.db, key, num);
    return { id: `${prefix}-${String(num).padStart(3, '0')}`, num };
  }

  // ---------- prospects ----------

  importProspects(rows: Array<Record<string, unknown>>, batch: string | null, source: string): { created: number; skipped: Array<{ company: string; reason: string }>; ids: string[] } {
    const settings = this.settings();
    const out = { created: 0, skipped: [] as Array<{ company: string; reason: string }>, ids: [] as string[] };
    const now = this.now();
    this.db.transaction(() => {
      for (const raw of rows.slice(0, 500)) {
        const r = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k.toLowerCase().replace(/[\s_-]/g, ''), v]));
        const pick = (...keys: string[]) => {
          for (const k of keys) if (r[k] !== undefined && r[k] !== null && String(r[k]).trim()) return String(r[k]).trim();
          return null;
        };
        const company = pick('company', 'companyname', 'organization', 'name', 'business');
        if (!company) {
          out.skipped.push({ company: '(blank)', reason: 'missing company' });
          continue;
        }
        const url = normUrl(pick('url', 'website', 'site', 'domain'));
        const email = normEmail(pick('email', 'emailaddress', 'contactemail'));
        const domain = domainOf(url) ?? domainOf(email);
        const fullName = pick('contact', 'contactname', 'fullname', 'person');
        const first = pick('firstname', 'first') ?? (fullName ? fullName.split(/\s+/)[0] : null);
        const brand = brandOf(settings, pick('brand')).id;
        const offer = offerOf(settings, pick('offer', 'track', 'offertrack'), brand).id;
        const dupe = this.db.one<{ id: string }>(
          "SELECT id FROM prospects WHERE ((email IS NOT NULL AND email = ?) OR (domain IS NOT NULL AND domain = ? AND offer = ?)) AND status != 'skipped'",
          email,
          domain,
          offer,
        );
        const sup = this.isSuppressed(email, domain);
        if (dupe) {
          out.skipped.push({ company, reason: sup.email || sup.domain ? 'already in prospects (on Do Not Contact list)' : 'already in prospects' });
          continue;
        }
        const id = `p_${randomId(8)}`;
        this.db.run(
          `INSERT INTO prospects (id, created_at, updated_at, batch, source, company, url, domain, category, city, first_name, last_name, title, email, linkedin, timezone, brand, offer, hook, notes, status)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          id,
          now,
          now,
          batch,
          source,
          clip(company, 120),
          url,
          domain,
          pick('category', 'industry', 'vertical', 'trade'),
          pick('city', 'location', 'market'),
          first,
          pick('lastname', 'last'),
          pick('title', 'role', 'jobtitle'),
          email,
          pick('linkedin', 'linkedinurl'),
          validTimezone(pick('timezone', 'tz')),
          brand,
          offer,
          clip(pick('hook', 'signal', 'reason', 'observation'), 500) || null,
          clip(pick('notes', 'note'), 2000) || null,
          sup.email || sup.domain ? 'dnc' : offerOf(settings, offer, brand).evergreen ? 'ready' : 'new',
        );
        out.created++;
        out.ids.push(id);
      }
    });
    if (out.created) this.emit({ type: 'prospects', message: `${out.created} prospect${out.created > 1 ? 's' : ''} added` });
    return out;
  }

  parseCsv(text: string): Array<Record<string, string>> {
    const rows: string[][] = [];
    let row: string[] = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) {
        if (ch === '"' && text[i + 1] === '"') {
          cell += '"';
          i++;
        } else if (ch === '"') quoted = false;
        else cell += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === ',' || ch === '\t') {
        row.push(cell);
        cell = '';
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else cell += ch;
    }
    if (cell || row.length) {
      row.push(cell);
      rows.push(row);
    }
    const [head, ...body] = rows.filter((r) => r.some((c) => c.trim()));
    if (!head) return [];
    return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
  }

  prospectAnnotations(p: Prospect): string[] {
    const flags: string[] = [];
    const sup = this.isSuppressed(p.email, p.domain);
    if (sup.email || sup.domain) flags.push('dnc');
    const live = this.db.one<{ id: string; state: string }>(
      'SELECT id, state FROM specimens WHERE (email IS NOT NULL AND email = ?) OR (domain IS NOT NULL AND domain = ?) ORDER BY published_at DESC LIMIT 1',
      p.email,
      p.domain,
    );
    if (live) flags.push(`${live.state}:${live.id}`);
    return flags;
  }

  latestResearch(prospectId: string): { scan: SiteScan | null; places: PlacesReading | null; engines: EngineReading[]; synthesis: Synthesis | null; synthesisError: string | null; costUsd: number } {
    const rows = this.db.all<{ kind: string; engine: string | null; status: string; data: string; cost_usd: number; created_at: number }>(
      'SELECT kind, engine, status, data, cost_usd, created_at FROM research WHERE prospect_id = ? ORDER BY created_at DESC, rowid DESC',
      prospectId,
    );
    let scan: SiteScan | null = null;
    let places: PlacesReading | null = null;
    let synthesis: Synthesis | null = null;
    let synthesisError: string | null = null;
    const engines = new Map<string, EngineReading>();
    let cost = 0;
    for (const r of rows) {
      cost += Number(r.cost_usd);
      if (r.kind === 'site' && !scan) scan = safeJson<SiteScan | null>(r.data, null);
      if (r.kind === 'places' && !places) places = safeJson<PlacesReading | null>(r.data, null);
      if (r.kind === 'engine' && r.engine) {
        if (!engines.has(r.engine)) engines.set(r.engine, safeJson<EngineReading>(r.data, { engine: r.engine as EngineReading['engine'], label: r.engine, status: 'error', citations: [] }));
      }
      if (r.kind === 'synthesis' && !synthesis && !synthesisError) {
        if (r.status === 'ok') synthesis = safeJson<Synthesis | null>(r.data, null);
        else synthesisError = safeJson<{ reason?: string }>(r.data, {}).reason ?? 'failed';
      }
    }
    return { scan, places, engines: ENGINE_ORDER.map((id) => engines.get(id)).filter(Boolean) as EngineReading[], synthesis, synthesisError, costUsd: cost };
  }

  draftFor(prospectId: string): { prospect: Prospect; content: SpecimenContent; copy: EmailCopy; nextId: string; research: ReturnType<OutreachApp['latestResearch']>; flags: string[] } {
    const p = getProspect(this.db, prospectId);
    if (!p) throw new HttpError(404, 'prospect not found');
    const settings = this.settings();
    const brand = brandOf(settings, p.brand);
    const offer = offerOf(settings, p.offer, p.brand);
    const research = this.latestResearch(p.id);
    const content = buildContent(p, brand, offer, research.scan, research.engines, research.synthesis, this.now(), research.places);
    const copy = defaultCopy(p, brand, offer, content.headline, settings.roomTtlHours, content);
    const report = !!content.checkup;
    if (research.synthesis && !offer.evergreen) {
      const em = research.synthesis.email;
      const subjects = em.subjects.filter(Boolean).slice(0, 3);
      if (subjects.length) {
        copy.t1Subject = subjects[0];
        copy.t1SubjectVariants = subjects;
        copy.t2Subject = `Re: ${subjects[0]}`;
        copy.t3Subject = `Re: ${subjects[0]}`;
      }
      if (em.opening) copy.t1Opening = em.opening;
      // Checkup emails keep their own card and context lines: they explain the preview and the full checkup.
      if (em.cardBody && !report) copy.t1CardBody = em.cardBody;
      if (em.context && !report) copy.t1Context = em.context;
      if (em.followUpOpening && !report) copy.t2Opening = em.followUpOpening;
      if (em.lastNote && !report) copy.t3Body = em.lastNote;
    }
    return { prospect: p, content, copy: deepFixDashes(withoutOpeningAddresses(copy, p.firstName)), nextId: this.nextSpecimenId(brand.idPrefix, false).id, research, flags: this.prospectAnnotations(p) };
  }

  async runResearch(prospectId: string, withEngines: boolean): Promise<void> {
    const p = getProspect(this.db, prospectId);
    if (!p) return;
    if (offerOf(this.settings(), p.offer, p.brand).evergreen) {
      // Evergreen offers never research: nothing paid, nothing claimed about the prospect.
      this.db.run("UPDATE prospects SET status = CASE WHEN status = 'researching' THEN 'ready' ELSE status END, updated_at = ? WHERE id = ?", this.now(), p.id);
      return;
    }
    const ctx = await this.aiCtx();
    const now = this.now();
    this.db.run("UPDATE prospects SET status = 'researching', updated_at = ? WHERE id = ?", now, p.id);
    this.emit({ type: 'research', message: `Researching ${p.company}`, data: { prospectId: p.id, stage: 'site' } });
    const runSpent = { usd: 0 };
    let scan: SiteScan | null = null;
    if (p.url) {
      scan = await scanSite(p.url, this.fetch, this.env.SCANNER_USER_AGENT || 'OutreachStudioScanner/1.0 (passive, read-only)', this.now());
      this.db.run('INSERT INTO research (id, prospect_id, created_at, kind, engine, status, data, cost_usd) VALUES (?,?,?,?,?,?,?,0)', `r_${randomId(8)}`, p.id, this.now(), 'site', null, scan.status, JSON.stringify(scan));
      if (scan.organizationName && !p.firstName) {
        /* nothing: we never guess contact names */
      }
    }
    let places: PlacesReading | null = null;
    if (hasCheckupReport(offerOf(this.settings(), p.offer, p.brand))) {
      if (withEngines) {
        this.emit({ type: 'research', message: `Looking up ${p.company} on Google Maps`, data: { prospectId: p.id, stage: 'maps' } });
        places = await lookupPlaces(ctx, p, runSpent);
        this.db.run('INSERT INTO research (id, prospect_id, created_at, kind, engine, status, data, cost_usd) VALUES (?,?,?,?,?,?,?,?)', `r_${randomId(8)}`, p.id, this.now(), 'places', null, places.status, JSON.stringify(places), places.costUsd ?? 0);
      } else places = this.latestResearch(p.id).places;
    }
    const engines: EngineReading[] = [];
    if (withEngines) {
      this.emit({ type: 'research', message: `Asking answer engines about ${p.company}`, data: { prospectId: p.id, stage: 'engines' } });
      // Each probe checks the run budget after the preceding provider's ledger entries.
      for (const engine of ENGINE_ORDER) {
        const r = await probeEngine(ctx, engine, p, runSpent);
        engines.push(r);
        this.db.run('INSERT INTO research (id, prospect_id, created_at, kind, engine, status, data, cost_usd) VALUES (?,?,?,?,?,?,?,?)', `r_${randomId(8)}`, p.id, this.now(), 'engine', r.engine, r.status, JSON.stringify(r), r.costUsd ?? 0);
      }
    } else {
      engines.push(...this.latestResearch(p.id).engines);
    }
    const settings = this.settings();
    this.emit({ type: 'research', message: `Writing the brief for ${p.company}`, data: { prospectId: p.id, stage: 'synthesis' } });
    const syn = await synthesize(ctx, { prospect: p, brand: brandOf(settings, p.brand), offer: offerOf(settings, p.offer, p.brand), scan, engines, places }, runSpent);
    this.db.run(
      'INSERT INTO research (id, prospect_id, created_at, kind, engine, status, data, cost_usd) VALUES (?,?,?,?,?,?,?,?)',
      `r_${randomId(8)}`,
      p.id,
      this.now(),
      'synthesis',
      null,
      syn.ok ? 'ok' : 'unavailable',
      JSON.stringify(syn.ok ? syn.data : { reason: syn.reason }),
      syn.ok ? syn.costUsd : 0,
    );
    const fit = syn.ok ? syn.data.fit : null;
    this.db.run(
      "UPDATE prospects SET status = CASE WHEN status = 'researching' THEN 'ready' ELSE status END, fit_score = ?, fit_reasons = ?, updated_at = ? WHERE id = ?",
      fit?.score ?? null,
      JSON.stringify(fit?.reasons ?? []),
      this.now(),
      p.id,
    );
    this.emit({ type: 'research_done', message: `${p.company} is ready to review ($${runSpent.usd.toFixed(3)} spent)`, data: { prospectId: p.id, costUsd: runSpent.usd, synthesis: syn.ok ? ctx.settings.primaryEngine : syn.reason } });
  }

  // ---------- specimens ----------

  publish(input: {
    prospectId?: string | null;
    brand?: string;
    offer?: string;
    company?: string;
    url?: string | null;
    firstName?: string | null;
    email?: string | null;
    timezone?: string | null;
    content?: SpecimenContent;
    copy?: EmailCopy;
    ttlHours?: number;
    subjectVariant?: number;
    force?: boolean;
    actor: string;
  }): { specimen: Specimen; dashesFixed: number } {
    const settings = this.settings();
    const now = this.now();
    let prospect = input.prospectId ? getProspect(this.db, input.prospectId) : null;
    if (input.prospectId && !prospect) throw new HttpError(404, 'prospect not found');
    if (!prospect) {
      const company = clip(input.company, 120);
      if (!company) throw new HttpError(400, 'company is required');
      const res = this.importProspects([{ company, url: input.url, email: input.email, firstName: input.firstName, brand: input.brand, offer: input.offer, timezone: input.timezone }], null, 'composer');
      const id = res.ids[0] ?? this.db.one<{ id: string }>('SELECT id FROM prospects WHERE company = ? ORDER BY created_at DESC LIMIT 1', company)?.id;
      prospect = id ? getProspect(this.db, id) : null;
      if (!prospect) throw new HttpError(500, 'could not create prospect');
    }
    const email = input.email !== undefined ? normEmail(input.email) : prospect.email;
    const url = input.url !== undefined ? normUrl(input.url) : prospect.url;
    const domain = domainOf(url) ?? domainOf(email) ?? prospect.domain;
    const sup = this.isSuppressed(email, domain);
    if (sup.email || sup.domain) throw new HttpError(409, `This contact is on the Do Not Contact list (${sup.reason ?? 'suppressed'})`, { code: 'dnc' });
    const existing = this.db.one<{ id: string; state: string }>(
      "SELECT id, state FROM specimens WHERE ((email IS NOT NULL AND email = ?) OR (domain IS NOT NULL AND domain = ?)) AND state = 'live' LIMIT 1",
      email,
      domain,
    );
    if (existing && !input.force) throw new HttpError(409, `A live room already exists for this contact (${existing.id})`, { code: 'duplicate', specimenId: existing.id });
    const brand = brandOf(settings, input.brand ?? prospect.brand);
    const offer = offerOf(settings, input.offer ?? prospect.offer, brand.id);
    const draft = this.draftFor(prospect.id);
    const merged = { ...prospect, email, url, domain, firstName: input.firstName !== undefined ? input.firstName : prospect.firstName };
    let content = input.content ?? draft.content;
    let copy = input.copy ?? draft.copy;
    // The checkup report is observed data: it always comes from the stored research, never from the request.
    if (draft.content.checkup) content = { ...content, checkup: draft.content.checkup };
    else if (content.checkup) content = { ...content, checkup: undefined };
    copy = { ...copy, snapshot: checkupSnapshot(content.checkup) };
    const dashes = deepCountDashes(content) + deepCountDashes(copy);
    content = deepFixDashes(content);
    copy = deepFixDashes(withoutOpeningAddresses(withoutOpeningAddresses(copy, prospect.firstName), merged.firstName));
    try {
      JSON.parse(content.jsonLd);
    } catch {
      throw new HttpError(422, 'The JSON-LD patch is not valid JSON');
    }
    const ttl = Math.max(1, Math.min(24 * 14, Number(input.ttlHours ?? settings.roomTtlHours) || 72));
    const { id, num } = this.nextSpecimenId(brand.idPrefix, true);
    const slug = `${slugify(merged.company, 28)}-${randomId(4)}`;
    const variants = copy.t1SubjectVariants?.length ? copy.t1SubjectVariants : [copy.t1Subject];
    let variant = Number.isInteger(input.subjectVariant) ? Math.max(0, Math.min(variants.length - 1, input.subjectVariant!)) : -1;
    if (variant < 0) {
      // Auto A/B: pick the least-used variant for this offer.
      const counts = variants.map((_, i) => this.db.one<{ c: number }>('SELECT COUNT(*) AS c FROM specimens WHERE offer = ? AND subject_variant = ?', offer.id, i)?.c ?? 0);
      variant = counts.indexOf(Math.min(...counts.map(Number)));
    }
    copy.t1Subject = variants[variant] ?? copy.t1Subject;
    copy.t2Subject = `Re: ${copy.t1Subject}`;
    copy.t3Subject = `Re: ${copy.t1Subject}`;
    const tz = validTimezone(input.timezone ?? merged.timezone) ?? null;
    this.db.run(
      `INSERT INTO specimens (id, num, slug, prospect_id, brand, offer, company, url, domain, first_name, email, timezone, content, copy, state, published_at, expires_at, retain_until, subject_variant, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,'live',?,?,?,?,?)`,
      id,
      num,
      slug,
      prospect.id,
      brand.id,
      offer.id,
      merged.company,
      url,
      domain,
      merged.firstName,
      email,
      tz,
      JSON.stringify(content),
      JSON.stringify(copy),
      now,
      now + ttl * HOUR,
      now + settings.retainDays * DAY,
      variant,
      now,
    );
    this.db.run("UPDATE prospects SET status = 'published', specimen_id = ?, email = ?, url = ?, domain = ?, updated_at = ? WHERE id = ?", id, email, url, domain, now, prospect.id);
    this.event(id, 'published', `Room published for ${merged.company} (${ttl}h)`, { actor: input.actor, ttl }, merged.company);
    this.scheduleWake(now + ttl * HOUR);
    return { specimen: getSpecimen(this.db, id)!, dashesFixed: dashes };
  }

  async specimenSummary(s: Specimen): Promise<Record<string, unknown>> {
    return {
      id: s.id,
      slug: s.slug,
      company: s.company,
      firstName: s.firstName,
      email: s.email,
      domain: s.domain,
      brand: s.brand,
      offer: s.offer,
      state: s.state,
      publishedAt: s.publishedAt,
      expiresAt: s.expiresAt,
      archivedAt: s.archivedAt,
      outcome: s.outcome,
      done: s.done,
      snoozedUntil: s.snoozedUntil,
      touch1SentAt: s.touch1SentAt,
      touch2SentAt: s.touch2SentAt,
      touch3SentAt: s.touch3SentAt,
      repliedAt: s.repliedAt,
      replyCommand: s.replyCommand,
      replyIntent: s.replyIntent,
      replySnippet: s.replySnippet,
      bouncedAt: s.bouncedAt,
      unsubscribedAt: s.unsubscribedAt,
      oooUntil: s.oooUntil,
      views: s.views,
      humanReads: s.humanReads,
      suspectHits: s.suspectHits,
      copies: s.copies,
      downloads: s.downloadsMd + s.downloadsJson,
      lateHits: s.lateHits,
      maxScroll: s.maxScroll,
      dwellMs: s.dwellMs,
      lastHumanAt: s.lastHumanAt,
      lastViewAt: s.lastViewAt,
      headline: s.content.headline,
      subject: s.copy.t1Subject,
      roomUrl: this.roomUrl(s.slug),
      previewUrl: `${this.roomUrl(s.slug)}?preview=${await this.previewToken(s.slug)}`,
    };
  }

  activeSpecimens(): Specimen[] {
    return this.db.all('SELECT * FROM specimens WHERE retain_until > ? ORDER BY published_at DESC', this.now()).map(toSpecimen);
  }

  scheduledTouches(): Touch[] {
    return this.db.all("SELECT * FROM touches WHERE status = 'scheduled'").map(toTouch);
  }

  extend(id: string, hours: number, actor: string): Specimen {
    const s = getSpecimen(this.db, id);
    if (!s) throw new HttpError(404, 'room not found');
    const now = this.now();
    const h = Math.max(1, Math.min(24 * 14, Number(hours) || this.settings().roomTtlHours));
    if (s.state === 'live') {
      const expiresAt = Math.min(Math.max(s.expiresAt, now) + h * HOUR, now + 14 * DAY);
      patchSpecimen(this.db, s.id, { expiresAt }, now);
      this.event(s.id, 'extended', `Room extended by ${h}h`, { actor }, s.company);
    } else {
      if (s.unsubscribedAt) throw new HttpError(409, 'This contact opted out; the room cannot be regenerated');
      patchSpecimen(this.db, s.id, { state: 'live', expiresAt: now + h * HOUR, archivedAt: null, retainUntil: Math.max(s.retainUntil, now + this.settings().retainDays * DAY) }, now);
      this.event(s.id, 'regenerated', `Room regenerated from snapshot for ${h}h`, { actor }, s.company);
    }
    this.scheduleWake(now + h * HOUR);
    return getSpecimen(this.db, s.id)!;
  }

  archive(id: string, actor: string, reason = 'archived by operator'): void {
    const s = getSpecimen(this.db, id);
    if (!s) throw new HttpError(404, 'room not found');
    if (s.state === 'archived') return;
    patchSpecimen(this.db, s.id, { state: 'archived', archivedAt: this.now() }, this.now());
    this.event(s.id, 'archived', `Room archived: ${reason}`, { actor }, s.company);
  }

  cancelScheduled(specimenId: string, reason: string): number {
    const rows = this.db.all<{ id: string }>("SELECT id FROM touches WHERE specimen_id = ? AND status = 'scheduled'", specimenId);
    for (const r of rows) {
      this.db.run("UPDATE touches SET status = 'canceled', error = ? WHERE id = ?", reason, r.id);
      this.db.run("UPDATE jobs SET status = 'canceled', updated_at = ? WHERE kind = 'send' AND ref = ? AND status = 'pending'", this.now(), r.id);
    }
    return rows.length;
  }

  applyOptOut(s: Specimen, source: string): void {
    const now = this.now();
    if (s.email) this.suppress(s.email, 'email', `opted out via ${source}`, source);
    this.cancelScheduled(s.id, 'opted out');
    patchSpecimen(this.db, s.id, { unsubscribedAt: now, outcome: 'dnc', done: true, state: 'archived', archivedAt: s.archivedAt ?? now }, now);
    this.event(s.id, 'opt_out', `${s.company} opted out (${source}). Suppressed and archived.`, { source }, s.company);
  }

  // ---------- email ----------

  async render(s: Specimen, step: 1 | 2 | 3, subjectOverride?: string) {
    const settings = this.settings();
    const brand = brandOf(settings, s.brand);
    const sender = senderFor(brand, this.env);
    const t1 = this.db.one<{ subject: string }>("SELECT subject FROM touches WHERE specimen_id = ? AND step = 1 AND status = 'sent' ORDER BY sent_at DESC LIMIT 1", s.id);
    const t1Subject = t1?.subject ?? s.copy.t1Subject;
    const subject = step === 1 ? subjectOverride ?? s.copy.t1Subject : `Re: ${t1Subject.replace(/^re:\s*/i, '')}`;
    return renderEmail({
      step,
      copy: s.copy,
      recipientFirstName: s.firstName,
      subject,
      brand,
      specimenId: s.id,
      company: s.company,
      roomUrl: this.roomUrl(s.slug),
      roomLive: s.state === 'live' && s.expiresAt > this.now(),
      expiresAt: s.expiresAt,
      unsubscribeUrl: await this.unsubscribeUrl(s.id),
      senderEmail: sender.email,
      timezone: validTimezone(s.timezone) ?? this.tz,
    });
  }

  sentToday(): number {
    const sod = startOfLocalDay(this.now(), this.tz);
    return this.db.one<{ c: number }>("SELECT COUNT(*) AS c FROM touches WHERE status = 'sent' AND sent_at >= ?", sod)?.c ?? 0;
  }

  async mxOk(domain: string | null): Promise<boolean | null> {
    if (!domain) return null;
    try {
      const res = await this.fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=MX`, { headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(4000) });
      if (!res.ok) return null;
      const d = (await res.json()) as { Status: number; Answer?: Array<{ type: number }> };
      if (d.Status === 3) return false;
      return !!d.Answer?.some((a) => a.type === 15);
    } catch {
      return null;
    }
  }

  preflight(s: Specimen, step: 1 | 2 | 3): void {
    if (!s.email) throw new HttpError(422, 'This room has no recipient email');
    if (s.unsubscribedAt || s.outcome === 'dnc') throw new HttpError(409, 'This contact opted out', { code: 'dnc' });
    const sup = this.isSuppressed(s.email, s.domain);
    if (sup.email || sup.domain) throw new HttpError(409, `Blocked: ${s.email} is on the Do Not Contact list (${sup.reason ?? 'suppressed'})`, { code: 'dnc' });
    if (s.bouncedAt) throw new HttpError(409, 'The last email to this address bounced. Fix the address first.');
    if (step > 1 && !s.touch1SentAt) throw new HttpError(409, 'Touch 01 has not been sent yet');
    if (step === 3 && !s.touch2SentAt) throw new HttpError(409, 'Touch 02 has not been sent yet');
    if (s.repliedAt && step > 1) throw new HttpError(409, 'They already replied. Answer in the thread instead of sending the next touch.');
    const already = this.db.one<{ id: string }>("SELECT id FROM touches WHERE specimen_id = ? AND step = ? AND status IN ('sent','scheduled','sending')", s.id, step);
    if (already) throw new HttpError(409, `Touch 0${step} is already sent or scheduled`);
  }

  async sendTouch(id: string, step: 1 | 2 | 3, opts: { mode: 'now' | 'schedule' | 'draft'; at?: number | null; actor: string; force?: boolean }): Promise<Touch> {
    const s = getSpecimen(this.db, id);
    if (!s) throw new HttpError(404, 'room not found');
    this.preflight(s, step);
    const gmail = new Gmail(this.db, await credentialEnv(this.db, this.env, GMAIL_KEYS), this.fetch, this.now);
    if (!gmail.state()) throw new HttpError(412, 'Connect Gmail in Settings first (or send manually and use Mark sent)');
    if (opts.mode !== 'draft' && !opts.force) {
      const mx = await this.mxOk(domainOf(s.email));
      if (mx === false) throw new HttpError(422, `${domainOf(s.email)} has no mail server (MX). Check the address.`, { code: 'no_mx' });
    }
    const settings = this.settings();
    const rendered = await this.render(s, step);
    const now = this.now();
    const touchId = `t_${randomId(8)}`;
    if (opts.mode === 'schedule') {
      let at = opts.at && opts.at > now ? opts.at : nextSendWindow(now + 5 * 60_000, validTimezone(s.timezone) ?? this.tz, settings.sendWindowStart, settings.sendWindowEnd, settings.quietDays, Math.floor(Math.random() * 35));
      // Respect the daily cap and minimum spacing across everything already scheduled.
      for (let i = 0; i < 40; i++) {
        const dayStart = startOfLocalDay(at, this.tz);
        const dayEnd = endOfLocalDay(at, this.tz);
        const count = this.db.one<{ c: number }>("SELECT COUNT(*) AS c FROM touches WHERE (status = 'scheduled' AND scheduled_for BETWEEN ? AND ?) OR (status = 'sent' AND sent_at BETWEEN ? AND ?)", dayStart, dayEnd, dayStart, dayEnd)?.c ?? 0;
        const near = this.db.one<{ c: number }>("SELECT COUNT(*) AS c FROM touches WHERE status = 'scheduled' AND ABS(scheduled_for - ?) < ?", at, settings.minGapMinutes * 60_000)?.c ?? 0;
        if (count >= settings.dailySendCap) at = nextSendWindow(addBusinessDays(at, 1, this.tz, settings.quietDays) - 12 * HOUR, validTimezone(s.timezone) ?? this.tz, settings.sendWindowStart, settings.sendWindowEnd, settings.quietDays, 5);
        else if (near) at += settings.minGapMinutes * 60_000 + 30_000;
        else break;
      }
      this.db.run(
        "INSERT INTO touches (id, specimen_id, step, status, subject, to_email, scheduled_for, created_at, approved_by) VALUES (?,?,?,'scheduled',?,?,?,?,?)",
        touchId,
        s.id,
        step,
        rendered.subject,
        s.email,
        at,
        now,
        opts.actor,
      );
      this.db.run("INSERT INTO jobs (id, kind, ref, status, run_after, created_at, updated_at) VALUES (?, 'send', ?, 'pending', ?, ?, ?)", `j_${randomId(8)}`, touchId, at, now, now);
      this.event(s.id, 'scheduled', `Touch 0${step} scheduled for ${new Date(at).toISOString()}`, { step, at, actor: opts.actor }, s.company);
      this.scheduleWake(at);
      return toTouch(this.db.one('SELECT * FROM touches WHERE id = ?', touchId)!);
    }
    if (opts.mode === 'now' && this.sentToday() >= settings.dailySendCap) throw new HttpError(429, `Daily send cap reached (${settings.dailySendCap}). Schedule it instead.`);
    this.db.run(
      "INSERT INTO touches (id, specimen_id, step, status, subject, to_email, created_at, approved_by) VALUES (?,?,?,'sending',?,?,?,?)",
      touchId,
      s.id,
      step,
      rendered.subject,
      s.email,
      now,
      opts.actor,
    );
    return this.deliver(touchId, opts.mode === 'draft');
  }

  async deliver(touchId: string, asDraft = false): Promise<Touch> {
    const t = toTouch(this.db.one('SELECT * FROM touches WHERE id = ?', touchId)!);
    const s = getSpecimen(this.db, t.specimenId)!;
    const gmail = new Gmail(this.db, await credentialEnv(this.db, this.env, GMAIL_KEYS), this.fetch, this.now);
    const settings = this.settings();
    const brand = brandOf(settings, s.brand);
    const sender = senderFor(brand, this.env);
    const rendered = await this.render(s, t.step);
    const prior = this.db.all<{ rfc_message_id: string }>("SELECT rfc_message_id FROM touches WHERE specimen_id = ? AND status = 'sent' AND rfc_message_id IS NOT NULL ORDER BY sent_at", s.id).map((r) => r.rfc_message_id);
    if (s.lastMessageId && !prior.includes(s.lastMessageId)) prior.push(s.lastMessageId);
    const mid = `<${s.id.toLowerCase()}.t${t.step}.${randomId(6)}@${domainOf(sender.email) ?? 'outreach.local'}>`;
    const raw = buildMime({
      from: sender,
      to: s.email!,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      messageId: mid,
      inReplyTo: t.step > 1 ? prior[prior.length - 1] ?? null : null,
      references: t.step > 1 && prior.length ? prior.join(' ') : null,
      unsubscribeUrl: await this.unsubscribeUrl(s.id),
      specimenId: s.id,
      date: this.now(),
    });
    const threadId = t.step > 1 ? s.gmailThreadId : null;
    try {
      if (asDraft) {
        const draftAccount = gmail.state()?.email;
        const d = await gmail.draft(raw, threadId);
        this.db.run("UPDATE touches SET status = 'drafted', gmail_message_id = ?, gmail_thread_id = ?, rfc_message_id = ? WHERE id = ?", d.message.id, d.message.threadId, mid, t.id);
        if (draftAccount) setMeta(this.db, 'gmail_draft:' + t.id, { id: d.id, email: draftAccount });
        this.event(s.id, 'drafted', `Touch 0${t.step} saved to Gmail drafts`, { step: t.step }, s.company);
      } else {
        const sent = await gmail.send(raw, threadId);
        const realMid = (await gmail.messageHeader(sent.id, 'Message-ID').catch(() => null)) ?? mid;
        const now = this.now();
        this.db.run("UPDATE touches SET status = 'sent', sent_at = ?, gmail_message_id = ?, gmail_thread_id = ?, rfc_message_id = ?, error = NULL WHERE id = ?", now, sent.id, sent.threadId, realMid, t.id);
        this.db.run('INSERT INTO gmail_seen (id, at) VALUES (?, ?) ON CONFLICT(id) DO NOTHING', sent.id, now);
        const key = `touch${t.step}SentAt` as 'touch1SentAt';
        patchSpecimen(this.db, s.id, { [key]: now, gmailThreadId: sent.threadId, lastMessageId: realMid }, now);
        this.event(s.id, 'sent', `Touch 0${t.step} sent to ${s.email}`, { step: t.step, subject: rendered.subject }, s.company);
      }
    } catch (err) {
      const message = clip((err as Error).message, 300);
      this.db.run("UPDATE touches SET status = 'failed', error = ? WHERE id = ?", message, t.id);
      this.event(s.id, 'send_failed', `Touch 0${t.step} failed: ${message}`, { step: t.step }, s.company);
      throw new HttpError(502, `Gmail rejected the message: ${message}`);
    }
    return toTouch(this.db.one('SELECT * FROM touches WHERE id = ?', t.id)!);
  }

  markSent(id: string, step: 1 | 2 | 3, actor: string, at?: number): void {
    const s = getSpecimen(this.db, id);
    if (!s) throw new HttpError(404, 'room not found');
    const now = at ?? this.now();
    const key = `touch${step}SentAt` as 'touch1SentAt';
    this.cancelScheduled(s.id, 'marked sent manually');
    this.db.run(
      "INSERT INTO touches (id, specimen_id, step, status, subject, to_email, sent_at, created_at, approved_by) VALUES (?,?,?,'sent',?,?,?,?,?)",
      `t_${randomId(8)}`,
      s.id,
      step,
      step === 1 ? s.copy.t1Subject : `Re: ${s.copy.t1Subject}`,
      s.email ?? '',
      now,
      this.now(),
      actor,
    );
    patchSpecimen(this.db, s.id, { [key]: now }, this.now());
    this.event(s.id, 'marked_sent', `Touch 0${step} marked sent`, { step, actor }, s.company);
  }

  /**
   * Reply 01 on an evergreen room means "run my free checkup": move the prospect onto the brand's research
   * offer (the default one, never another evergreen) and queue research. The operator then reviews and
   * publishes their private room from the composer as usual.
   */
  startCheckup(id: string, actor: string): { prospectId: string; offer: string; queued: number } {
    const s = getSpecimen(this.db, id);
    if (!s) throw new HttpError(404, 'room not found');
    if (!s.prospectId || !getProspect(this.db, s.prospectId)) throw new HttpError(409, 'This room has no prospect record to research');
    const settings = this.settings();
    const target = settings.offers.find((o) => o.brand === s.brand && !o.evergreen && o.id === 'checkup') ?? settings.offers.find((o) => o.brand === s.brand && !o.evergreen);
    if (!target) throw new HttpError(409, 'Add a research offer for this brand in Settings first');
    this.db.run("UPDATE prospects SET offer = ?, status = CASE WHEN status = 'dnc' THEN status ELSE 'ready' END, updated_at = ? WHERE id = ?", target.id, this.now(), s.prospectId);
    const queued = this.enqueueResearch([s.prospectId], true);
    patchSpecimen(this.db, s.id, { done: true }, this.now());
    this.event(s.id, 'checkup_started', `Free checkup started for ${s.company} (${target.name})`, { actor, offer: target.id }, s.company);
    return { prospectId: s.prospectId, offer: target.id, queued };
  }

  async fulfill(id: string, kind: 'brief' | 'reply', actor: string, body?: string): Promise<{ draftId: string }> {
    const s = getSpecimen(this.db, id);
    if (!s) throw new HttpError(404, 'room not found');
    if (!s.email) throw new HttpError(422, 'No recipient email');
    const sup = this.isSuppressed(s.email, s.domain);
    if (sup.email || sup.domain || s.unsubscribedAt) throw new HttpError(409, 'This contact is on the Do Not Contact list', { code: 'dnc' });
    const gmail = new Gmail(this.db, await credentialEnv(this.db, this.env, GMAIL_KEYS), this.fetch, this.now);
    if (!gmail.state()) throw new HttpError(412, 'Connect Gmail first');
    const settings = this.settings();
    const brand = brandOf(settings, s.brand);
    const offer = offerOf(settings, s.offer, s.brand);
    const sender = senderFor(brand, this.env);
    const t1 = this.db.one<{ subject: string }>("SELECT subject FROM touches WHERE specimen_id = ? AND step = 1 AND status = 'sent' LIMIT 1", s.id);
    const subject = `Re: ${(t1?.subject ?? s.copy.t1Subject).replace(/^re:\s*/i, '')}`;
    const first = s.firstName ?? 'there';
    const signoff = brand.senderName.split(/\s+/)[0];
    let text: string;
    const attachments = [] as Array<{ filename: string; mime: string; content: string }>;
    if (kind === 'brief') {
      text =
        body ??
        (s.content.mode === 'evergreen' ? `Hi ${first},\n\nHere is the six-minute checklist as a file you can keep. If you would rather I run the checks for you, reply 01 and you get a private checkup within 2 business days, free.\n\n${signoff}` : undefined) ??
        `Hi ${first},\n\nHere are both files from the ${s.company} room: the brief as Markdown and the JSON-LD patch, ready to paste into the site head.\n\nIf a 15-minute walkthrough would help the team ship it, reply 02 and I will send a couple of times.\n\n${signoff}`;
      attachments.push({ filename: `${s.slug}-brief.md`, mime: 'text/markdown', content: buildMarkdown(s, brand, offer) });
      if (s.content.mode !== 'evergreen') attachments.push({ filename: `${s.slug}-patch.jsonld`, mime: 'application/ld+json', content: s.content.jsonLd });
    } else {
      text =
        body ??
        s.replyDraft ??
        `Hi ${first},\n\nThanks for the reply. ${s.replyCommand === '02' ? `Here is my calendar: ${brand.bookingUrl || '(add your booking link in Settings)'}. Pick whatever works and I will bring the room up on screen.` : 'Happy to help.'}\n\n${signoff}`;
    }
    const raw = buildMimeWithAttachments({
      from: sender,
      to: s.email,
      subject,
      text: deepFixDashes(text),
      messageId: `<${s.id.toLowerCase()}.r.${randomId(6)}@${domainOf(sender.email) ?? 'outreach.local'}>`,
      inReplyTo: s.lastMessageId,
      references: s.lastMessageId,
      specimenId: s.id,
      date: this.now(),
      attachments,
    });
    const d = await gmail.draft(raw, s.gmailThreadId);
    const now = this.now();
    patchSpecimen(this.db, s.id, kind === 'brief' ? { outcome: 'files_sent', done: true } : { done: true }, now);
    this.event(s.id, kind === 'brief' ? 'brief_drafted' : 'reply_drafted', kind === 'brief' ? 'Brief + JSON-LD drafted in the Gmail thread' : 'Reply drafted in the Gmail thread', { actor }, s.company);
    return { draftId: d.id };
  }

  // ---------- Gmail sync ----------

  async syncGmail(source: 'alarm' | 'manual'): Promise<{ processed: number; replies: number; sent: number; note?: string }> {
    const gmail = new Gmail(this.db, await credentialEnv(this.db, this.env, GMAIL_KEYS), this.fetch, this.now);
    const st = gmail.state();
    if (!st) return { processed: 0, replies: 0, sent: 0, note: 'not connected' };
    const stats = { processed: 0, replies: 0, sent: 0 };
    try {
      let ids: Array<{ id: string; threadId: string; labelIds: string[] }> = [];
      if (!st.historyId) {
        const prof = await gmail.profile();
        gmail.patchState({ historyId: prof.historyId });
      } else {
        const h = await gmail.history(st.historyId);
        if (h) {
          ids = h.added;
          gmail.patchState({ historyId: h.historyId });
        } else {
          // History expired: rescan every active thread, then restart history from now.
          const prof = await gmail.profile();
          for (const s of this.activeSpecimens().filter((x) => x.gmailThreadId)) {
            const th = await gmail.thread(s.gmailThreadId!);
            for (const m of th.messages) ids.push({ id: m.id, threadId: m.threadId, labelIds: m.labelIds ?? [] });
          }
          gmail.patchState({ historyId: prof.historyId });
        }
      }
      const threads = new Set(this.activeSpecimens().map((s) => s.gmailThreadId).filter(Boolean) as string[]);
      const seen = new Set<string>();
      for (const m of ids) {
        if (seen.has(m.id)) continue;
        seen.add(m.id);
        if (this.db.one('SELECT 1 AS x FROM gmail_seen WHERE id = ?', m.id)) continue;
        const relevant = threads.has(m.threadId) || m.labelIds.includes('SENT') || m.labelIds.includes('INBOX');
        if (!relevant || m.labelIds.includes('SPAM') || m.labelIds.includes('DRAFT')) continue;
        if (stats.processed >= 150) break;
        const full = await gmail.message(m.id);
        const kind = await this.processMessage(full, st.email);
        this.db.run('INSERT INTO gmail_seen (id, at) VALUES (?, ?) ON CONFLICT(id) DO NOTHING', m.id, this.now());
        stats.processed++;
        if (kind === 'reply') stats.replies++;
        if (kind === 'sent') stats.sent++;
      }
      this.db.run('DELETE FROM gmail_seen WHERE at < ?', this.now() - 45 * DAY);
      gmail.patchState({ lastSyncAt: this.now(), lastSyncError: null });
      setMeta(this.db, 'sync:last', { at: this.now(), source, ...stats });
      if (stats.processed) this.emit({ type: 'sync', message: `Gmail sync: ${stats.replies} repl${stats.replies === 1 ? 'y' : 'ies'}, ${stats.sent} sent reconciled`, data: stats });
      return stats;
    } catch (err) {
      const message = clip((err as Error).message, 300);
      gmail.patchState({ lastSyncAt: this.now(), lastSyncError: message });
      if (source === 'manual') throw new HttpError(502, message);
      return { ...stats, note: message };
    }
  }

  findSpecimenForMessage(m: GmailMessage, counterpart: string | null): Specimen | null {
    const hdrId = header(m, 'X-Outreach-Specimen');
    if (hdrId) {
      const s = getSpecimen(this.db, hdrId);
      if (s) return s;
    }
    const byThread = this.db.one('SELECT * FROM specimens WHERE gmail_thread_id = ? ORDER BY published_at DESC LIMIT 1', m.threadId);
    if (byThread) return toSpecimen(byThread);
    const idInSubject = (header(m, 'Subject') ?? '').match(ID_RE)?.[1] ?? bodyText(m).slice(0, 4000).match(ID_RE)?.[1];
    if (idInSubject) {
      const s = getSpecimen(this.db, idInSubject);
      if (s && (!counterpart || !s.email || s.email === counterpart || domainOf(s.email) === domainOf(counterpart))) return s;
    }
    if (counterpart) {
      const r = this.db.one('SELECT * FROM specimens WHERE email = ? AND retain_until > ? ORDER BY published_at DESC LIMIT 1', counterpart, this.now());
      if (r) return toSpecimen(r);
    }
    return null;
  }

  async processMessage(m: GmailMessage, account: string): Promise<'reply' | 'sent' | 'ooo' | 'bounce' | 'ignored'> {
    const settings = this.settings();
    const ours = new Set([account, this.env.SENDER_EMAIL, ...settings.brands.map((b) => b.senderEmail)].filter(Boolean).map((x) => x.toLowerCase()));
    const from = emailFromHeader(header(m, 'From'));
    const isOurs = (m.labelIds ?? []).includes('SENT') || (!!from && ours.has(from));
    const now = this.now();
    if (isOurs) {
      const to = emailFromHeader(header(m, 'To'));
      const s = this.findSpecimenForMessage(m, to);
      if (!s) return 'ignored';
      if (this.db.one('SELECT 1 AS x FROM touches WHERE gmail_message_id = ?', m.id)) return 'ignored';
      const hasReplyMarker = /^re:/i.test(header(m, 'Subject') ?? '');
      const step: 1 | 2 | 3 | null = !s.touch1SentAt ? 1 : !s.touch2SentAt && hasReplyMarker ? 2 : !s.touch3SentAt && hasReplyMarker && s.touch2SentAt ? 3 : null;
      const mid = header(m, 'Message-ID');
      if (step === null) {
        patchSpecimen(this.db, s.id, { lastMessageId: mid ?? s.lastMessageId, gmailThreadId: s.gmailThreadId ?? m.threadId }, now);
        return 'ignored';
      }
      const sentAt = Number(m.internalDate ?? now);
      const drafted = this.db.one<{ id: string }>("SELECT id FROM touches WHERE specimen_id = ? AND step = ? AND status = 'drafted' LIMIT 1", s.id, step);
      if (drafted) this.db.run("UPDATE touches SET status = 'sent', sent_at = ?, gmail_message_id = ?, gmail_thread_id = ?, rfc_message_id = ? WHERE id = ?", sentAt, m.id, m.threadId, mid, drafted.id);
      else
        this.db.run(
          "INSERT INTO touches (id, specimen_id, step, status, subject, to_email, sent_at, gmail_message_id, gmail_thread_id, rfc_message_id, created_at, approved_by) VALUES (?,?,?,'sent',?,?,?,?,?,?,?,'gmail')",
          `t_${randomId(8)}`,
          s.id,
          step,
          header(m, 'Subject') ?? '',
          to ?? s.email ?? '',
          sentAt,
          m.id,
          m.threadId,
          mid,
          now,
        );
      this.cancelScheduled(s.id, `touch 0${step} was sent from Gmail`);
      const key = `touch${step}SentAt` as 'touch1SentAt';
      patchSpecimen(this.db, s.id, { [key]: sentAt, gmailThreadId: m.threadId, lastMessageId: mid ?? s.lastMessageId }, now);
      this.event(s.id, 'sent_reconciled', `Touch 0${step} found in Gmail Sent`, { step }, s.company);
      return 'sent';
    }
    const s = this.findSpecimenForMessage(m, from);
    if (!s) return 'ignored';
    const text = bodyText(m);
    if (isBounce(m)) {
      const failed = failedRecipient(m) ?? s.email;
      patchSpecimen(this.db, s.id, { bouncedAt: now }, now);
      this.cancelScheduled(s.id, 'bounced');
      if (failed) this.suppress(failed, 'email', 'hard bounce', 'gmail');
      this.event(s.id, 'bounced', `Email to ${failed ?? s.email} bounced`, {}, s.company);
      return 'bounce';
    }
    if (isAutoReply(m)) {
      const back = parseReturnDate(text, now) ?? addBusinessDays(now, 5, this.tz, settings.quietDays);
      patchSpecimen(this.db, s.id, { oooUntil: back }, now);
      this.event(s.id, 'ooo', `Auto-reply: away until about ${new Date(back).toISOString().slice(0, 10)}. Follow-up shifted.`, {}, s.company);
      return 'ooo';
    }
    const clean = stripQuoted(text);
    const cmd = detectCommand(text);
    const optOut = cmd === '03' || looksLikeOptOut(text);
    this.cancelScheduled(s.id, 'prospect replied');
    patchSpecimen(
      this.db,
      s.id,
      {
        repliedAt: Number(m.internalDate ?? now),
        replyCommand: cmd ?? s.replyCommand,
        replySnippet: clip(clean, 400),
        gmailThreadId: s.gmailThreadId ?? m.threadId,
        lastMessageId: header(m, 'Message-ID') ?? s.lastMessageId,
        done: false,
        snoozedUntil: null,
      },
      now,
    );
    this.event(s.id, 'reply', `${s.firstName ?? s.company} replied${cmd ? ` ${cmd}` : ''}: "${clip(clean, 120)}"`, { command: cmd }, s.company);
    if (optOut) {
      this.applyOptOut(getSpecimen(this.db, s.id)!, cmd === '03' ? 'reply 03' : 'reply');
      return 'reply';
    }
    if (credentialStatus(this.db, this.env, this.settings().primaryEngine === 'muse' ? 'META_API_KEY' : 'ANTHROPIC_API_KEY').configured) {
      this.db.run(
        "INSERT INTO jobs (id, kind, ref, status, run_after, payload, created_at, updated_at) VALUES (?, 'triage', ?, 'pending', ?, ?, ?, ?)",
        `j_${randomId(8)}`,
        s.id,
        now,
        JSON.stringify({ text: clip(clean, 4000) }),
        now,
        now,
      );
    }
    return 'reply';
  }

  // ---------- room tracking ----------

  private beaconOnce(key: string): boolean {
    if (this.beaconSeen.has(key)) return false;
    if (this.beaconSeen.size > 5000) this.beaconSeen.clear();
    this.beaconSeen.add(key);
    return true;
  }

  async roomRequest(req: Request, rest: string): Promise<Response> {
    const settings = this.settings();
    const nonce = randomId(12);
    const defaultBrand = settings.brands[0];
    const roomHeaders = (type: string) => ({
      'content-type': type,
      'x-robots-tag': 'noindex, nofollow, noarchive',
      'referrer-policy': 'no-referrer',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'permissions-policy': 'interest-cohort=(), browsing-topics=(), camera=(), microphone=(), geolocation=()',
      'content-security-policy': `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; img-src data:; font-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
    });
    const html = (body: string, status = 200) => new Response(body, { status, headers: roomHeaders('text/html; charset=utf-8') });
    const parts = rest.split('/').filter(Boolean);
    if (parts[0] === 'robots.txt') return new Response('User-agent: *\nDisallow: /\n', { headers: { 'content-type': 'text/plain' } });
    if (parts[0] === 'u' && parts[1]) {
      const [sid, sig] = parts[1].split('.');
      const expected = (await hmac(this.signingKey(), `unsub:${sid}`)).slice(0, 22);
      const s = sig === expected ? getSpecimen(this.db, sid) : null;
      const brand = s ? brandOf(settings, s.brand) : defaultBrand;
      if (!s) return html(renderUnsubscribe(brand, nonce, 'invalid', ''), 400);
      if (req.method === 'POST') {
        if (!s.unsubscribedAt) this.applyOptOut(s, 'unsubscribe link');
        return html(renderUnsubscribe(brand, nonce, 'done', ''));
      }
      return html(renderUnsubscribe(brand, nonce, 'confirm', await this.unsubscribeUrl(s.id)));
    }
    const slug = parts[0];
    const s = slug ? getSpecimen(this.db, slug) : null;
    if (!s || s.slug !== slug || s.retainUntil < this.now()) return html(renderUnknown(defaultBrand, nonce), 404);
    const brand = brandOf(settings, s.brand);
    const offer = offerOf(settings, s.offer, s.brand);
    const url = new URL(req.url);
    const preview = url.searchParams.get('preview') === (await this.previewToken(s.slug));
    const visit = visitFromHeaders(req.headers);
    const cls = preview ? 'owner' : classifyHit(req.headers.get('user-agent'), req.headers, visit);
    const now = this.now();
    const live = s.state === 'live' && s.expiresAt > now;
    const sender = senderFor(brand, this.env);
    const ctx = visit.gpc ? {} : { country: visit.country, city: visit.city, device: deviceClass(req.headers.get('user-agent')) };

    if (!live) {
      if (s.state === 'live') {
        patchSpecimen(this.db, s.id, { state: 'archived', archivedAt: s.expiresAt }, now);
        this.event(s.id, 'expired', 'Room archived on schedule', {}, s.company);
      }
      if (cls === 'person' && req.method === 'GET' && !parts[1]) {
        this.db.run('UPDATE specimens SET late_hits = late_hits + 1, last_view_at = ?, updated_at = ? WHERE id = ?', now, now, s.id);
        this.event(s.id, 'late_hit', `Visit to the archived ${s.company} room`, ctx, s.company);
      }
      return html(renderGone({ brand, nonce, id: s.id, company: s.company, archivedAt: s.archivedAt ?? s.expiresAt, senderEmail: sender.email, tz: this.tz }), 410);
    }

    if (parts[1] === 'event' && req.method === 'POST') {
      if (cls === 'bot') return new Response(null, { status: 204 });
      const raw = (await req.text()).slice(0, 2048);
      const ev = safeJson<{ type?: string; sid?: string; scroll?: number; dwell?: number }>(raw, {});
      const sid = String(ev.sid ?? '').slice(0, 16);
      const scroll = Math.max(0, Math.min(100, Number(ev.scroll) || 0));
      if (ev.type === 'copy_jsonld' && this.beaconOnce(`${s.id}:${sid}:copy`)) {
        this.db.run('UPDATE specimens SET copies = copies + 1, updated_at = ? WHERE id = ?', now, s.id);
        this.event(s.id, 'copy_jsonld', `${s.company} copied the JSON-LD patch`, ctx, s.company);
      } else if (ev.type === 'engaged' && this.beaconOnce(`${s.id}:${sid}:engaged`)) {
        this.db.run('UPDATE specimens SET human_reads = human_reads + 1, last_human_at = ?, max_scroll = MAX(max_scroll, ?), updated_at = ? WHERE id = ?', now, scroll, now, s.id);
        this.event(s.id, 'engaged', `Confirmed read of the ${s.company} room`, { ...ctx, scroll }, s.company);
      } else if (ev.type === 'leave') {
        const dwell = Math.max(0, Math.min(30 * 60_000, Number(ev.dwell) || 0));
        const key = `${s.id}:${sid}:dwell`;
        if (this.beaconOnce(`${key}:${Math.floor(dwell / 15000)}`)) {
          this.db.run('UPDATE specimens SET max_scroll = MAX(max_scroll, ?), dwell_ms = dwell_ms + ?, updated_at = ? WHERE id = ?', scroll, Math.min(dwell, 15 * 60_000), now, s.id);
          addEvent(this.db, s.id, 'leave', now, { scroll, dwell });
        }
      }
      return new Response(null, { status: 204 });
    }

    if (parts[1] === 'brief.md' || parts[1] === 'patch.jsonld') {
      const md = parts[1] === 'brief.md';
      if (cls === 'person') {
        this.db.run(`UPDATE specimens SET ${md ? 'downloads_md = downloads_md + 1' : 'downloads_json = downloads_json + 1'}, last_human_at = ?, updated_at = ? WHERE id = ?`, now, now, s.id);
        this.event(s.id, 'download', `${s.company} downloaded the ${md ? 'brief' : 'JSON-LD'}`, ctx, s.company);
      }
      const body = md ? buildMarkdown(s, brand, offer) : s.content.jsonLd;
      return new Response(body, {
        headers: {
          ...roomHeaders(md ? 'text/markdown; charset=utf-8' : 'application/ld+json; charset=utf-8'),
          'content-disposition': `attachment; filename="${s.slug}-${md ? 'brief.md' : 'patch.jsonld'}"`,
        },
      });
    }

    if (parts[1]) return html(renderUnknown(brand, nonce), 404);

    if (req.method === 'GET' || req.method === 'HEAD') {
      if (cls === 'person') {
        this.db.run('UPDATE specimens SET views = views + 1, first_view_at = COALESCE(first_view_at, ?), last_view_at = ?, updated_at = ? WHERE id = ?', now, now, now, s.id);
        this.event(s.id, 'view', `${s.firstName ?? s.company} opened the room${ctx.city ? ` (${ctx.city})` : ''}`, ctx, s.company);
      } else if (cls === 'suspect') {
        this.db.run('UPDATE specimens SET suspect_hits = suspect_hits + 1, updated_at = ? WHERE id = ?', now, s.id);
        addEvent(this.db, s.id, 'suspect_hit', now, {});
      }
    }
    return html(renderRoom({ specimen: getSpecimen(this.db, s.id)!, brand, offer, roomUrl: this.roomUrl(s.slug), senderEmail: sender.email, preview, nonce, now, timezone: this.tz }));
  }

  // ---------- background work ----------

  expireRooms(): void {
    const now = this.now();
    const rows = this.db.all<{ id: string; company: string; expires_at: number }>("SELECT id, company, expires_at FROM specimens WHERE state = 'live' AND expires_at <= ?", now);
    for (const r of rows) {
      patchSpecimen(this.db, r.id, { state: 'archived', archivedAt: Number(r.expires_at) }, now);
      this.event(r.id, 'expired', `${r.company} room archived on schedule`, {}, r.company);
    }
    const old = this.db.all<{ id: string }>('SELECT id FROM specimens WHERE retain_until < ?', now);
    for (const r of old) {
      this.db.run('DELETE FROM events WHERE specimen_id = ?', r.id);
      this.db.run('DELETE FROM touches WHERE specimen_id = ?', r.id);
      this.db.run('DELETE FROM specimens WHERE id = ?', r.id);
    }
    this.db.run("DELETE FROM jobs WHERE status IN ('done','canceled','failed') AND updated_at < ?", now - 7 * DAY);
    this.db.run('DELETE FROM ai_ledger WHERE at < ?', now - 400 * DAY);
    this.db.run('DELETE FROM research WHERE created_at < ? AND prospect_id IN (SELECT id FROM prospects WHERE status IN (\'skipped\',\'dnc\'))', now - 30 * DAY);
  }

  async runDue(): Promise<{ jobs: number }> {
    this.expireRooms();
    const now = this.now();
    const gm = gmailStatus(this.db);
    const nextSync = getMeta<number>(this.db, 'next_sync_at') ?? 0;
    if (gm.connected && now >= nextSync) {
      setMeta(this.db, 'next_sync_at', now + SYNC_EVERY_MS);
      await this.syncGmail('alarm');
    }
    let processed = 0;
    for (let i = 0; i < 6; i++) {
      const job = this.db.one<{ id: string; kind: string; ref: string; attempts: number; payload: string }>(
        "SELECT id, kind, ref, attempts, payload FROM jobs WHERE status = 'pending' AND run_after <= ? ORDER BY run_after LIMIT 1",
        this.now(),
      );
      if (!job) break;
      this.db.run("UPDATE jobs SET status = 'running', attempts = attempts + 1, updated_at = ? WHERE id = ?", this.now(), job.id);
      try {
        await this.runJob(job.kind, job.ref, safeJson(job.payload, {}));
        this.db.run("UPDATE jobs SET status = 'done', error = NULL, updated_at = ? WHERE id = ?", this.now(), job.id);
      } catch (err) {
        const message = clip((err as Error).message, 300);
        const retry = job.attempts + 1 < 3 && !(err instanceof HttpError && err.status < 500);
        this.db.run('UPDATE jobs SET status = ?, error = ?, run_after = ?, updated_at = ? WHERE id = ?', retry ? 'pending' : 'failed', message, this.now() + (job.attempts + 1) * 5 * 60_000, this.now(), job.id);
      }
      processed++;
    }
    const next = this.nextWake();
    if (next) this.scheduleWake(next);
    return { jobs: processed };
  }

  async runJob(kind: string, ref: string, payload: Record<string, unknown>): Promise<void> {
    if (kind === 'research') return this.runResearch(ref, payload.engines !== false);
    if (kind === 'triage') {
      const s = getSpecimen(this.db, ref);
      if (!s) return;
      const brand = brandOf(this.settings(), s.brand);
      const r = await triageReply(await this.aiCtx(), { company: s.company, brand, replyText: String(payload.text ?? ''), specimenId: s.id, roomUrl: this.roomUrl(s.slug), roomLive: s.state === 'live' });
      if (!r) return;
      patchSpecimen(this.db, s.id, { replyIntent: r.intent, replyDraft: r.suggestedReply }, this.now());
      this.event(s.id, 'triaged', `Reply read as "${r.intent.replace('_', ' ')}": ${r.summary}`, { intent: r.intent }, s.company);
      if (r.intent === 'unsubscribe') this.applyOptOut(getSpecimen(this.db, s.id)!, 'reply (classified)');
      return;
    }
    if (kind === 'send') {
      const t = this.db.one('SELECT * FROM touches WHERE id = ?', ref);
      if (!t || t.status !== 'scheduled') return;
      const touch = toTouch(t);
      const s = getSpecimen(this.db, touch.specimenId);
      try {
        if (!s) throw new HttpError(404, 'room gone');
        const sup = this.isSuppressed(s.email, s.domain);
        if (sup.email || sup.domain || s.unsubscribedAt) throw new HttpError(409, 'contact is suppressed');
        if (touch.step > 1 && s.repliedAt) throw new HttpError(409, 'prospect replied');
        if (this.sentToday() >= this.settings().dailySendCap) {
          const at = this.now() + 20 * HOUR;
          this.db.run('UPDATE touches SET scheduled_for = ? WHERE id = ?', at, touch.id);
          this.db.run("INSERT INTO jobs (id, kind, ref, status, run_after, created_at, updated_at) VALUES (?, 'send', ?, 'pending', ?, ?, ?)", `j_${randomId(8)}`, touch.id, at, this.now(), this.now());
          return;
        }
      } catch (err) {
        this.db.run("UPDATE touches SET status = 'canceled', error = ? WHERE id = ?", (err as Error).message, touch.id);
        if (s) this.event(s.id, 'send_canceled', `Scheduled touch 0${touch.step} canceled: ${(err as Error).message}`, {}, s.company);
        return;
      }
      this.db.run("UPDATE touches SET status = 'sending' WHERE id = ?", touch.id);
      await this.deliver(touch.id);
    }
  }

  nextWake(): number | null {
    const now = this.now();
    const job = this.db.one<{ t: number | null }>("SELECT MIN(run_after) AS t FROM jobs WHERE status = 'pending'")?.t;
    const exp = this.db.one<{ t: number | null }>("SELECT MIN(expires_at) AS t FROM specimens WHERE state = 'live'")?.t;
    const candidates = [job, exp].filter((x): x is number => typeof x === 'number');
    if (gmailStatus(this.db).connected) candidates.push(getMeta<number>(this.db, 'next_sync_at') ?? now);
    if (!candidates.length) return null;
    return Math.max(now + 1000, Math.min(...candidates));
  }

  enqueueResearch(prospectIds: string[], engines: boolean): number {
    const now = this.now();
    let n = 0;
    const settings = this.settings();
    for (const id of prospectIds) {
      const pr = getProspect(this.db, id);
      if (!pr || offerOf(settings, pr.offer, pr.brand).evergreen) continue;
      const pending = this.db.one("SELECT 1 AS x FROM jobs WHERE kind = 'research' AND ref = ? AND status IN ('pending','running')", id);
      if (pending) continue;
      this.db.run("INSERT INTO jobs (id, kind, ref, status, run_after, payload, created_at, updated_at) VALUES (?, 'research', ?, 'pending', ?, ?, ?, ?)", `j_${randomId(8)}`, id, now + n * 1500, JSON.stringify({ engines }), now, now);
      this.db.run("UPDATE prospects SET status = 'researching', updated_at = ? WHERE id = ? AND status IN ('new','ready')", now, id);
      n++;
    }
    if (n) this.scheduleWake(now);
    return n;
  }

  // ---------- reporting ----------

  exportCsv(): string {
    const cols = [
      'spread_id', 'company', 'first_name', 'email', 'domain', 'brand', 'offer', 'state', 'outcome', 'published_at', 'expires_at', 'archived_at',
      'touch1_sent_at', 'touch2_sent_at', 'touch3_sent_at', 'subject', 'subject_variant', 'views', 'confirmed_reads', 'suspect_hits', 'downloads_md',
      'downloads_json', 'jsonld_copies', 'max_scroll_pct', 'dwell_seconds', 'late_hits', 'replied_at', 'reply_command', 'reply_intent', 'bounced_at',
      'unsubscribed_at', 'notes', 'room_url',
    ];
    const iso = (v: number | null) => (v ? new Date(v).toISOString() : '');
    const rows = this.activeSpecimens().map((s) =>
      [
        s.id, s.company, s.firstName, s.email, s.domain, s.brand, s.offer, s.state, s.outcome, iso(s.publishedAt), iso(s.expiresAt), iso(s.archivedAt),
        iso(s.touch1SentAt), iso(s.touch2SentAt), iso(s.touch3SentAt), s.copy.t1Subject, s.subjectVariant, s.views, s.humanReads, s.suspectHits,
        s.downloadsMd, s.downloadsJson, s.copies, s.maxScroll, Math.round(s.dwellMs / 1000), s.lateHits, iso(s.repliedAt), s.replyCommand ?? '',
        s.replyIntent ?? '', iso(s.bouncedAt), iso(s.unsubscribedAt), s.notes, this.roomUrl(s.slug),
      ]
        .map(csvCell)
        .join(','),
    );
    return [cols.join(','), ...rows].join('\r\n') + '\r\n';
  }

  async deliverability(): Promise<Record<string, unknown>> {
    const settings = this.settings();
    const checks: Array<{ id: string; label: string; status: 'pass' | 'warn' | 'fail'; detail: string }> = [];
    const domains = [...new Set(settings.brands.map((b) => domainOf(senderFor(b, this.env).email)).filter(Boolean) as string[])];
    const txt = async (name: string): Promise<string[] | null> => {
      try {
        const r = await this.fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=TXT`, { headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(4000) });
        const d = (await r.json()) as { Answer?: Array<{ type: number; data: string }> };
        return (d.Answer ?? []).filter((a) => a.type === 16).map((a) => a.data.replace(/^"|"$/g, '').replace(/"\s*"/g, ''));
      } catch {
        return null;
      }
    };
    for (const d of domains) {
      const [root, dmarc, mx] = await Promise.all([txt(d), txt(`_dmarc.${d}`), this.mxOk(d)]);
      const spf = root?.find((t) => t.startsWith('v=spf1'));
      checks.push({ id: `spf:${d}`, label: `SPF for ${d}`, status: spf ? (spf.includes('_spf.google.com') ? 'pass' : 'warn') : root === null ? 'warn' : 'fail', detail: spf ?? (root === null ? 'DNS lookup failed' : 'No SPF record') });
      const dm = dmarc?.find((t) => t.startsWith('v=DMARC1'));
      const policy = dm?.match(/p=(\w+)/)?.[1];
      checks.push({ id: `dmarc:${d}`, label: `DMARC for ${d}`, status: dm ? (policy === 'none' ? 'warn' : 'pass') : 'fail', detail: dm ?? 'No DMARC record (Gmail and Yahoo require one for bulk senders)' });
      checks.push({ id: `mx:${d}`, label: `MX for ${d}`, status: mx ? 'pass' : 'fail', detail: mx ? 'Mail server found (replies can land)' : 'No MX record' });
      checks.push({ id: `dkim:${d}`, label: `DKIM for ${d}`, status: 'warn', detail: 'Check Google Workspace Admin: Apps, Gmail, Authenticate email (selector "google").' });
    }
    for (const b of settings.brands) {
      const street = /\d/.test(b.address);
      checks.push({ id: `addr:${b.id}`, label: `Postal address for ${b.name}`, status: street ? 'pass' : 'warn', detail: street ? b.address : 'CAN-SPAM needs a valid physical postal address in every email. Add a street address or PO box in Settings.' });
    }
    checks.push({ id: 'cap', label: 'Daily send cap', status: settings.dailySendCap <= 40 ? 'pass' : 'warn', detail: `${settings.dailySendCap} per day, ${settings.minGapMinutes} min apart, inside ${settings.sendWindowStart} to ${settings.sendWindowEnd} recipient time` });
    checks.push({ id: 'pixels', label: 'Tracking pixels', status: 'pass', detail: 'None. Engagement is measured only on the room page, server side and cookieless.' });
    checks.push({ id: 'unsub', label: 'One-click unsubscribe (RFC 8058)', status: 'pass', detail: 'List-Unsubscribe and List-Unsubscribe-Post headers on every touch' });
    checks.push({ id: 'key', label: 'Signing key', status: this.env.SIGNING_KEY ? 'pass' : 'warn', detail: this.env.SIGNING_KEY ? 'Set as a Worker secret' : 'Using a generated key stored in the Durable Object. Set SIGNING_KEY to make it explicit.' });
    return { checks };
  }

  integrations(): Record<string, boolean> {
    const configured = (name: typeof AI_KEYS[number] | typeof GMAIL_KEYS[number]) => credentialStatus(this.db, this.env, name).configured;
    return {
      anthropic: configured('ANTHROPIC_API_KEY'),
      meta: configured('META_API_KEY'),
      openai: configured('OPENAI_API_KEY'),
      perplexity: configured('PERPLEXITY_API_KEY'),
      gemini: configured('GEMINI_API_KEY'),
      places: configured('GOOGLE_PLACES_API_KEY'),
      googleOAuth: GMAIL_KEYS.every(configured),
      signingKey: !!this.env.SIGNING_KEY,
      studioToken: !!this.env.STUDIO_TOKEN,
    };
  }

  async state(actor: string): Promise<Record<string, unknown>> {
    const settings = this.settings();
    const specimens = this.activeSpecimens();
    const prospects = this.db
      .all("SELECT * FROM prospects WHERE status IN ('new','researching','ready','dnc') OR updated_at > ? ORDER BY CASE status WHEN 'ready' THEN 0 WHEN 'researching' THEN 1 WHEN 'new' THEN 2 ELSE 3 END, COALESCE(fit_score, -1) DESC, created_at DESC LIMIT 300", this.now() - 2 * DAY)
      .map(toProspect)
      .map((p) => ({ ...p, flags: this.prospectAnnotations(p) }));
    return {
      me: actor,
      now: this.now(),
      timezone: this.tz,
      roomBase: this.env.ROOM_BASE_URL,
      settings,
      integrations: this.integrations(),
      credentials: Object.fromEntries([...AI_KEYS, ...GMAIL_KEYS].map((name) => [name, credentialStatus(this.db, this.env, name)])),
      gmail: gmailStatus(this.db),
      budget: budgetState(this.db, this.env, this.now()),
      queue: computeQueue(specimens, this.scheduledTouches(), settings, this.tz, this.now()),
      funnel: computeFunnel(specimens),
      activity: recentActivity(this.db, 60),
      specimens: await Promise.all(specimens.map((s) => this.specimenSummary(s))),
      prospects,
      suppressionCount: this.db.one<{ c: number }>('SELECT COUNT(*) AS c FROM suppression')?.c ?? 0,
      nextIds: Object.fromEntries(settings.brands.map((b) => [b.id, this.nextSpecimenId(b.idPrefix, false).id])),
      sentToday: this.sentToday(),
      lastSync: getMeta(this.db, 'sync:last'),
    };
  }

  // ---------- HTTP ----------

  async handle(req: Request): Promise<Response> {
    const url = new URL(req.url);
    try {
      if (url.pathname.startsWith('/_room/') || url.pathname === '/_room') return await this.roomRequest(req, url.pathname.slice('/_room'.length));
      const actor = req.headers.get('x-os-actor');
      if (!actor) return json({ error: 'unauthorized' }, { status: 401 });
      if (url.pathname === '/mcp') return await handleMcp(this, req, actor);
      if (url.pathname.startsWith('/auth/google/')) return await this.googleAuth(req, url, actor);
      if (url.pathname.startsWith('/api/')) return await this.api(req, url, actor);
      return json({ error: 'not found' }, { status: 404 });
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message, ...err.extra }, { status: err.status });
      console.error('outreach-studio error', err);
      return json({ error: 'internal error', detail: clip((err as Error).message, 200) }, { status: 500 });
    }
  }

  async googleAuth(req: Request, url: URL, actor: string): Promise<Response> {
    const env = await credentialEnv(this.db, this.env, GMAIL_KEYS);
    if (url.pathname === '/auth/google/start') {
      if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) throw new HttpError(412, 'Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET first');
      const nonce = randomId(12);
      setMeta(this.db, 'oauth_state', { nonce, at: this.now(), actor });
      return Response.redirect(authUrl(env, nonce), 302);
    }
    if (url.pathname === '/auth/google/callback') {
      const st = getMeta<{ nonce: string; at: number }>(this.db, 'oauth_state');
      if (!st || st.nonce !== url.searchParams.get('state') || this.now() - st.at > 15 * 60_000) throw new HttpError(400, 'OAuth state mismatch; start again');
      setMeta(this.db, 'oauth_state', null);
      const code = url.searchParams.get('code');
      if (!code) throw new HttpError(400, url.searchParams.get('error') ?? 'missing code');
      const { email } = await exchangeCode(this.db, env, this.fetch, code, this.now());
      this.event(null, 'gmail_connected', `Gmail connected as ${email}`, { actor });
      setMeta(this.db, 'next_sync_at', this.now());
      this.scheduleWake(this.now() + 1000);
      return new Response(null, { status: 302, headers: { location: `${this.env.STUDIO_BASE_URL}/#setup` } });
    }
    return json({ error: 'not found' }, { status: 404 });
  }

  async body<T>(req: Request): Promise<T> {
    const type = req.headers.get('content-type') ?? '';
    const text = await req.text();
    if (text.length > 2_000_000) throw new HttpError(413, 'payload too large');
    if (!text) return {} as T;
    if (type.includes('json') || /^[\[{]/.test(text.trim())) {
      try {
        return JSON.parse(text) as T;
      } catch {
        throw new HttpError(400, 'invalid JSON');
      }
    }
    return { text } as T;
  }

  async api(req: Request, url: URL, actor: string): Promise<Response> {
    const m = req.method;
    const p = url.pathname.replace(/\/$/, '');
    const seg = p.split('/').filter(Boolean); // ['api', ...]
    if (m !== 'GET' && m !== 'HEAD') {
      // CSRF: state-changing browser requests must be same-origin (bearer clients send no Origin).
      const origin = req.headers.get('origin');
      if (origin && origin !== new URL(this.env.STUDIO_BASE_URL).origin && origin !== url.origin) throw new HttpError(403, 'cross-origin request refused');
    }

    if (p === '/api/state' && m === 'GET') return json(await this.state(actor));

    // Prospects
    if (p === '/api/prospects' && m === 'POST') {
      const b = await this.body<{ rows?: Array<Record<string, unknown>>; csv?: string; text?: string; batch?: string; research?: boolean; engines?: boolean }>(req);
      const rows = b.rows ?? (b.csv || b.text ? this.parseCsv(String(b.csv ?? b.text)) : Array.isArray(b) ? (b as unknown as Array<Record<string, unknown>>) : [b as unknown as Record<string, unknown>]);
      const res = this.importProspects(rows, b.batch ?? new Date(this.now()).toISOString().slice(0, 10), 'import');
      const queued = b.research ? this.enqueueResearch(res.ids, b.engines !== false) : 0;
      return json({ ...res, queued });
    }
    if (seg[1] === 'prospects' && seg[2]) {
      const id = seg[2];
      if (seg[3] === 'research' && m === 'POST') {
        const b = await this.body<{ engines?: boolean }>(req);
        return json({ queued: this.enqueueResearch([id], b.engines !== false) });
      }
      if (seg[3] === 'draft' && m === 'GET') return json(this.draftFor(id));
      if (!seg[3] && m === 'PATCH') {
        const b = await this.body<Record<string, unknown>>(req);
        const cur = getProspect(this.db, id);
        if (!cur) throw new HttpError(404, 'prospect not found');
        const settings = this.settings();
        const fields: Record<string, unknown> = {
          company: b.company !== undefined ? clip(String(b.company), 120) : cur.company,
          url: b.url !== undefined ? normUrl(String(b.url ?? '')) : cur.url,
          email: b.email !== undefined ? normEmail(String(b.email ?? '')) : cur.email,
          first_name: b.firstName !== undefined ? (String(b.firstName ?? '').trim() || null) : cur.firstName,
          category: b.category !== undefined ? (String(b.category ?? '').trim() || null) : cur.category,
          city: b.city !== undefined ? (String(b.city ?? '').trim() || null) : cur.city,
          hook: b.hook !== undefined ? (String(b.hook ?? '').trim() || null) : cur.hook,
          notes: b.notes !== undefined ? (String(b.notes ?? '').trim() || null) : cur.notes,
          timezone: b.timezone !== undefined ? validTimezone(String(b.timezone ?? '')) : cur.timezone,
          brand: b.brand !== undefined ? brandOf(settings, String(b.brand)).id : cur.brand,
          offer: b.offer !== undefined ? offerOf(settings, String(b.offer), String(b.brand ?? cur.brand)).id : cur.offer,
          status: b.status !== undefined && ['new', 'ready', 'skipped'].includes(String(b.status)) ? String(b.status) : cur.status,
        };
        fields.domain = domainOf(fields.url as string) ?? domainOf(fields.email as string) ?? cur.domain;
        const keys = Object.keys(fields);
        this.db.run(`UPDATE prospects SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`, ...keys.map((k) => fields[k]), this.now(), id);
        return json({ prospect: getProspect(this.db, id) });
      }
      if (!seg[3] && m === 'DELETE') {
        this.db.run('DELETE FROM research WHERE prospect_id = ?', id);
        this.db.run('DELETE FROM prospects WHERE id = ?', id);
        return json({ ok: true });
      }
    }

    // Specimens
    if (p === '/api/specimens' && m === 'POST') {
      const b = await this.body<Parameters<OutreachApp['publish']>[0]>(req);
      const { specimen, dashesFixed } = this.publish({ ...b, actor });
      return json({ specimen: await this.specimenSummary(specimen), dashesFixed });
    }
    if (p === '/api/preview' && m === 'POST') {
      const b = await this.body<{ step?: number; copy: EmailCopy; brand?: string; company?: string; firstName?: string; id?: string; ttlHours?: number; subjectVariant?: number }>(req);
      const settings = this.settings();
      const brand = brandOf(settings, b.brand);
      const step = (Number(b.step) || 1) as 1 | 2 | 3;
      const copy = b.copy;
      const exp = this.now() + (Number(b.ttlHours) || settings.roomTtlHours) * HOUR;
      const subject = step === 1 ? (copy.t1SubjectVariants?.[b.subjectVariant ?? -1] ?? copy.t1Subject) : `Re: ${copy.t1Subject}`;
      const r = renderEmail({
        step,
        copy,
        recipientFirstName: b.firstName,
        subject,
        brand,
        specimenId: b.id || this.nextSpecimenId(brand.idPrefix, false).id,
        company: b.company ?? 'Company',
        roomUrl: this.roomUrl('preview'),
        roomLive: step !== 3,
        expiresAt: exp,
        unsubscribeUrl: `${this.env.ROOM_BASE_URL.replace(/\/$/, '')}/u/preview`,
        senderEmail: senderFor(brand, this.env).email,
        timezone: this.tz,
      });
      const key = randomId(10);
      this.previews.set(key, r.html);
      while (this.previews.size > 40) this.previews.delete(this.previews.keys().next().value as string);
      return json({ ...r, dashes: deepCountDashes(copy), frameUrl: `/api/preview/${key}` });
    }
    if (seg[1] === 'preview' && seg[2] && m === 'GET') {
      // Email HTML needs inline styles, so it is served on its own URL with its own locked-down CSP
      // (sandboxed, no scripts) instead of loosening the Studio CSP.
      const html = this.previews.get(seg[2]);
      if (!html) throw new HttpError(404, 'preview expired');
      return new Response(html, {
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-store',
          'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data: https:; font-src https: data:; frame-ancestors 'self'; sandbox allow-popups allow-popups-to-escape-sandbox",
        },
      });
    }
    if (p === '/api/rewrite' && m === 'POST') {
      const b = await this.body<{ text: string; instruction: string; field: string; brand?: string; ref?: string }>(req);
      const r = await rewriteCopy(await this.aiCtx(), { text: clip(b.text, 4000), instruction: clip(b.instruction, 400), field: clip(b.field, 60), brand: brandOf(this.settings(), b.brand), ref: b.ref ?? 'composer' });
      if (!r.ok) throw new HttpError(422, r.reason);
      return json(r);
    }
    if (seg[1] === 'specimens' && seg[2]) {
      const id = seg[2];
      const s = getSpecimen(this.db, id);
      if (!s) throw new HttpError(404, 'room not found');
      const action = seg[3];
      if (!action && m === 'GET') {
        const touches = this.db.all('SELECT * FROM touches WHERE specimen_id = ? ORDER BY created_at', s.id).map(toTouch);
        return json({ specimen: s, summary: await this.specimenSummary(s), events: listEvents(this.db, s.id), touches });
      }
      if (!action && m === 'PATCH') {
        const b = await this.body<Partial<Specimen> & { snoozeDays?: number }>(req);
        const patch: Partial<Specimen> = {};
        if (b.notes !== undefined) patch.notes = clip(String(b.notes), 4000);
        if (b.outcome !== undefined && ['active', 'files_sent', 'call_booked', 'proposal', 'won', 'closed', 'dnc'].includes(b.outcome)) patch.outcome = b.outcome;
        if (b.done !== undefined) patch.done = !!b.done;
        if (b.snoozeDays !== undefined) patch.snoozedUntil = addBusinessDays(this.now(), Math.max(1, Math.min(60, Number(b.snoozeDays))), this.tz, this.settings().quietDays);
        if (b.snoozedUntil !== undefined) patch.snoozedUntil = b.snoozedUntil ? Number(b.snoozedUntil) : null;
        if (b.email !== undefined) {
          const e = normEmail(String(b.email));
          if (!e) throw new HttpError(400, 'invalid email');
          patch.email = e;
          patch.bouncedAt = null;
        }
        if (b.firstName !== undefined) patch.firstName = String(b.firstName || '') || null;
        if (b.copy) {
          patch.copy = deepFixDashes(b.copy);
          patch.copy.t2Subject = `Re: ${patch.copy.t1Subject}`;
          patch.copy.t3Subject = `Re: ${patch.copy.t1Subject}`;
        }
        if (b.content) {
          try {
            JSON.parse(b.content.jsonLd);
          } catch {
            throw new HttpError(422, 'The JSON-LD patch is not valid JSON');
          }
          patch.content = deepFixDashes(b.content);
        }
        patchSpecimen(this.db, s.id, patch, this.now());
        if (b.outcome === 'dnc' && s.email) this.applyOptOut(getSpecimen(this.db, s.id)!, 'operator');
        if (b.outcome || b.done !== undefined || b.snoozeDays || b.snoozedUntil !== undefined) this.event(s.id, 'cadence', `Updated: ${[b.outcome && `outcome ${b.outcome}`, b.done && 'done', (b.snoozeDays || b.snoozedUntil) && 'snoozed'].filter(Boolean).join(', ')}`, { actor }, s.company);
        return json({ summary: await this.specimenSummary(getSpecimen(this.db, s.id)!) });
      }
      if (!action && m === 'DELETE') {
        this.archive(s.id, actor);
        return json({ ok: true });
      }
      if (action === 'extend' && m === 'POST') {
        const b = await this.body<{ hours?: number }>(req);
        return json({ summary: await this.specimenSummary(this.extend(s.id, Number(b.hours ?? 72), actor)) });
      }
      if (action === 'send' && m === 'POST') {
        const b = await this.body<{ step?: number; mode?: 'now' | 'schedule' | 'draft'; at?: number; force?: boolean }>(req);
        const step = Number(b.step ?? 1) as 1 | 2 | 3;
        if (![1, 2, 3].includes(step)) throw new HttpError(400, 'step must be 1, 2 or 3');
        const touch = await this.sendTouch(s.id, step, { mode: b.mode ?? 'now', at: b.at ? Number(b.at) : null, actor, force: !!b.force });
        return json({ touch });
      }
      if (action === 'mark-sent' && m === 'POST') {
        const b = await this.body<{ step?: number }>(req);
        this.markSent(s.id, Number(b.step ?? 1) as 1 | 2 | 3, actor);
        return json({ ok: true });
      }
      if (action === 'cancel-schedule' && m === 'POST') {
        const n = this.cancelScheduled(s.id, `canceled by ${actor}`);
        this.event(s.id, 'schedule_canceled', `Canceled ${n} scheduled touch${n === 1 ? '' : 'es'}`, { actor }, s.company);
        return json({ canceled: n });
      }
      if (action === 'checkup' && m === 'POST') return json(this.startCheckup(s.id, actor));
      if (action === 'fulfill' && m === 'POST') {
        const b = await this.body<{ kind?: 'brief' | 'reply'; body?: string }>(req);
        return json(await this.fulfill(s.id, b.kind === 'reply' ? 'reply' : 'brief', actor, b.body));
      }
      if (action === 'gmail-draft' && m === 'GET') {
        const step = Number(url.searchParams.get('step') ?? 1);
        if (![1, 2, 3].includes(step)) throw new HttpError(400, 'step must be 1, 2 or 3');
        const gmail = new Gmail(this.db, await credentialEnv(this.db, this.env, GMAIL_KEYS), this.fetch, this.now);
        const account = gmail.state()?.email;
        if (!account) throw new HttpError(412, 'Connect Gmail in Studio Settings first');
        const row = this.db.one(
          "SELECT * FROM touches WHERE specimen_id = ? AND step = ? AND status = 'drafted' AND to_email = ? ORDER BY created_at DESC, rowid DESC LIMIT 1",
          s.id, step, s.email,
        );
        const draft = row ? toTouch(row) : null;
        const saved = draft ? getMeta<{ id: string; email: string }>(this.db, 'gmail_draft:' + draft.id) : null;
        let messageId: string | null = null;
        if (draft && (!saved || saved.email === account)) {
          try {
            if (saved) messageId = await gmail.currentDraftMessage(saved.id);
            else if (draft.gmailMessageId && await gmail.isDraftMessage(draft.gmailMessageId)) messageId = draft.gmailMessageId;
          } catch (err) {
            if ((err as { status?: number }).status !== 404) throw new HttpError(502, 'Could not open the saved Gmail draft. Check your Gmail connection in Studio.');
          }
        }
        const location = 'https://mail.google.com/mail/u/?authuser=' + encodeURIComponent(account) + '#drafts'
          + (messageId ? '/' + encodeURIComponent(messageId) : '');
        return new Response(null, { status: 303, headers: { location, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
      }
      if (action === 'email' && m === 'GET') {
        const step = (Number(url.searchParams.get('step')) || 1) as 1 | 2 | 3;
        return json(await this.render(s, step));
      }
      if (action === 'brief.md' && m === 'GET') {
        const settings = this.settings();
        return new Response(buildMarkdown(s, brandOf(settings, s.brand), offerOf(settings, s.offer, s.brand)), { headers: { 'content-type': 'text/markdown; charset=utf-8', 'content-disposition': `attachment; filename="${s.slug}-brief.md"` } });
      }
      if (action === 'patch.jsonld' && m === 'GET') return new Response(s.content.jsonLd, { headers: { 'content-type': 'application/ld+json; charset=utf-8' } });
      if (action === 'dnc' && m === 'POST') {
        this.applyOptOut(s, `operator (${actor})`);
        return json({ ok: true });
      }
    }

    // Suppression
    if (p === '/api/suppression') {
      if (m === 'GET') return json({ items: this.db.all('SELECT value, kind, reason, source, created_at AS createdAt FROM suppression ORDER BY created_at DESC LIMIT 2000') });
      if (m === 'POST') {
        const b = await this.body<{ value: string; kind?: 'email' | 'domain'; reason?: string }>(req);
        const kind = b.kind ?? (String(b.value).includes('@') ? 'email' : 'domain');
        this.suppress(String(b.value), kind, b.reason ?? 'added by operator', `operator:${actor}`);
        for (const r of this.db.all<{ id: string }>("SELECT id FROM specimens WHERE (email = ? OR domain = ?) AND state = 'live'", normEmail(b.value) ?? '', domainOf(b.value) ?? '')) this.cancelScheduled(r.id, 'suppressed');
        this.event(null, 'suppressed', `${b.value} added to Do Not Contact`, { actor });
        return json({ ok: true });
      }
      if (m === 'DELETE') {
        const v = url.searchParams.get('value') ?? '';
        this.db.run('DELETE FROM suppression WHERE value = ?', v.toLowerCase());
        this.event(null, 'unsuppressed', `${v} removed from Do Not Contact`, { actor });
        return json({ ok: true });
      }
    }

    // Settings and system
    if (seg.length === 3 && seg[1] === 'credentials' && (m === 'PUT' || m === 'DELETE')) {
      const value = m === 'PUT' ? (await this.body<{ value?: unknown } | null>(req))?.value : null;
      if (m === 'PUT' && typeof value !== 'string') throw new HttpError(400, 'Enter a credential');
      await writeCredential(this.db, this.env, seg[2], value);
      return json({ ok: true });
    }
    if (p === '/api/settings') {
      if (m === 'GET') return json({ settings: this.settings(), integrations: this.integrations() });
      if (m === 'PUT') {
        const b = await this.body<Partial<Settings>>(req);
        const model = b.models?.anthropic;
        if (model !== undefined && (typeof model !== 'string' || isClaudeFable(model))) {
          throw new HttpError(400, 'Choose an available Claude model.');
        }
        const cur = this.settings();
        const primary = b.primaryEngine ?? cur.primaryEngine;
        if (primary !== 'claude' && primary !== 'muse') throw new HttpError(400, 'Choose a supported drafting engine.');
        const draftingEfforts = { ...cur.draftingEfforts, ...b.draftingEfforts };
        // Clients using the shared card send the active provider's effort in thinkingEffort.
        if (b.thinkingEffort !== undefined && b.draftingEfforts?.[primary] === undefined) draftingEfforts[primary] = b.thinkingEffort;
        for (const engine of ['claude', 'muse'] as const) {
          if (!effortOptions(engine).some((v) => v === draftingEfforts[engine])) throw new HttpError(400, `Choose a supported thinking effort for ${engine}.`);
        }
        const enginesEnabled = { ...cur.enginesEnabled, ...b.enginesEnabled };
        if (primary === 'muse' && b.enginesEnabled?.claude !== undefined && b.enginesEnabled.muse === undefined && b.draftingEfforts === undefined) {
          enginesEnabled.muse = b.enginesEnabled.claude;
          enginesEnabled.claude = cur.enginesEnabled.claude;
        }
        if (Object.keys(b).some((key) => !Object.hasOwn(cur, key))) throw new HttpError(400, 'Unknown setting');
        const next: Settings = deepFixDashes({
          ...cur,
          ...b,
          probeEfforts: { ...cur.probeEfforts, ...b.probeEfforts },
          enginesEnabled,
          draftingEfforts,
          thinkingEffort: draftingEfforts[primary],
          models: { ...cur.models, ...(b.models ?? {}) },
        });
        for (const provider of PROBE_PROVIDERS) {
          const modelId = next.models[provider];
          if (typeof modelId !== 'string' || !modelId.trim() || modelId.length > 200) throw new HttpError(400, `Enter a valid ${provider} model ID.`);
          if (!probeEffortOptions(provider, modelId).includes(next.probeEfforts[provider])) throw new HttpError(400, `Choose a supported thinking effort for ${modelId}.`);
        }
        next.roomTtlHours = Math.max(1, Math.min(336, Number(next.roomTtlHours) || 72));
        next.dailySendCap = Math.max(1, Math.min(200, Number(next.dailySendCap) || 25));
        next.touch2BusinessDays = Math.max(1, Math.min(20, Number(next.touch2BusinessDays) || 2));
        next.touch3BusinessDays = Math.max(1, Math.min(30, Number(next.touch3BusinessDays) || 4));
        next.retainDays = Math.max(7, Math.min(90, Number(next.retainDays) || 30));
        if (!/^\d{2}:\d{2}$/.test(next.sendWindowStart) || !/^\d{2}:\d{2}$/.test(next.sendWindowEnd)) throw new HttpError(400, 'send window must be HH:MM');
        if (!next.brands.length || !next.offers.length) throw new HttpError(400, 'at least one brand and one offer are required');
        saveSettings(this.db, next);
        return json({ settings: next });
      }
    }
    if (p === '/api/ledger' && m === 'GET') {
      return json({
        budget: budgetState(this.db, this.env, this.now()),
        rows: this.db.all('SELECT at, provider, model, purpose, ref, status, input_tokens AS inputTokens, output_tokens AS outputTokens, cost_usd AS costUsd, note FROM ai_ledger ORDER BY at DESC LIMIT 300'),
      });
    }
    if (p === '/api/export.csv' && m === 'GET') {
      return new Response(this.exportCsv(), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="outreach-${new Date(this.now()).toISOString().slice(0, 10)}.csv"`, 'cache-control': 'no-store' } });
    }
    if (p === '/api/gmail/sync' && m === 'POST') {
      setMeta(this.db, 'next_sync_at', this.now() + SYNC_EVERY_MS);
      return json(await this.syncGmail('manual'));
    }
    if (p === '/api/gmail/disconnect' && m === 'POST') {
      await disconnect(this.db, this.env, this.fetch);
      this.event(null, 'gmail_disconnected', 'Gmail disconnected', { actor });
      return json({ ok: true });
    }
    if (p === '/api/deliverability' && m === 'GET') return json(await this.deliverability());
    if (p === '/api/jobs' && m === 'GET') return json({ jobs: this.db.all("SELECT id, kind, ref, status, run_after AS runAfter, attempts, error FROM jobs WHERE status IN ('pending','running','failed') ORDER BY run_after LIMIT 100") });
    if (p === '/api/run' && m === 'POST') return json(await this.runDue());
    throw new HttpError(404, `no route for ${m} ${p}`);
  }
}

export { escapeHtml };
