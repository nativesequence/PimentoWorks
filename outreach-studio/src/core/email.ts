// Two-Reader email rendering: a 600px table-safe HTML card for people and an equally complete
// text/plain twin for inbox summarizers. Plus the RFC 5322 MIME builder with one-click unsubscribe.
import { withoutOpeningAddresses } from './email-copy.ts';
import type { Brand, CheckupStatus, EmailCopy } from './types.ts';
import { base64Wrapped, escapeHtml, firstName } from './util.ts';

export interface RenderInput {
  step: 1 | 2 | 3;
  copy: EmailCopy;
  recipientFirstName?: string | null;
  subject: string;
  brand: Brand;
  specimenId: string;
  company: string;
  roomUrl: string;
  roomLive: boolean;
  expiresAt: number;
  unsubscribeUrl: string;
  senderEmail: string;
  timezone: string;
}

export interface Rendered {
  subject: string;
  html: string;
  text: string;
}

export const DEFAULT_MENU: [string, string, string] = ['Send the raw brief', '15-minute working review', 'Archive now, no more emails'];
export const EVERGREEN_MENU: [string, string, string] = ['Run my free checkup', '15-minute call', 'Not now, no more emails'];

function menuOf(c: EmailCopy): Array<[string, string]> {
  const m = c.menu?.length === 3 && c.menu.every((x) => typeof x === 'string' && x.trim()) ? c.menu : DEFAULT_MENU;
  return m.map((label, i) => [`0${i + 1}`, label]);
}

function fmtDate(ts: number, tz: string): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(ts);
}

