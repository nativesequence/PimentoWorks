// AI spend ledger with hard daily, monthly and per-run caps. Every paid call is checked against the
// worst case before it is made and recorded after. No silent fallbacks: a capped call returns a reason.
import type { Db } from './db.ts';
import type { AppEnv } from './types.ts';
import { num } from './config.ts';
import { startOfLocalDay, zonedParts, zonedToUtc } from './time.ts';

export interface LedgerEntry {
  provider: string;
  model: string;
  purpose: string;
  ref?: string | null;
  status: 'ok' | 'error' | 'refused' | 'capped';
  inputTokens?: number;
  outputTokens?: number;
  costUsd: number;
  note?: string;
}

export const WORST_CASE_USD = {
  claude_probe: 0.2,
  chatgpt_probe: 0.12,
  perplexity_probe: 0.06,
  gemini_probe: 0.1,
  synthesis: 0.3,
  places_profile: 0.05,
  places_local: 0.04,
  reply_intent: 0.06,
  rewrite: 0.06,
};

export function record(db: Db, now: number, e: LedgerEntry): void {
  db.run(
    'INSERT INTO ai_ledger (at, provider, model, purpose, ref, status, input_tokens, output_tokens, cost_usd, note) VALUES (?,?,?,?,?,?,?,?,?,?)',
    now,
    e.provider,
    e.model,
    e.purpose,
    e.ref ?? null,
    e.status,
    e.inputTokens ?? 0,
    e.outputTokens ?? 0,
    Math.round(e.costUsd * 1e6) / 1e6,
    e.note ?? null,
  );
}

export function spentSince(db: Db, since: number): number {
  const row = db.one<{ s: number | null }>('SELECT SUM(cost_usd) AS s FROM ai_ledger WHERE at >= ?', since);
  return Number(row?.s ?? 0);
}

export interface BudgetState {
  dailyCap: number;
  monthlyCap: number;
  runCap: number;
  spentToday: number;
  spentMonth: number;
}

export function budgetState(db: Db, env: AppEnv, now: number): BudgetState {
  const tz = env.TIMEZONE || 'America/New_York';
  const p = zonedParts(now, tz);
  const monthStart = zonedToUtc(p.y, p.m, 1, 0, 0, tz);
  return {
    dailyCap: num(env.AI_DAILY_BUDGET_USD, 5),
    monthlyCap: num(env.AI_MONTHLY_BUDGET_USD, 60),
    runCap: num(env.RESEARCH_RUN_BUDGET_USD, 1),
    spentToday: spentSince(db, startOfLocalDay(now, tz)),
    spentMonth: spentSince(db, monthStart),
  };
}

/** Returns null when the call may proceed, or the reason it may not. */
export function budgetBlock(db: Db, env: AppEnv, now: number, worstCase: number, runSpent = 0): string | null {
  const b = budgetState(db, env, now);
  if (b.dailyCap <= 0 || b.monthlyCap <= 0) return 'AI spend is switched off (budget set to 0)';
  if (b.spentToday + worstCase > b.dailyCap) return `daily AI budget reached ($${b.spentToday.toFixed(2)} of $${b.dailyCap.toFixed(2)})`;
  if (b.spentMonth + worstCase > b.monthlyCap) return `monthly AI budget reached ($${b.spentMonth.toFixed(2)} of $${b.monthlyCap.toFixed(2)})`;
  if (runSpent + worstCase > b.runCap) return `per-run research cap reached ($${runSpent.toFixed(2)} of $${b.runCap.toFixed(2)})`;
  return null;
}

// Published list prices used to cost a call from its reported usage. Provider-reported cost wins when present.
export const PRICES: Record<string, { inPerM: number; outPerM: number; perSearch: number }> = {
  anthropic: { inPerM: 4, outPerM: 20, perSearch: 0.01 },
  openai: { inPerM: 1.25, outPerM: 10, perSearch: 0.01 },
  perplexity: { inPerM: 3, outPerM: 15, perSearch: 0.006 },
  gemini: { inPerM: 0.3, outPerM: 2.5, perSearch: 0.035 },
};

export function costOf(provider: string, inTok: number, outTok: number, searches: number): number {
  const p = PRICES[provider] ?? { inPerM: 5, outPerM: 25, perSearch: 0.01 };
  return (inTok / 1e6) * p.inPerM + (outTok / 1e6) * p.outPerM + searches * p.perSearch;
}
