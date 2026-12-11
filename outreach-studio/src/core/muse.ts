// Meta Model API: https://dev.meta.ai/docs/muse-ember and /docs/pricing-rate-limits.
import { MUSE_MODEL } from './claude-models.ts';
import type { AiCtx } from './ai.ts';

interface MetaResponse {
  model: string;
  status: string;
  output?: Array<{
    type: string;
    status?: string;
    action?: { type: string; queries?: string[] };
    content?: Array<{ type: string; text?: string; annotations?: Array<{ type: string; url: string; title?: string }> }>;
  }>;
  usage?: { input_tokens: number; output_tokens: number; input_tokens_details?: { cached_tokens?: number } };
}

export function museCost(at: number, input: number, cached: number, output: number, queries: number) {
  const freeTokens = at >= Date.parse('2026-12-08T08:00:00Z') && at < Date.parse('2026-12-16T08:00:00Z');
  const tokens = freeTokens ? 0 : ((input - cached) * 0.07 + cached * 0.002 + output * 0.35) / 1e6;
  return tokens + queries * 0.0025;
}

export async function askMuse(ctx: AiCtx, prompt: string, options: { system?: string; schema?: object; search?: boolean; maxTokens: number }) {
  const at = ctx.now();
  const response = await ctx.fetch('https://api.meta.ai/v1/responses', {
    method: 'POST',
    headers: { authorization: `Bearer ${ctx.env.META_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: MUSE_MODEL, store: false, input: prompt, instructions: options.system,
      max_output_tokens: options.maxTokens,
      ...(ctx.settings.draftingEfforts.muse !== 'auto' && { reasoning: { effort: ctx.settings.draftingEfforts.muse } }),
      ...(options.schema && { text: { format: { type: 'json_schema', name: 'result', strict: true, schema: options.schema } } }),
      ...(options.search && { tools: [{ type: 'web_search', search_context_size: 'low' }], max_tool_calls: 1 }),
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) throw new Error(`Meta Model API HTTP ${response.status}`);
  const result = await response.json() as MetaResponse;
  if (!result.usage) throw new Error('Meta returned no usage data');
  const items = result.output ?? [];
  const queries = items.filter((item) => item.type === 'web_search_call' && item.status === 'completed')
    .reduce((n, item) => n + (!item.action || item.action.type === 'search' ? item.action?.queries?.length || 1 : 0), 0);
  const blocks = items.filter((item) => item.type === 'message').flatMap((item) => item.content ?? []).filter((block) => block.type === 'output_text');
  const { input_tokens: input, output_tokens: output, input_tokens_details } = result.usage;
  return {
    model: result.model || MUSE_MODEL,
    text: result.status === 'completed' ? blocks.map((block) => block.text ?? '').join('').trim() : '',
    incompleteReason: options.search && !queries ? 'Muse Ember did not run a web search' : undefined,
    citations: blocks.flatMap((block) => (block.annotations ?? []).filter((a) => a.type === 'url_citation' && a.url).map(({ url, title }) => ({ url, title }))),
    inputTokens: input,
    outputTokens: output,
    costUsd: museCost(at, input, input_tokens_details?.cached_tokens ?? 0, output, queries),
    note: 'cost from Meta list prices',
  };
}
