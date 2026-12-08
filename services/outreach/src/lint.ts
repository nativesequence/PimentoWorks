/* The claim checker. Every draft, whether written by a template, by Claude or by hand, passes
   through here before it can be approved, and again right before it is sent.
   Blocking rules keep the desk honest and inside V1 scope:
   - no number that is not in the cited evidence (no invented stats, no "we get clients 3x more calls")
   - no pricing in cold email (the locked ladder lives in the Studio, with context)
   - no ranking guarantees, no Layer C promises (AGENTS.md 2.2), no em dashes (AGENTS.md 2.1)
   - one link at most, and only to the private checkup
   - every email cites at least one observed finding */

import type { Finding } from './evidence.ts';

export interface LintIssue {
  code: string;
  severity: 'block' | 'warn';
  message: string;
}

export interface LintInput {
  subject: string;
  body: string;
  citedIds: string[];
  findings: Finding[];
  /** Hosts a link may point to (the Studio host). */
  allowedLinkHosts: string[];
  /** Extra numbers that are allowed (dates in the "link stays up until" line, the reply menu). */
  extraNumbers?: string[];
  /** Replies to a prospect who wrote back may skip the citation rule. */
  requireCitation?: boolean;
  maxWords?: number;
}

/** Conversational numbers allowed without evidence: the reply menu (1, 2, 3), "a 20-minute call", "30 days". */
const BASE_NUMBERS = new Set(['1', '2', '3', '15', '20', '30']);

const LAYER_C: Array<[RegExp, string]> = [
  [/24\s*\/\s*7\s+(ai|voice|answer|reception)/i, '24/7 AI or voice answering'],
  [/\bai\s+(voice\s+)?receptionist/i, 'AI receptionist'],
  [/missed[-\s]?call\s+(text|sms)/i, 'missed-call text-back'],
  [/\btext[-\s]?back\b/i, 'text-back bots'],
  [/\b(auto(mated)?|ai)[-\s]?(sms|texts?|texting)\b/i, 'automated SMS'],
  [/\breactivation\s+(campaign|bot|blast)/i, 'reactivation blasts'],
  [/\b(sms|text)\s+blast/i, 'SMS blasts'],
  [/\banswers?\s+(every|all|your)\s+calls?\b/i, 'automated call answering'],
  [/\bdispatch\s+(bot|automation)/i, 'autonomous dispatch']
];

