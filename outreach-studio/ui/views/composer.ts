// Composer: evidence on the left, editable room + email in the middle, live email preview on the right.
import { html, nothing, type TemplateResult } from 'lit-html';
import { ifDefined } from 'lit-html/directives/if-defined.js';
import { live } from 'lit-html/directives/live.js';
import { draftTouch, openDrawer, openSchedule, sendNow } from '../actions.ts';
import type { CheckupReport, Draft, EmailCopy, EngineReading, PlacesReading, SiteScan, SpecimenDetail, SpecimenSummary, StudioState } from '../lib.ts';
import { api, ApiError, ago, copyText, countDashes, countdown, usd } from '../lib.ts';
import { withoutOpeningAddresses } from '../../src/core/email-copy.ts';
import { renameRecipient } from '../recipient-name.ts';
import type { ComposerState } from '../store.ts';
import { act, brandName, busy, navigate, offerName, S, toast, update } from '../store.ts';

const enc = encodeURIComponent;

// ---------- loading ----------

export async function ensureComposer(prospectId: string): Promise<void> {
  if (S.composer?.prospectId === prospectId) return;
  S.composer = {
    prospectId,
    draft: null,
    loading: true,
    content: null,
    copy: null,
    email: '',
    firstName: '',
    ttlHours: S.state?.settings.roomTtlHours ?? 72,
    subjectVariant: -1,
    step: 1,
    mode: 'html',
    preview: null,
    previewTimer: 0,
    previewRevision: 0,
    jsonLdError: null,
    rewriting: null,
    published: null,
    gmailDrafts: null,
    tab: 'room',
  };
  update();
  await reloadDraft(true);
}

export async function reloadDraft(resetEdits: boolean): Promise<void> {
  const c = S.composer;
  if (!c) return;
  try {
    const d = await api<Draft>(`/api/prospects/${enc(c.prospectId)}/draft`);
    c.draft = d;
    if (resetEdits || !c.content) {
      c.content = structuredClone(d.content);
      c.copy = withoutOpeningAddresses(structuredClone(d.copy), d.prospect.firstName);
      c.email = d.prospect.email ?? '';
      c.firstName = d.prospect.firstName ?? '';
      c.jsonLdError = null;
    }
  } catch (err) {
    toast(err instanceof Error ? err.message : String(err), 'error');
  } finally {
    c.loading = false;
    update();
    schedulePreview(0);
    if (S.composer === c) void loadGmailDrafts(c);
  }
}

/** Called by the live feed when research for this prospect finishes. */
export function onResearchEvent(prospectId: string, done: boolean): void {
  if (S.composer?.prospectId !== prospectId) return;
  if (done) {
    const edited = S.composer.draft && JSON.stringify(S.composer.copy) !== JSON.stringify(S.composer.draft.copy);
    if (edited && !confirm('Fresh research is in. Replace your edits with the new draft?')) return void reloadDraft(false);
    void reloadDraft(true);
  }
}

function schedulePreview(delay = 450): void {
  const c = S.composer;
  if (!c) return;
  clearTimeout(c.previewTimer);
  const revision = ++c.previewRevision;
  c.previewTimer = window.setTimeout(() => void loadPreview(c, revision), delay);
}

async function loadPreview(c: ComposerState, revision: number): Promise<void> {
  if (S.composer !== c || !c.copy || !c.draft) return;
  try {
    const r = await api<NonNullable<ComposerState['preview']>>('/api/preview', {
      body: {
        step: c.step,
        copy: c.copy,
        brand: c.draft.prospect.brand,
        company: c.draft.prospect.company,
        firstName: c.firstName,
        id: c.published?.id ?? c.draft.nextId,
        ttlHours: c.ttlHours,
        subjectVariant: c.subjectVariant,
      },
    });
    if (S.composer !== c || c.previewRevision !== revision) return;
    c.preview = r;
    update();
  } catch (err) {
    if (S.composer === c && c.previewRevision === revision && !(err instanceof ApiError && err.status === 401)) c.preview = null;
  }
}

// ---------- editing helpers ----------

function setCopy<K extends keyof EmailCopy>(k: K, v: EmailCopy[K]): void {
  const c = S.composer!;
  c.copy = { ...c.copy!, [k]: v };
  if (k === 't1Subject') {
    c.copy.t2Subject = `Re: ${v}`;
    c.copy.t3Subject = `Re: ${v}`;
  }
  schedulePreview();
  update();
}

function setRecipientName(input: HTMLInputElement): void {
  const c = S.composer!;
  const nextName = input.value.trim();
  input.value = nextName;
  if (!c.copy || c.firstName === nextName) return;
  c.copy = withoutOpeningAddresses(renameRecipient(withoutOpeningAddresses(c.copy, c.firstName), c.firstName, nextName, c.draft?.prospect.company), nextName);
  c.firstName = nextName;
  schedulePreview(0);
  update();
}

function setContent(k: string, v: unknown): void {
  const c = S.composer!;
  c.content = { ...c.content!, [k]: v } as ComposerState['content'];
  update();
}

const REWRITE_CHIPS = ['Shorter', 'Warmer', 'More specific to them', 'Plainer words', 'More confident'];

