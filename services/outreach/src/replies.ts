/* Reads what came back. Rules first (fast, free, auditable); Claude only for the unclear rest.
   Opt-outs and bounces act immediately (suppression is always safe). Everything that would send
   something becomes a draft for a human to approve. */

export type ReplyIntent =
  | 'wants_fixes' // replied 1
  | 'wants_call' // replied 2, or asked to talk
  | 'opt_out' // replied 3, "remove me", "unsubscribe", "stop"
  | 'not_now' // polite no, timing
  | 'wrong_person' // "I don't handle this", referral
  | 'question' // asked something
  | 'auto_reply' // out of office, ticket bots
  | 'bounce' // delivery failure
  | 'hostile' // angry, "spam", legal threats
  | 'unclear';

export interface Classified {
  intent: ReplyIntent;
  confidence: number;
  classifier: 'rules' | 'ai';
  returnDate?: string; // ISO date from an out-of-office, when stated
}

/** Removes quoted history so the reply menu inside our own quoted email is never read as an answer. */
export function stripQuoted(raw: string): string {
  const kept: string[] = [];
  for (const line of raw.replace(/\r\n/g, '\n').split('\n')) {
    const t = line.trim();
    if (/^On .{4,200}wrote:\s*$/i.test(t)) break;
    if (/^-{2,}\s*(Original|Forwarded) Message/i.test(t)) break;
    if (/^_{5,}$/.test(t)) break;
    if (/^From:\s.+@/i.test(t) && kept.some((k) => k.trim())) break;
    if (/^Sent from my (iPhone|Android|phone|iPad)/i.test(t)) break;
    if (t === '--' || t === '-- ') break;
    if (t.startsWith('>')) continue;
    kept.push(line);
  }
  return kept.join('\n').trim();
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function parseReturnDate(text: string, now: Date): string | undefined {
  const m = text.match(/\b(?:back|return(?:ing)?|in the office)\b[^.\n]{0,40}?\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})\b/i)
    || text.match(/\b(?:back|return(?:ing)?)\b[^.\n]{0,30}?\b(\d{1,2})\/(\d{1,2})\b/);
  if (!m) return undefined;
  let month: number;
  let day: number;
  if (/^\d/.test(m[1])) { month = Number(m[1]) - 1; day = Number(m[2]); } else { month = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()); day = Number(m[2]); }
  if (month < 0 || day < 1 || day > 31) return undefined;
  let year = now.getUTCFullYear();
  const candidate = Date.UTC(year, month, day);
  if (candidate < now.getTime() - 7 * 86400_000) year++;
  return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
}

export interface InboundMessage {
  from: string;
  subject: string;
  body: string;
  headers: Record<string, string>;
}

export function classifyByRules(msg: InboundMessage, now = new Date()): Classified {
  const h = Object.fromEntries(Object.entries(msg.headers).map(([k, v]) => [k.toLowerCase(), v]));
  const from = msg.from.toLowerCase();
  const subject = msg.subject.toLowerCase();
  if (/mailer-daemon|postmaster/.test(from) || /delivery status notification|undeliverable|delivery has failed|returned mail|address not found/.test(subject) || h['x-failed-recipients']) {
    return { intent: 'bounce', confidence: 0.99, classifier: 'rules' };
  }
  const autoSubmitted = (h['auto-submitted'] || '').toLowerCase();
  const text = stripQuoted(msg.body);
  const lower = text.toLowerCase();
  if ((autoSubmitted && autoSubmitted !== 'no') || h['x-autoreply'] || h['x-autorespond'] || /out of (the )?office|automatic reply|auto-?reply|away from (my )?(desk|email)|on vacation/.test(`${subject} ${lower.slice(0, 400)}`)) {
    return { intent: 'auto_reply', confidence: 0.95, classifier: 'rules', returnDate: parseReturnDate(lower, now) };
  }

  const firstLines = text.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 2).join(' ').slice(0, 160);
  const all3 = /\b1\b/.test(firstLines) && /\b2\b/.test(firstLines) && /\b3\b/.test(firstLines);
  const digit = !all3 && firstLines.match(/^(?:(?:hi|hey|hello|ok|okay|sure|yes)[^0-9]{0,20}?)?(?:option|reply|#|number)?\s*([123])(?:\s*$|[\s.,!)\-:])/i);
  if (digit) {
    const intent: ReplyIntent = digit[1] === '1' ? 'wants_fixes' : digit[1] === '2' ? 'wants_call' : 'opt_out';
    return { intent, confidence: 0.97, classifier: 'rules' };
  }
  if (/\b(unsubscribe|remove me|take me off|stop emailing|stop contacting|do not (email|contact)|don'?t (email|contact)|opt[- ]?out|no more emails)\b/.test(lower)) {
    return { intent: 'opt_out', confidence: 0.96, classifier: 'rules' };
  }
  if (/\b(spam|scam|reported|lawyer|attorney|harass|how did you get my)\b/.test(lower)) {
    return { intent: 'hostile', confidence: 0.85, classifier: 'rules' };
  }
  if (/\b(not interested|no thanks|no thank you|we'?re (all )?set|we are (all )?set|already have (a|an|someone)|happy with)\b/.test(lower)) {
    return { intent: 'not_now', confidence: 0.85, classifier: 'rules' };
  }
  if (/\b(let'?s (talk|chat|meet)|call me|give me a call|set up a (call|time)|book|schedule|what times?|available (on|this|next))\b/.test(lower)) {
    return { intent: 'wants_call', confidence: 0.8, classifier: 'rules' };
  }
  if (/\b(send (me )?(the|those) (fixes|list)|send it over|send them)\b/.test(lower)) {
    return { intent: 'wants_fixes', confidence: 0.8, classifier: 'rules' };
  }
  if (/\b(not the right person|wrong person|i don'?t handle|you should (talk|reach out) to|reach out to|forwarding this)\b/.test(lower)) {
    return { intent: 'wrong_person', confidence: 0.75, classifier: 'rules' };
  }
  if (/\?/.test(text)) return { intent: 'question', confidence: 0.6, classifier: 'rules' };
  return { intent: 'unclear', confidence: 0.3, classifier: 'rules' };
}

/** What the desk does by itself for each intent. Only suppression and pausing are automatic. */
export function actionFor(intent: ReplyIntent): { stopSequence: boolean; suppress: boolean; stage?: string; label: string } {
  switch (intent) {
    case 'opt_out': return { stopSequence: true, suppress: true, stage: 'suppressed', label: 'Opted out. Suppressed for good.' };
    case 'hostile': return { stopSequence: true, suppress: true, stage: 'suppressed', label: 'Unhappy reply. Suppressed; read it yourself.' };
    case 'bounce': return { stopSequence: true, suppress: true, stage: 'paused', label: 'Bounced. Address suppressed; find a working one or drop.' };
    case 'auto_reply': return { stopSequence: false, suppress: false, label: 'Auto-reply. Next touch waits until they are back.' };
    case 'wants_fixes': return { stopSequence: true, suppress: false, stage: 'replied', label: 'Wants the fixes. Draft ready to approve.' };
    case 'wants_call': return { stopSequence: true, suppress: false, stage: 'replied', label: 'Wants to talk. Booking reply ready to approve.' };
    case 'not_now': return { stopSequence: true, suppress: false, stage: 'lost', label: 'Not now. Sequence stopped.' };
    default: return { stopSequence: true, suppress: false, stage: 'replied', label: 'Replied. Read and answer.' };
  }
}
