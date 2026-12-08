/* Claude, in two narrow jobs, both with a hard spend cap and both optional:
   1. Write the personal middle of a touch-1 email (opener + finding paragraph) from observed
      findings only. The frame stays code, and the result must pass the claim checker or it is thrown
      away and the template is used instead.
   2. Read a reply the rules could not place.
   With no key, no database, or the cap reached, each returns `unavailable` with the reason. */

import Anthropic from '@anthropic-ai/sdk';
import type { D1Like } from '../../studio-edge/src/http.ts';
import type { Finding } from './evidence.ts';
import type { AiMiddle } from './compose.ts';
import type { ReplyIntent } from './replies.ts';
import { utcDay } from './time.ts';

export interface AiClient {
  beta: { messages: { create(params: Anthropic.Beta.Messages.MessageCreateParamsNonStreaming): Promise<Anthropic.Beta.Messages.BetaMessage> } };
}

export interface AiEnv {
  DB?: D1Like;
  ANTHROPIC_API_KEY?: string;
  OUTREACH_AI_MODEL?: string;
  OUTREACH_AI_DAILY_BUDGET_USD?: string;
}

export const DEFAULT_MODEL = 'claude-opus-5-5';
const PRICE = { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 };
const MAX_OUTPUT = 1500;
const MAX_INPUT_CHARS = 12_000;
/** Worst case for one call: every input character as fresh tokens plus every output token. About 4.5 cents. */
export const MAX_CALL_USD = ((MAX_INPUT_CHARS / 4 + 1500) * PRICE.input + MAX_OUTPUT * PRICE.output) / 1_000_000;

export const defaultAiClient = (apiKey: string): AiClient => new Anthropic({ apiKey, maxRetries: 1, timeout: 30_000 });

export function costOf(usage: Anthropic.Beta.Messages.BetaUsage): number {
  const m = 1_000_000;
  return ((usage.input_tokens || 0) * PRICE.input + (usage.output_tokens || 0) * PRICE.output + (usage.cache_creation_input_tokens || 0) * PRICE.cacheWrite + (usage.cache_read_input_tokens || 0) * PRICE.cacheRead) / m;
}

type Unavailable = { status: 'unavailable'; reason: string };

async function gate(env: AiEnv, now: Date): Promise<Unavailable | null> {
  if (!env.ANTHROPIC_API_KEY) return { status: 'unavailable', reason: 'ANTHROPIC_API_KEY is not set. Templates still work.' };
  if (!env.DB) return { status: 'unavailable', reason: 'No database bound, so AI spend cannot be capped. Templates still work.' };
  const cap = Number(env.OUTREACH_AI_DAILY_BUDGET_USD ?? '2');
  if (!Number.isFinite(cap) || cap <= 0) return { status: 'unavailable', reason: 'AI drafting is switched off (budget 0). Templates still work.' };
  const row = await env.DB.prepare("SELECT usd FROM outreach_spend WHERE day = ? AND kind = 'ai'").bind(utcDay(now.getTime())).first<{ usd: number }>();
  if (Number(row?.usd || 0) + MAX_CALL_USD > cap) return { status: 'unavailable', reason: `Daily AI budget of $${cap.toFixed(2)} reached. Templates still work.` };
  return null;
}

export async function recordSpend(db: D1Like, kind: 'ai' | 'places', usd: number, now: Date): Promise<void> {
  await db.prepare('INSERT INTO outreach_spend (day, kind, usd, calls) VALUES (?, ?, ?, 1) ON CONFLICT(day, kind) DO UPDATE SET usd = usd + excluded.usd, calls = calls + 1')
    .bind(utcDay(now.getTime()), kind, usd)
    .run();
}

async function call(env: AiEnv, makeClient: (k: string) => AiClient, system: string, user: string, schema: Record<string, unknown>, now: Date) {
  const res = await makeClient(env.ANTHROPIC_API_KEY as string).beta.messages.create({
    model: env.OUTREACH_AI_MODEL || DEFAULT_MODEL,
    max_tokens: MAX_OUTPUT,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema } },
    system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: user.slice(0, MAX_INPUT_CHARS) }]
  });
  const costUsd = costOf(res.usage);
  await recordSpend(env.DB as D1Like, 'ai', costUsd, now);
  if (res.stop_reason === 'refusal') return { refused: true as const, costUsd, model: res.model };
  const text = res.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  return { refused: false as const, text, costUsd, model: res.model };
}

function apiFailure(err: unknown): Unavailable {
  if (err instanceof Anthropic.RateLimitError) return { status: 'unavailable', reason: 'The AI service is busy. The template was used.' };
  if (err instanceof Anthropic.APIError) return { status: 'unavailable', reason: `AI service error (${err.status ?? 'network'}). The template was used.` };
  return { status: 'unavailable', reason: 'AI service unreachable. The template was used.' };
}

/* ---------- 1. Personal middle of touch 1 ---------- */