async function rewrite(field: string, text: string, instruction: string, apply: (v: string) => void): Promise<void> {
  const c = S.composer!;
  const nameAtStart = c.firstName;
  const r = await act(
    `rewrite:${field}`,
    () => api<{ text: string }>('/api/rewrite', { body: { field, text, instruction, brand: c.draft?.prospect.brand, ref: c.prospectId } }),
    'Rewritten. Undo with Ctrl+Z in the field if you prefer the old one.',
    false,
  );
  if (r?.text && S.composer === c) {
    if (c.firstName !== nameAtStart) {
      toast("The first name changed. Run Rewrite again to use the updated name.", "info");
      return;
    }
    apply(r.text);
    if (c.copy) c.copy = withoutOpeningAddresses(c.copy, c.firstName);
    c.rewriting = null;
    update();
  }
}

function field(label: string, key: string, value: string, apply: (v: string) => void, opts: { rows?: number; hint?: string; ai?: boolean; mono?: boolean } = {}): TemplateResult {
  const c = S.composer!;
  const id = `f-${key}`;
  const dashes = countDashes(value);
  const rows = opts.rows ?? 1;
  return html`<div class="field">
    <div class="field-h">
      <label for=${id}>${label}</label>
      ${dashes ? html`<span class="chip warn" title="Dashes are converted to hyphens on publish">${dashes} dash${dashes > 1 ? 'es' : ''}</span>` : nothing}
      ${opts.ai !== false && S.state?.integrations.anthropic
        ? html`<button class="link sm" aria-expanded=${c.rewriting === key} @click=${() => ((c.rewriting = c.rewriting === key ? null : key), update())}>Rewrite</button>`
        : nothing}
    </div>
    ${rows > 1
      ? html`<textarea id=${id} class=${opts.mono ? 'mono' : ''} rows=${rows} .value=${live(value)} @input=${(e: Event) => apply((e.target as HTMLTextAreaElement).value)}></textarea>`
      : html`<input id=${id} type="text" .value=${live(value)} @input=${(e: Event) => apply((e.target as HTMLInputElement).value)} />`}
    ${opts.hint ? html`<p class="hint">${opts.hint}</p>` : nothing}
    ${c.rewriting === key
      ? html`<form class="rewrite" @submit=${(e: SubmitEvent) => {
          e.preventDefault();
          const v = (new FormData(e.target as HTMLFormElement).get('ins') as string) || 'Tighter';
          void rewrite(key, value, v, apply);
        }}>
          <div class="chips">${REWRITE_CHIPS.map((ch) => html`<button type="button" class="chip" @click=${() => rewrite(key, value, ch, apply)}>${ch}</button>`)}</div>
          <div class="row gap">
            <input name="ins" type="text" placeholder="Or say how: mention their robots.txt, cut to two sentences" aria-label="Rewrite instruction" />
            <button class="btn sm primary" ?disabled=${busy(`rewrite:${key}`)}>${busy(`rewrite:${key}`) ? 'Writing' : 'Go'}</button>
          </div>
        </form>`
      : nothing}
  </div>`;
}

// ---------- research panel ----------

const LABEL_TEXT: Record<string, string> = { ok: 'Observed', unavailable: 'Unavailable', error: 'Error', skipped: 'Skipped' };

function engineCard(e: EngineReading) {
  return html`<article class="engine e-${e.status}">
    <header>
      <b>${e.label}</b>
      <span class="label l-${e.status}">${LABEL_TEXT[e.status] ?? e.status}</span>
    </header>
    ${e.status === 'ok'
      ? html`<p class="small">${e.summary ?? e.answerExcerpt ?? ''}</p>
          <ul class="facts small">
            <li>${e.citesDomain ? 'Cites their site' : 'Does not cite their site'}</li>
            ${e.mentioned !== undefined ? html`<li>${e.mentioned ? 'Named in the category answer' : 'Not named in the category answer'}</li>` : nothing}
            <li>${e.citations.length} source${e.citations.length === 1 ? '' : 's'}</li>
          </ul>`
      : html`<p class="small mute">${e.reason ?? 'No reading.'}</p>`}
    <details class="how">
      <summary>How we checked this</summary>
      <dl class="small">
        <dt>Query</dt><dd>${e.query ?? 'not run'}</dd>
        ${e.categoryQuery ? html`<dt>Category query</dt><dd>${e.categoryQuery}</dd>` : nothing}
        <dt>Model</dt><dd class="mono">${e.model ?? '-'}</dd>
        <dt>When</dt><dd>${e.probedAt ? new Date(e.probedAt).toLocaleString() : '-'}</dd>
        <dt>Cost</dt><dd class="mono">${usd(e.costUsd)}</dd>
        <dt>Limits</dt><dd>One sample from one session. Answers vary by user, place and time.</dd>
      </dl>
      ${e.answerExcerpt ? html`<blockquote class="small">${e.answerExcerpt}</blockquote>` : nothing}
      ${e.citations.length ? html`<ol class="cites small">${e.citations.slice(0, 8).map((c) => html`<li><a href=${c.url} target="_blank" rel="noopener noreferrer">${c.title || c.url}</a></li>`)}</ol>` : nothing}
    </details>
  </article>`;
}

