import type { EmailCopy } from './types.ts';

const openings = ['t1Opening', 't2Opening', 't3Body'] as const;

export function removeOpeningAddress(text: string, name?: string | null): string {
  const full = name?.trim();
  if (!full || typeof text !== 'string') return text;
  const names = [...new Set([full, full.split(/\s+/)[0]])]
    .map((part) => part.replace(/[.*+?^\x24{}()|[\]\\]/g, '\\$&'));
  // Match only a leading direct address, not a name later in the sentence or a company name.
  const prefix = new RegExp('^(\\s*)(?:' + names.join('|') + '),\\s+([\\p{L}\\p{N}"“‘\\x27])', 'iu');
  return text.replace(prefix, (_, leading: string, first: string) =>
    // Handle a quoted or numeric sentence without changing punctuation or the rest of the copy.
    leading + first.toUpperCase(),
  );
}

export function withoutOpeningAddresses(copy: EmailCopy, name?: string | null): EmailCopy {
  if (!name?.trim()) return copy;
  const normalized = { ...copy };
  for (const key of openings) normalized[key] = removeOpeningAddress(copy[key], name);
  return normalized;
}
