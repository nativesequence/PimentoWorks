import { DatabaseSync } from 'node:sqlite';
import { nodeDb } from '../src/core/db.ts';
import { OutreachApp } from '../src/core/app.ts';
import type { AppEnv, LiveEvent } from '../src/core/types.ts';
import { b64urlDecodeText } from '../src/core/util.ts';

export const SITE_HTML = `<!doctype html><html lang="en"><head><title>Acme Robotics | Warehouse automation</title>
<meta name="description" content="Acme builds autonomous carts for mid-size warehouses.">
<link rel="canonical" href="https://acme.example/">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"WebPage","name":"Home"}</script>
</head><body><h1>Autonomous carts</h1><a href="https://www.linkedin.com/company/acme">LinkedIn</a><a href="tel:+15555550100">Call</a>
<p>${'Words about carts. '.repeat(40)}</p></body></html>`;

export const ROBOTS = `User-agent: *\nAllow: /\n\nUser-agent: OAI-SearchBot\nUser-agent: PerplexityBot\nDisallow: /\n`;

export interface Sent {
  raw: string;
  threadId?: string;
}

export interface Harness {
  app: OutreachApp;
  clock: { t: number };
  sent: Sent[];
  drafts: Sent[];
  events: LiveEvent[];
  calls: string[];
  inbox: Map<string, Record<string, unknown>>;
  history: Array<{ id: string; threadId: string; labelIds: string[] }>;
  anthropic: { synth: Record<string, unknown> | null; probeText: string };
  /** Fake Google Places (New) Text Search: `profile` answers the business lookup, `local` the category search. */
  places: { profile: Array<Record<string, unknown>>; local: string[]; status: number; bodies: Array<{ fieldMask: string; textQuery: string }> };
  req: (path: string, init?: RequestInit & { actor?: string | null }) => Promise<Response>;
  room: (path: string, init?: RequestInit & { ua?: string }) => Promise<Response>;
}

export const ACME_PLACE = (): Record<string, unknown> => ({
  id: 'p_acme',
  displayName: { text: 'Acme Robotics' },
  formattedAddress: '12 Dock St, Atlanta, GA 30318',
  nationalPhoneNumber: '(555) 555-0199',
  websiteUri: 'https://acme.example/',
  googleMapsUri: 'https://maps.google.com/?cid=1',
  primaryTypeDisplayName: { text: 'Industrial equipment supplier' },
  businessStatus: 'OPERATIONAL',
  regularOpeningHours: { weekdayDescriptions: ['Monday: 8 AM to 5 PM'] },
  photos: [{}, {}, {}],
  rating: 4.8,
  userRatingCount: 64,
  reviews: [
    { rating: 5, publishTime: '2026-11-28T15:00:00Z' },
    { rating: 2, publishTime: '2026-10-02T15:00:00Z' },
    { rating: 5, publishTime: '2026-08-14T15:00:00Z' },
  ],
});

export const HUMAN_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';

export function synthFixture(): Record<string, unknown> {
  return {
    headline: 'ChatGPT describes Acme Robotics from a 2023 press release and never cites acme.example.',
    summary: 'Two of four engines were probed live. Answers are accurate on product, thin on who it is for.',
    engineSummaries: [{ engine: 'claude', summary: 'Claude frames Acme as a warehouse cart maker and cites a trade article, not the site.' }],
    primaryFix: { title: 'Ship an Organization @graph', why: 'Engines lack an anchor entity.', steps: ['Paste the patch', 'Validate'], effort: 'S' },
    nextFixes: [{ title: 'Unblock OAI-SearchBot', why: 'robots.txt blocks it.', steps: ['Allow it'], effort: 'S' }],
    entity: { description: 'Acme builds autonomous carts for mid-size warehouses.', knowsAbout: ['warehouse automation'], services: ['Autonomous carts'], audience: 'Warehouse operators' },
    email: {
      subjects: ['How AI describes Acme Robotics', 'Acme Robotics in four AI answers', 'What ChatGPT says about Acme'],
      opening: 'I asked four assistants about Acme Robotics this week \u2014 none cited acme.example.',
      cardBody: 'A private room with the readout and a JSON-LD patch.',
      context: 'I run a small studio in Atlanta.',
      followUpOpening: 'The Acme room archives tomorrow.',
      lastNote: 'Closing the file on Acme.',
    },
    fit: { score: 82, reasons: ['Clear entity gap', 'Active hiring'] },
  };
}