function scanCard(s: SiteScan | null) {
  if (!s) return html`<p class="mute small">No site scan yet.</p>`;
  if (s.status !== 'ok') return html`<p class="small"><span class="label l-error">${s.status}</span> ${s.error ?? ''}</p>`;
  const blocked = s.robots.aiBots.filter((b) => b.access === 'blocked');
  return html`<dl class="scan small">
      <dt>Page</dt><dd>${s.title ?? '(no title)'} <span class="mute">${s.httpStatus} · ${s.responseMs}ms${s.https ? '' : ' · no HTTPS'}</span></dd>
      <dt>Structured data</dt><dd>${s.jsonLdTypes.length ? s.jsonLdTypes.join(', ') : html`<span class="warn-t">none</span>`}${s.jsonLdErrors ? html` <span class="warn-t">${s.jsonLdErrors} broken</span>` : nothing}</dd>
      <dt>AI crawlers</dt><dd>${s.robots.found ? (blocked.length ? html`<span class="warn-t">${blocked.length} blocked:</span> ${blocked.map((b) => b.bot).join(', ')}` : 'none blocked') : 'no robots.txt'}</dd>
      <dt>llms.txt</dt><dd>${s.llmsTxt ? 'present' : 'missing'}</dd>
      <dt>Sitemap</dt><dd>${s.sitemap ? 'present' : 'missing'}</dd>
      <dt>Profiles</dt><dd>${s.sameAs.length + s.socialLinks.length || 'none linked'}</dd>
    </dl>`;
}

const AREA_LABEL: Record<string, [string, string]> = { good: ['l-ok', 'Working'], mixed: ['l-modeled', 'Needs work'], gap: ['l-error', 'Broken'], not_checked: ['l-skipped', 'Not checked'] };

function checkupCard(r: CheckupReport) {
  return html`<ul class="areas small">${r.areas.map(
    (a) => html`<li><span class="label ${AREA_LABEL[a.status][0]}">${AREA_LABEL[a.status][1]}</span> <b>${a.label}</b><br /><span class="mute">${a.line}</span></li>`,
  )}</ul>
    <p class="mute small">Graded from the readings below by fixed rules. It is locked: edits to the room text never change it.</p>`;
}

function placesCard(g: PlacesReading | null | undefined) {
  if (!g) return html`<p class="mute small">No Google Maps lookup yet.</p>`;
  if (g.status !== 'ok')
    return html`<p class="small"><span class="label l-${g.status === 'no_match' ? 'error' : g.status === 'error' ? 'error' : 'unavailable'}">${g.status === 'no_match' ? 'No profile found' : g.status}</span> ${g.reason ?? ''}</p>`;
  return html`<dl class="scan small">
    <dt>Profile</dt><dd>${g.name ?? '-'} ${g.mapsUrl ? html`<a href=${g.mapsUrl} target="_blank" rel="noopener noreferrer">open</a>` : nothing}</dd>
    <dt>Rating</dt><dd>${g.rating ?? 'none'} · ${g.reviewCount ?? 0} reviews</dd>
    <dt>Phone</dt><dd>${g.phone ?? 'none listed'}</dd>
    <dt>Hours, photos</dt><dd>${g.hoursListed ? 'hours listed' : html`<span class="warn-t">no hours</span>`} · ${g.photoCount ?? 0} photos</dd>
    <dt>Local search</dt><dd>${g.localStatus === 'ok' ? html`"${g.localQuery}": ${g.localRank ? `#${g.localRank}` : html`<span class="warn-t">not in top ${g.localResults}</span>`}` : `not checked${g.localReason ? ` (${g.localReason})` : ''}`}</dd>
    <dt>Cost</dt><dd class="mono">${usd(g.costUsd)}</dd>
  </dl>`;
}

function evergreenPanel(d: Draft) {
  const p = d.prospect;
  return html`<section class="panel research" aria-labelledby="r-h">
    <header class="panel-h"><h2 id="r-h">Evergreen</h2></header>
    <p class="small">One message for every business. No research runs and nothing is spent, so you can send it to a whole list.</p>
    <ul class="facts small">
      <li>The room is a six-check self-checkup the owner runs from a phone.</li>
      <li>It claims nothing about ${p.company}: no rankings, no readings, no AI answers.</li>
      <li>A reply of 01 asks for the real free checkup. It lands in Today as <b>Start checkup</b>, which researches them on the checkup offer.</li>
    </ul>
    <p class="mute small">Research spend for this prospect: <span class="mono">${usd(0)}</span></p>
  </section>`;
}

function researchPanel(d: Draft) {
  const r = d.research;
  const p = d.prospect;
  return html`<section class="panel research" aria-labelledby="r-h">
    <header class="panel-h">
      <h2 id="r-h">Evidence</h2>
      ${p.status === 'researching'
        ? html`<span class="spinner" aria-label="Researching"></span>`
        : html`<button class="btn ghost sm" ?disabled=${busy(`research:${p.id}`)} @click=${() => act(`research:${p.id}`, () => api(`/api/prospects/${enc(p.id)}/research`, { body: { engines: true } }), 'Research queued')}>Re-run</button>`}
    </header>
    ${p.fitScore !== null
      ? html`<div class="fitbox"><span class="fit mono f${Math.round(p.fitScore / 25)}">${p.fitScore}</span><ul class="small">${p.fitReasons.map((x) => html`<li>${x}</li>`)}</ul></div>`
      : nothing}
    ${r.synthesisError ? html`<p class="banner warn small">AI drafting unavailable: ${r.synthesisError}. The draft uses the honest template instead.</p>` : nothing}
    ${d.content.checkup ? html`<h3>Checkup</h3>${checkupCard(d.content.checkup)}<h3>Google Maps</h3>${placesCard(r.places)}` : nothing}
    <h3>Site</h3>
    ${scanCard(r.scan)}
    <h3>Answer engines</h3>
    ${r.engines.length ? r.engines.map(engineCard) : html`<p class="mute small">No engine readings yet.</p>`}
    <p class="mute small">Research spend for this prospect: <span class="mono">${usd(r.costUsd)}</span></p>
  </section>`;
}

