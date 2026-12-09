import { html, nothing } from 'lit-html';
import { live } from 'lit-html/directives/live.js';
import { repeat } from 'lit-html/directives/repeat.js';
import { archive, cancelSchedule, closeDrawer, copyBrief, dnc, draftTouch, extend, fulfill, markSent, openDrawer, openSchedule, patch, schedule, sendNow } from '../actions.ts';
import type { SpecimenSummary, StudioState } from '../lib.ts';
import { ago, copyText, countdown, stamp, toLocalInput } from '../lib.ts';
import { brandName, busy, offerName, S, toast, update } from '../store.ts';

const OUTCOMES: Array<[string, string]> = [
  ['active', 'Active'],
  ['files_sent', 'Files sent'],
  ['call_booked', 'Call booked'],
  ['proposal', 'Proposal'],
  ['won', 'Won'],
  ['closed', 'Closed'],
  ['dnc', 'Do Not Contact'],
];

function touchPips(s: SpecimenSummary) {
  const pip = (n: number, at: number | null) => html`<span class="pip ${at ? 'on' : ''}" title=${at ? `Touch 0${n} sent ${new Date(at).toLocaleString()}` : `Touch 0${n} not sent`}>0${n}</span>`;
  return html`<span class="pips">${pip(1, s.touch1SentAt)}${pip(2, s.touch2SentAt)}${pip(3, s.touch3SentAt)}</span>`;
}

function stateChip(s: SpecimenSummary) {
  if (s.unsubscribedAt) return html`<span class="label l-error">Opted out</span>`;
  if (s.bouncedAt) return html`<span class="label l-error">Bounced</span>`;
  if (s.repliedAt) return html`<span class="label l-hot">Replied${s.replyCommand ? ` ${s.replyCommand}` : ''}</span>`;
  if (s.state === 'live') return html`<span class="label l-ok">Live · ${countdown(s.expiresAt, S.clock)}</span>`;
  return html`<span class="label l-skipped">Archived</span>`;
}

function roomRow(s: SpecimenSummary) {
  return html`<tr>
    <td><button class="link mono" @click=${() => openDrawer(s.id)}>${s.id}</button></td>
    <td><div class="p-co">${s.company}</div><div class="mute small">${s.firstName ?? ''} ${s.email ? html`<span class="mono">${s.email}</span>` : nothing}</div></td>
    <td><span class="chip">${offerName(s.offer)}</span></td>
    <td>${stateChip(s)}</td>
    <td>${touchPips(s)}</td>
    <td class="mono">${s.humanReads}<span class="mute">/${s.views}</span>${s.copies ? html` <span class="chip ok" title="JSON-LD copied">⧉ ${s.copies}</span>` : nothing}${s.downloads ? html` <span class="chip ok" title="Downloads">↓ ${s.downloads}</span>` : nothing}</td>
    <td class="mute small">${s.lastHumanAt ? ago(s.lastHumanAt, S.clock) : s.lastViewAt ? html`<span title="Only bot or suspect hits">${ago(s.lastViewAt, S.clock)}*</span>` : 'not opened'}</td>
    <td><span class="small">${OUTCOMES.find((o) => o[0] === s.outcome)?.[1] ?? s.outcome}</span></td>
  </tr>`;
}