export function makeHarness(envOver: Partial<AppEnv> = {}): Harness {
  const clock = { t: Date.UTC(2026, 11, 8, 15, 0) }; // Tue Dec 8 2026, 10:00 ET
  const sent: Sent[] = [];
  const drafts: Sent[] = [];
  const events: LiveEvent[] = [];
  const calls: string[] = [];
  const inbox = new Map<string, Record<string, unknown>>();
  const history: Harness['history'] = [];
  const anthropic = { synth: synthFixture() as Record<string, unknown> | null, probeText: 'Acme Robotics makes autonomous warehouse carts.' };
  let msgSeq = 0;
  const places: Harness['places'] = { profile: [ACME_PLACE()], local: ['p_other1', 'p_other2', 'p_other3', 'p_other4', 'p_acme'], status: 200, bodies: [] };
  const env: AppEnv = {
    STUDIO_BASE_URL: 'https://studio.test',
    ROOM_BASE_URL: 'https://for.test',
    SENDER_EMAIL: 'me@studio.test',
    SENDER_NAME: 'Chris Operator',
    TIMEZONE: 'America/New_York',
    SIGNING_KEY: 'test-signing-key',
    ANTHROPIC_API_KEY: 'sk-test',
    GOOGLE_CLIENT_ID: 'cid',
    GOOGLE_CLIENT_SECRET: 'csecret',
    AI_DAILY_BUDGET_USD: '5',
    AI_MONTHLY_BUDGET_USD: '60',
    RESEARCH_RUN_BUDGET_USD: '2',
    ...envOver,
  };
  const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
  const fetchMock = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    calls.push(`${method} ${url}`);
    const bodyText = async () => (init?.body ? String(init.body) : input instanceof Request ? await input.text() : '');
    if (url.startsWith('https://cloudflare-dns.com/dns-query')) {
      const u = new URL(url);
      const type = u.searchParams.get('type');
      const name = u.searchParams.get('name') ?? '';
      if (name.includes('evil-rebind')) return json({ Status: 0, Answer: [{ type: 1, data: '10.0.0.5' }] });
      if (type === 'MX') return json(name.includes('nomx') ? { Status: 3 } : { Status: 0, Answer: [{ type: 15, data: '1 smtp.google.com.' }] });
      if (type === 'TXT' && name.startsWith('_dmarc')) return json({ Status: 0, Answer: [{ type: 16, data: '"v=DMARC1; p=quarantine"' }] });
      if (type === 'TXT') return json({ Status: 0, Answer: [{ type: 16, data: '"v=spf1 include:_spf.google.com ~all"' }] });
      return json({ Status: 0, Answer: [{ type: 1, data: '93.184.216.34' }] });
    }
    if (url === 'https://acme.example/' || url === 'https://acme.example') return new Response(SITE_HTML, { headers: { 'content-type': 'text/html', server: 'cloudflare' } });
    if (url === 'https://acme.example/robots.txt') return new Response(ROBOTS);
    if (url === 'https://acme.example/llms.txt') return new Response('<html>404</html>', { status: 404 });
    if (url === 'https://acme.example/sitemap.xml') return new Response('<urlset></urlset>');
    if (url.startsWith('https://api.anthropic.com/v1/messages')) {
      const body = JSON.parse(await bodyText()) as { model: string; tools?: unknown[]; output_config?: { format?: unknown }; system?: string };
      const usage = { input_tokens: 1200, output_tokens: 400, server_tool_use: { web_search_requests: 1 } };
      const base = { id: `msg_${++msgSeq}`, type: 'message', role: 'assistant', model: body.model, stop_sequence: null, usage };
      if (body.tools?.length) {
        return json({
          ...base,
          stop_reason: 'end_turn',
          content: [{ type: 'text', text: anthropic.probeText, citations: [{ type: 'web_search_result_location', url: 'https://trade.example/acme', title: 'Trade', cited_text: 'x', encrypted_index: 'e' }] }],
        });
      }
      if (String(body.system ?? '').startsWith('Classify')) {
        return json({ ...base, stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ intent: 'interested', summary: 'Wants the files.', suggestedReply: 'Hi Dana, here you go.' }) }] });
      }
      if (!anthropic.synth) return json({ ...base, stop_reason: 'refusal', content: [] });
      return json({ ...base, stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(anthropic.synth) }] });
    }
    if (url === 'https://places.googleapis.com/v1/places:searchText') {
      const h = new Headers(init?.headers);
      const b = JSON.parse(await bodyText()) as { textQuery: string };
      places.bodies.push({ fieldMask: h.get('x-goog-fieldmask') ?? '', textQuery: b.textQuery });
      if (!h.get('x-goog-api-key')) return json({ error: { message: 'no key' } }, 403);
      if (places.status !== 200) return json({ error: { message: 'quota' } }, places.status);
      if ((h.get('x-goog-fieldmask') ?? '').includes('places.reviews')) return json({ places: places.profile });
      return json({ places: places.local.map((id) => ({ id, displayName: { text: id } })) });
    }
    if (url === 'https://oauth2.googleapis.com/token') return json({ access_token: 'ya29.test', expires_in: 3600, refresh_token: 'rt' });
    if (url.startsWith('https://gmail.googleapis.com/gmail/v1/users/me/')) {
      const path = url.slice('https://gmail.googleapis.com/gmail/v1/users/me'.length);
      if (path.startsWith('/messages/send')) {
        const b = JSON.parse(await bodyText()) as { raw: string; threadId?: string };
        const raw = b64urlDecodeText(b.raw);
        sent.push({ raw, threadId: b.threadId });
        const id = `m${sent.length}`;
        const threadId = b.threadId ?? `th${sent.length}`;
        const mid = raw.match(/^Message-ID: (.+)$/m)?.[1]?.trim();
        inbox.set(id, { id, threadId, labelIds: ['SENT'], payload: { headers: [{ name: 'Message-ID', value: mid }] } });
        return json({ id, threadId });
      }
      const draftGet = path.match(/^\/drafts\/d(\d+)\?format=minimal$/);
      if (draftGet) {
        const n = Number(draftGet[1]);
        return drafts[n - 1] ? json({ id: 'd' + n, message: { id: 'edited-dm' + n } }) : new Response(null, { status: 404 });
      }
      const oldDraft = path.match(/^\/messages\/dm(\d+)\?format=minimal$/);
      if (oldDraft) return drafts[Number(oldDraft[1]) - 1] ? json({ id: 'dm' + oldDraft[1], labelIds: ['DRAFT'] }) : new Response(null, { status: 404 });
      if (path.startsWith('/drafts')) {
        const b = JSON.parse(await bodyText()) as { message: { raw: string; threadId?: string } };
        drafts.push({ raw: b64urlDecodeText(b.message.raw), threadId: b.message.threadId });
        return json({ id: `d${drafts.length}`, message: { id: `dm${drafts.length}`, threadId: b.message.threadId ?? 'thd' } });
      }
      if (path.startsWith('/profile')) return json({ emailAddress: 'me@studio.test', historyId: '100' });
      if (path.startsWith('/history')) {
        const out = history.splice(0, history.length);
        return json({ historyId: String(200 + msgSeq++), history: out.length ? [{ messagesAdded: out.map((message) => ({ message })) }] : [] });
      }
      const mm = path.match(/^\/messages\/([^?]+)/);
      if (mm) {
        const m = inbox.get(mm[1]);
        return m ? json(m) : json({ error: 'nf' }, 404);
      }
      return json({ error: 'unknown' }, 404);
    }
    return new Response('not mocked', { status: 599 });
  };
  const db = nodeDb(new DatabaseSync(':memory:'));
  const app = new OutreachApp({ db, env, fetch: fetchMock as never, now: () => clock.t, broadcast: (e) => events.push(e) });
  const req = async (path: string, init: RequestInit & { actor?: string | null } = {}) => {
    const headers = new Headers(init.headers);
    if (init.actor !== null) headers.set('x-os-actor', init.actor ?? 'tester@studio.test');
    if (init.body && !headers.has('content-type')) headers.set('content-type', 'application/json');
    return app.handle(new Request(`https://studio.test${path}`, { ...init, headers }));
  };
  const room = async (path: string, init: RequestInit & { ua?: string } = {}) => {
    const headers = new Headers(init.headers);
    headers.set('user-agent', init.ua ?? HUMAN_UA);
    if (!headers.has('accept-language')) headers.set('accept-language', 'en-US');
    headers.set('x-os-visit', JSON.stringify({ country: 'US', city: 'Atlanta', asOrg: 'Comcast' }));
    return app.handle(new Request(`https://for.test/_room${path}`, { ...init, headers }));
  };
  return { app, clock, sent, drafts, events, calls, inbox, history, anthropic, places, req, room };
}

export async function connectGmail(h: Harness): Promise<void> {
  const { exchangeCode } = await import('../src/core/gmail.ts');
  await exchangeCode(h.app.db, h.app.env, h.app.fetch, 'code', h.clock.t);
}

export function addInbound(h: Harness, msg: { id: string; threadId: string; from: string; subject: string; text: string; headers?: Record<string, string>; labelIds?: string[] }): void {
  const headers = [
    { name: 'From', value: msg.from },
    { name: 'To', value: 'me@studio.test' },
    { name: 'Subject', value: msg.subject },
    { name: 'Message-ID', value: `<${msg.id}@mail.test>` },
    ...Object.entries(msg.headers ?? {}).map(([name, value]) => ({ name, value })),
  ];
  const data = Buffer.from(msg.text).toString('base64url');
  h.inbox.set(msg.id, { id: msg.id, threadId: msg.threadId, labelIds: msg.labelIds ?? ['INBOX'], internalDate: String(h.clock.t), payload: { mimeType: 'text/plain', headers, body: { data } } });
  h.history.push({ id: msg.id, threadId: msg.threadId, labelIds: msg.labelIds ?? ['INBOX'] });
}