const GUARANTEES: Array<[RegExp, string]> = [
  [/\bguarantee/i, 'guarantees'],
  [/#\s?1\b|\bnumber one\b/i, '"#1" claims'],
  [/\b(rank|get)\s+you\s+(to\s+)?(first|#?1|the top)/i, 'ranking promises'],
  [/\b(top|first)\s+(of|on)\s+google\b|\bpage one\b|\bfirst page\b/i, 'page-one promises'],
  [/\b(double|triple|10x|2x|3x)\s+(your\s+)?(leads|calls|revenue|jobs|sales)/i, 'outcome multipliers']
];

const SPAMMY = /\b(act now|limited time|risk[-\s]free|100% free|click here|urgent|winner|cash bonus|no obligation!|amazing deal)\b|!!|\$\$/i;

const URL_RE = /https?:\/\/[^\s<>()"']+/gi;

/** Every way a fact number might be written: 6.2, 6, 25, 12. */
function numberForms(value: string | number): string[] {
  const out = new Set<string>();
  const s = String(value);
  for (const m of s.matchAll(/\d+(?:[.,]\d+)?/g)) {
    const raw = m[0].replace(/,/g, '');
    out.add(raw);
    const n = Number(raw);
    if (Number.isFinite(n)) {
      out.add(String(n));
      out.add(String(Math.round(n)));
    }
  }
  return [...out];
}

export function wordCount(text: string): number {
  return text.replace(URL_RE, ' ').split(/\s+/).filter((w) => /[a-z0-9]/i.test(w)).length;
}

export function lintMessage(input: LintInput): LintIssue[] {
  const issues: LintIssue[] = [];
  const block = (code: string, message: string) => issues.push({ code, severity: 'block', message });
  const warn = (code: string, message: string) => issues.push({ code, severity: 'warn', message });
  const { subject, body } = input;
  const all = `${subject}\n${body}`;

  if (!subject.trim()) block('NO_SUBJECT', 'Add a subject line.');
  if (!body.trim()) block('NO_BODY', 'The email is empty.');
  if (/\u2014/.test(all)) block('EM_DASH', 'Remove the em dash (house rule). Use a comma, colon or " - ".');
  if (/–/.test(all)) warn('EN_DASH', 'En dash found. A plain hyphen reads better in email.');
  if (/\{\{|\}\}|\[(first\s?name|company|business|name)\]|\bundefined\b|\bnull\b|NaN/i.test(all)) block('UNRESOLVED', 'A placeholder or empty value is still in the text.');

  for (const [re, label] of LAYER_C) if (re.test(all)) block('LAYER_C', `Mentions ${label}, which is outside V1 scope and must not be offered.`);
  for (const [re, label] of GUARANTEES) if (re.test(all)) block('GUARANTEE', `Contains ${label}. Describe what we saw, never promise rankings or results.`);
  if (/\$\s?\d/.test(all)) block('PRICE', 'No prices in cold email. Pricing belongs in the Studio, next to the plan it pays for.');
  if (SPAMMY.test(all)) warn('SPAMMY', 'Reads like a promotion. Plain words land in the inbox more often.');
  if (subject.length > 70) warn('SUBJECT_LONG', 'Subject is long; phones cut it around 40 to 60 characters.');
  if (/[A-Z]{6,}/.test(subject) || /!/.test(subject)) block('SUBJECT_SHOUTY', 'Subject has shouting (all caps or "!").');

  const links = [...all.matchAll(URL_RE)].map((m) => m[0].replace(/[.,;:]+$/, ''));
  if (links.length > 1 && new Set(links).size > 1) block('LINKS', 'Use one link at most (the private checkup).');
  for (const link of links) {
    let host = '';
    try { host = new URL(link).hostname.toLowerCase(); } catch { /* bad url */ }
    if (!input.allowedLinkHosts.map((h) => h.toLowerCase()).includes(host)) block('LINK_HOST', `Link to ${host || link} is not allowed. Only the private checkup link may appear.`);
  }

  const words = wordCount(body);
  const maxWords = input.maxWords ?? 150;
  if (words > maxWords) block('TOO_LONG', `${words} words. Keep it under ${maxWords}; owners read this on a phone between jobs.`);
  else if (words > Math.round(maxWords * 0.8)) warn('LONGISH', `${words} words. Shorter usually gets more replies.`);

  const byId = new Map(input.findings.map((f) => [f.id, f]));
  const cited = input.citedIds.map((id) => byId.get(id));
  if (input.requireCitation !== false && !input.citedIds.length) block('NO_EVIDENCE', 'Cite at least one observed finding. The email has to be about something real we saw.');
  for (const [i, f] of cited.entries()) {
    if (!f) block('UNKNOWN_CITATION', `Cited finding ${input.citedIds[i]} is not in this prospect's checkup.`);
    else if (f.status !== 'observed') block('NOT_OBSERVED', `Finding "${f.hook}" is ${f.status === 'demo' ? 'Demo Data' : 'Unavailable'}, not Observed. It cannot be sent to a real business.`);
  }

  const allowed = new Set<string>(BASE_NUMBERS);
  for (const f of cited) if (f) for (const v of Object.values(f.facts)) for (const n of numberForms(v)) allowed.add(n);
  for (const n of input.extraNumbers || []) for (const form of numberForms(n)) allowed.add(form);
  const withoutLinks = all.replace(URL_RE, ' ');
  const seen = new Set<string>();
  for (const m of withoutLinks.matchAll(/(?<![\w.])\d+(?:[.,]\d+)?/g)) {
    const raw = m[0].replace(/,/g, '');
    if (allowed.has(raw) || allowed.has(String(Number(raw))) || seen.has(raw)) continue;
    seen.add(raw);
    block('UNCITED_NUMBER', `"${m[0]}" is not in the cited evidence. Remove it or cite the finding it comes from.`);
  }

  return issues;
}

export const isBlocked = (issues: LintIssue[]) => issues.some((i) => i.severity === 'block');