// ---------- room editor ----------

function evergreenEditor(c: ComposerState) {
  const ct = c.content!;
  const checks = [ct.primaryFix, ...ct.nextFixes];
  const setCheck = (i: number, patch: Partial<(typeof checks)[number]>) => {
    const next = checks.map((x, j) => (j === i ? { ...x, ...patch } : x));
    setContent('primaryFix', next[0]);
    setContent('nextFixes', next.slice(1));
  };
  return html`
    <div class="evidence-note small"><span class="label l-skipped">Evergreen</span> Same checklist for everyone. Nothing here is observed about this business, so keep it that way: no claims about their site, rankings or reviews.</div>
    ${field('Headline', 'headline', ct.headline, (v) => setContent('headline', v), { rows: 2 })}
    ${field('Summary', 'summary', ct.summary, (v) => setContent('summary', v), { rows: 3 })}
    ${checks.map(
      (f, i) => html`<fieldset class="group">
        <legend>Check ${i + 1}</legend>
        ${field('Title', `ck${i}-title`, f.title, (v) => setCheck(i, { title: v }))}
        ${field('Steps (one per line)', `ck${i}-steps`, f.steps.join('\n'), (v) => setCheck(i, { steps: v.split('\n').filter((x) => x.trim()) }), { rows: 3, ai: false })}
        ${field('Why it matters', `ck${i}-why`, f.why, (v) => setCheck(i, { why: v }), { rows: 2 })}
      </fieldset>`,
    )}
    ${field('Boundaries (what this room does not claim)', 'boundaries', ct.boundaries, (v) => setContent('boundaries', v), { rows: 3 })}
  `;
}

function roomEditor(c: ComposerState) {
  const ct = c.content!;
  if (ct.mode === 'evergreen') return evergreenEditor(c);
  const pf = ct.primaryFix;
  return html`
    <div class="evidence-note small"><span class="label l-${ct.generatedBy !== 'template' ? 'ok' : 'skipped'}">${ct.generatedBy !== 'template' ? `Drafted by ${ct.generatedBy === 'muse' ? 'Muse Ember 1.1' : 'Claude'} from observed evidence` : 'Template draft'}</span> Readings stay as observed; your edits to framing are yours.</div>
    ${field('Headline (the observed signal)', 'headline', ct.headline, (v) => setContent('headline', v), { rows: 2 })}
    ${field('Summary', 'summary', ct.summary, (v) => setContent('summary', v), { rows: 4 })}
    <fieldset class="group">
      <legend>Primary fix</legend>
      ${field('Title', 'pf-title', pf.title, (v) => setContent('primaryFix', { ...pf, title: v }))}
      ${field('Why it matters', 'pf-why', pf.why, (v) => setContent('primaryFix', { ...pf, why: v }), { rows: 3 })}
      ${field('Steps (one per line)', 'pf-steps', pf.steps.join('\n'), (v) => setContent('primaryFix', { ...pf, steps: v.split('\n').filter((x) => x.trim()) }), { rows: 4, ai: false })}
    </fieldset>
    <fieldset class="group">
      <legend>Next fixes</legend>
      ${ct.nextFixes.map(
        (f, i) => html`<div class="fix-row">
          <input type="text" aria-label="Fix ${i + 1} title" .value=${live(f.title)} @input=${(e: Event) => setContent('nextFixes', ct.nextFixes.map((x, j) => (j === i ? { ...x, title: (e.target as HTMLInputElement).value } : x)))} />
          <select aria-label="Effort" .value=${live(f.effort)} @change=${(e: Event) => setContent('nextFixes', ct.nextFixes.map((x, j) => (j === i ? { ...x, effort: (e.target as HTMLSelectElement).value as 'S' | 'M' | 'L' } : x)))}>
            <option>S</option><option>M</option><option>L</option>
          </select>
          <button class="btn ghost sm" aria-label="Remove fix ${i + 1}" @click=${() => setContent('nextFixes', ct.nextFixes.filter((_, j) => j !== i))}>Remove</button>
        </div>`,
      )}
      <button class="btn ghost sm" @click=${() => setContent('nextFixes', [...ct.nextFixes, { title: 'New fix', why: '', steps: [], effort: 'S' }])}>Add fix</button>
    </fieldset>
    <div class="field">
      <div class="field-h">
        <label for="f-jsonld">JSON-LD patch</label>
        ${c.jsonLdError ? html`<span class="chip bad">${c.jsonLdError}</span>` : html`<span class="chip ok">valid JSON</span>`}
        <button class="link sm" @click=${() => copyText(ct.jsonLd).then(() => toast('JSON-LD copied'))}>Copy</button>
      </div>
      <textarea id="f-jsonld" class="mono code" rows="14" spellcheck="false" .value=${live(ct.jsonLd)} @input=${(e: Event) => {
        const v = (e.target as HTMLTextAreaElement).value;
        try {
          JSON.parse(v);
          c.jsonLdError = null;
        } catch (err) {
          c.jsonLdError = (err as Error).message.slice(0, 60);
        }
        setContent('jsonLd', v);
      }}></textarea>
    </div>
    ${field('Boundaries (what this room does not claim)', 'boundaries', ct.boundaries, (v) => setContent('boundaries', v), { rows: 3 })}
  `;
}

