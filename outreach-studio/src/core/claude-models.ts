export const DEFAULT_CLAUDE_MODEL = 'claude-haiku-5-5';

export const CLAUDE_MODELS = [
  { id: DEFAULT_CLAUDE_MODEL, name: 'Claude Haiku 5.5' },
  { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5' },
  { id: 'claude-opus-5-5', name: 'Claude Opus 5.5' },
] as const;

export function isClaudeFable(model: string): boolean {
  return /^claude-fable(?:-|$)/i.test(model.trim());
}
