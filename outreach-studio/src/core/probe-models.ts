import type { Settings } from './types.ts';

export type ProbeProvider = keyof Settings['probeEfforts'];
export const PROBE_PROVIDERS: ProbeProvider[] = ['openai', 'perplexity', 'gemini'];
export const PERPLEXITY_AGENT_MODEL = 'openai/gpt-6-luna';

interface ProbeModel {
  id: string;
  name: string;
  efforts: readonly Settings['thinkingEffort'][];
}

const standard = ['auto', 'low', 'medium', 'high'] as const;
const extended = [...standard, 'xhigh', 'max'] as const;

export const PROBE_MODELS: Record<ProbeProvider, ProbeModel[]> = {
  openai: [
    { id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol', efforts: extended },
    { id: 'gpt-6-luna', name: 'GPT-6 Luna', efforts: extended },
    { id: 'gpt-5.4-mini', name: 'GPT-5.4 mini', efforts: [...standard, 'xhigh'] },
    { id: 'gpt-5.1', name: 'GPT-5.1', efforts: standard },
  ],
  perplexity: [
    { id: 'sonar-pro', name: 'Sonar Pro', efforts: ['auto'] },
    { id: 'sonar', name: 'Sonar', efforts: ['auto'] },
    { id: PERPLEXITY_AGENT_MODEL, name: 'GPT-6 Luna (Perplexity Agent API)', efforts: standard },
  ],
  gemini: [
    { id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash', efforts: standard },
    { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite', efforts: ['auto', 'minimal', 'low', 'medium', 'high'] },
    { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash', efforts: standard },
  ],
};

export function probeEffortOptions(provider: ProbeProvider, model: string): readonly Settings['thinkingEffort'][] {
  return PROBE_MODELS[provider].find((option) => option.id === model)?.efforts ?? ['auto'];
}
