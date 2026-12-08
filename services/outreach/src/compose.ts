/* Deterministic email frame for the three-touch sequence and the two reply drafts.
   Claude may write the middle (opener and finding paragraph); the frame (greeting, private
   link, reply menu, signature, legal footer) is always code, so it can never drift. */

import type { Finding } from './evidence.ts';

export interface Sender {
  name: string; // "Christian Gregory"
  firstName: string; // "Christian"
  company: string; // "Pimento Works"
  city: string; // "Atlanta"
}

export interface ProspectForCopy {
  id: string;
  business: string;
  firstName?: string | null;
}

export interface Draft {
  touch: 1 | 2 | 3;
  subject: string;
  body: string;
  citedIds: string[];
}

export interface AiMiddle {
  subject?: string;
  opener?: string;
  findingParagraph?: string;
  citedIds: string[];
}

export const REPLY_MENU = [
  'If it is useful, just reply with a number:',
  '1 - send me the quick fixes in plain text',
  '2 - let us find 20 minutes to walk through it',
  '3 - not interested, do not email me again'
].join('\n');

const hello = (p: ProspectForCopy) => `Hi ${p.firstName?.trim() || 'there'},`;
const shortBiz = (b: string) => b.replace(/,?\s+(llc|inc\.?|co\.?|corp\.?|company)$/i, '').trim();
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function buildSequence(
  p: ProspectForCopy,
  findings: Finding[],
  studioUrl: string,
  expiresOn: string,
  sender: Sender,
  ai?: AiMiddle
): Draft[] {
  const [first, second] = findings;
  if (!first) return [];
  const biz = shortBiz(p.business);
  const sign = `${sender.name}\n${sender.company}, ${sender.city}`;
  const aiCited = ai?.citedIds?.length ? ai.citedIds : [first.id];

  const t1Middle = ai?.findingParagraph?.trim() || `${first.sentence}\n\nYou can check it yourself: ${first.checkYourself}`;
  const t1Opener = ai?.opener?.trim() || `I'm ${sender.firstName}, I run ${sender.company} here in ${sender.city}. This week I ran a public, read-only checkup on ${biz} and one thing stood out:`;
  const t1: Draft = {
    touch: 1,
    subject: ai?.subject?.trim() || `${biz}: ${first.hook}`,
    body: [hello(p), t1Opener, t1Middle, `The full private checkup is here, no form or login: ${studioUrl}\nIt stays up until ${expiresOn}.`, REPLY_MENU, sign].join('\n\n'),
    citedIds: ai ? aiCited : [first.id]
  };

  const follow = second || first;
  const t2: Draft = {
    touch: 2,
    subject: `Re: ${t1.subject}`,
    body: [
      hello(p),
      second ? `One more from the same checkup on ${biz}:` : `A quick way to see the issue I mentioned on ${biz}:`,
      second ? `${second.sentence}\n\nTo check: ${second.checkYourself}` : `${cap(first.checkYourself)}`,
      `Your private checkup is still up until ${expiresOn}: ${studioUrl}`,
      'Reply 1 for the quick fixes, 2 to talk, or 3 and I will not follow up.',
      sender.firstName
    ].join('\n\n'),
    citedIds: [follow.id]
  };

  const t3: Draft = {
    touch: 3,
    subject: `Re: ${t1.subject}`,
    body: [
      hello(p),
      `I will close the loop here. The checkup I put together for ${biz} comes down on ${expiresOn}, and I will not email about it again after that.`,
      `If you want the fixes before then, reply 1 and I will send them in plain text. No call needed.`,
      sender.firstName
    ].join('\n\n'),
    citedIds: [first.id]
  };
  return [t1, t2, t3];
}

/** Draft for a "1" reply: the fixes, in plain text, no link, no call ask. Human-approved before sending. */
export function buildQuickFixesReply(p: ProspectForCopy, findings: Finding[], sender: Sender): Draft {
  const top = findings.slice(0, 3);
  return {
    touch: 1,
    subject: '',
    body: [
      hello(p),
      'Here they are, in the order I would do them:',
      top.map((f, i) => `${i + 1}. ${f.fix}`).join('\n'),
      'Any of these is a one-afternoon job for whoever runs your site or Google profile. If you would rather we handle it, reply and I will send a couple of times to talk.',
      sender.firstName
    ].join('\n\n'),
    citedIds: top.map((f) => f.id)
  };
}

