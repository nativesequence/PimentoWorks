import { html, nothing, type TemplateResult } from 'lit-html';
import { live } from 'lit-html/directives/live.js';
import { keyed } from 'lit-html/directives/keyed.js';
import { PROBE_MODELS, probeEffortOptions, type ProbeProvider } from '../../src/core/probe-models.ts';
import { CLAUDE_MODELS, MUSE_MODEL, MUSE_NAME, effortOptions } from '../../src/core/claude-models.ts';
import type { Brand, Offer, Settings, StudioState } from '../lib.ts';
import { api, ago, stamp } from '../lib.ts';
import { act, busy, S, update } from '../store.ts';

const TABS: Array<[typeof S.settingsTab, string]> = [
  ['sequence', 'Sequence'],
  ['brands', 'Brands'],
  ['offers', 'Offers'],
  ['engines', 'AI engines'],
  ['gmail', 'Gmail'],
  ['deliverability', 'Deliverability'],
  ['dnc', 'Do Not Contact'],
];

export async function loadSettingsExtras(): Promise<void> {
  const tab = S.settingsTab;
  if (tab === 'deliverability' && !S.deliverability) S.deliverability = await api<NonNullable<typeof S.deliverability>>('/api/deliverability').catch(() => null);
  if (tab === 'dnc') S.suppression = (await api<{ items: NonNullable<typeof S.suppression> }>('/api/suppression').catch(() => ({ items: [] }))).items;
  if (tab === 'gmail') S.jobs = (await api<{ jobs: NonNullable<typeof S.jobs> }>('/api/jobs').catch(() => ({ jobs: [] }))).jobs;
  update();
}

function draft(st: StudioState): Settings {
  S.settingsDraft ??= structuredClone(st.settings);
  return S.settingsDraft;
}

function dirty(st: StudioState): boolean {
  return !!S.settingsDraft && JSON.stringify(S.settingsDraft) !== JSON.stringify(st.settings);
}

async function save(): Promise<void> {
  const r = await act('settings', () => api<{ settings: Settings }>('/api/settings', { method: 'PUT', body: S.settingsDraft }), 'Settings saved');
  if (r) S.settingsDraft = structuredClone(r.settings);
}

function num(label: string, id: string, value: number, set: (n: number) => void, opts: { min?: number; max?: number; hint?: string; suffix?: string } = {}): TemplateResult {
  return html`<div class="field">
    <label for=${id}>${label}</label>
    <div class="row gap"><input id=${id} type="number" min=${opts.min ?? 0} max=${opts.max ?? 9999} .value=${live(String(value))} @input=${(e: Event) => (set(Number((e.target as HTMLInputElement).value)), update())} />${opts.suffix ? html`<span class="mute">${opts.suffix}</span>` : nothing}</div>
    ${opts.hint ? html`<p class="hint">${opts.hint}</p>` : nothing}
  </div>`;
}

function text(label: string, id: string, value: string, set: (v: string) => void, opts: { rows?: number; hint?: string; type?: string; placeholder?: string } = {}): TemplateResult {
  return html`<div class="field">
    <label for=${id}>${label}</label>
    ${opts.rows
      ? html`<textarea id=${id} rows=${opts.rows} .value=${live(value)} @input=${(e: Event) => (set((e.target as HTMLTextAreaElement).value), update())}></textarea>`
      : html`<input id=${id} type=${opts.type ?? 'text'} placeholder=${opts.placeholder ?? ''} .value=${live(value)} @input=${(e: Event) => (set((e.target as HTMLInputElement).value), update())} />`}
    ${opts.hint ? html`<p class="hint">${opts.hint}</p>` : nothing}
  </div>`;
}

