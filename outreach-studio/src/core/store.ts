// Row mappers and small query helpers for the Durable Object SQLite store.
import type { Db, Row } from './db.ts';
import type { Prospect, Specimen, Touch, LiveEvent } from './types.ts';
import { safeJson } from './util.ts';

const n = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));
const s = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));

export function toProspect(r: Row): Prospect {
  return {
    id: String(r.id),
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
    batch: s(r.batch),
    source: s(r.source),
    company: String(r.company),
    url: s(r.url),
    domain: s(r.domain),
    category: s(r.category),
    city: s(r.city),
    firstName: s(r.first_name),
    lastName: s(r.last_name),
    title: s(r.title),
    email: s(r.email),
    linkedin: s(r.linkedin),
    timezone: s(r.timezone),
    brand: String(r.brand),
    offer: String(r.offer),
    hook: s(r.hook),
    notes: s(r.notes),
    fitScore: n(r.fit_score),
    fitReasons: safeJson<string[]>(s(r.fit_reasons), []),
    status: String(r.status) as Prospect['status'],
    specimenId: s(r.specimen_id),
  };
}

export function toSpecimen(r: Row): Specimen {
  const content = safeJson(s(r.content), {} as Specimen['content']);
  const copy = safeJson(s(r.copy), {} as Specimen['copy']);
  return {
    id: String(r.id),
    num: Number(r.num),
    slug: String(r.slug),
    prospectId: s(r.prospect_id),
    brand: String(r.brand),
    offer: String(r.offer),
    company: String(r.company),
    url: s(r.url),
    domain: s(r.domain),
    firstName: s(r.first_name),
    email: s(r.email),
    timezone: s(r.timezone),
    content,
    copy,
    state: String(r.state) as Specimen['state'],
    publishedAt: Number(r.published_at),
    expiresAt: Number(r.expires_at),
    archivedAt: n(r.archived_at),
    retainUntil: Number(r.retain_until),
    outcome: String(r.outcome) as Specimen['outcome'],
    notes: String(r.notes ?? ''),
    snoozedUntil: n(r.snoozed_until),
    done: Number(r.done) === 1,
    touch1SentAt: n(r.touch1_sent_at),
    touch2SentAt: n(r.touch2_sent_at),
    touch3SentAt: n(r.touch3_sent_at),
    subjectVariant: Number(r.subject_variant ?? 0),
    gmailThreadId: s(r.gmail_thread_id),
    lastMessageId: s(r.last_message_id),
    repliedAt: n(r.replied_at),
    replyCommand: (s(r.reply_command) as Specimen['replyCommand']) ?? null,
    replyIntent: (s(r.reply_intent) as Specimen['replyIntent']) ?? null,
    replySnippet: s(r.reply_snippet),
    replyDraft: s(r.reply_draft),
    oooUntil: n(r.ooo_until),
    bouncedAt: n(r.bounced_at),
    unsubscribedAt: n(r.unsubscribed_at),
    views: Number(r.views ?? 0),
    humanReads: Number(r.human_reads ?? 0),
    suspectHits: Number(r.suspect_hits ?? 0),
    downloadsMd: Number(r.downloads_md ?? 0),
    downloadsJson: Number(r.downloads_json ?? 0),
    copies: Number(r.copies ?? 0),
    lateHits: Number(r.late_hits ?? 0),
    maxScroll: Number(r.max_scroll ?? 0),
    dwellMs: Number(r.dwell_ms ?? 0),
    firstViewAt: n(r.first_view_at),
    lastViewAt: n(r.last_view_at),
    lastHumanAt: n(r.last_human_at),
    updatedAt: Number(r.updated_at),
  };
}

export function toTouch(r: Row): Touch {
  return {
    id: String(r.id),
    specimenId: String(r.specimen_id),
    step: Number(r.step) as Touch['step'],
    status: String(r.status) as Touch['status'],
    subject: String(r.subject),
    toEmail: String(r.to_email),
    scheduledFor: n(r.scheduled_for),
    sentAt: n(r.sent_at),
    gmailMessageId: s(r.gmail_message_id),
    gmailThreadId: s(r.gmail_thread_id),
    rfcMessageId: s(r.rfc_message_id),
    error: s(r.error),
    createdAt: Number(r.created_at),
    approvedBy: s(r.approved_by),
  };
}

