/* Server-side Growth Room Q&A: "What did we change in October, and did it work?"
   Answers only from the client's own account records (changes made, results by week, map scans,
   decisions, tests, forecasts and fees), with citations the page shows as dated, named sources.
   Read-only: it can explain and point to the Decide queue, never change, publish, spend or contact.

   Where the records come from:
   - Signed client link (token): the records the account pipeline wrote to
     tenants/{tenantId}/growth-room/facts.json in private R2. Trusted.
   - Public demo: the page sends its Demo Data records, which must say "Demo Data". Nothing real
     can be asked about without a signed link.
   Spend shares the daily AI budget with the checkup Q&A, so one cap covers both. */

import { verifyStudioToken } from './worker.ts';
import { clean, json, readJsonBody } from './http.ts';
import { defaultAskClient, runGroundedAsk, type AskClient, type AskEnv, type Fact } from './ask.ts';

const MAX_FACTS = 250;
const FACT_ID = /^[A-Za-z0-9_-]{1,24}$/;

const SYSTEM = `You answer a local business owner's questions about their own Pimento Works Growth Room account.

The records are the account's history: changes made to their website and listings (with the date, what changed and whether the check passed), tracked calls and form requests by week, Google Maps position scans, forecasts against what happened, tests that were run, fees and ad spend, and decisions waiting for the owner.

Rules:
- Use only the numbered records provided. Never use outside knowledge about this business, its rivals or its market, and never estimate a number that is not in the records.
- Cite the record ids you relied on in "citations". Every number and date in your answer must come from a cited record.
- When something changed and results moved, say what the records show happened before and after, and be honest that other things (season, weather, ads) can also move results. Never claim a change caused a result unless a record says it was tested.
- If the records do not answer the question, set "scope" to "not_in_report", say plainly what is missing in "unknowns", and suggest asking Christian.
- You are read-only. If the owner asks you to change, publish, pause, approve, spend or contact anything, set "scope" to "needs_human" and explain that they can approve or reject proposals in the Decide section, and Christian does the work after they approve.
- Records marked Demo Data describe a fictional sample business with sample numbers. Say "sample numbers" when you quote them.
- Write in plain, warm, everyday English for a busy owner: two to four short sentences, no jargon or acronyms, no bullet lists, no em dashes. Name dates the way people say them, like "September 18".
- Prices, if asked: Foundation Sprint $2,500 to $4,500 one-time; Growth $2,500 to $4,500 a month (usually $3,000); Expansion $5,000 to $8,500+ a month; ad spend is paid directly to Google and Meta with 0% markup.`;

/** Validates records sent by the page. Returns null when the shape is wrong. */
export function readFacts(raw: unknown): Fact[] | null {
  if (!Array.isArray(raw) || !raw.length) return null;
  const out: Fact[] = [];
  const seen = new Set<string>();
  for (const item of raw.slice(0, MAX_FACTS)) {
    if (!item || typeof item !== 'object') return null;
    const r = item as Record<string, unknown>;
    const id = typeof r.id === 'string' ? r.id : '';
    if (!FACT_ID.test(id) || seen.has(id)) return null;
    const text = clean(r.text, 700);
    if (!text) return null;
    seen.add(id);
    out.push({ id, text, label: clean(r.label, 80) || undefined });
  }
  return out;
}

export async function handleGrowthAsk(
  request: Request,
  env: AskEnv,
  origin: string,
  makeClient: (apiKey: string) => AskClient = defaultAskClient,
  now = new Date()
): Promise<Response> {
  if (!env.ANTHROPIC_API_KEY) return json(503, { status: 'unavailable', reason: 'AI answers are not configured on this edge.' }, origin);
  if (!env.DB) return json(503, { status: 'unavailable', reason: 'AI answers need the database for budget tracking.' }, origin);

  const body = await readJsonBody(request, 120_000);
  if (!body) return json(400, { status: 'error', error: 'Send a JSON body under 120 KB.' }, origin);
  const question = clean(body.question, 400);
  if (question.length < 3) return json(422, { status: 'error', error: 'Ask a question.' }, origin);

  let facts: Fact[] | null;
  const token = clean(body.token, 2000);
  if (token) {
    const claims = await verifyStudioToken(token, env.STUDIO_SIGNING_SECRET, Math.floor(now.getTime() / 1000));
    if (!claims) return json(401, { status: 'error', error: 'Invalid or expired link' }, origin);
    const obj = await env.STUDIO_REPORTS_BUCKET?.get(`tenants/${claims.tenantId}/growth-room/facts.json`);
    if (!obj) return json(404, { status: 'error', error: 'Account records not found' }, origin);
    facts = readFacts(JSON.parse(await obj.text()));
  } else {
    facts = readFacts(body.facts);
    if (facts && !facts.some((f) => /Demo Data/i.test(`${f.label || ''} ${f.text}`))) {
      return json(422, { status: 'error', error: 'Without a signed link, only labeled Demo Data records can be asked about.' }, origin);
    }
  }
  if (!facts) return json(422, { status: 'error', error: 'The account records could not be read.' }, origin);

  return runGroundedAsk({
    request,
    env: { ...env, DB: env.DB, ANTHROPIC_API_KEY: env.ANTHROPIC_API_KEY },
    origin,
    body,
    question,
    facts,
    system: SYSTEM,
    factsHeading: 'Account records',
    declined: 'That question is outside what your account records can answer.',
    makeClient,
    now
  });
}