function sequenceTab(d: Settings) {
  return html`<div class="form-grid">
    ${num('Room lifetime', 'ttl', d.roomTtlHours, (n) => (d.roomTtlHours = n), { min: 1, max: 336, suffix: 'hours', hint: 'The countdown on every new room. Default 72.' })}
    ${num('Keep archived rooms', 'ret', d.retainDays, (n) => (d.retainDays = n), { min: 7, max: 90, suffix: 'days', hint: 'Then content and events are purged. Late visits until then can trigger a regenerate.' })}
    ${num('Touch 02 after', 't2', d.touch2BusinessDays, (n) => (d.touch2BusinessDays = n), { min: 1, max: 20, suffix: 'business days' })}
    <div class="field">
      <label class="check"><input type="checkbox" .checked=${live(d.touch3Enabled)} @change=${(e: Event) => ((d.touch3Enabled = (e.target as HTMLInputElement).checked), update())} /> Offer a touch 03 (last note)</label>
    </div>
    ${d.touch3Enabled ? num('Touch 03 after touch 02', 't3', d.touch3BusinessDays, (n) => (d.touch3BusinessDays = n), { min: 1, max: 30, suffix: 'business days' }) : nothing}
    ${text('Send window start (recipient time)', 'ws', d.sendWindowStart, (v) => (d.sendWindowStart = v), { type: 'time' })}
    ${text('Send window end', 'we', d.sendWindowEnd, (v) => (d.sendWindowEnd = v), { type: 'time' })}
    ${num('Daily send cap', 'cap', d.dailySendCap, (n) => (d.dailySendCap = n), { min: 1, max: 200, hint: 'New sender domains: stay under 30 a day for the first month.' })}
    ${num('Minimum gap between sends', 'gap', d.minGapMinutes, (n) => (d.minGapMinutes = n), { min: 0, max: 240, suffix: 'minutes' })}
    ${text('Quiet days (YYYY-MM-DD, one per line)', 'quiet', d.quietDays.join('\n'), (v) => (d.quietDays = v.split(/\s+/).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x))), { rows: 3, hint: 'Weekends and US federal holidays are skipped automatically.' })}
  </div>`;
}

function brandCard(b: Brand, d: Settings) {
  const set = <K extends keyof Brand>(k: K) => (v: string) => ((b as unknown as Record<string, unknown>)[k] = v);
  return html`<fieldset class="group card">
    <legend>${b.name} <span class="mono mute">${b.idPrefix}</span></legend>
    <div class="form-grid">
      ${text('Name', `b-${b.id}-name`, b.name, set('name'))}
      ${text('Room ID prefix', `b-${b.id}-pre`, b.idPrefix, (v) => (b.idPrefix = v.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4)))}
      ${text('Sender name', `b-${b.id}-sn`, b.senderName, set('senderName'))}
      ${text('Sender email', `b-${b.id}-se`, b.senderEmail, set('senderEmail'), { type: 'email', hint: 'Must be the connected Gmail address or a verified send-as alias. Blank uses SENDER_EMAIL.' })}
      ${text('Website', `b-${b.id}-web`, b.website, set('website'), { type: 'url' })}
      ${text('Booking link (for 02 replies)', `b-${b.id}-book`, b.bookingUrl, set('bookingUrl'), { type: 'url' })}
      ${text('Postal address (CAN-SPAM)', `b-${b.id}-addr`, b.address, set('address'), { hint: 'A street address or PO box. Required in every commercial email.' })}
      ${text('Signature', `b-${b.id}-sig`, b.signature, set('signature'), { rows: 3 })}
      ${text('Voice (guides AI drafting)', `b-${b.id}-voice`, b.voice, set('voice'), { rows: 3 })}
    </div>
    <div class="swatches" aria-label="Palette">${Object.entries(b.palette).map(
      ([k, v]) => html`<label class="swatch"><input type="color" .value=${live(v)} @input=${(e: Event) => ((b.palette = { ...b.palette, [k]: (e.target as HTMLInputElement).value }), update())} /><span class="small">${k}</span></label>`,
    )}</div>
    ${d.brands.length > 1 ? html`<button class="btn ghost sm danger" @click=${() => ((d.brands = d.brands.filter((x) => x !== b)), update())}>Remove brand</button>` : nothing}
  </fieldset>`;
}