// ---------- email editor ----------

function emailEditor(c: ComposerState) {
  const cp = c.copy!;
  const currentVariants = () => c.copy!.t1SubjectVariants.length ? c.copy!.t1SubjectVariants : [c.copy!.t1Subject];
  const variants = currentVariants();
  return html`
    <div class="row gap wrap">
      <div class="field grow"><label for="f-to">To</label><input id="f-to" type="email" autocomplete="off" .value=${live(c.email)} @input=${(e: Event) => ((c.email = (e.target as HTMLInputElement).value), update())} /></div>
      <div class="field"><label for="f-fn">First name</label><input id="f-fn" type="text" .value=${c.firstName} @change=${(e: Event) => setRecipientName(e.target as HTMLInputElement)} @keydown=${(e: KeyboardEvent) => {
        if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); (e.target as HTMLInputElement).blur(); }
      }} title="Tab out or press Enter to update the name in the email draft." /></div>
    </div>
    <fieldset class="group">
      <legend>Subject (A/B)</legend>
      <p class="hint">Leave on Auto to rotate variants across rooms; Insights shows which one earns replies.</p>
      <div class="variants" role="radiogroup" aria-label="Subject variant">
        <label class="check"><input type="radio" name="sv" .checked=${live(c.subjectVariant === -1)} @change=${() => ((c.subjectVariant = -1), schedulePreview(), update())} /> Auto</label>
        ${variants.map(
          (v, i) => html`<div class="variant">
            <input type="radio" name="sv" aria-label="Use variant ${i + 1}" .checked=${live(c.subjectVariant === i)} @change=${() => ((c.subjectVariant = i), schedulePreview(), update())} />
            <input type="text" aria-label="Subject variant ${i + 1}" .value=${live(v)} @input=${(e: Event) => {
              const nv = [...currentVariants()];
              nv[i] = (e.target as HTMLInputElement).value;
              c.copy = { ...c.copy!, t1SubjectVariants: nv, ...(i === 0 ? { t1Subject: nv[0], t2Subject: `Re: ${nv[0]}`, t3Subject: `Re: ${nv[0]}` } : {}) };
              schedulePreview();
              update();
            }} />
            ${variants.length > 1 ? html`<button class="btn ghost sm" aria-label="Remove variant ${i + 1}" @click=${() => {
              const nv = currentVariants().filter((_, j) => j !== i);
              c.copy = { ...c.copy!, t1SubjectVariants: nv, t1Subject: nv[0], t2Subject: `Re: ${nv[0]}`, t3Subject: `Re: ${nv[0]}` };
              c.subjectVariant = -1;
              schedulePreview();
              update();
            }}>×</button>` : nothing}
          </div>`,
        )}
        ${variants.length < 3 ? html`<button class="btn ghost sm" @click=${() => setCopy('t1SubjectVariants', [...variants, variants[0]])}>Add variant</button>` : nothing}
      </div>
    </fieldset>
    <fieldset class="group">
      <legend>Touch 01: the room</legend>
      ${field('Greeting', 't1Greeting', cp.t1Greeting, (v) => setCopy('t1Greeting', v), { ai: false })}
      ${field('Opening', 't1Opening', cp.t1Opening, (v) => setCopy('t1Opening', v), { rows: 3 })}
      ${field('Card title', 't1CardTitle', cp.t1CardTitle, (v) => setCopy('t1CardTitle', v))}
      ${field('Card body', 't1CardBody', cp.t1CardBody, (v) => setCopy('t1CardBody', v), { rows: 3 })}
      ${field('Context', 't1Context', cp.t1Context, (v) => setCopy('t1Context', v), { rows: 3 })}
      ${field('Reply lead', 't1ReplyLead', cp.t1ReplyLead, (v) => setCopy('t1ReplyLead', v), { hint: 'Introduces the 01 / 02 / 03 reply menu.' })}
      ${cp.menu
        ? cp.menu.map((label, i) =>
            field(`Reply 0${i + 1}`, `menu${i}`, label, (v) => setCopy('menu', cp.menu!.map((x, j) => (j === i ? v : x)) as [string, string, string]), { ai: false, hint: i === 0 ? (cp.snapshot?.length ? 'A reply of 01 queues Run their full checkup in Today.' : 'On an evergreen room, a reply of 01 queues Start checkup.') : undefined }),
          )
        : nothing}
    </fieldset>
    <fieldset class="group">
      <legend>Touch 02: archival notice (threaded)</legend>
      ${field('Headline', 't2Headline', cp.t2Headline, (v) => setCopy('t2Headline', v))}
      ${field('Opening', 't2Opening', cp.t2Opening, (v) => setCopy('t2Opening', v), { rows: 3 })}
      ${field('Closing', 't2Closing', cp.t2Closing, (v) => setCopy('t2Closing', v), { rows: 2 })}
    </fieldset>
    <fieldset class="group">
      <legend>Touch 03: last note (optional)</legend>
      ${field('Body', 't3Body', cp.t3Body, (v) => setCopy('t3Body', v), { rows: 4 })}
    </fieldset>
  `;
}

