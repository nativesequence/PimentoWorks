// Model Context Protocol endpoint (Streamable HTTP, JSON responses). Lets Claude Code, Claude Desktop
// or any MCP client read the queue, add and research prospects, and publish rooms.
// Deliberately read/draft only for email: no tool can send an email. Sends stay human-approved in the Studio.
import type { OutreachApp } from './app.ts';
import { computeFunnel, computeQueue } from './cadence.ts';
import { budgetState } from './ledger.ts';
import { getSpecimen, listEvents } from './store.ts';
import { json } from './util.ts';

const PROTOCOL = '2025-06-18';

interface Tool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: Record<string, unknown>;
  run: (app: OutreachApp, args: Record<string, unknown>, actor: string) => Promise<unknown>;
}

const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: 'object', properties, required, additionalProperties: false });

const TOOLS: Tool[] = [
  {
    name: 'get_queue',
    description: 'What needs attention now: replies to fulfill, follow-ups due, bounces, warm rooms. Sorted by urgency.',
    inputSchema: obj({}),
    annotations: { readOnlyHint: true },
    run: async (app) => computeQueue(app.activeSpecimens(), app.scheduledTouches(), app.settings(), app.tz, app.now()),
  },
  {
    name: 'list_specimens',
    description: 'List spreads (private rooms) from the last 30 days with engagement counts.',
    inputSchema: obj({ state: { type: 'string', enum: ['live', 'archived', 'all'] } }),
    annotations: { readOnlyHint: true },
    run: async (app, a) => {
      const all = app.activeSpecimens().filter((s) => !a.state || a.state === 'all' || s.state === a.state);
      return Promise.all(all.map((s) => app.specimenSummary(s)));
    },
  },
  {
    name: 'get_specimen',
    description: 'Full detail for one spread (by id like PW-042 or slug): readout, copy, timeline.',
    inputSchema: obj({ id: { type: 'string' } }, ['id']),
    annotations: { readOnlyHint: true },
    run: async (app, a) => {
      const s = getSpecimen(app.db, String(a.id));
      if (!s) throw new Error('spread not found');
      return { specimen: s, events: listEvents(app.db, s.id, 40) };
    },
  },
  {
    name: 'get_insights',
    description: 'Funnel (published, sent, opened, engaged, replied, booked, won), per-offer and per-subject performance, and AI spend against budget.',
    inputSchema: obj({}),
    annotations: { readOnlyHint: true },
    run: async (app) => ({ funnel: computeFunnel(app.activeSpecimens()), budget: budgetState(app.db, app.env, app.now()) }),
  },
  {
    name: 'add_prospects',
    description:
      'Add prospects to the review list. Each row: company (required), url, email, firstName, category, city, timezone, brand, offer, hook (the observed reason to reach out), notes. Duplicates and Do Not Contact entries are flagged, never contacted.',
    inputSchema: obj(
      {
        rows: { type: 'array', items: { type: 'object' } },
        research: { type: 'boolean', description: 'Queue passive site scan + answer-engine probes + synthesis (paid, budget-capped).' },
      },
      ['rows'],
    ),
    run: async (app, a) => {
      const res = app.importProspects((a.rows as Array<Record<string, unknown>>) ?? [], new Date(app.now()).toISOString().slice(0, 10), 'mcp');
      const queued = a.research ? app.enqueueResearch(res.ids, true) : 0;
      return { ...res, queued };
    },
  },
  {
    name: 'research_prospect',
    description: 'Queue research for one prospect: passive site scan, live answer-engine probes (if engines=true) and synthesis with the selected primary model. Spend is capped per run, per day and per month.',
    inputSchema: obj({ prospectId: { type: 'string' }, engines: { type: 'boolean' } }, ['prospectId']),
    run: async (app, a) => ({ queued: app.enqueueResearch([String(a.prospectId)], a.engines !== false) }),
  },
  {
    name: 'get_draft',
    description: 'The current draft room content and email copy for a researched prospect, with Do Not Contact and duplicate flags.',
    inputSchema: obj({ prospectId: { type: 'string' } }, ['prospectId']),
    annotations: { readOnlyHint: true },
    run: async (app, a) => app.draftFor(String(a.prospectId)),
  },
  {
    name: 'publish_room',
    description: 'Publish the 72-hour spread for a researched prospect (public, unguessable, noindex). Does not send any email.',
    inputSchema: obj({ prospectId: { type: 'string' }, ttlHours: { type: 'number' } }, ['prospectId']),
    annotations: { openWorldHint: true },
    run: async (app, a, actor) => {
      const { specimen } = app.publish({ prospectId: String(a.prospectId), ttlHours: a.ttlHours ? Number(a.ttlHours) : undefined, actor: `${actor} via MCP` });
      return app.specimenSummary(specimen);
    },
  },
  {
    name: 'add_to_do_not_contact',
    description: 'Permanently suppress an email address or a whole domain. Cancels any scheduled touches.',
    inputSchema: obj({ value: { type: 'string' }, reason: { type: 'string' } }, ['value']),
    run: async (app, a, actor) => {
      const v = String(a.value);
      app.suppress(v, v.includes('@') ? 'email' : 'domain', String(a.reason ?? 'added via MCP'), `mcp:${actor}`);
      return { ok: true };
    },
  },
];