function offerCard(o: Offer, d: Settings) {
  const set = <K extends keyof Offer>(k: K) => (v: string) => ((o as unknown as Record<string, unknown>)[k] = v);
  return html`<fieldset class="group card">
    <legend>${o.name}</legend>
    <div class="form-grid">
      ${text('Name', `o-${o.id}-name`, o.name, set('name'))}
      ${text('Short label', `o-${o.id}-short`, o.short, set('short'))}
      <div class="field"><label for=${`o-${o.id}-brand`}>Brand</label><select id=${`o-${o.id}-brand`} .value=${live(o.brand)} @change=${(e: Event) => ((o.brand = (e.target as HTMLSelectElement).value), update())}>${d.brands.map((b) => html`<option value=${b.id}>${b.name}</option>`)}</select></div>
      ${text('Room title', `o-${o.id}-rt`, o.roomTitle, set('roomTitle'))}
      ${text('Promise', `o-${o.id}-pr`, o.promise, set('promise'), { rows: 2 })}
      ${text('Deliverables (one per line)', `o-${o.id}-del`, o.deliverables.join('\n'), (v) => (o.deliverables = v.split('\n').filter((x) => x.trim())), { rows: 3 })}
      ${text('Boundaries', `o-${o.id}-bd`, o.boundaries, set('boundaries'), { rows: 2, hint: 'What the room does not claim. Shown on every room.' })}
      ${o.evergreen ? nothing : text('Research focus (for the AI)', `o-${o.id}-pf`, o.probeFocus, set('probeFocus'), { rows: 2 })}
    </div>
    ${o.evergreen ? nothing : html`<label class="check"><input type="checkbox" .checked=${live(o.checkupReport ?? o.id === 'checkup')} @change=${(e: Event) => ((o.checkupReport = (e.target as HTMLInputElement).checked), update())} /> Six-area checkup report: adds Google Maps and reviews lookups (about $0.07 a prospect), and the email shows a preview of the report.</label>`}
    <label class="check"><input type="checkbox" .checked=${live(!!o.evergreen)} @change=${(e: Event) => ((o.evergreen = (e.target as HTMLInputElement).checked || undefined), update())} /> Evergreen: same message for everyone, no research. Rooms become the six-check self-checkup.</label>
    ${d.offers.length > 1 ? html`<button class="btn ghost sm danger" @click=${() => ((d.offers = d.offers.filter((x) => x !== o)), update())}>Remove offer</button>` : nothing}
  </fieldset>`;
}

function draftingModelFields(d: Settings, engine: Settings['primaryEngine'], savedClaude: string): TemplateResult {
  const models: Array<{ id: string; name: string }> = engine === 'muse' ? [{ id: MUSE_MODEL, name: MUSE_NAME }] : [...CLAUDE_MODELS];
  if (engine === 'claude' && !models.some(({ id }) => id === savedClaude)) models.push({ id: savedClaude, name: `Current model (${savedClaude})` });
  const selected = engine === 'muse' ? MUSE_MODEL : d.models.anthropic;
  return html`<div class="field">
    <label for=${`model-${engine}`}>Primary model</label>
    <select id=${`model-${engine}`} @change=${(event: Event) => {
      if (engine === 'claude') d.models.anthropic = (event.currentTarget as HTMLSelectElement).value;
      update();
    }}>
      ${models.map(({ id, name }) => html`<option value=${id} .selected=${live(selected === id)}>${name}</option>`)}
    </select>
    ${effortField(`effort-${engine}`, effortOptions(engine), d.draftingEfforts?.[engine] ?? 'auto', (value) => {
      d.draftingEfforts = { ...d.draftingEfforts, [engine]: value };
    })}
  </div>`;
}

function effortField(id: string, choices: readonly Settings['thinkingEffort'][], value: Settings['thinkingEffort'], set: (v: Settings['thinkingEffort']) => void) {
  return html`<label for=${id}>Thinking effort</label>
    <select id=${id} @change=${(event: Event) => {
      set((event.currentTarget as HTMLSelectElement).value as Settings['thinkingEffort']);
      update();
    }}>
      ${choices.map((v) => html`<option value=${v} .selected=${live((value ?? 'auto') === v)}>${v === 'auto' ? 'Automatic' : v === 'xhigh' ? 'Extra high' : v[0].toUpperCase() + v.slice(1)}</option>`)}
    </select>`;
}