// ---------- preview ----------

function roomForGmail(c: ComposerState): SpecimenSummary | null {
  const id = c.published?.id ?? c.draft?.prospect.specimenId;
  if (!id) return null;
  const room = S.state?.specimens.find((item) => item.id === id) ?? c.published ?? c.gmailDrafts?.summary;
  return room?.id === id ? room : null;
}

async function loadGmailDrafts(c: ComposerState, roomId = c.published?.id ?? c.draft?.prospect.specimenId): Promise<void> {
  if (!roomId || !S.state?.gmail.connected) return;
  const pending: NonNullable<ComposerState['gmailDrafts']> = { roomId, status: 'loading', steps: [] };
  c.gmailDrafts = pending;
  update();
  try {
    const result = await api<SpecimenDetail>('/api/specimens/' + enc(roomId));
    if (S.composer !== c || c.gmailDrafts !== pending) return;
    const steps = result.touches.filter((t) => t.status === 'drafted' && t.toEmail === result.summary.email).map((t) => t.step);
    c.gmailDrafts = { roomId, status: 'ready', steps, summary: result.summary };
  } catch {
    if (S.composer === c && c.gmailDrafts === pending) c.gmailDrafts = { roomId, status: 'error', steps: [] };
  } finally {
    if (S.composer === c) update();
  }
}

async function createPreviewDraft(c: ComposerState, room: SpecimenSummary, step: 1 | 2 | 3) {
  await draftTouch(room.id, step, room.company);
  if (S.composer === c) await loadGmailDrafts(c, room.id);
}

function gmailDraftShortcut(c: ComposerState) {
  if (!S.state?.gmail.connected) return html`<p class="hint">Connect Gmail in Settings to open saved drafts here.</p>`;
  const room = roomForGmail(c);
  if (!room) {
    const roomId = c.draft?.prospect.specimenId;
    if (!roomId) return html`<p class="hint">Publish this room before creating a Gmail draft.</p>`;
    if (c.gmailDrafts?.status === 'loading') return html`<p class="hint" role="status">Checking Gmail draft…</p>`;
    return html`<button class="btn ghost sm" @click=${() => loadGmailDrafts(c, roomId)}>Check for Gmail draft</button>`;
  }
  const drafts = c.gmailDrafts?.roomId === room.id ? c.gmailDrafts : null;
  const step = c.step;
  const sent = [room.touch1SentAt, room.touch2SentAt, room.touch3SentAt];
  if (sent[step - 1]) return nothing;
  if (drafts?.steps.includes(step)) {
    const href = '/api/specimens/' + enc(room.id) + '/gmail-draft?step=' + step;
    return html`<div class="row gap wrap" style="margin-bottom:10px">
      <a class="btn sm" href=${href} target="_blank" rel="noopener noreferrer" aria-label="Open Gmail draft (opens in a new tab)">Open Gmail draft <span aria-hidden="true">↗</span></a>
      <span class="hint">Opens the saved copy in Gmail.</span>
    </div>`;
  }
  if (drafts?.status === 'error' || !drafts) return html`<button class="btn ghost sm" @click=${() => loadGmailDrafts(c, room.id)}>Check for Gmail draft</button>`;
  if (drafts.status === 'loading') return html`<p class="hint" role="status">Checking Gmail draft…</p>`;
  if (room.state !== 'live' || !room.email || room.unsubscribedAt || room.bouncedAt || room.outcome === 'dnc' ||
      c.draft?.flags.includes('dnc') || (step > 1 && (!sent[step - 2] || room.repliedAt))) return nothing;
  const creating = busy('draft:' + room.id + ':' + step);
  return html`<div class="row gap wrap" style="margin-bottom:10px">
    <button class="btn sm" ?disabled=${creating} @click=${() => createPreviewDraft(c, room, step)}>${creating ? 'Creating draft…' : 'Create Gmail draft'}</button>
    <span class="hint">Uses the published copy and does not send.</span>
  </div>`;
}

function previewPane(c: ComposerState) {
  const p = c.preview;
  return html`<section class="panel preview" aria-labelledby="pv-h">
    <header class="panel-h wrap">
      <h2 id="pv-h">Preview</h2>
      <div class="seg" role="tablist" aria-label="Touch">
        ${([1, 2, 3] as const).map(
          (n) => html`<button role="tab" aria-selected=${c.step === n} class=${c.step === n ? 'on' : ''} @click=${() => ((c.step = n), schedulePreview(0), update())}>0${n}</button>`,
        )}
      </div>
      <div class="seg" role="tablist" aria-label="Format">
        <button role="tab" aria-selected=${c.mode === 'html'} class=${c.mode === 'html' ? 'on' : ''} @click=${() => ((c.mode = 'html'), update())}>HTML</button>
        <button role="tab" aria-selected=${c.mode === 'text'} class=${c.mode === 'text' ? 'on' : ''} @click=${() => ((c.mode = 'text'), update())}>Plain text</button>
      </div>
    </header>
    ${gmailDraftShortcut(c)}
    ${p
      ? html`<div class="subject"><span class="mute">Subject</span> <b>${p.subject}</b></div>
          ${p.dashes ? html`<p class="banner warn small">${p.dashes} dash${p.dashes > 1 ? 'es' : ''} in the copy will become hyphens on publish.</p>` : nothing}
          ${c.mode === 'html'
            ? html`<iframe class="email-frame" title="Email preview, touch 0${c.step}" src=${ifDefined(p.srcdoc ? undefined : p.frameUrl)} srcdoc=${ifDefined(p.srcdoc)} sandbox="allow-popups allow-popups-to-escape-sandbox" loading="lazy"></iframe>`
            : html`<pre class="email-text">${p.text}</pre>`}
          <p class="mute small">No tracking pixels. The plain-text twin carries the same words and links; screen readers and text-only clients get the full message.</p>`
      : html`<div class="empty"><span class="spinner"></span></div>`}
  </section>`;
}