function paras(text: string, style: string): string {
  return String(text)
    .split(/\n{2,}/)
    .map((p) => `<p style="${style}">${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

function mailto(to: string, subject: string, body: string): string {
  return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

const FONT = "'Satoshi',-apple-system,BlinkMacSystemFont,'Segoe UI','Helvetica Neue',Helvetica,Arial,sans-serif";
const DISPLAY = "'Cabinet Grotesk','Helvetica Neue',Helvetica,Arial,sans-serif";
const MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";
const CARD = '#fffdf8';

/** Lowercase two-color wordmark with the gold dot, as on the site (text only: mail clients drop SVG). */
function wordmark(b: Brand, size = 20): string {
  const words = b.name.toLowerCase().split(/\s+/);
  const p = b.palette;
  return `<span style="font:800 ${size}px/1 ${DISPLAY};letter-spacing:-0.04em;color:${p.accent}">${escapeHtml(words[0] ?? '')}${words.length > 1 ? ` <span style="color:${p.accent2}">${escapeHtml(words.slice(1).join(' '))}</span>` : ''}<span style="color:${p.accent3}">.</span></span>`;
}

function header(r: RenderInput): string {
  const p = r.brand.palette;
  return `<tr><td style="padding:24px 32px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td>${wordmark(r.brand)}</td>
<td align="right"><span style="display:inline-block;background:${p.paper};border-radius:999px;padding:6px 11px;font:700 11px/1 ${MONO};letter-spacing:.06em;color:${p.ink}">SPREAD ${escapeHtml(r.specimenId)}</span></td>
</tr></table></td></tr>`;
}

function footer(r: RenderInput): string {
  const p = r.brand.palette;
  return `<tr><td style="padding:18px 32px 4px;font:12.5px/1.6 ${FONT};color:${p.ink};opacity:.62">
${escapeHtml(r.brand.address)}<br>
Not useful? Reply 03 or <a href="${escapeHtml(r.unsubscribeUrl)}" style="color:${p.ink}">unsubscribe in one click</a>. No tracking pixels in this email.
</td></tr>`;
}

function shell(r: RenderInput, inner: string): string {
  const p = r.brand.palette;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${escapeHtml(r.subject)}</title></head>
<body style="margin:0;padding:0;background:${p.paper}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(r.step === 1 ? r.copy.t1Opening : r.step === 2 ? r.copy.t2Opening : r.copy.t3Body).slice(0, 140)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${p.paper}"><tr><td align="center" style="padding:24px 12px 32px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:${CARD};border-radius:22px;border:1px solid ${p.ink}1f">
${inner}
<tr><td style="height:18px;font-size:0;line-height:0">&nbsp;</td></tr>
</table>
${footerOutside(r)}
</td></tr></table></body></html>`;
}

function footerOutside(r: RenderInput): string {
  const p = r.brand.palette;
  return `<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px"><tr><td style="padding:14px 32px 0;font:700 12px/1.5 ${FONT};color:${p.accent2}">You own every account. Zero ad-spend markup.</td></tr></table>`;
}

function button(href: string, label: string, bg: string, fg: string): string {
  return `<a href="${escapeHtml(href)}" style="display:inline-block;background:${bg};color:${fg};text-decoration:none;border-radius:999px;padding:14px 24px;font:700 15px/1 ${FONT}">${escapeHtml(label)}</a>`;
}

function signature(b: Brand, color: string): string {
  return `<p style="margin:18px 0 0;font:16px/1.6 ${FONT};color:${color}">${escapeHtml(firstName(b.senderName))}</p>
<p style="margin:0;font:13.5px/1.6 ${FONT};color:${color};opacity:.68">${escapeHtml(b.signature).replace(/\n/g, '<br>')}</p>`;
}

const SNAP_LABEL: Record<CheckupStatus, string> = { good: 'Working', mixed: 'Needs work', gap: 'Broken', not_checked: 'Not checked' };

function snapshotRows(c: EmailCopy): Array<{ label: string; status: CheckupStatus; line: string }> {
  return Array.isArray(c.snapshot) ? c.snapshot.filter((x) => x && typeof x.label === 'string' && x.status in SNAP_LABEL).slice(0, 6) : [];
}

/** The checkup preview inside the dark card: one row per area, status in words as well as color. */
function snapshotHtml(b: Brand, rows: ReturnType<typeof snapshotRows>): string {
  const p = b.palette;
  const pill: Record<CheckupStatus, string> = {
    good: `background:${p.accent2};color:${p.paper}`,
    mixed: `background:${p.accent3};color:${p.ink}`,
    gap: `background:${p.accent};color:${CARD}`,
    not_checked: `background:transparent;color:${p.nightInk};border:1px solid ${p.nightInk}66`,
  };
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 18px">${rows
    .map(
      (x) => `<tr><td valign="top" style="padding:11px 0;border-top:1px solid ${p.nightInk}26;width:104px"><span style="display:inline-block;${pill[x.status]};border-radius:999px;padding:5px 9px;font:700 11px/1 ${FONT};letter-spacing:.04em;white-space:nowrap">${SNAP_LABEL[x.status]}</span></td>
<td valign="top" style="padding:10px 0 10px 8px;border-top:1px solid ${p.nightInk}26;font:14.5px/1.45 ${FONT};color:${p.nightInk}"><b style="font-weight:700">${escapeHtml(x.label)}</b><br><span style="opacity:.82">${escapeHtml(x.line)}</span></td></tr>`,
    )
    .join('')}</table>`;
}

function renderT1(r: RenderInput): Rendered {
  const b = r.brand;
  const p = b.palette;
  const c = r.copy;
  const body = `margin:0 0 14px;font:16px/1.62 ${FONT};color:${p.ink}`;
  const snap = snapshotRows(c);
  const menu = menuOf(c).map(
    ([n, label]) =>
      `<tr><td style="padding:7px 0"><a href="${escapeHtml(mailto(r.senderEmail, `Re: ${r.subject}`, n))}" style="text-decoration:none;color:${p.ink};font:500 15.5px/1.4 ${FONT}"><span style="display:inline-block;min-width:38px;font:800 17px/1 ${DISPLAY};color:${p.accent}">${n}</span>${escapeHtml(label)}</a></td></tr>`,
  ).join('');
  const inner = `${header(r)}
<tr><td style="padding:24px 32px 4px">
<p style="${body}">${escapeHtml(c.t1Greeting)}</p>
${paras(c.t1Opening, body)}
</td></tr>
<tr><td style="padding:6px 24px 8px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${p.night};border-radius:18px"><tr><td style="padding:24px 24px 24px">
<p style="margin:0 0 10px;font:700 11px/1.3 ${FONT};letter-spacing:.16em;text-transform:uppercase;color:${p.accent3}">${snap.length ? 'Checkup snapshot' : 'Private room'}, live until ${escapeHtml(fmtDate(r.expiresAt, r.timezone))}</p>
<p style="margin:0 0 10px;font:800 23px/1.15 ${DISPLAY};letter-spacing:-0.03em;color:${p.nightInk}">${escapeHtml(c.t1CardTitle)}</p>
${snap.length ? snapshotHtml(b, snap) : ''}
<p style="margin:0 0 20px;font:15px/1.58 ${FONT};color:${p.nightInk};opacity:.86">${escapeHtml(c.t1CardBody)}</p>
${button(r.roomUrl, snap.length ? 'See the full report' : 'Open the room', p.accent, CARD)}
</td></tr></table>
</td></tr>
<tr><td style="padding:20px 32px 0">${paras(c.t1Context, body)}
<p style="margin:0 0 6px;font:16px/1.6 ${FONT};color:${p.ink}">${escapeHtml(c.t1ReplyLead)}</p>
<table role="presentation" cellpadding="0" cellspacing="0">${menu}</table>
${signature(b, p.ink)}
</td></tr>
${footer(r)}`;
  const text = [
    c.t1Greeting,
    '',
    c.t1Opening,
    '',
    `${c.t1CardTitle.toUpperCase()}`,
    ...snap.map((x) => `[${SNAP_LABEL[x.status]}] ${x.label}: ${x.line}`),
    ...(snap.length ? [''] : []),
    c.t1CardBody,
    `${snap.length ? 'See the full report' : 'Open the room'}: ${r.roomUrl}`,
    `Spread ${r.specimenId}, live until ${fmtDate(r.expiresAt, r.timezone)}.`,
    '',
    c.t1Context,
    '',
    c.t1ReplyLead,
    ...menuOf(c).map(([n, l]) => `${n}  ${l}`),
    '',
    firstName(b.senderName),
    b.signature,
    '',
    '--',
    b.address,
    `Not useful? Reply 03 or unsubscribe: ${r.unsubscribeUrl}`,
  ].join('\n');
  return { subject: r.subject, html: shell(r, inner), text };
}

function renderT2(r: RenderInput): Rendered {
  const b = r.brand;
  const p = b.palette;
  const c = r.copy;
  const body = `margin:0 0 14px;font:16px/1.62 ${FONT};color:${p.ink}`;
  const status = r.roomLive ? `Room status: live until ${fmtDate(r.expiresAt, r.timezone)}` : `Room status: archived. Reply 01 (${menuOf(c)[0][1].toLowerCase()}) and it still happens.`;
  const inner = `${header(r)}
<tr><td style="padding:24px 32px 4px">
<p style="margin:0 0 10px;font:700 11px/1.3 ${FONT};letter-spacing:.16em;text-transform:uppercase;color:${p.accent2}">Archival notice</p>
<p style="margin:0 0 16px;font:800 24px/1.15 ${DISPLAY};letter-spacing:-0.03em;color:${p.ink}">${escapeHtml(c.t2Headline)}</p>
${paras(c.t2Opening, body)}
<p style="margin:0 0 18px;display:inline-block;background:${p.paper};border-radius:999px;padding:8px 14px;font:600 13px/1.4 ${FONT};color:${p.ink}">${escapeHtml(status)}</p><br>
${r.roomLive ? button(r.roomUrl, 'Open the room', p.accent, CARD) : ''}
${paras(c.t2Closing, `margin:20px 0 0;font:16px/1.62 ${FONT};color:${p.ink}`)}
${signature(b, p.ink)}
</td></tr>
${footer(r)}`;
  const text = [
    c.t2Headline,
    '',
    c.t2Opening,
    '',
    status,
    r.roomLive ? `Room: ${r.roomUrl}` : '',
    '',
    `Reply ${menuOf(c).map(([n, l]) => `${n} (${l.toLowerCase()})`).join(', ')}.`,
    '',
    c.t2Closing,
    '',
    firstName(b.senderName),
    '',
    '--',
    b.address,
    `Unsubscribe: ${r.unsubscribeUrl}`,
  ]
    .filter((l, i, a) => !(l === '' && a[i - 1] === ''))
    .join('\n');
  return { subject: r.subject, html: shell(r, inner), text };
}

function renderT3(r: RenderInput): Rendered {
  const b = r.brand;
  const p = b.palette;
  const body = `margin:0 0 14px;font:16px/1.62 ${FONT};color:${p.ink}`;
  const inner = `<tr><td style="padding:24px 32px 0">${wordmark(b, 18)}</td></tr><tr><td style="padding:20px 32px 4px">${paras(r.copy.t3Body, body)}${signature(b, p.ink)}</td></tr>${footer(r)}`;
  const text = [r.copy.t3Body, '', firstName(b.senderName), '', '--', b.address, `Unsubscribe: ${r.unsubscribeUrl}`].join('\n');
  return { subject: r.subject, html: shell(r, inner), text };
}

export function renderEmail(r: RenderInput): Rendered {
  const formatted = { ...r, copy: withoutOpeningAddresses(r.copy, r.recipientFirstName) };
  return r.step === 1 ? renderT1(formatted) : r.step === 2 ? renderT2(formatted) : renderT3(formatted);
}

function encodeHeader(value: string): string {
  return /^[\x20-\x7e]*$/.test(value) ? value : `=?UTF-8?B?${btoa(String.fromCharCode(...new TextEncoder().encode(value)))}?=`;
}

function sanitizeHeader(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

export interface MimeInput {
  from: { name: string; email: string };
  to: string;
  subject: string;
  html: string;
  text: string;
  messageId: string;
  inReplyTo?: string | null;
  references?: string | null;
  unsubscribeUrl: string;
  specimenId: string;
  date: number;
}

export function buildMime(m: MimeInput): string {
  const boundary = `os_${crypto.randomUUID().replace(/-/g, '')}`;
  const headers = [
    `From: ${encodeHeader(sanitizeHeader(m.from.name))} <${sanitizeHeader(m.from.email)}>`,
    `To: ${sanitizeHeader(m.to)}`,
    `Subject: ${encodeHeader(sanitizeHeader(m.subject))}`,
    `Date: ${new Date(m.date).toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: ${m.messageId}`,
    ...(m.inReplyTo ? [`In-Reply-To: ${sanitizeHeader(m.inReplyTo)}`] : []),
    ...(m.references ? [`References: ${sanitizeHeader(m.references)}`] : []),
    `List-Unsubscribe: <${sanitizeHeader(m.unsubscribeUrl)}>, <mailto:${sanitizeHeader(m.from.email)}?subject=unsubscribe>`,
    'List-Unsubscribe-Post: List-Unsubscribe=One-Click',
    `X-Outreach-Specimen: ${sanitizeHeader(m.specimenId)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ];
  return [
    ...headers,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    base64Wrapped(m.text),
    `--${boundary}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    base64Wrapped(m.html),
    `--${boundary}--`,
    '',
  ].join('\r\n');
}

export interface Attachment {
  filename: string;
  mime: string;
  content: string;
}

/** Plain reply with file attachments (used to fulfill "01: send the raw brief"). */
export function buildMimeWithAttachments(m: Omit<MimeInput, 'html' | 'unsubscribeUrl'> & { attachments: Attachment[] }): string {
  const boundary = `os_${crypto.randomUUID().replace(/-/g, '')}`;
  const lines = [
    `From: ${encodeHeader(sanitizeHeader(m.from.name))} <${sanitizeHeader(m.from.email)}>`,
    `To: ${sanitizeHeader(m.to)}`,
    `Subject: ${encodeHeader(sanitizeHeader(m.subject))}`,
    `Date: ${new Date(m.date).toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: ${m.messageId}`,
    ...(m.inReplyTo ? [`In-Reply-To: ${sanitizeHeader(m.inReplyTo)}`] : []),
    ...(m.references ? [`References: ${sanitizeHeader(m.references)}`] : []),
    `X-Outreach-Specimen: ${sanitizeHeader(m.specimenId)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    base64Wrapped(m.text),
  ];
  for (const a of m.attachments) {
    const name = sanitizeHeader(a.filename).replace(/"/g, '');
    lines.push(`--${boundary}`, `Content-Type: ${a.mime}; charset=UTF-8; name="${name}"`, `Content-Disposition: attachment; filename="${name}"`, 'Content-Transfer-Encoding: base64', '', base64Wrapped(a.content));
  }
  lines.push(`--${boundary}--`, '');
  return lines.join('\r\n');
}