const DRAFT_SYSTEM = `You write the personal middle of a short cold email from Christian Gregory, who runs Pimento Works, a local growth partner in Atlanta, to the owner of a local service business.
You are given findings from a passive, read-only checkup of their public website and Google presence. Each finding has an id, a sentence, facts, and how the owner can check it.

Write:
- subject: 3 to 8 words, lower-key, specific to the business and the strongest finding. No exclamation marks, no all caps, no clickbait, no questions about "growth".
- opener: one sentence (at most 30 words) saying who Christian is and that he ran a read-only checkup on their business this week. Neighborly, plain, no flattery.
- findingParagraph: at most 70 words describing ONE finding (two only if they are about the same page) in plain words a busy owner understands, then how they can check it themselves.
- citedIds: the ids of the findings you used.

Hard rules. Breaking any of them makes the draft unusable:
- Use only facts given. Every number you write must appear in the facts of a finding you cite. Never estimate lost calls, revenue, percentages or competitors' results.
- No prices, no offers, no guarantees, no promises about rankings, leads or results.
- Never mention AI receptionists, answering calls, texting customers, text-back, SMS, or reactivation campaigns.
- No links (the link is added separately). No greeting or sign-off (added separately).
- Never use the em dash character. Use commas, periods or " - ".
- Do not invent anything about the owner, their staff, their reviews or their history.`;

const DRAFT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['subject', 'opener', 'findingParagraph', 'citedIds'],
  properties: {
    subject: { type: 'string' },
    opener: { type: 'string' },
    findingParagraph: { type: 'string' },
    citedIds: { type: 'array', items: { type: 'string' } }
  }
};

export async function aiDraftMiddle(
  env: AiEnv,
  input: { business: string; vertical: string; city?: string | null; findings: Finding[] },
  makeClient: (k: string) => AiClient = defaultAiClient,
  now = new Date()
): Promise<{ status: 'ok'; middle: AiMiddle; costUsd: number; model: string } | Unavailable> {
  const blocked = await gate(env, now);
  if (blocked) return blocked;
  const observed = input.findings.filter((f) => f.status === 'observed').slice(0, 5);
  if (!observed.length) return { status: 'unavailable', reason: 'No observed findings to write about.' };
  const user = JSON.stringify({
    business: input.business,
    vertical: input.vertical,
    city: input.city || 'Metro Atlanta',
    findings: observed.map((f) => ({ id: f.id, sentence: f.sentence, facts: f.facts, checkYourself: f.checkYourself, severity: f.severity }))
  });
  try {
    const out = await call(env, makeClient, DRAFT_SYSTEM, user, DRAFT_SCHEMA, now);
    if (out.refused) return { status: 'unavailable', reason: 'The AI declined this draft. The template was used.' };
    const parsed = JSON.parse(out.text) as { subject?: string; opener?: string; findingParagraph?: string; citedIds?: string[] };
    const ids = new Set(observed.map((f) => f.id));
    const citedIds = (parsed.citedIds || []).map(String).filter((id) => ids.has(id));
    if (!citedIds.length) return { status: 'unavailable', reason: 'The AI draft cited no finding. The template was used.' };
    return {
      status: 'ok',
      middle: { subject: String(parsed.subject || '').slice(0, 90), opener: String(parsed.opener || '').slice(0, 300), findingParagraph: String(parsed.findingParagraph || '').slice(0, 700), citedIds },
      costUsd: out.costUsd,
      model: out.model
    };
  } catch (err) {
    if (err instanceof SyntaxError) return { status: 'unavailable', reason: 'The AI draft could not be read. The template was used.' };
    return apiFailure(err);
  }
}

/* ---------- 2. Reading an unclear reply ---------- */

const INTENTS: ReplyIntent[] = ['wants_fixes', 'wants_call', 'opt_out', 'not_now', 'wrong_person', 'question', 'auto_reply', 'hostile', 'unclear'];

const CLASSIFY_SYSTEM = `You sort replies to a short cold email from a local marketing consultant. The email offered three options: reply 1 for quick fixes in plain text, 2 to set up a 20-minute call, 3 to never be emailed again.
Pick one intent:
- wants_fixes: asks for the fixes, the list, or "send it over"
- wants_call: wants to talk, meet, or asks for times
- opt_out: any request to stop, remove, unsubscribe, or not be contacted
- not_now: polite no, bad timing, already have someone
- wrong_person: points to someone else or says they do not handle this
- question: asks a question about the checkup, the company or the price
- auto_reply: out-of-office or automated
- hostile: angry, calls it spam, or threatens
- unclear: none of the above
When in doubt between opt_out and anything else, choose opt_out. Give confidence from 0 to 1.`;

const CLASSIFY_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['intent', 'confidence'],
  properties: { intent: { type: 'string', enum: INTENTS }, confidence: { type: 'number' } }
};

export async function aiClassifyReply(
  env: AiEnv,
  replyText: string,
  makeClient: (k: string) => AiClient = defaultAiClient,
  now = new Date()
): Promise<{ status: 'ok'; intent: ReplyIntent; confidence: number; costUsd: number } | Unavailable> {
  const blocked = await gate(env, now);
  if (blocked) return blocked;
  try {
    const out = await call(env, makeClient, CLASSIFY_SYSTEM, `Reply:\n${replyText.slice(0, 3000)}`, CLASSIFY_SCHEMA, now);
    if (out.refused) return { status: 'unavailable', reason: 'The AI declined to read this reply.' };
    const parsed = JSON.parse(out.text) as { intent?: string; confidence?: number };
    const intent = INTENTS.includes(parsed.intent as ReplyIntent) ? (parsed.intent as ReplyIntent) : 'unclear';
    return { status: 'ok', intent, confidence: Math.max(0, Math.min(1, Number(parsed.confidence) || 0)), costUsd: out.costUsd };
  } catch (err) {
    if (err instanceof SyntaxError) return { status: 'unavailable', reason: 'The AI answer could not be read.' };
    return apiFailure(err);
  }
}