// ---------- publish and send ----------

async function publish(): Promise<void> {
  const c = S.composer!;
  if (c.jsonLdError) return toast('Fix the JSON-LD before publishing', 'error');
  const body = {
    prospectId: c.prospectId,
    content: c.content,
    copy: c.copy,
    email: c.email,
    firstName: c.firstName,
    ttlHours: c.ttlHours,
    subjectVariant: c.subjectVariant >= 0 ? c.subjectVariant : undefined,
  };
  const go = async (force: boolean) => api<{ specimen: SpecimenSummary; dashesFixed: number }>('/api/specimens', { body: { ...body, force } });
  const r = await act(
    'publish',
    async () => {
      try {
        return await go(false);
      } catch (err) {
        if (err instanceof ApiError && err.data.code === 'duplicate') {
          if (confirm(`${err.message}. Publish another room anyway?`)) return go(true);
          throw new Error('Publish canceled');
        }
        throw err;
      }
    },
    (r) => `Room ${r.specimen.id} is live${r.dashesFixed ? ` (${r.dashesFixed} dash${r.dashesFixed > 1 ? 'es' : ''} converted)` : ''}`,
  );
  if (r) {
    c.published = r.specimen;
    update();
    void loadGmailDrafts(c, r.specimen.id);
  }
}

function publishedCard(c: ComposerState) {
  const s = c.published!;
  const st = S.state;
  const fresh = st?.specimens.find((x) => x.id === s.id) ?? s;
  return html`<section class="published" aria-live="polite">
    <div class="pub-h">
      <span class="label l-ok">Live</span>
      <b class="mono">${s.id}</b>
      <span class="mute">expires in ${countdown(fresh.expiresAt, S.clock)}</span>
    </div>
    <div class="row gap wrap">
      <a class="btn sm" href=${s.previewUrl} target="_blank" rel="noopener">Open room (owner preview)</a>
      <button class="btn ghost sm" @click=${() => copyText(s.roomUrl).then(() => toast('Room link copied'))}>Copy public link</button>
      <button class="btn ghost sm" @click=${() => openDrawer(s.id)}>Timeline</button>
    </div>
    ${fresh.touch1SentAt
      ? html`<p class="small">Touch 01 sent ${ago(fresh.touch1SentAt, S.clock)}. Follow-ups appear in the Today queue.</p>`
      : html`<div class="row gap wrap">
          <button class="btn primary" ?disabled=${!st?.gmail.connected || busy(`send:${s.id}:1`)} @click=${() => sendNow(s.id, 1, s.company)}>Send touch 01 now</button>
          <button class="btn" ?disabled=${!st?.gmail.connected} @click=${() => openSchedule(s.id, 1, s.company)}>Schedule</button>
          <button class="btn ghost" ?disabled=${!st?.gmail.connected || busy(`draft:${s.id}:1`)} @click=${() => createPreviewDraft(c, s, 1)}>Gmail draft</button>
        </div>
        ${st?.gmail.connected ? nothing : html`<p class="hint">Connect Gmail in Settings to send. You can also copy the room link and send it yourself, then mark it sent from the timeline.</p>`}`}
  </section>`;
}

// ---------- new prospect form ----------

function offerFor(st: StudioState, n: typeof S.newProspect) {
  const brand = n.brand || st.settings.brands[0]?.id;
  const offers = st.settings.offers.filter((o) => o.brand === brand);
  return offers.find((o) => o.id === n.offer) ?? offers[0];
}

async function createAndResearch(st: StudioState): Promise<void> {
  const n = S.newProspect;
  if (!n.company.trim()) return toast('Company is required', 'error');
  const r = await act(
    'create',
    () => api<{ ids: string[]; skipped: Array<{ reason: string }> }>('/api/prospects', { body: { rows: [{ company: n.company, url: n.url, email: n.email, firstName: n.firstName, brand: n.brand || st.settings.brands[0]?.id, offer: n.offer || offerFor(st, n)?.id }], research: !offerFor(st, n)?.evergreen } }),
  );
  if (r?.ids[0]) {
    S.newProspect = { company: '', url: '', email: '', firstName: '', brand: '', offer: '' };
    navigate(`#compose/${r.ids[0]}`);
  } else if (r?.skipped[0]) toast(`Skipped: ${r.skipped[0].reason}`, 'error');
}

