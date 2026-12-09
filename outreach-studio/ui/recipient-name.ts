import type { EmailCopy } from '../src/core/types.ts';

const TEXT_FIELDS = [
  't1Subject', 't1Greeting', 't1Opening', 't1CardTitle', 't1CardBody', 't1Context', 't1ReplyLead',
  't2Subject', 't2Headline', 't2Opening', 't2Closing', 't3Subject', 't3Body',
] as const satisfies readonly (keyof EmailCopy)[];

const escape = (value: string) => value.replace(/[.*+?^\x24{}()|[\]\\]/g, '\\$&');
const word = String.raw`\p{L}\p{M}\p{N}_-`;

/** Change the recipient in editable prose; never regenerate the draft or touch checkup evidence. */
export function renameRecipient(copy: EmailCopy, previous: string, next: string, company = ''): EmailCopy {
  const from = previous.trim();
  const to = next.trim();
  if (from === to) return copy;

  // An unnamed template only contains "there" in its greeting. Leave everyday uses alone.
  if (!from) return { ...copy, t1Greeting: copy.t1Greeting.replace(/^(\s*(?:Hi|Hello|Hey)\s+)there(?=[,!.\s]|$)/i, (_, prefix) => prefix + to) };

  const name = escape(from);
  const fullCompany = company.trim();
  const protectedText = [
    String.raw`(?:https?://|www\.)[^\s<]+`,
    String.raw`[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}`,
    String.raw`\b(?:I['’]m|I am|My name is)\s+` + name + '(?![' + word + '])',
    ...(fullCompany && fullCompany !== from ? [escape(fullCompany)] : []),
  ];
  const occurrences = new RegExp(protectedText.join('|') + '|((?<![' + word + '])' + name + '(?![' + word + ']))', 'gu');
  const leadingAddress = new RegExp('^(\\s*)' + name + ',[ \\t]+(\\p{L})', 'u');
  const replace = (value: string, isGreeting = false) => {
    const text = !to && !isGreeting
      ? value.replace(leadingAddress, (_, space: string, letter: string) => space + letter.toUpperCase())
      : value;
    return text.replace(occurrences, (match, recipient: string | undefined) => recipient ? (to || (isGreeting ? 'there' : 'you')) : match);
  };
  const updated = { ...copy };
  for (const key of TEXT_FIELDS) updated[key] = replace(copy[key], key === 't1Greeting');
  updated.t1SubjectVariants = copy.t1SubjectVariants.map((value) => replace(value));
  if (copy.menu) updated.menu = [replace(copy.menu[0]), replace(copy.menu[1]), replace(copy.menu[2])];
  return updated;
}