export function roomsView(st: StudioState) {
  const q = S.roomQ.trim().toLowerCase();
  const f = S.roomFilter;
  const list = st.specimens.filter((s) => {
    if (q && !`${s.id} ${s.company} ${s.email ?? ''} ${s.domain ?? ''}`.toLowerCase().includes(q)) return false;
    if (f === 'live') return s.state === 'live';
    if (f === 'archived') return s.state === 'archived';
    if (f === 'replied') return !!s.repliedAt;
    if (f === 'unsent') return !s.touch1SentAt && s.state === 'live';
    return true;
  });
  return html`<section class="panel" aria-labelledby="rooms-h">
    <header class="panel-h wrap">
      <h2 id="rooms-h">Rooms</h2>
      <div class="seg" role="radiogroup" aria-label="Filter rooms">
        ${[['all', 'All'], ['live', 'Live'], ['unsent', 'Not sent'], ['replied', 'Replied'], ['archived', 'Archived']].map(
          ([id, label]) => html`<button role="radio" aria-checked=${f === id} class=${f === id ? 'on' : ''} @click=${() => ((S.roomFilter = id), update())}>${label}</button>`,
        )}
      </div>
      <input class="search" type="search" placeholder="Filter" aria-label="Filter rooms" .value=${live(S.roomQ)} @input=${(e: Event) => ((S.roomQ = (e.target as HTMLInputElement).value), update())} />
      <a class="btn ghost sm" href="/api/export.csv" download>Export CSV</a>
    </header>
    ${list.length
      ? html`<div class="table-wrap"><table class="table stack">
          <thead><tr><th>ID</th><th>Company</th><th>Offer</th><th>State</th><th>Touches</th><th title="Confirmed human reads / all hits">Reads</th><th>Last read</th><th>Outcome</th></tr></thead>
          <tbody>${repeat(list, (s) => s.id, roomRow)}</tbody>
        </table></div>
        <p class="mute small">Reads count only confirmed human engagement (scroll or dwell on the room page). Bots, link scanners and prefetches are filtered out and never counted as opens. * means only unconfirmed hits so far.</p>`
      : html`<div class="empty"><p>${st.specimens.length ? 'No rooms match.' : 'No rooms yet. Publish one from the Composer.'}</p></div>`}
  </section>`;
}

// ---------- drawer ----------

const EVENT_LABEL: Record<string, string> = {
  view: 'Visit',
  engaged: 'Read',
  copy_jsonld: 'Copied JSON-LD',
  download: 'Download',
  late_hit: 'Late visit',
  suspect_hit: 'Unconfirmed hit',
  bot_hit: 'Bot',
  leave: 'Left',
};

