/* MCP (Model Context Protocol) endpoint, Streamable HTTP transport, JSON responses.
   Lets the founder run the desk from Claude or any MCP client: "who is hot today?", "where are we
   with Peachtree Comfort?", "draft the sequence for pr_x". It can read, draft and suppress. It has no
   tool that sends or approves: approval stays a human click in the console (L2). */

import type { Deps, DeskEnv } from './desk.ts';
import { DeskError, draftSequence, metrics, prospectDetail, searchProspects, suppress, today } from './desk.ts';

const PROTOCOL = '2025-11-25';

interface Tool {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: Record<string, boolean>;
  run: (args: Record<string, unknown>, env: DeskEnv, deps: Deps) => Promise<unknown>;
}

const obj = (props: Record<string, unknown>, required: string[] = []) => ({ type: 'object', properties: props, required, additionalProperties: false });

export const TOOLS: Tool[] = [
  {
    name: 'outreach_today',
    title: 'Today at the Outreach Desk',
    description: 'What needs a human today: replies to answer, prospects reading their checkup right now (call them), checkups to fact-check, sequences to approve, failed sends, and deliverability health.',
    inputSchema: obj({}),
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: async (_a, env) => {
      const t = await today(env);
      const brief = (rows: Array<{ id: string; business: string }>) => rows.slice(0, 15).map((r) => `${r.business} (${r.id})`);
      return {
        replies: t.replies.map((r) => ({ business: r.business, intent: r.intent, snippet: r.snippet, receivedAt: r.received_at })),
        hot: t.hot,
        toReview: brief(t.toReview),
        toDraft: brief(t.toDraft),
        toApprove: brief(t.toApprove),
        failed: brief(t.failed),
        needsContact: brief(t.needsContact),
        sentToday: t.health.sentToday,
        dailyCap: t.health.cap,
        sendingHealthy: t.health.ok,
        healthNotes: t.health.reasons,
        pipeline: t.pipeline
      };
    }
  },
  {
    name: 'prospect_lookup',
    title: 'Look up a prospect',
    description: 'Find prospects by business name, domain or email and return their stage, observed findings (with source and date), emails drafted or sent, replies, and how long they spent reading their private checkup.',
    inputSchema: obj({ query: { type: 'string', description: 'Business name, domain, email, or a prospect id (pr_...)' } }, ['query']),
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: async (a, env) => {
      const q = String(a.query || '').trim();
      if (/^pr_[a-z0-9]+$/.test(q)) return prospectDetail(env, q);
      const hits = await searchProspects(env, q);
      if (hits.length === 1) return prospectDetail(env, hits[0].id);
      return { matches: hits.map((h) => ({ id: h.id, business: h.business, stage: h.stage, email: h.email })) };
    }
  },
  {
    name: 'pipeline_summary',
    title: 'Outreach results, last 30 days',
    description: 'Funnel for the last 30 days (contacted, opened the checkup, replied, positive), split by vertical and by the finding used as the hook, plus spend and deliverability.',
    inputSchema: obj({}),
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: async (_a, env) => metrics(env)
  },
  {
    name: 'draft_sequence',
    title: 'Draft the 3-touch sequence',
    description: 'Drafts the three emails for a prospect whose checkup has been fact-checked. Drafts are checked against the evidence and wait for a human to approve them in the Outreach Desk. This never sends anything.',
    inputSchema: obj({ prospectId: { type: 'string' }, useAi: { type: 'boolean', description: 'Let Claude write the personal middle of touch 1 (falls back to the template if it fails the claim check).' } }, ['prospectId']),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    run: async (a, env, deps) => {
      const r = await draftSequence(env, String(a.prospectId || ''), { useAi: a.useAi === true }, deps);
      return { author: r.author, aiNote: r.aiNote, drafts: r.messages.map((m) => ({ touch: m.touch, subject: m.subject, body: m.body_text, claimCheck: m.lintIssues })), next: 'Open the Outreach Desk to read and approve.' };
    }
  },
  {
    name: 'suppress_contact',
    title: 'Add to do-not-contact',
    description: 'Permanently stops all outreach to an email address or a whole domain and cancels anything scheduled.',
    inputSchema: obj({ emailOrDomain: { type: 'string' }, reason: { type: 'string' } }, ['emailOrDomain', 'reason']),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (a, env) => suppress(env, String(a.emailOrDomain || ''), String(a.reason || ''), 'mcp')
  }
];

interface RpcRequest { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> }

const rpc = (id: RpcRequest['id'], result: unknown) => ({ jsonrpc: '2.0', id: id ?? null, result });
const rpcError = (id: RpcRequest['id'], code: number, message: string) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

export async function handleRpc(msg: RpcRequest, env: DeskEnv, deps: Deps): Promise<unknown | null> {
  if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return rpcError(msg?.id, -32600, 'Invalid request');
  const isNotification = msg.id === undefined;
  switch (msg.method) {
    case 'initialize':
      return rpc(msg.id, {
        protocolVersion: typeof msg.params?.protocolVersion === 'string' ? msg.params.protocolVersion : PROTOCOL,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'pimento-outreach-desk', title: 'Pimento Works Outreach Desk', version: '1.0.0' },
        instructions: 'Read, draft and suppress only. Nothing is sent without a human approving it in the Outreach Desk console. Findings are Observed public data with a source and date; never add numbers that are not in them.'
      });
    case 'ping':
      return rpc(msg.id, {});
    case 'tools/list':
      return rpc(msg.id, { tools: TOOLS.map(({ run: _run, ...t }) => t) });
    case 'tools/call': {
      const tool = TOOLS.find((t) => t.name === msg.params?.name);
      if (!tool) return rpcError(msg.id, -32602, `Unknown tool: ${String(msg.params?.name)}`);
      try {
        const out = await tool.run((msg.params?.arguments as Record<string, unknown>) || {}, env, deps);
        return rpc(msg.id, { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }], structuredContent: out, isError: false });
      } catch (err) {
        const text = err instanceof DeskError ? err.message : 'The desk could not do that.';
        return rpc(msg.id, { content: [{ type: 'text', text }], isError: true });
      }
    }
    default:
      if (isNotification) return null;
      return rpcError(msg.id, -32601, `Method not found: ${msg.method}`);
  }
}
