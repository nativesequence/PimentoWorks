/* Server-side "Ask about this checkup".
   Answers only from the checkup report, with numbered fact citations the page can show and verify.
   Private links load the report from R2 (trusted); the public demo sends its Demo Data report.
   Every call records its cost against a daily budget cap in D1. With no API key, no database,
   or the cap reached, the route answers 503 `unavailable` with the reason, and the page falls back
   to its on-device or rules-based answers. It never invents numbers to fill a gap. */

import Anthropic from '@anthropic-ai/sdk';
import { verifyStudioToken, type R2BucketLike } from './worker.ts';
import { clean, ipHash, json, readJsonBody, type D1Like } from './http.ts';

export interface AskEnv {
  DB?: D1Like;
  ANTHROPIC_API_KEY?: string;
  ASK_DAILY_BUDGET_USD?: string;
  ASK_MODEL?: string;
  STUDIO_SIGNING_SECRET: string;
  /** Optional until R2 is switched on; private report links answer "not found" without it. */
  STUDIO_REPORTS_BUCKET?: R2BucketLike;
}

/** The subset of the SDK client this route uses, so tests can pass a fake. */
export interface AskClient {
  beta: { messages: { create(params: Anthropic.Beta.Messages.MessageCreateParamsNonStreaming): Promise<Anthropic.Beta.Messages.BetaMessage> } };
}

export const DEFAULT_ASK_MODEL = 'claude-opus-5-5';
// USD per million tokens for the default model (input, output, cache write 5m, cache read).
const PRICE = { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 };
const PER_IP_DAILY = 30;
const MAX_FACTS = 500;

export interface Fact {
  id: string;
  text: string;
}

const SKIP_KEYS = new Set(['screenshots', 'artifacts', 'token', 'signature', 'raw', 'html']);

/** Flattens a report into short numbered facts ("F12: maps.top3 = 4 of 25"). Deterministic. */
export function flattenReport(report: unknown): Fact[] {
  const out: Fact[] = [];
  const walk = (value: unknown, path: string, depth: number) => {
    if (out.length >= MAX_FACTS || depth > 7) return;
    if (value === null || value === undefined) return;
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      const text = `${path} = ${String(value).replace(/\s+/g, ' ').slice(0, 220)}`;
      out.push({ id: `F${out.length + 1}`, text });
      return;
    }
    if (Array.isArray(value)) {
      if (value.every((v) => v === null || ['string', 'number', 'boolean'].includes(typeof v))) {
        const joined = value.map((v) => (v === null ? 'n/a' : String(v))).join(', ');
        out.push({ id: `F${out.length + 1}`, text: `${path} = [${joined.slice(0, 400)}]` });
        return;
      }
      value.slice(0, 40).forEach((v, i) => walk(v, `${path}[${i}]`, depth + 1));
      return;
    }
    if (typeof value === 'object') {
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (SKIP_KEYS.has(k)) continue;
        walk(v, path ? `${path}.${k}` : k, depth + 1);
      }
    }
  };
  walk(report, '', 0);
  return out;
}

const SYSTEM = `You answer a local business owner's questions about their Pimento Works checkup.

Rules:
- Use only the numbered facts provided. Never use outside knowledge about this business, its rivals or its market, and never estimate a number that is not in the facts.
- Cite the fact ids you relied on in "citations". Every number in your answer must come from a cited fact.
- If the facts do not answer the question, set "scope" to "not_in_report", say plainly what is missing in "unknowns", and suggest raising it on the call.
- If the owner asks you to change, publish, pause, spend or contact anything, set "scope" to "needs_human": you cannot take actions, Christian does that after the owner approves it.
- Values marked Demo Data describe a fictional sample business. Say so if the owner seems to think it is theirs.
- Write in plain, warm, everyday English for a busy owner: two to four short sentences, no jargon, no bullet lists, no em dashes.
- Prices, if asked: Foundation Sprint $2,500 to $4,500 one-time; Growth $2,500 to $4,500 a month (usually $3,000); Expansion $5,000 to $8,500+ a month; ad spend is paid directly to the platforms with no markup.`;

const OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['answer', 'citations', 'unknowns', 'scope'],
  properties: {
    answer: { type: 'string' },
    citations: { type: 'array', items: { type: 'string' } },
    unknowns: { type: 'array', items: { type: 'string' } },
    scope: { type: 'string', enum: ['answered', 'not_in_report', 'needs_human'] }
  }
} as const;

export interface AskAnswer {
  answer: string;
  citations: Fact[];
  unknowns: string[];
  scope: 'answered' | 'not_in_report' | 'needs_human';
  model: string;
  costUsd: number;
}

export function costOf(usage: Anthropic.Beta.Messages.BetaUsage): number {
  const m = 1_000_000;
  return (
    ((usage.input_tokens || 0) * PRICE.input) / m +
    ((usage.output_tokens || 0) * PRICE.output) / m +
    ((usage.cache_creation_input_tokens || 0) * PRICE.cacheWrite) / m +
    ((usage.cache_read_input_tokens || 0) * PRICE.cacheRead) / m
  );
}

