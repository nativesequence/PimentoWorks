// Demo mode: the real Studio UI, served from a recorded Demo Data workspace (demo/data.json) instead of the
// Worker. Reads come from the recording; email previews render live with the real renderer; every action that
// would send, save, research or download is refused with a clear message. Loaded before main.ts.
import data from '../demo/data.json';
import { renderEmail } from '../src/core/email.ts';
import type { Brand, EmailCopy } from '../src/core/types.ts';
import { deepCountDashes } from '../src/core/util.ts';
import { toast } from './store.ts';

type Json = Record<string, unknown>;
const DEMO_NOTE = 'Demo Data preview: actions are switched off. Nothing is sent, saved or researched here.';

// Shift every recorded timestamp so the week of activity ends "now" whenever the page is opened.
const delta = Date.now() - data.recordedAt;
const lo = Date.UTC(2026, 0, 1);
const hi = Date.UTC(2028, 0, 1);
function shift<T>(v: T): T {
  if (typeof v === 'number') return (v >= lo && v < hi ? v + delta : v) as T;
  if (Array.isArray(v)) return v.map(shift) as T;
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shift(x)])) as T;
  return v;
}
const D = shift(structuredClone(data)) as unknown as {
  state: Json & { settings: { brands: Brand[]; roomTtlHours: number }; specimens: Json[]; timezone: string };
  drafts: Record<string, Json>;
  specimens: Record<string, Json & { summary: Json }>;
  rooms: Record<string, string>;
  ledger: Json;
  deliverability: Json;
  suppression: Json;
  jobs: Json;
};

Object.assign(D.state.settings, { probeEfforts: { openai: 'auto', perplexity: 'auto', gemini: 'auto' }, ...D.state.settings });
delete D.state.credentials; // The public demo never accepts credentials.

// Owner preview links open the recorded room page that ships beside this page.
const roomFile = (id: string) => (D.rooms[id] ? `rooms/${D.rooms[id]}` : '');
for (const s of D.state.specimens) s.previewUrl = roomFile(String(s.id));
for (const [id, det] of Object.entries(D.specimens)) det.summary.previewUrl = roomFile(id);

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
const refuse = (status = 403) => new Response(JSON.stringify({ error: DEMO_NOTE }), { status, headers: { 'content-type': 'application/json' } });

async function demoFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, location.href);
  const method = (init?.method ?? 'GET').toUpperCase();
  const p = url.pathname.replace(/^.*?\/api\//, '/api/').replace(/\/$/, '');
  const seg = p.split('/').filter(Boolean);
  await new Promise((r) => setTimeout(r, 120)); // feel like a network
  if (method === 'GET') {
    if (p === '/api/state') return ok({ ...D.state, now: Date.now() });
    if (seg[1] === 'prospects' && seg[3] === 'draft') return D.drafts[seg[2]] ? ok(D.drafts[seg[2]]) : refuse(404);
    if (seg[1] === 'specimens' && seg[2] && !seg[3]) return D.specimens[seg[2]] ? ok(D.specimens[seg[2]]) : refuse(404);
    if (p === '/api/ledger') return ok(D.ledger);
    if (p === '/api/deliverability') return ok(D.deliverability);
    if (p === '/api/suppression') return ok(D.suppression);
    if (p === '/api/jobs') return ok(D.jobs);
    return refuse();
  }
  if (method === 'POST' && p === '/api/preview') {
    const b = JSON.parse(String(init?.body ?? '{}')) as { step?: number; copy: EmailCopy; brand?: string; company?: string; firstName?: string; id?: string; ttlHours?: number; subjectVariant?: number };
    const brand = D.state.settings.brands.find((x) => x.id === b.brand) ?? D.state.settings.brands[0];
    const step = (Number(b.step) || 1) as 1 | 2 | 3;
    const subject = step === 1 ? (b.copy.t1SubjectVariants?.[b.subjectVariant ?? -1] ?? b.copy.t1Subject) : `Re: ${b.copy.t1Subject}`;
    const r = renderEmail({
      step,
      copy: b.copy,
      recipientFirstName: b.firstName,
      subject,
      brand,
      specimenId: b.id ?? 'PW-000',
      company: b.company ?? 'Company',
      roomUrl: 'https://for.example/preview',
      roomLive: step !== 3,
      expiresAt: Date.now() + (Number(b.ttlHours) || D.state.settings.roomTtlHours) * 3_600_000,
      unsubscribeUrl: 'https://for.example/u/preview',
      senderEmail: brand.senderEmail || 'outreach@studio.example',
      timezone: D.state.timezone,
    });
    return ok({ ...r, srcdoc: r.html, dashes: deepCountDashes(b.copy) });
  }
  return refuse();
}
window.fetch = demoFetch as typeof fetch;