function newForm(st: StudioState) {
  const n = S.newProspect;
  const brand = n.brand || st.settings.brands[0]?.id;
  const offers = st.settings.offers.filter((o) => o.brand === brand);
  const set = (k: keyof typeof n) => (e: Event) => ((n[k] = (e.target as HTMLInputElement).value), update());
  return html`<section class="panel narrow" aria-labelledby="new-h">
    <header class="panel-h"><h2 id="new-h">New room</h2></header>
    <p class="mute">Start from one company. The Studio reads their public site, asks the answer engines, and drafts the room and the emails for you to edit.</p>
    <form class="stack" @submit=${(e: Event) => (e.preventDefault(), void createAndResearch(st))}>
      <div class="field"><label for="n-co">Company</label><input id="n-co" required .value=${live(n.company)} @input=${set('company')} /></div>
      <div class="field"><label for="n-url">Website</label><input id="n-url" type="url" placeholder="https://" .value=${live(n.url)} @input=${set('url')} /></div>
      <div class="row gap wrap">
        <div class="field grow"><label for="n-em">Email</label><input id="n-em" type="email" .value=${live(n.email)} @input=${set('email')} /></div>
        <div class="field"><label for="n-fn">First name</label><input id="n-fn" .value=${live(n.firstName)} @input=${set('firstName')} /></div>
      </div>
      <div class="row gap wrap">
        <div class="field grow"><label for="n-br">Brand</label><select id="n-br" .value=${live(brand)} @change=${(e: Event) => ((n.brand = (e.target as HTMLSelectElement).value), (n.offer = ''), update())}>${st.settings.brands.map((b) => html`<option value=${b.id}>${b.name}</option>`)}</select></div>
        <div class="field grow"><label for="n-of">Offer</label><select id="n-of" .value=${live(n.offer || offers[0]?.id || '')} @change=${set('offer')}>${offers.map((o) => html`<option value=${o.id}>${o.name}</option>`)}</select></div>
      </div>
      <div class="row gap"><span class="grow"></span>${offerFor(st, n)?.evergreen ? html`<span class="mute small">Evergreen: no research, nothing spent.</span>` : nothing}<button class="btn primary" ?disabled=${busy('create')}>${busy('create') ? 'Starting' : offerFor(st, n)?.evergreen ? 'Draft' : 'Research and draft'}</button></div>
    </form>
  </section>`;
}

// ---------- view ----------

export function composerView(st: StudioState) {
  if (!S.param) return newForm(st);
  const c = S.composer;
  if (!c || c.loading || !c.draft || !c.content || !c.copy) return html`<div class="empty"><span class="spinner"></span><p class="mute">Loading draft</p></div>`;
  const d = c.draft;
  const p = d.prospect;
  const dashes = countDashes(JSON.stringify(c.copy)) + countDashes(JSON.stringify(c.content));
  const dnc = d.flags.includes('dnc') || p.status === 'dnc';
  return html`
    <header class="compose-h">
      <div>
        <h2>${p.company} <span class="mono mute">${c.published?.id ?? d.nextId}</span></h2>
        <p class="mute small">${brandName(p.brand)} · ${offerName(p.offer)} · ${p.domain ?? 'no site'} ${p.status === 'researching' ? html`· <span class="spinner sm"></span> researching` : nothing}</p>
      </div>
      <div class="row gap wrap">
        ${d.flags.filter((f) => f !== 'dnc').map((f) => html`<button class="chip" @click=${() => openDrawer(f.split(':')[1])}>${f.replace(':', ' ')}</button>`)}
        <button class="btn ghost sm" @click=${() => confirm('Discard your edits and reload the draft?') && reloadDraft(true)}>Reset</button>
      </div>
    </header>
    ${dnc ? html`<div class="banner bad">This contact is on the Do Not Contact list. Publishing and sending are blocked.</div>` : nothing}
    <div class="compose-grid">
      ${c.content.mode === 'evergreen' ? evergreenPanel(d) : researchPanel(d)}
      <section class="panel editor" aria-label="Editor">
        <div class="seg wide" role="tablist" aria-label="Edit">
          <button role="tab" aria-selected=${c.tab === 'room'} class=${c.tab === 'room' ? 'on' : ''} @click=${() => ((c.tab = 'room'), update())}>Room</button>
          <button role="tab" aria-selected=${c.tab === 'email'} class=${c.tab === 'email' ? 'on' : ''} @click=${() => ((c.tab = 'email'), update())}>Emails</button>
        </div>
        ${c.tab === 'room' ? roomEditor(c) : emailEditor(c)}
        <footer class="publish-bar">
          ${c.published
            ? publishedCard(c)
            : html`<label class="inline">Room lifetime
                <select .value=${live(String(c.ttlHours))} @change=${(e: Event) => ((c.ttlHours = Number((e.target as HTMLSelectElement).value)), schedulePreview(), update())}>
                  ${[24, 48, 72, 96, 120, 168].map((h) => html`<option value=${h}>${h}h</option>`)}
                </select></label>
              ${dashes ? html`<span class="chip warn">${dashes} dash${dashes > 1 ? 'es' : ''} will be converted</span>` : nothing}
              <span class="grow"></span>
              <button class="btn primary" ?disabled=${dnc || busy('publish') || !!c.jsonLdError} @click=${publish}>${busy('publish') ? 'Publishing' : 'Publish room'}</button>`}
        </footer>
      </section>
      ${previewPane(c)}
    </div>
  `;
}