export function getSpecimen(db: Db, id: string): Specimen | null {
  const r = db.one('SELECT * FROM specimens WHERE id = ? OR slug = ?', id, id);
  return r ? toSpecimen(r) : null;
}

export function getProspect(db: Db, id: string): Prospect | null {
  const r = db.one('SELECT * FROM prospects WHERE id = ?', id);
  return r ? toProspect(r) : null;
}

const SPECIMEN_COLS: Record<string, string> = {
  state: 'state',
  expiresAt: 'expires_at',
  archivedAt: 'archived_at',
  retainUntil: 'retain_until',
  outcome: 'outcome',
  notes: 'notes',
  snoozedUntil: 'snoozed_until',
  done: 'done',
  touch1SentAt: 'touch1_sent_at',
  touch2SentAt: 'touch2_sent_at',
  touch3SentAt: 'touch3_sent_at',
  subjectVariant: 'subject_variant',
  gmailThreadId: 'gmail_thread_id',
  lastMessageId: 'last_message_id',
  repliedAt: 'replied_at',
  replyCommand: 'reply_command',
  replyIntent: 'reply_intent',
  replySnippet: 'reply_snippet',
  replyDraft: 'reply_draft',
  oooUntil: 'ooo_until',
  bouncedAt: 'bounced_at',
  unsubscribedAt: 'unsubscribed_at',
  email: 'email',
  firstName: 'first_name',
  timezone: 'timezone',
  content: 'content',
  copy: 'copy',
  company: 'company',
  url: 'url',
  domain: 'domain',
};

export function patchSpecimen(db: Db, id: string, patch: Partial<Specimen>, now: number): void {
  const sets: string[] = [];
  const vals: unknown[] = [];
  for (const [k, v] of Object.entries(patch)) {
    const col = SPECIMEN_COLS[k];
    if (!col) continue;
    sets.push(`${col} = ?`);
    vals.push(k === 'content' || k === 'copy' ? JSON.stringify(v) : k === 'done' ? (v ? 1 : 0) : v);
  }
  if (!sets.length) return;
  sets.push('updated_at = ?');
  vals.push(now, id);
  db.run(`UPDATE specimens SET ${sets.join(', ')} WHERE id = ?`, ...vals);
}

export function addEvent(db: Db, specimenId: string | null, type: string, at: number, data: Record<string, unknown> = {}): void {
  db.run('INSERT INTO events (specimen_id, at, type, data) VALUES (?, ?, ?, ?)', specimenId, at, type, JSON.stringify(data));
}

export function listEvents(db: Db, specimenId: string, limit = 80): Array<{ at: number; type: string; data: Record<string, unknown> }> {
  return db
    .all<{ at: number; type: string; data: string }>('SELECT at, type, data FROM events WHERE specimen_id = ? ORDER BY at DESC, id DESC LIMIT ?', specimenId, limit)
    .map((r) => ({ at: Number(r.at), type: r.type, data: safeJson(r.data, {}) }));
}

export function recentActivity(db: Db, limit = 60): LiveEvent[] {
  return db
    .all<{ at: number; type: string; data: string; specimen_id: string | null; company: string | null }>(
      `SELECT e.at, e.type, e.data, e.specimen_id, s.company FROM events e LEFT JOIN specimens s ON s.id = e.specimen_id
       WHERE e.type NOT IN ('suspect_hit','bot_hit','leave') ORDER BY e.at DESC, e.id DESC LIMIT ?`,
      limit,
    )
    .map((r) => {
      const data = safeJson<Record<string, unknown>>(r.data, {});
      return { type: r.type, at: Number(r.at), specimenId: r.specimen_id ?? undefined, company: r.company ?? undefined, message: String(data.message ?? r.type), data };
    });
}