/** Draft for a "2" reply: the booking link and two concrete times. */
export function buildBookingReply(p: ProspectForCopy, bookingUrl: string, sender: Sender): Draft {
  return {
    touch: 1,
    subject: '',
    body: [
      hello(p),
      `Glad it was useful. Grab any 20-minute slot that works here: ${bookingUrl}`,
      'If none of those fit, reply with a time and I will make it work.',
      sender.firstName
    ].join('\n\n'),
    citedIds: []
  };
}

/** CAN-SPAM footer: who we are, a physical postal address, and a working one-click opt-out. */
export function legalFooter(company: string, postalAddress: string, unsubscribeUrl: string): string {
  return `--\nA sales note from ${company}, ${postalAddress}\nNot useful? One click and you will not hear from us again: ${unsubscribeUrl}`;
}

const escHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

/** Light HTML twin of the plain text: no images, no tracking, no remote fonts. Reads like a personal email. */
export function toHtml(text: string): string {
  const linkify = (s: string) => escHtml(s).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" style="color:#a33226">${u}</a>`);
  const paras = text.split(/\n{2,}/).map((para) => {
    if (para.startsWith('--\n')) {
      return `<p style="margin:24px 0 0;font-size:12px;line-height:1.5;color:#6b6457">${linkify(para.slice(3)).replace(/\n/g, '<br>')}</p>`;
    }
    return `<p style="margin:0 0 14px">${linkify(para).replace(/\n/g, '<br>')}</p>`;
  });
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;padding:0"><div style="max-width:560px;padding:8px 4px;font:15px/1.55 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#221f1a">${paras.join('')}</div></body></html>`;
}

/* ---------- MIME (RFC 5322 + RFC 2047 + RFC 8058) ---------- */

const b64 = (s: string) => {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
};
const wrap76 = (s: string) => s.replace(/.{1,76}/g, '$&\r\n').trimEnd();
const headerSafe = (s: string) => s.replace(/[\r\n]+/g, ' ').trim();
export const encodeHeader = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? headerSafe(s) : `=?UTF-8?B?${b64(headerSafe(s))}?=`);
const addr = (s: string) => {
  const clean = headerSafe(s).replace(/[<>"]/g, '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) throw new Error(`Bad email address: ${clean}`);
  return clean;
};

export interface MimeInput {
  fromName: string;
  fromEmail: string;
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
  unsubscribeUrl: string;
  unsubscribeMailto?: string;
  inReplyTo?: string;
  references?: string;
  prospectRef: string;
}

/** multipart/alternative with plain text first (what AI inbox summaries and screen readers read) and one-click unsubscribe headers. */
export function buildMime(m: MimeInput, boundarySeed: string = crypto.randomUUID()): string {
  const boundary = `pw_${boundarySeed.replace(/-/g, '').slice(0, 24)}`;
  const listUnsub = [`<${m.unsubscribeUrl}>`, m.unsubscribeMailto ? `<mailto:${m.unsubscribeMailto}?subject=unsubscribe>` : ''].filter(Boolean).join(', ');
  const headers = [
    `From: ${encodeHeader(m.fromName)} <${addr(m.fromEmail)}>`,
    `To: ${addr(m.to)}`,
    m.replyTo && addr(m.replyTo) !== addr(m.fromEmail) ? `Reply-To: ${addr(m.replyTo)}` : '',
    `Subject: ${encodeHeader(m.subject)}`,
    m.inReplyTo ? `In-Reply-To: ${headerSafe(m.inReplyTo)}` : '',
    m.references ? `References: ${headerSafe(m.references)}` : '',
    `List-Unsubscribe: ${listUnsub}`,
    'List-Unsubscribe-Post: List-Unsubscribe=One-Click',
    `X-Pimento-Ref: ${headerSafe(m.prospectRef)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`
  ].filter(Boolean);
  return [
    headers.join('\r\n'),
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    wrap76(b64(m.text)),
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    wrap76(b64(m.html)),
    `--${boundary}--`,
    ''
  ].join('\r\n');
}
