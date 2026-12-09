// Cadence queue and funnel. Due dates are business days in the operator timezone; sends land in the
// recipient's morning window. Nothing here sends anything: it only decides what deserves attention.
import type { QueueItem, Settings, Specimen, Touch } from './types.ts';
import { addBusinessDays, endOfLocalDay, startOfLocalDay, HOUR } from './time.ts';

export function computeQueue(specimens: Specimen[], scheduled: Touch[], settings: Settings, tz: string, now: number): QueueItem[] {
  const items: QueueItem[] = [];
  const sod = startOfLocalDay(now, tz);
  const eod = endOfLocalDay(now, tz);
  const bucket = (due: number): QueueItem['bucket'] => (due < sod ? 'overdue' : due <= now ? 'due_now' : due <= eod ? 'today' : 'upcoming');
  const scheduledBy = new Map<string, Touch>();
  for (const t of scheduled) scheduledBy.set(`${t.specimenId}:${t.step}`, t);

  for (const s of specimens) {
    if (s.done || ['won', 'closed', 'dnc'].includes(s.outcome) || s.unsubscribedAt) continue;
    const snoozed = s.snoozedUntil && s.snoozedUntil > now;
    const base = { specimenId: s.id, company: s.company, firstName: s.firstName, email: s.email, brand: s.brand };
    const push = (priority: number, step: string, label: string, detail: string, dueAt: number, actions: string[]) =>
      items.push({ ...base, priority, step, label, detail, dueAt, bucket: bucket(dueAt), actions });

    if (s.bouncedAt) {
      push(1, 'bounced', 'Fix address', `${s.email ?? 'address'} bounced. Find a working address or close it out.`, s.bouncedAt, ['edit', 'mark_done']);
      continue;
    }
    if (s.repliedAt && s.replyCommand === '01' && s.content.mode === 'evergreen') {
      if (!snoozed) push(2, 'fulfill_01', 'Run their free checkup (01)', 'They asked for the free checkup. Start research on the checkup offer, then review and publish their private room.', s.repliedAt, ['start_checkup', 'draft_reply', 'mark_done', 'snooze']);
      continue;
    }
    if (s.repliedAt && s.replyCommand === '01' && s.content.checkup) {
      if (!snoozed) push(2, 'fulfill_01', 'Run their full checkup (01)', 'They asked for the full checkup. Reply with a delivery date, run the deeper checks (Maps across the service area, every listing, review replies, social and ads), and send the report files now if useful.', s.repliedAt, ['draft_reply', 'draft_brief', 'mark_done', 'snooze']);
      continue;
    }
    if (s.repliedAt && s.replyCommand === '01') {
      if (!snoozed) push(2, 'fulfill_01', 'Send the brief (01)', 'They asked for the raw brief. Draft a threaded reply with both files attached.', s.repliedAt, ['draft_brief', 'copy_brief', 'mark_done', 'snooze']);
      continue;
    }
    if (s.repliedAt && s.replyCommand === '02') {
      if (!snoozed) push(3, 'book_02', 'Book the review (02)', `They want a 15-minute review.${s.state === 'archived' ? ' The room is archived: regenerate it before the call.' : ''}`, s.repliedAt, ['draft_reply', s.state === 'live' ? 'extend' : 'regenerate', 'mark_done', 'snooze']);
      continue;
    }
    if (s.repliedAt) {
      if (!snoozed) push(4, 'reply', `Reply received${s.replyIntent ? ` (${s.replyIntent.replace('_', ' ')})` : ''}`, s.replySnippet ?? 'Open the thread in Gmail.', s.repliedAt, ['draft_reply', 'mark_done', 'snooze']);
      continue;
    }
    if (snoozed) continue;

    const t2 = scheduledBy.get(`${s.id}:2`);
    const t3 = scheduledBy.get(`${s.id}:3`);
    const t1 = scheduledBy.get(`${s.id}:1`);

    if (s.state === 'archived' && s.lateHits > 0 && s.touch1SentAt && (!s.archivedAt || s.lastViewAt === null || s.lastViewAt >= s.archivedAt)) {
      push(5, 'respin', 'Late click on an archived room', `${s.lateHits} visit${s.lateHits > 1 ? 's' : ''} after archive. Regenerate a fresh 72h room from the snapshot.`, s.lastViewAt ?? now, ['regenerate', 'mark_done']);
    }
    if (s.touch1SentAt && !s.touch2SentAt && s.lastHumanAt && now - s.lastHumanAt < 24 * HOUR) {
      push(6, 'warm', 'Warm: they are reading it', `${s.humanReads} confirmed read${s.humanReads === 1 ? '' : 's'}, ${Math.round(s.maxScroll)}% depth${s.copies ? `, copied the JSON-LD ${s.copies}x` : ''}. Consider sending touch 02 now.`, s.lastHumanAt, ['send_t2', 'snooze']);
    }
    if (s.touch1SentAt && !s.touch2SentAt) {
      let due = addBusinessDays(s.touch1SentAt, settings.touch2BusinessDays, tz, settings.quietDays);
      if (s.oooUntil && s.oooUntil > due) due = s.oooUntil;
      if (t2) push(8, 't2_scheduled', 'Touch 02 scheduled', `Sends ${new Date(t2.scheduledFor ?? now).toISOString()}`, t2.scheduledFor ?? due, ['cancel_schedule']);
      else push(7, 'send_t2', 'Send touch 02', `${s.oooUntil && s.oooUntil > now ? 'Out of office until their return date. ' : ''}Archival notice, threaded under touch 01.`, due, ['send_t2', 'schedule_t2', 'mark_sent_t2', 'snooze']);
      continue;
    }
    if (settings.touch3Enabled && s.touch2SentAt && !s.touch3SentAt) {
      const due = addBusinessDays(s.touch2SentAt, settings.touch3BusinessDays, tz, settings.quietDays);
      if (t3) push(8, 't3_scheduled', 'Touch 03 scheduled', `Sends ${new Date(t3.scheduledFor ?? now).toISOString()}`, t3.scheduledFor ?? due, ['cancel_schedule']);
      else push(8, 'send_t3', 'Send last note (03)', 'Closes the file politely. Optional.', due, ['send_t3', 'schedule_t3', 'mark_done', 'snooze']);
      continue;
    }
    if (!s.touch1SentAt && s.state === 'live') {
      if (t1) push(9, 't1_scheduled', 'Touch 01 scheduled', `Sends ${new Date(t1.scheduledFor ?? now).toISOString()}`, t1.scheduledFor ?? now, ['cancel_schedule']);
      else push(9, 'send_t1', 'Send touch 01', 'Room is live and the clock is running.', s.publishedAt, ['send_t1', 'schedule_t1', 'mark_sent_t1']);
    }
  }
  const order: Record<QueueItem['bucket'], number> = { overdue: 0, due_now: 1, today: 2, upcoming: 3 };
  return items.sort((a, b) => order[a.bucket] - order[b.bucket] || a.priority - b.priority || a.dueAt - b.dueAt);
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

export function computeFunnel(specimens: Specimen[]): Funnel {
  const f: Funnel = { published: 0, sent: 0, opened: 0, engaged: 0, replied: 0, booked: 0, won: 0, byOffer: [], bySubject: [] };
  const off = new Map<string, Funnel['byOffer'][number]>();
  const subj = new Map<string, Funnel['bySubject'][number]>();
  for (const s of specimens) {
    const booked = ['call_booked', 'proposal', 'won'].includes(s.outcome) || s.replyCommand === '02';
    const engaged = s.humanReads > 0 || s.copies > 0 || s.downloadsMd + s.downloadsJson > 0;
    f.published++;
    if (s.touch1SentAt) f.sent++;
    if (s.views > 0) f.opened++;
    if (engaged) f.engaged++;
    if (s.repliedAt) f.replied++;
    if (booked) f.booked++;
    if (s.outcome === 'won') f.won++;
    const o = off.get(s.offer) ?? { offer: s.offer, published: 0, sent: 0, engaged: 0, replied: 0, booked: 0 };
    o.published++;
    if (s.touch1SentAt) o.sent++;
    if (engaged) o.engaged++;
    if (s.repliedAt) o.replied++;
    if (booked) o.booked++;
    off.set(s.offer, o);
    if (s.touch1SentAt) {
      const key = `${s.offer}:${s.subjectVariant}`;
      const subject = s.copy.t1SubjectVariants?.[s.subjectVariant] ?? s.copy.t1Subject;
      const row = subj.get(key) ?? { offer: s.offer, variant: s.subjectVariant, subject: subject.replace(s.company, '{Company}'), sent: 0, engaged: 0, replied: 0 };
      row.sent++;
      if (engaged) row.engaged++;
      if (s.repliedAt) row.replied++;
      subj.set(key, row);
    }
  }
  f.byOffer = [...off.values()];
  f.bySubject = [...subj.values()].sort((a, b) => b.sent - a.sent);
  return f;
}