export function drawer(st: StudioState) {
  const d = S.drawer;
  if (!d) return html`<dialog id="room-drawer" class="drawer" @close=${closeDrawer}></dialog>`;
  const s = d.summary;
  const sp = d.specimen;
  const gm = st.gmail.connected;
  const next: 1 | 2 | 3 | null = !s.touch1SentAt ? 1 : !s.touch2SentAt ? 2 : !s.touch3SentAt && st.settings.touch3Enabled ? 3 : null;
  const optedOut = !!s.unsubscribedAt || s.outcome === 'dnc';
  const scheduled = d.touches.filter((t) => t.status === 'scheduled');
  return html`<dialog id="room-drawer" class="drawer" aria-labelledby="dr-h" @close=${closeDrawer} @click=${(e: MouseEvent) => e.target === e.currentTarget && closeDrawer()}>
    <div class="drawer-body">
      <header class="drawer-h">
        <div>
          <h2 id="dr-h"><span class="mono">${s.id}</span> ${s.company}</h2>
          <p class="mute small">${brandName(s.brand)} · ${offerName(s.offer)} · published ${stamp(s.publishedAt, st.timezone)}</p>
        </div>
        <button class="btn ghost sm" aria-label="Close" @click=${closeDrawer}>Esc</button>
      </header>

      <div class="row gap wrap">${stateChip(s)} ${touchPips(s)} ${s.oooUntil && s.oooUntil > S.clock ? html`<span class="chip warn">OOO until ${stamp(s.oooUntil, st.timezone)}</span>` : nothing}</div>

      <section class="drawer-sec">
        <h3>Room</h3>
        <p class="small">${s.headline}</p>
        <div class="row gap wrap">
          <a class="btn sm" href=${s.previewUrl} target="_blank" rel="noopener">Owner preview</a>
          <button class="btn ghost sm" @click=${() => copyText(s.roomUrl).then(() => toast('Link copied'))}>Copy link</button>
          <a class="btn ghost sm" href=${`/api/specimens/${encodeURIComponent(s.id)}/brief.md`} download>Brief .md</a>
          <a class="btn ghost sm" href=${`/api/specimens/${encodeURIComponent(s.id)}/patch.jsonld`} download=${`${s.slug}.jsonld`}>Patch .jsonld</a>
          ${s.state === 'live'
            ? html`<button class="btn ghost sm" ?disabled=${busy(`extend:${s.id}`)} @click=${() => extend(s.id)}>Extend 72h</button>
                <button class="btn ghost sm" @click=${() => archive(s.id)}>Archive now</button>`
            : html`<button class="btn sm" ?disabled=${optedOut || busy(`extend:${s.id}`)} @click=${() => extend(s.id)}>Regenerate 72h</button>`}
        </div>
        <dl class="stats">
          <div><dt>Reads</dt><dd class="mono">${s.humanReads}</dd></div>
          <div><dt>All hits</dt><dd class="mono">${s.views}</dd></div>
          <div><dt>Filtered</dt><dd class="mono">${s.suspectHits}</dd></div>
          <div><dt>Depth</dt><dd class="mono">${Math.round(s.maxScroll)}%</dd></div>
          <div><dt>Time</dt><dd class="mono">${Math.round(s.dwellMs / 1000)}s</dd></div>
          <div><dt>Copies</dt><dd class="mono">${s.copies}</dd></div>
          <div><dt>Downloads</dt><dd class="mono">${s.downloads}</dd></div>
          <div><dt>Late</dt><dd class="mono">${s.lateHits}</dd></div>
        </dl>
      </section>

      <section class="drawer-sec">
        <h3>Sequence</h3>
        ${optedOut
          ? html`<p class="banner bad small">Opted out. No further touches can be sent.</p>`
          : next
            ? html`<div class="row gap wrap">
                <button class="btn primary sm" ?disabled=${!gm || busy(`send:${s.id}:${next}`)} @click=${() => sendNow(s.id, next, s.company)}>Send 0${next} now</button>
                <button class="btn sm" ?disabled=${!gm} @click=${() => openSchedule(s.id, next, s.company)}>Schedule 0${next}</button>
                <button class="btn ghost sm" ?disabled=${!gm} @click=${() => draftTouch(s.id, next, s.company)}>Gmail draft</button>
                <button class="btn ghost sm" @click=${() => markSent(s.id, next)}>I sent it manually</button>
              </div>`
            : html`<p class="mute small">All touches sent.</p>`}
        ${scheduled.length
          ? html`<p class="small">Scheduled: ${scheduled.map((t) => html`touch 0${t.step} at ${stamp(t.scheduledFor, st.timezone)} `)} <button class="link sm" @click=${() => cancelSchedule(s.id)}>Cancel</button></p>`
          : nothing}
        <ol class="touches small">
          ${d.touches.map(
            (t) => html`<li><b>0${t.step}</b> ${t.status} ${t.sentAt ? stamp(t.sentAt, st.timezone) : t.scheduledFor ? `for ${stamp(t.scheduledFor, st.timezone)}` : ''} <span class="mute">${t.subject}</span>${t.error ? html` <span class="warn-t">${t.error}</span>` : nothing}${t.approvedBy ? html` <span class="mute">approved by ${t.approvedBy}</span>` : nothing}</li>`,
          )}
        </ol>
      </section>

      ${s.repliedAt
        ? html`<section class="drawer-sec reply">
            <h3>Reply ${s.replyCommand ? html`<span class="chip hot">${s.replyCommand}</span>` : nothing} ${s.replyIntent ? html`<span class="chip">${s.replyIntent.replace('_', ' ')}</span>` : nothing}</h3>
            <blockquote class="small">${s.replySnippet}</blockquote>
            ${s.replyCommand === '01'
              ? html`<div class="row gap wrap">
                  <button class="btn primary sm" ?disabled=${!gm || busy(`fulfill:${s.id}`)} @click=${() => fulfill(s.id, 'brief')}>Draft threaded reply with brief attached</button>
                  <button class="btn ghost sm" @click=${() => copyBrief(s.id)}>Copy brief</button>
                </div>`
              : nothing}
            <div class="field">
              <label for="reply-draft">Suggested reply ${sp.replyDraft ? html`<span class="label l-modeled">drafted by Claude, review before sending</span>` : nothing}</label>
              <textarea id="reply-draft" rows="6" .value=${live(sp.replyDraft ?? '')}></textarea>
            </div>
            <button class="btn sm" ?disabled=${!gm || busy(`fulfill:${s.id}`)} @click=${() => fulfill(s.id, 'reply', (document.getElementById('reply-draft') as HTMLTextAreaElement).value)}>Create Gmail draft in thread</button>
          </section>`
        : nothing}

      <section class="drawer-sec">
        <h3>Outcome and notes</h3>
        <div class="row gap wrap">
          <label class="inline">Outcome
            <select .value=${live(s.outcome)} @change=${(e: Event) => {
              const v = (e.target as HTMLSelectElement).value;
              if (v === 'dnc') return void dnc(s.id, s.company);
              void patch(s.id, { outcome: v }, 'Outcome saved');
            }}>${OUTCOMES.map(([v, l]) => html`<option value=${v}>${l}</option>`)}</select>
          </label>
          <button class="btn ghost sm" @click=${() => patch(s.id, { snoozeDays: 3 }, 'Snoozed 3 business days')}>Snooze 3d</button>
          <button class="btn ghost sm" @click=${() => patch(s.id, { done: !s.done }, s.done ? 'Back in the queue' : 'Marked done')}>${s.done ? 'Undo done' : 'Mark done'}</button>
          ${optedOut ? nothing : html`<button class="btn ghost sm danger" @click=${() => dnc(s.id, s.company)}>Do Not Contact</button>`}
        </div>
        ${s.bouncedAt
          ? html`<form class="row gap" @submit=${(e: SubmitEvent) => {
              e.preventDefault();
              const v = String(new FormData(e.target as HTMLFormElement).get('email') ?? '');
              void patch(s.id, { email: v }, 'Address updated');
            }}><input name="email" type="email" aria-label="Corrected email" placeholder="Working address" required /><button class="btn sm">Update address</button></form>`
          : nothing}
        <label class="sr" for="notes">Notes</label>
        <textarea id="notes" rows="3" placeholder="Notes (private)" .value=${live(sp.notes)} @change=${(e: Event) => patch(s.id, { notes: (e.target as HTMLTextAreaElement).value }, 'Notes saved')}></textarea>
      </section>

      <section class="drawer-sec">
        <h3>Timeline</h3>
        <ol class="timeline small">
          ${d.events.map(
            (e) => html`<li class="t-${e.type}"><time class="mono mute">${stamp(e.at, st.timezone)}</time> <span>${String(e.data.message ?? EVENT_LABEL[e.type] ?? e.type)}</span>${e.data.country ? html` <span class="mute">${String(e.data.country)}${e.data.device ? ` · ${String(e.data.device)}` : ''}</span>` : nothing}</li>`,
          )}
        </ol>
      </section>
    </div>
  </dialog>`;
}