export async function handleMcp(app: OutreachApp, req: Request, actor: string): Promise<Response> {
  if (req.method === 'GET') return new Response(null, { status: 405, headers: { allow: 'POST' } });
  if (req.method === 'DELETE') return new Response(null, { status: 204 });
  if (req.method !== 'POST') return new Response(null, { status: 405 });
  let msg: { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> } | unknown[];
  try {
    msg = JSON.parse(await req.text());
  } catch {
    return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, { status: 400 });
  }
  const one = async (m: { id?: string | number | null; method?: string; params?: Record<string, unknown> }) => {
    const id = m.id ?? null;
    const ok = (result: unknown) => ({ jsonrpc: '2.0', id, result });
    const fail = (code: number, message: string) => ({ jsonrpc: '2.0', id, error: { code, message } });
    switch (m.method) {
      case 'initialize':
        return ok({
          protocolVersion: PROTOCOL,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'outreach-studio', title: 'Outreach Studio', version: '1.0.0' },
          instructions:
            'Outreach Studio: prospect research, 72-hour spreads (private rooms) and the follow-up queue. You can read the queue, add and research prospects and publish rooms. You cannot send email: every send is approved by the operator in the Studio.',
        });
      case 'ping':
        return ok({});
      case 'tools/list':
        return ok({ tools: TOOLS.map(({ run: _run, ...t }) => t) });
      case 'tools/call': {
        const name = String(m.params?.name ?? '');
        const tool = TOOLS.find((t) => t.name === name);
        if (!tool) return fail(-32602, `Unknown tool: ${name}`);
        try {
          const result = await tool.run(app, (m.params?.arguments as Record<string, unknown>) ?? {}, actor);
          return ok({ content: [{ type: 'text', text: JSON.stringify(result, null, 2) }], structuredContent: Array.isArray(result) ? { items: result } : result, isError: false });
        } catch (err) {
          return ok({ content: [{ type: 'text', text: (err as Error).message }], isError: true });
        }
      }
      default:
        if (m.method?.startsWith('notifications/')) return null;
        return fail(-32601, `Method not found: ${m.method}`);
    }
  };
  if (Array.isArray(msg)) {
    const out = (await Promise.all(msg.map((x) => one(x as never)))).filter(Boolean);
    return out.length ? json(out) : new Response(null, { status: 202 });
  }
  const res = await one(msg as never);
  return res ? json(res, { headers: { 'mcp-protocol-version': PROTOCOL } }) : new Response(null, { status: 202 });
}
