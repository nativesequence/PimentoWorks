import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeHarness, synthFixture } from './helpers.ts';
import { probeEngine, rewriteCopy, synthesize, triageReply } from '../src/core/ai.ts';
import { museCost } from '../src/core/muse.ts';
import { OutreachApp } from '../src/core/app.ts';
import { getProspect } from '../src/core/store.ts';

test('integration credentials are encrypted, write-only, and override Worker bindings across restarts', async () => {
  const h = makeHarness({ META_API_KEY: 'bound' });
  const path = '/api/credentials/META_API_KEY';
  const save = { method: 'PUT', body: JSON.stringify({ value: 'example-studio-key' }) };
  assert.equal((await h.req(path, { ...save, actor: null })).status, 401);
  assert.equal((await h.req(path, { ...save, headers: { origin: 'https://other.test' } })).status, 403);
  assert.equal((await h.req('/api/credentials/SIGNING_KEY', save)).status, 400);
  assert.equal((await h.req(path, save)).status, 200);
  assert.equal((await h.req(path, { method: 'PUT', body: '{"value":"  "}' })).status, 400);
  assert.equal((await h.req(path)).status, 404);
  assert.ok(!JSON.stringify(h.app.db.all('SELECT * FROM meta')).includes('example-studio-key'));
  for (const url of ['/api/state', '/api/settings', '/api/ledger']) {
    assert.ok(!(await (await h.req(url)).text()).includes('example-studio-key'));
  }
  const restarted = new OutreachApp({ db: h.app.db, env: h.app.env, fetch: h.app.fetch });
  assert.equal((await restarted.aiCtx()).env.META_API_KEY, 'example-studio-key');
  assert.equal((await h.req(path, { method: 'DELETE' })).status, 200);
  assert.equal((await restarted.aiCtx()).env.META_API_KEY, 'bound');
  assert.equal((await makeHarness({ SIGNING_KEY: undefined }).req(path, save)).status, 412);
});

test('the primary Muse uses Meta for grounded probes, synthesis, triage and rewrites with the chosen effort', async () => {
  const h = makeHarness({ ANTHROPIC_API_KEY: undefined });
  const put = (path: string, data: unknown) => h.req(path, { method: 'PUT', body: JSON.stringify(data) });
  await put('/api/credentials/META_API_KEY', { value: 'test-meta' });
  assert.equal((await put('/api/settings', { primaryEngine: 'muse', thinkingEffort: 'max' })).status, 200);
  assert.equal((await put('/api/settings', { thinkingEffort: 'none' })).status, 400);
  const ctx = await h.app.aiCtx();
  const brand = ctx.settings.brands[0];
  let output: unknown = 'Acme is listed.';
  let searched = true;
  const requests: Record<string, any>[] = [];
  ctx.fetch = async (url, init) => {
    assert.equal(url, 'https://api.meta.ai/v1/responses');
    assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer test-meta');
    const request = JSON.parse(String(init?.body));
    requests.push(request);
    assert.equal(request.model, 'muse-ember-1.1');
    assert.equal(request.store, false);
    assert.equal(request.reasoning.effort, 'max');
    return Response.json({ model: request.model, status: 'completed', usage: { input_tokens: 200, output_tokens: 80 },
      output: [
        ...(request.tools && searched ? [{ type: 'web_search_call', status: 'completed' }] : []),
        { type: 'message', content: [{ type: 'output_text', text: typeof output === 'string' ? output : JSON.stringify(output),
          annotations: [{ type: 'url_citation', url: 'https://acme.example/about', title: 'Acme' }] }] },
      ],
    });
  };
  const prospectId = h.app.importProspects([{ company: 'Acme', website: 'acme.example' }], null, 'operator').ids[0];
  const prospect = getProspect(h.app.db, prospectId)!;
  const spent = { usd: 0 };
  const reading = await probeEngine(ctx, 'muse', prospect, spent);
  assert.equal(reading.citesDomain, true);
  assert.equal(reading.label, 'Muse Ember 1.1');
  assert.equal(reading.costUsd, 0.0025);
  assert.equal(requests[0].tools[0].type, 'web_search');
  searched = false;
  assert.match((await probeEngine(ctx, 'muse', prospect, spent)).reason!, /did not run a web search/);
  output = synthFixture();
  const draft = await synthesize(ctx, { prospect, brand, offer: ctx.settings.offers[0], scan: null, engines: [reading] }, spent);
  assert.ok(draft.ok);
  assert.equal(draft.data.generatedBy, 'muse');
  output = { intent: 'interested', summary: 'Interested', suggestedReply: 'Hello' };
  assert.equal((await triageReply(ctx, { company: 'Acme', brand, replyText: 'Yes', specimenId: 'test', roomUrl: '', roomLive: false }))?.intent, 'interested');
  output = { text: 'Updated' };
  assert.deepEqual(await rewriteCopy(ctx, { text: 'Old', instruction: 'Rewrite', brand, field: 'opening', ref: 'test' }), { ok: true, text: 'Updated' });
  assert.ok(requests.slice(2).every((r) => r.text.format.type === 'json_schema' && !r.tools));
  const ledger = await (await h.req('/api/ledger')).json() as { rows: Array<{ provider: string }> };
  assert.ok(ledger.rows.every((row) => row.provider === 'meta'));
  ctx.env.AI_DAILY_BUDGET_USD = '0';
  assert.match((await probeEngine(ctx, 'muse', prospect, spent)).reason!, /budget/);
  assert.equal(requests.length, 5);
  assert.ok(Math.abs(museCost(Date.UTC(2027, 0), 1000000, 500000, 1000000, 2) - 0.391) < 1e-8);
});

