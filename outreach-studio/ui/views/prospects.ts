import { html, nothing } from 'lit-html';
import { live } from 'lit-html/directives/live.js';
import { repeat } from 'lit-html/directives/repeat.js';
import { openDrawer } from '../actions.ts';
import type { ProspectRow, StudioState } from '../lib.ts';
import { api, ago } from '../lib.ts';
import { act, busy, navigate, offerName, refresh, S, toast, update } from '../store.ts';

const STATUS_LABEL: Record<string, string> = {
  new: 'New',
  researching: 'Researching',
  ready: 'Ready',
  published: 'Published',
  skipped: 'Skipped',
  dnc: 'Do Not Contact',
};

const SAMPLE = 'company,website,email,first_name,category,city\nAcme Robotics,https://acme.example,dana@acme.example,Dana,Industrial robotics,Pittsburgh';

async function importRows(): Promise<void> {
  const text = S.importText.trim();
  if (!text) return;
  const r = await act(
    'import',
    () => api<{ created: number; skipped: Array<{ company: string; reason: string }>; queued: number }>('/api/prospects', { body: { csv: text, research: S.importResearch } }),
    (r) => `${r.created} added${r.skipped.length ? `, ${r.skipped.length} skipped` : ''}${r.queued ? `, ${r.queued} queued for research` : ''}`,
  );
  if (r) {
    S.importResult = r;
    if (r.created) S.importText = '';
  }
}

async function onFile(e: Event): Promise<void> {
  const f = (e.target as HTMLInputElement).files?.[0];
  if (!f) return;
  if (f.size > 1_500_000) return void alert('That file is over 1.5 MB. Split it into smaller batches.');
  S.importText = await f.text();
  update();
}

function research(ids: string[], engines = true) {
  return act(`research:${ids.join(',')}`, () => api<{ queued: number }>(`/api/prospects/${encodeURIComponent(ids[0])}/research`, { body: { engines } }), 'Research queued');
}

async function researchSelected(): Promise<void> {
  const ids = [...S.selected];
  for (const id of ids) await act(`research:${id}`, () => api(`/api/prospects/${encodeURIComponent(id)}/research`, { body: { engines: true } }), undefined, false);
  S.selected.clear();
  toast(`${ids.length} queued for research`);
  await refresh();
}

function setStatus(p: ProspectRow, status: 'skipped' | 'new') {
  return act(`p:${p.id}`, () => api(`/api/prospects/${encodeURIComponent(p.id)}`, { method: 'PATCH', body: { status } }), status === 'skipped' ? `${p.company} skipped` : `${p.company} restored`);
}

function remove(p: ProspectRow) {
  if (!confirm(`Delete ${p.company} and its research?`)) return;
  return act(`p:${p.id}`, () => api(`/api/prospects/${encodeURIComponent(p.id)}`, { method: 'DELETE' }), `${p.company} deleted`);
}

function flagChips(p: ProspectRow) {
  return p.flags.map((f) => {
    if (f === 'dnc') return html`<span class="chip bad">DNC</span>`;
    const [state, id] = f.split(':');
    return html`<button class="chip ${state === 'live' ? 'ok' : ''}" @click=${() => openDrawer(id)} title="Open room ${id}">${state} ${id}</button>`;
  });
}