// A quiet live socket that plays two sample room events, so the live feed and toasts can be seen working.
class DemoSocket {
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((m: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  constructor() {
    setTimeout(() => {
      this.readyState = 1;
      this.onopen?.();
    }, 400);
    const cobalt = D.state.specimens.find((s) => String(s.company).startsWith('Cobalt'));
    const script: Array<[number, Json]> = [
      [9000, { type: 'view', specimenId: cobalt?.id, company: cobalt?.company, message: 'Dev opened the room (Kennesaw)' }],
      [21000, { type: 'engaged', specimenId: cobalt?.id, company: cobalt?.company, message: `Confirmed read of the ${cobalt?.company ?? 'Cobalt'} room` }],
    ];
    for (const [ms, e] of script) setTimeout(() => this.readyState === 1 && this.onmessage?.({ data: JSON.stringify({ ...e, at: Date.now() }) }), ms);
  }
  send(): void {}
  close(): void {
    this.readyState = 3;
  }
}
(window as unknown as { WebSocket: unknown }).WebSocket = DemoSocket;

// The hosted frame refuses confirm(); in the demo every action is refused afterwards anyway.
window.confirm = () => true;

// ---------- room viewer and link guard ----------

function openRoom(href: string): void {
  let dlg = document.getElementById('demo-room') as HTMLDialogElement | null;
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.id = 'demo-room';
    dlg.className = 'demo-room';
    dlg.setAttribute('aria-label', 'Spread preview');
    const bar = document.createElement('div');
    bar.className = 'demo-room-bar';
    const label = document.createElement('span');
    label.textContent = 'What the prospect sees (Demo Data)';
    const close = document.createElement('button');
    close.className = 'btn sm';
    close.textContent = 'Close';
    close.addEventListener('click', () => dlg!.close());
    bar.append(label, close);
    const frame = document.createElement('iframe');
    frame.title = 'Spread';
    dlg.append(bar, frame);
    document.documentElement.append(dlg);
  }
  (dlg.querySelector('iframe') as HTMLIFrameElement).src = href;
  dlg.showModal();
}

document.addEventListener(
  'click',
  (e) => {
    const a = (e.target as Element | null)?.closest?.('a');
    if (!a) return;
    const href = a.getAttribute('href') ?? '';
    if (href.startsWith('rooms/')) {
      e.preventDefault();
      openRoom(href);
    } else if (href.startsWith('/') || href.startsWith('https://for.example')) {
      e.preventDefault();
      toast(href.includes('google') ? 'Gmail connects in the live Studio. This preview runs on Demo Data.' : 'Downloads, sign-in and exports are off in this Demo Data preview.', 'info');
    }
  },
  true,
);

// Label the whole page as Demo Data.
const pill = document.createElement('div');
pill.className = 'demo-pill';
pill.setAttribute('role', 'note');
pill.textContent = 'Demo Data';
pill.title = 'Sample companies and sample readings. Nothing here is measured, sent or saved.';
document.documentElement.append(pill);