function probeModelFields(d: Settings, provider: ProbeProvider) {
  const models = PROBE_MODELS[provider];
  const selected = d.models[provider];
  const custom = !models.some((m) => m.id === selected);
  const efforts = probeEffortOptions(provider, selected);
  const setModel = (value: string) => {
    d.models[provider] = value;
    if (!probeEffortOptions(provider, value).includes(d.probeEfforts[provider])) d.probeEfforts[provider] = 'auto';
    update();
  };
  return html`<div class="field">
    <label for=${`m-${provider}`}>Primary model</label>
    <select id=${`m-${provider}`} @change=${(e: Event) => setModel((e.currentTarget as HTMLSelectElement).value)}>
      ${models.map(({ id, name }) => html`<option value=${id} .selected=${live(selected === id)}>${name}</option>`)}
      <option value="" .selected=${live(custom)}>Custom model</option>
    </select>
    ${custom ? text('Model ID', `model-id-${provider}`, selected, setModel) : nothing}
    ${effortField(`effort-${provider}`, efforts, d.probeEfforts[provider], (v) => { d.probeEfforts[provider] = v; })}
    ${provider === 'perplexity' && efforts.length === 1 ? html`<span class="hint">Choose GPT-6 Luna for adjustable thinking effort.</span>` : nothing}
  </div>`;
}

function credentialField(st: StudioState, name: string, label: string) {
  const status = st.credentials?.[name];
  if (!status) return nothing;
  const path = `/api/credentials/${name}`;
  return keyed(name, html`<form class="field" autocomplete="off" @submit=${async (e: SubmitEvent) => {
    e.preventDefault();
    const input = (e.currentTarget as HTMLFormElement).elements.namedItem('credential') as HTMLInputElement;
    const saved = await act(path, () => api(path, { method: 'PUT', body: { value: input.value } }), `${label} saved`);
    if (saved) input.value = '';
  }}>
    <label for=${name}>${label}</label>
    <input id=${name} name="credential" type="password" required maxlength="8192" autocomplete="new-password" spellcheck="false"
      placeholder=${status.configured ? 'Enter replacement' : 'Enter credential'} ?disabled=${busy(path)} />
    <div class="row gap wrap">
      <button class="btn sm" type="submit" ?disabled=${busy(path)}>${status.configured ? 'Replace' : 'Save'}</button>
      ${status.stored ? html`<button class="btn ghost sm" type="button" ?disabled=${busy(path)} @click=${() => {
        if (confirm(`Remove the saved ${label}? A configured Worker credential will take effect if present.`)) {
          void act(path, () => api(path, { method: 'DELETE' }), `${label} removed`);
        }
      }}>Remove</button>` : nothing}
    </div>
  </form>`);
}

function enginesTab(d: Settings, st: StudioState) {
  const keys: Record<string, [string, string]> = {
    chatgpt: ['openai', 'OPENAI_API_KEY'],
    perplexity: ['perplexity', 'PERPLEXITY_API_KEY'],
    gemini: ['gemini', 'GEMINI_API_KEY'],
    claude: ['anthropic', 'ANTHROPIC_API_KEY'],
    muse: ['meta', 'META_API_KEY'],
  };
  const names: Record<string, string> = { chatgpt: 'ChatGPT (OpenAI)', perplexity: 'Perplexity', gemini: 'Gemini', claude: 'Claude', muse: 'Muse (Meta)' };
  return html`<p class="mute small">Each enabled engine is asked a branded and an unbranded category question with web search on. A missing key or a reached budget cap shows as "unavailable", never as a made-up reading.</p>
    <div class="engines-grid">${(Object.keys(names) as Array<keyof Settings['enginesEnabled']>).map((id) => {
      const [model, env] = keys[id];
      const has = st.integrations[model];
      return html`<fieldset class="group card">
        <legend>${names[id]} ${has ? html`<span class="label l-ok">key set</span>` : html`<span class="label l-skipped">no key</span>`}</legend>
        <label class="check"><input type="checkbox" .checked=${live(d.enginesEnabled[id])} @change=${(e: Event) => ((d.enginesEnabled = { ...d.enginesEnabled, [id]: (e.target as HTMLInputElement).checked }), update())} /> Probe this engine</label>
        ${id === 'claude' || id === 'muse'
          ? draftingModelFields(d, id, st.settings.models.anthropic)
          : probeModelFields(d, model as ProbeProvider)}
        ${credentialField(st, env, `${model === 'meta' ? 'Meta' : names[id]} API key`)}
      </fieldset>`;
    })}</div>
    <div class="field">
      <label for="drafting-engine">Drafting engine</label>
      <select id="drafting-engine" @change=${(e: Event) => {
        d.primaryEngine = (e.currentTarget as HTMLSelectElement).value as Settings['primaryEngine'];
        update();
      }}>
        <option value="claude" .selected=${live(d.primaryEngine === 'claude')}>Claude</option>
        <option value="muse" .selected=${live(d.primaryEngine === 'muse')}>Muse (Meta)</option>
      </select>
      <span class="hint">Writes room and email drafts, rewrites, and reply suggestions using the selected engine’s model and thinking effort.</span>
    </div>
    <fieldset class="group card">
      <legend>Google Maps (Places API) ${st.integrations.places ? html`<span class="label l-ok">key set</span>` : html`<span class="label l-skipped">no key</span>`}</legend>
      <p class="small">Checkup offers look up the Google Business Profile, rating, review total and one local search position. Two calls, about $0.07 a prospect, counted against the same budget caps.</p>
      ${credentialField(st, 'GOOGLE_PLACES_API_KEY', 'Google Places API key')}
    </fieldset>`;
}