// ---------- schedule dialog ----------

export function sendDialog(st: StudioState) {
  const d = S.sendDialog;
  const close = () => {
    (document.getElementById('send-dialog') as HTMLDialogElement | null)?.close();
    S.sendDialog = null;
    update();
  };
  return html`<dialog id="send-dialog" class="modal" aria-labelledby="sd-h" @close=${() => ((S.sendDialog = null), update())}>
    ${d
      ? html`<form method="dialog" @submit=${(e: SubmitEvent) => {
          e.preventDefault();
          const auto = (e.submitter as HTMLButtonElement | null)?.value === 'auto';
          const at = auto || !d.at ? null : new Date(d.at).getTime();
          close();
          void schedule(d.id, d.step, at, d.company);
        }}>
          <h2 id="sd-h">Schedule touch 0${d.step} to ${d.company}</h2>
          <p class="mute small">Next window picks the recipient's morning (${st.settings.sendWindowStart} to ${st.settings.sendWindowEnd} their time), skips weekends, US holidays and your quiet days, and respects the daily cap of ${st.settings.dailySendCap}. Scheduling is your approval: it sends at that time unless you cancel, they reply, or they opt out.</p>
          <div class="field"><label for="sd-at">Or pick a time (your clock)</label><input id="sd-at" type="datetime-local" min=${toLocalInput(Date.now())} .value=${live(d.at)} @input=${(e: Event) => ((d.at = (e.target as HTMLInputElement).value), update())} /></div>
          <div class="row gap">
            <button type="button" class="btn ghost" @click=${close}>Cancel</button>
            <span class="grow"></span>
            <button class="btn" value="pick" ?disabled=${!d.at}>Schedule at that time</button>
            <button class="btn primary" value="auto">Next send window</button>
          </div>
        </form>`
      : nothing}
  </dialog>`;
}