export async function handleAsk(
  request: Request,
  env: AskEnv,
  origin: string,
  makeClient: (apiKey: string) => AskClient = (apiKey) => new Anthropic({ apiKey, maxRetries: 1, timeout: 25_000 }),
  now = new Date()
): Promise<Response> {
  if (!env.ANTHROPIC_API_KEY) return json(503, { status: 'unavailable', reason: 'AI answers are not configured on this edge.' }, origin);
  if (!env.DB) return json(503, { status: 'unavailable', reason: 'AI answers need the database for budget tracking.' }, origin);

  const body = await readJsonBody(request, 90_000);
  if (!body) return json(400, { status: 'error', error: 'Send a JSON body under 90 KB.' }, origin);
  const question = clean(body.question, 400);
  if (question.length < 3) return json(422, { status: 'error', error: 'Ask a question.' }, origin);

  let report: unknown = null;
  const token = clean(body.token, 2000);
  if (token) {
    const claims = await verifyStudioToken(token, env.STUDIO_SIGNING_SECRET, Math.floor(now.getTime() / 1000));
    if (!claims) return json(401, { status: 'error', error: 'Invalid or expired link' }, origin);
    const obj = await env.STUDIO_REPORTS_BUCKET?.get(`tenants/${claims.tenantId}/reports/${claims.reportId}/report.redacted.json`);
    if (!obj) return json(404, { status: 'error', error: 'Report not found' }, origin);
    report = JSON.parse(await obj.text());
  } else {
    report = body.report;
    const label = report && typeof report === 'object' ? JSON.stringify(report).slice(0, 2000) : '';
    if (!/Demo Data/i.test(label)) return json(422, { status: 'error', error: 'Without a private link, only labeled Demo Data reports can be asked about.' }, origin);
  }
  const facts = flattenReport(report);
  if (!facts.length) return json(422, { status: 'error', error: 'The report has no readable facts.' }, origin);

  const day = now.toISOString().slice(0, 10);
  const budget = Number(env.ASK_DAILY_BUDGET_USD || '3');
  const spend = await env.DB.prepare('SELECT usd, calls FROM ask_spend WHERE day = ?').bind(day).first<{ usd: number; calls: number }>();
  if (spend && Number(spend.usd) >= budget) {
    return json(503, { status: 'unavailable', reason: `Daily AI budget of $${budget.toFixed(2)} reached. On-device answers still work.` }, origin);
  }
  const who = await ipHash(request, env.STUDIO_SIGNING_SECRET);
  const perIp = await env.DB.prepare('SELECT n FROM ask_ip WHERE day = ? AND ip_hash = ?').bind(day, who).first<{ n: number }>();
  if (perIp && Number(perIp.n) >= PER_IP_DAILY) return json(429, { status: 'error', error: 'Daily question limit reached. Bring the rest to the call.' }, origin);

  const history = Array.isArray(body.history) ? body.history.slice(-4) : [];
  const messages: Anthropic.Beta.Messages.BetaMessageParam[] = [];
  for (const turn of history) {
    if (!turn || typeof turn !== 'object') continue;
    const t = turn as Record<string, unknown>;
    const q = clean(t.q, 400);
    const a = clean(t.a, 1200);
    if (q && a) messages.push({ role: 'user', content: q }, { role: 'assistant', content: a });
  }
  messages.push({ role: 'user', content: question });

  const model = env.ASK_MODEL || DEFAULT_ASK_MODEL;
  let res: Anthropic.Beta.Messages.BetaMessage;
  try {
    res = await makeClient(env.ANTHROPIC_API_KEY).beta.messages.create({
      model,
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: OUTPUT_SCHEMA as unknown as Record<string, unknown> } },
      system: [
        { type: 'text', text: SYSTEM },
        { type: 'text', text: `Checkup facts:\n${facts.map((f) => `${f.id}: ${f.text}`).join('\n')}`, cache_control: { type: 'ephemeral' } }
      ],
      messages
    });
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return json(503, { status: 'unavailable', reason: 'The AI service is busy. Try again in a minute.' }, origin);
    if (err instanceof Anthropic.APIError) return json(503, { status: 'unavailable', reason: `AI service error (${err.status ?? 'network'}).` }, origin);
    return json(503, { status: 'unavailable', reason: 'AI service unreachable.' }, origin);
  }

  const costUsd = costOf(res.usage);
  await env.DB.prepare(
    'INSERT INTO ask_spend (day, usd, calls) VALUES (?, ?, 1) ON CONFLICT(day) DO UPDATE SET usd = usd + excluded.usd, calls = calls + 1'
  )
    .bind(day, costUsd)
    .run();
  await env.DB.prepare('INSERT INTO ask_ip (day, ip_hash, n) VALUES (?, ?, 1) ON CONFLICT(day, ip_hash) DO UPDATE SET n = n + 1')
    .bind(day, who)
    .run();

  if (res.stop_reason === 'refusal') return json(200, { status: 'declined', reason: 'That question is outside what this checkup can answer.' }, origin);

  const text = res.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  let parsed: { answer?: string; citations?: string[]; unknowns?: string[]; scope?: string };
  try {
    parsed = JSON.parse(text);
  } catch {
    return json(503, { status: 'unavailable', reason: 'The AI answer could not be read. Try rephrasing.' }, origin);
  }
  const byId = new Map(facts.map((f) => [f.id, f]));
  const citations = (parsed.citations || []).map((id) => byId.get(String(id))).filter((f): f is Fact => Boolean(f)).slice(0, 6);
  const scope = parsed.scope === 'not_in_report' || parsed.scope === 'needs_human' ? parsed.scope : 'answered';
  const answer: AskAnswer = {
    answer: clean(parsed.answer, 1500),
    citations,
    unknowns: (parsed.unknowns || []).map((u) => clean(u, 200)).filter(Boolean).slice(0, 4),
    scope: scope === 'answered' && !citations.length ? 'not_in_report' : scope,
    model: res.model,
    costUsd: Math.round(costUsd * 10000) / 10000
  };
  return json(200, { status: 'ok', ...answer }, origin);
}