function gmailTab(st: StudioState) {
  const g = st.gmail;
  return html`<div class="stack">
    ${credentialField(st, 'GOOGLE_CLIENT_ID', 'Google OAuth client ID')}
    ${credentialField(st, 'GOOGLE_CLIENT_SECRET', 'Google OAuth client secret')}
    ${g.connected
      ? html`<p>Connected as <b>${g.email}</b> ${g.connectedAt ? html`<span class="mute">since ${stamp(g.connectedAt, st.timezone)}</span>` : nothing}</p>
          <p class="small">Last sync: ${g.lastSyncAt ? ago(g.lastSyncAt, S.clock) : 'never'}${st.lastSync ? html` <span class="mute">(${st.lastSync.replies ?? 0} replies, ${st.lastSync.sent ?? 0} manual sends reconciled)</span>` : nothing}</p>
          ${g.lastSyncError ? html`<p class="banner bad small">${g.lastSyncError}</p>` : nothing}
          <div class="row gap">
            <button class="btn" ?disabled=${busy('sync')} @click=${() => act('sync', () => api('/api/gmail/sync', { body: {} }), 'Gmail synced')}>Sync now</button>
            <button class="btn ghost danger" @click=${() => confirm('Disconnect Gmail? Sends and reply sync stop until you reconnect.') && act('disc', () => api('/api/gmail/disconnect', { body: {} }), 'Gmail disconnected')}>Disconnect</button>
          </div>`
      : st.integrations.googleOAuth
        ? html`<p>Connect the Gmail account you send from. The Studio asks for compose and read-only access: it creates drafts and sends only when you click, and reads replies to your threads.</p>
            <a class="btn primary" href="/auth/google/start">Connect Gmail</a>`
        : html`<p class="banner warn">Save your Google OAuth client ID and secret to connect Gmail.</p>`}
    <h3>Background jobs</h3>
    ${S.jobs?.length
      ? html`<ul class="small">${S.jobs.map((j) => html`<li><span class="mono">${j.kind}</span> ${j.ref} <span class="label l-${j.status === 'failed' ? 'error' : 'skipped'}">${j.status}</span> ${j.error ? html`<span class="warn-t">${j.error}</span>` : nothing}</li>`)}</ul>`
      : html`<p class="mute small">No pending jobs.</p>`}
    <button class="btn ghost sm" ?disabled=${busy('run')} @click=${() => act('run', () => api('/api/run', { body: {} }), 'Ran due work')}>Run due work now</button>
  </div>`;
}

function deliverabilityTab() {
  const d = S.deliverability;
  if (!d) return html`<div class="empty"><span class="spinner"></span></div>`;
  return html`<ul class="checks">${d.checks.map(
    (c) => html`<li class="check-row c-${c.status}"><span class="label l-${c.status === 'pass' ? 'ok' : c.status === 'warn' ? 'modeled' : 'error'}">${c.status}</span><div><b>${c.label}</b><p class="small mute">${c.detail}</p></div></li>`,
  )}</ul>
  <button class="btn ghost sm" @click=${() => ((S.deliverability = null), void loadSettingsExtras())}>Re-check</button>`;
}

