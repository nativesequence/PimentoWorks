// Operator actions shared by the queue, the room drawer and the command palette.
// Every send is an explicit human click: nothing here sends on its own.
import { api, copyText } from './lib.ts';
import { act, loadDrawer, navigate, S, toast, update } from './store.ts';

const enc = encodeURIComponent;

export function sendNow(id: string, step: 1 | 2 | 3, company: string): Promise<unknown> {
  if (!confirm(`Send touch 0${step} to ${company} now from Gmail?`)) return Promise.resolve(null);
  return act(`send:${id}:${step}`, () => api(`/api/specimens/${enc(id)}/send`, { body: { step, mode: 'now' } }), `Touch 0${step} sent to ${company}`);
}

export function draftTouch(id: string, step: 1 | 2 | 3, company: string): Promise<unknown> {
  return act(`draft:${id}:${step}`, () => api(`/api/specimens/${enc(id)}/send`, { body: { step, mode: 'draft' } }), `Gmail draft created for ${company}. Review and send it from Gmail, then it reconciles here.`);
}

export function openSchedule(id: string, step: 1 | 2 | 3, company: string): void {
  S.sendDialog = { id, step, company, at: '' };
  update();
  requestAnimationFrame(() => (document.getElementById('send-dialog') as HTMLDialogElement | null)?.showModal());
}

export function schedule(id: string, step: 1 | 2 | 3, at: number | null, company: string): Promise<unknown> {
  return act(`send:${id}:${step}`, () => api(`/api/specimens/${enc(id)}/send`, { body: { step, mode: 'schedule', at } }), (r) => {
    const t = (r as { touch?: { scheduledFor?: number } }).touch;
    return `Touch 0${step} for ${company} scheduled${t?.scheduledFor ? ` for ${new Date(t.scheduledFor).toLocaleString()}` : ''}`;
  });
}

export function markSent(id: string, step: 1 | 2 | 3): Promise<unknown> {
  return act(`mark:${id}:${step}`, () => api(`/api/specimens/${enc(id)}/mark-sent`, { body: { step } }), `Touch 0${step} marked as sent`);
}

export function cancelSchedule(id: string): Promise<unknown> {
  return act(`cancel:${id}`, () => api(`/api/specimens/${enc(id)}/cancel-schedule`, { body: {} }), 'Schedule canceled');
}

export function extend(id: string, hours = 72): Promise<unknown> {
  return act(`extend:${id}`, () => api(`/api/specimens/${enc(id)}/extend`, { body: { hours } }), `Room live for another ${hours}h`);
}

export async function startCheckup(id: string, company: string): Promise<void> {
  const r = await act(`checkup:${id}`, () => api<{ prospectId: string; queued: number }>(`/api/specimens/${enc(id)}/checkup`, { body: {} }), `Researching ${company} for their free checkup`);
  if (r?.prospectId) navigate(`#compose/${r.prospectId}`);
}

export function archive(id: string): Promise<unknown> {
  if (!confirm('Archive this room now? The link will return a polite 410 page.')) return Promise.resolve(null);
  return act(`archive:${id}`, () => api(`/api/specimens/${enc(id)}`, { method: 'DELETE' }), 'Room archived');
}

export function dnc(id: string, company: string): Promise<unknown> {
  if (!confirm(`Add ${company} to Do Not Contact? Scheduled touches are canceled and the room is archived.`)) return Promise.resolve(null);
  return act(`dnc:${id}`, () => api(`/api/specimens/${enc(id)}/dnc`, { body: {} }), `${company} is on Do Not Contact`);
}

export function patch(id: string, body: Record<string, unknown>, okText = 'Saved'): Promise<unknown> {
  return act(`patch:${id}`, () => api(`/api/specimens/${enc(id)}`, { method: 'PATCH', body }), okText);
}

export function fulfill(id: string, kind: 'brief' | 'reply', body?: string): Promise<unknown> {
  return act(`fulfill:${id}`, () => api(`/api/specimens/${enc(id)}/fulfill`, { body: { kind, body } }), kind === 'brief' ? 'Threaded Gmail draft created with the brief and JSON-LD attached' : 'Threaded reply draft created in Gmail');
}

export async function copyBrief(id: string): Promise<void> {
  const res = await fetch(`/api/specimens/${enc(id)}/brief.md`, { credentials: 'same-origin' });
  if (!res.ok) return toast('Could not load the brief', 'error');
  await copyText(await res.text());
  toast('Brief copied as Markdown');
}

export async function openDrawer(id: string): Promise<void> {
  S.drawerId = id;
  await loadDrawer(id);
  requestAnimationFrame(() => {
    const d = document.getElementById('room-drawer') as HTMLDialogElement | null;
    if (d && !d.open) d.showModal();
  });
}

export function closeDrawer(): void {
  S.drawer = null;
  S.drawerId = null;
  (document.getElementById('room-drawer') as HTMLDialogElement | null)?.close();
  if (location.hash.startsWith('#rooms/')) history.replaceState(null, '', '#rooms');
  update();
}

/** Dispatches a queue action id (from the server's cadence engine) to the right operator action. */
export function runQueueAction(action: string, item: { specimenId: string; company: string }): void {
  const { specimenId: id, company } = item;
  const step = (n: string) => Number(n.slice(-1)) as 1 | 2 | 3;
  if (/^send_t\d$/.test(action)) void sendNow(id, step(action), company);
  else if (/^schedule_t\d$/.test(action)) openSchedule(id, step(action), company);
  else if (/^mark_sent_t\d$/.test(action)) void markSent(id, step(action));
  else if (action === 'cancel_schedule') void cancelSchedule(id);
  else if (action === 'mark_done') void patch(id, { done: true }, `${company} marked done`);
  else if (action === 'snooze') void patch(id, { snoozeDays: 2 }, `${company} snoozed 2 business days`);
  else if (action === 'extend') void extend(id);
  else if (action === 'regenerate') void extend(id);
  else if (action === 'draft_brief') void fulfill(id, 'brief');
  else if (action === 'start_checkup') void startCheckup(id, company);
  else if (action === 'copy_brief') void copyBrief(id);
  else if (action === 'draft_reply') void openDrawer(id);
  else if (action === 'edit') void openDrawer(id);
}

export const ACTION_LABELS: Record<string, string> = {
  send_t1: 'Send 01',
  send_t2: 'Send 02',
  send_t3: 'Send 03',
  schedule_t1: 'Schedule',
  schedule_t2: 'Schedule',
  schedule_t3: 'Schedule',
  mark_sent_t1: 'Sent manually',
  mark_sent_t2: 'Sent manually',
  cancel_schedule: 'Cancel schedule',
  mark_done: 'Done',
  snooze: 'Snooze',
  extend: 'Extend 72h',
  regenerate: 'Regenerate room',
  start_checkup: 'Start checkup',
  draft_brief: 'Draft brief reply',
  copy_brief: 'Copy brief',
  draft_reply: 'Open reply',
  edit: 'Fix address',
};