test('each probe keeps independent model and effort settings and applies them on the wire', async () => {
  const h = makeHarness({ OPENAI_API_KEY: 'test', GEMINI_API_KEY: 'test', PERPLEXITY_API_KEY: 'test' });
  const put = (data: unknown) => h.req('/api/settings', { method: 'PUT', body: JSON.stringify(data) });
  const initial = (await (await h.req('/api/settings')).json()).settings;
  assert.deepEqual(initial.probeEfforts, { openai: 'auto', perplexity: 'auto', gemini: 'auto' });
  assert.equal((await put({ probeEfforts: { perplexity: 'high' } })).status, 400);
  assert.equal((await put({ models: { openai: 'gpt-6.2-sol', perplexity: 'openai/gpt-6-luna', gemini: 'gemini-3.8-flash' },
    probeEfforts: { openai: 'xhigh', perplexity: 'low', gemini: 'medium' } })).status, 200);
  assert.equal((await put({ probeEfforts: { openai: 'high' } })).status, 200);
  const ctx = await h.app.aiCtx();
  assert.equal(ctx.settings.thinkingEffort, 'auto');
  assert.deepEqual(ctx.settings.probeEfforts, { openai: 'high', perplexity: 'low', gemini: 'medium' });
  const id = h.app.importProspects([{ company: 'Acme' }], null, 'operator').ids[0];
  const prospect = getProspect(h.app.db, id)!;
  const calls: Array<{ url: string; body: Record<string, any> }> = [];
  ctx.fetch = async (url, init) => {
    calls.push({ url: String(url), body: JSON.parse(String(init?.body)) });
    return Response.json({
      output: [{ type: 'message', content: [{ type: 'output_text', text: 'Result.' }] },
        { type: 'search_results', results: [{ url: 'https://acme.example/', title: 'Acme' }] }],
      candidates: [{ content: { parts: [{ text: 'Result.' }] } }],
      usage: { cost: { total_cost: 0.004 }, input_tokens: 100, output_tokens: 20 },
    });
  };
  for (const engine of ['chatgpt', 'perplexity', 'gemini'] as const) {
    assert.equal((await probeEngine(ctx, engine, prospect, { usd: 0 })).status, 'ok');
  }
  assert.equal(calls[0].body.model, 'gpt-6.2-sol');
  assert.equal(calls[0].body.reasoning.effort, 'high');
  assert.equal(calls[1].url, 'https://api.perplexity.ai/v1/agent');
  assert.equal(calls[1].body.reasoning.effort, 'low');
  assert.match(calls[2].url, /gemini-3.8-flash:generateContent$/);
  assert.deepEqual(calls[2].body.generationConfig.thinkingConfig, { thinkingLevel: 'MEDIUM' });
  ctx.settings.models.gemini = 'gemini-2.5-flash';
  await probeEngine(ctx, 'gemini', prospect, { usd: 0 });
  assert.deepEqual(calls[3].body.generationConfig.thinkingConfig, { thinkingBudget: 2048 });
  ctx.settings.probeEfforts.gemini = 'auto';
  await probeEngine(ctx, 'gemini', prospect, { usd: 0 });
  assert.equal(calls[4].body.generationConfig, undefined);
});