function dncTab() {
  const items = S.suppression ?? [];
  return html`<form class="row gap wrap" @submit=${(e: Event) => {
      e.preventDefault();
      const v = S.dncInput.trim();
      if (!v) return;
      void act('dnc-add', () => api('/api/suppression', { body: { value: v, reason: 'added by operator' } }), `${v} added`).then(() => ((S.dncInput = ''), loadSettingsExtras()));
    }}>
      <label class="sr" for="dnc-in">Email or domain</label>
      <input id="dnc-in" class="grow" placeholder="person@company.com or company.com" .value=${live(S.dncInput)} @input=${(e: Event) => (S.dncInput = (e.target as HTMLInputElement).value)} />
      <button class="btn">Add</button>
    </form>
    <p class="mute small">Checked on import, publish, every send and every scheduled send. Opt-outs from the unsubscribe link or a 03 reply land here automatically.</p>
    ${items.length
      ? html`<div class="table-wrap"><table class="table small">
          <thead><tr><th>Value</th><th>Kind</th><th>Reason</th><th>Source</th><th>Added</th><th><span class="sr">Remove</span></th></tr></thead>
          <tbody>${items.map(
            (i) => html`<tr><td class="mono">${i.value}</td><td>${i.kind}</td><td>${i.reason}</td><td class="mute">${i.source}</td><td class="mute">${ago(i.createdAt, S.clock)}</td>
              <td><button class="btn ghost sm" @click=${() => confirm(`Remove ${i.value} from Do Not Contact? Only do this if they asked to hear from you again.`) && act(`dnc-rm`, () => api(`/api/suppression?value=${encodeURIComponent(i.value)}`, { method: 'DELETE' }), 'Removed').then(loadSettingsExtras)}>Remove</button></td></tr>`,
          )}</tbody>
        </table></div>`
      : html`<p class="mute">The list is empty.</p>`}`;
}

export function settingsView(st: StudioState) {
  const d = draft(st);
  const tab = S.settingsTab;
  const editable = ['sequence', 'brands', 'offers', 'engines'].includes(tab);
  return html`<section class="panel settings" aria-labelledby="set-h">
    <header class="panel-h wrap">
      <h2 id="set-h">Settings</h2>
      <span class="grow"></span>
      ${editable && dirty(st)
        ? html`<button class="btn ghost sm" @click=${() => ((S.settingsDraft = structuredClone(st.settings)), update())}>Discard</button>
            <button class="btn primary sm" ?disabled=${busy('settings')} @click=${save}>Save changes</button>`
        : nothing}
    </header>
    <div class="tabs" role="tablist" aria-label="Settings sections" @keydown=${tabKeys}>
      ${TABS.map(
        ([id, label]) => html`<button role="tab" id=${`tab-${id}`} aria-selected=${tab === id} tabindex=${tab === id ? 0 : -1} class=${tab === id ? 'on' : ''} @click=${() => {
          S.settingsTab = id;
          update();
          void loadSettingsExtras();
        }}>${label}</button>`,
      )}
    </div>
    <div role="tabpanel" aria-labelledby=${`tab-${tab}`} class="tabpanel">
      ${tab === 'sequence' ? sequenceTab(d) : nothing}
      ${tab === 'brands'
        ? html`${d.brands.map((b) => brandCard(b, d))}
            <button class="btn ghost sm" @click=${() => {
              const base = structuredClone(d.brands[0]);
              d.brands = [...d.brands, { ...base, id: `brand-${Date.now().toString(36)}`, name: 'New brand', idPrefix: 'NB' }];
              update();
            }}>Add brand</button>`
        : nothing}
      ${tab === 'offers'
        ? html`${d.offers.map((o) => offerCard(o, d))}
            <button class="btn ghost sm" @click=${() => {
              const base = structuredClone(d.offers[0]);
              d.offers = [...d.offers, { ...base, id: `offer-${Date.now().toString(36)}`, name: 'New offer', short: 'New' }];
              update();
            }}>Add offer</button>`
        : nothing}
      ${tab === 'engines' ? enginesTab(d, st) : nothing}
      ${tab === 'gmail' ? gmailTab(st) : nothing}
      ${tab === 'deliverability' ? deliverabilityTab() : nothing}
      ${tab === 'dnc' ? dncTab() : nothing}
    </div>
  </section>`;
}

/** Arrow-key navigation across a tablist (WAI-ARIA tabs pattern). */
export function tabKeys(e: KeyboardEvent, list?: HTMLElement): void {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
  const tabs = [...(list ?? (e.currentTarget as HTMLElement)).querySelectorAll<HTMLButtonElement>('[role=tab]')];
  const i = tabs.indexOf(document.activeElement as HTMLButtonElement);
  const n = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
  e.preventDefault();
  tabs[n].focus();
  tabs[n].click();
}