function row(p: ProspectRow) {
  const sel = S.selected.has(p.id);
  const blocked = p.status === 'dnc' || p.flags.includes('dnc');
  return html`<tr class=${sel ? 'sel' : ''}>
    <td><input type="checkbox" aria-label="Select ${p.company}" .checked=${live(sel)} @change=${(e: Event) => {
      if ((e.target as HTMLInputElement).checked) S.selected.add(p.id);
      else S.selected.delete(p.id);
      update();
    }} /></td>
    <td>
      <div class="p-co">${p.company}</div>
      <div class="mute small">${p.domain ?? 'no site'}${p.city ? ` · ${p.city}` : ''}${p.category ? ` · ${p.category}` : ''}</div>
    </td>
    <td><div>${p.firstName ?? html`<span class="mute">no name</span>`}</div><div class="mute small mono">${p.email ?? 'no email'}</div></td>
    <td><span class="chip">${offerName(p.offer)}</span></td>
    <td>${p.fitScore !== null ? html`<span class="fit mono f${Math.round(p.fitScore / 25)}" title=${p.fitReasons.join('\n')}>${p.fitScore}</span>` : html`<span class="mute">-</span>`}</td>
    <td><span class="status s-${p.status}">${STATUS_LABEL[p.status] ?? p.status}</span> ${flagChips(p)}</td>
    <td class="mute small">${ago(p.updatedAt, S.clock)}</td>
    <td class="row-actions">
      ${p.status === 'researching'
        ? html`<span class="spinner" aria-label="Researching"></span>`
        : html`<button class="btn ghost sm" ?disabled=${blocked || busy(`research:${p.id}`)} @click=${() => research([p.id])}>${p.status === 'new' ? 'Research' : 'Re-run'}</button>`}
      <button class="btn ${p.status === 'ready' ? 'primary' : ''} sm" ?disabled=${blocked} @click=${() => navigate(`#compose/${p.id}`)}>Compose</button>
      <details class="menu">
        <summary class="btn ghost sm" aria-label="More for ${p.company}">⋯</summary>
        <div class="menu-pop">
          ${p.status === 'skipped' ? html`<button @click=${() => setStatus(p, 'new')}>Restore</button>` : html`<button @click=${() => setStatus(p, 'skipped')}>Skip</button>`}
          <button class="danger" @click=${() => remove(p)}>Delete</button>
        </div>
      </details>
    </td>
  </tr>`;
}

export function prospectsView(st: StudioState) {
  const q = S.prospectQ.trim().toLowerCase();
  const list = st.prospects.filter(
    (p) => (S.prospectStatus === 'all' || p.status === S.prospectStatus) && (!q || `${p.company} ${p.domain ?? ''} ${p.email ?? ''} ${p.city ?? ''} ${p.category ?? ''}`.toLowerCase().includes(q)),
  );
  const counts = st.prospects.reduce<Record<string, number>>((a, p) => ((a[p.status] = (a[p.status] ?? 0) + 1), a), {});
  return html`
    <div class="split">
      <section class="panel import" aria-labelledby="imp-h">
        <header class="panel-h"><h2 id="imp-h">Import</h2></header>
        <p class="mute small">Paste CSV (any column order: company, website, email, first name, category, city, timezone, offer, brand) or drop a file. Duplicates and Do Not Contact entries are caught on the way in.</p>
        <label class="sr" for="imp">CSV rows</label>
        <textarea id="imp" class="mono" rows="7" placeholder=${SAMPLE} .value=${live(S.importText)} @input=${(e: Event) => (S.importText = (e.target as HTMLTextAreaElement).value)}></textarea>
        <div class="row gap wrap">
          <label class="file btn ghost sm">Choose CSV<input type="file" accept=".csv,text/csv,text/plain" @change=${onFile} /></label>
          <label class="check"><input type="checkbox" .checked=${live(S.importResearch)} @change=${(e: Event) => (S.importResearch = (e.target as HTMLInputElement).checked)} /> Research right away</label>
          <span class="grow"></span>
          <button class="btn primary" ?disabled=${busy('import')} @click=${importRows}>${busy('import') ? 'Importing' : 'Import'}</button>
        </div>
        ${S.importResult?.skipped.length
          ? html`<details class="skipped"><summary>${S.importResult.skipped.length} skipped</summary><ul>${S.importResult.skipped.map((s) => html`<li><b>${s.company}</b>: ${s.reason}</li>`)}</ul></details>`
          : nothing}
        <p class="mute small">Research is passive: a polite read of the public site, robots.txt and llms.txt, plus answer-engine probes within the AI budget. Nothing is submitted to their site.</p>
      </section>

      <section class="panel grow" aria-labelledby="pl-h">
        <header class="panel-h wrap">
          <h2 id="pl-h">Prospects</h2>
          <div class="seg" role="radiogroup" aria-label="Filter by status">
            ${['all', 'ready', 'new', 'researching', 'published', 'skipped', 'dnc'].map(
              (s) => html`<button role="radio" aria-checked=${S.prospectStatus === s} class=${S.prospectStatus === s ? 'on' : ''} @click=${() => ((S.prospectStatus = s), update())}>${s === 'all' ? 'All' : STATUS_LABEL[s]}${s !== 'all' && counts[s] ? html` <span class="mono">${counts[s]}</span>` : nothing}</button>`,
            )}
          </div>
          <input class="search" type="search" placeholder="Filter" aria-label="Filter prospects" .value=${live(S.prospectQ)} @input=${(e: Event) => ((S.prospectQ = (e.target as HTMLInputElement).value), update())} />
          <button class="btn sm" @click=${() => navigate('#compose')}>New room</button>
        </header>
        ${S.selected.size
          ? html`<div class="bulk" role="toolbar" aria-label="Bulk actions">
              <span>${S.selected.size} selected</span>
              <button class="btn sm" @click=${researchSelected}>Research selected</button>
              <button class="btn ghost sm" @click=${() => (S.selected.clear(), update())}>Clear</button>
            </div>`
          : nothing}
        ${list.length
          ? html`<div class="table-wrap"><table class="table stack">
              <thead><tr><th><span class="sr">Select</span></th><th>Company</th><th>Contact</th><th>Offer</th><th>Fit</th><th>Status</th><th>Updated</th><th><span class="sr">Actions</span></th></tr></thead>
              <tbody>${repeat(list, (p) => p.id, row)}</tbody>
            </table></div>`
          : html`<div class="empty"><p>${st.prospects.length ? 'No prospects match that filter.' : 'No prospects yet.'}</p></div>`}
      </section>
    </div>
  `;
}

