// Two-Reader email rendering: a 600px table-safe HTML card for people and an equally complete
// text/plain twin for inbox summarizers. Plus the RFC 5322 MIME builder with one-click unsubscribe.
import type { Brand, EmailCopy } from './types.ts';
import { base64Wrapped, escapeHtml, firstName } from './util.ts';

export interface RenderInput {
  step: 1 | 2 | 3;
  copy: EmailCopy;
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

const MENU = [
  ['01', 'Send the raw brief'],
  ['02', '15-minute working review'],
  ['03', 'Archive now, no more emails'],
] as const;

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

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
const MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";

function stripes(b: Brand): string {
  return `<tr><td style="padding:0;font-size:0;line-height:0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td height="4" style="background:${b.palette.accent};height:4px;width:34%"></td><td height="4" style="background:${b.palette.accent2};height:4px;width:33%"></td><td height="4" style="background:${b.palette.accent3};height:4px;width:33%"></td>
</tr></table></td></tr>`;
}

function footer(r: RenderInput, ink: string, muted: string): string {
  return `<tr><td style="padding:18px 32px 28px;font:12px/1.6 ${FONT};color:${muted}">
${escapeHtml(r.brand.address)}<br>
Not useful? Reply 03 or <a href="${escapeHtml(r.unsubscribeUrl)}" style="color:${ink}">unsubscribe in one click</a>. No tracking pixels in this email.
</td></tr>`;
}

function shell(r: RenderInput, bg: string, card: string, inner: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>${escapeHtml(r.subject)}</title></head>
<body style="margin:0;padding:0;background:${bg}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(r.step === 1 ? r.copy.t1Opening : r.step === 2 ? r.copy.t2Opening : r.copy.t3Body).slice(0, 140)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${bg}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:${card};border-radius:14px;overflow:hidden">
${inner}
</table></td></tr></table></body></html>`;
}

function renderT1(r: RenderInput): Rendered {
  const b = r.brand;
  const p = b.palette;
  const c = r.copy;
  const body = `margin:0 0 14px;font:16px/1.6 ${FONT};color:${p.ink}`;
  const menu = MENU.map(
    ([n, label]) =>
      `<tr><td style="padding:6px 0"><a href="${escapeHtml(mailto(r.senderEmail, `Re: ${r.subject}`, n))}" style="text-decoration:none;color:${p.ink};font:15px/1.4 ${FONT}"><span style="display:inline-block;min-width:34px;font:600 13px/1 ${MONO};color:${p.accent}">${n}</span>${escapeHtml(label)}</a></td></tr>`,
  ).join('');
  const inner = `${stripes(b)}
<tr><td style="padding:22px 32px 0"><table role="presentation" width="100%"><tr>
<td style="font:600 12px/1 ${MONO};letter-spacing:.08em;text-transform:uppercase;color:${p.ink};opacity:.7">${escapeHtml(b.name)}</td>
<td align="right"><span style="display:inline-block;border:1px solid ${p.ink}33;border-radius:999px;padding:5px 10px;font:600 11px/1 ${MONO};color:${p.ink}">SPECIMEN ${escapeHtml(r.specimenId)}</span></td>
</tr></table></td></tr>
<tr><td style="padding:22px 32px 4px">
<p style="${body}">${escapeHtml(c.t1Greeting)}</p>
${paras(c.t1Opening, body)}
</td></tr>
<tr><td style="padding:4px 32px 8px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${p.night};border-radius:12px"><tr><td style="padding:22px 22px 20px">
<p style="margin:0 0 6px;font:600 11px/1 ${MONO};letter-spacing:.1em;text-transform:uppercase;color:${p.accent3}">Ungated room, live until ${escapeHtml(fmtDate(r.expiresAt, r.timezone))}</p>
<p style="margin:0 0 8px;font:600 20px/1.3 ${FONT};color:${p.nightInk}">${escapeHtml(c.t1CardTitle)}</p>
<p style="margin:0 0 18px;font:15px/1.55 ${FONT};color:${p.nightInk};opacity:.85">${escapeHtml(c.t1CardBody)}</p>
<a href="${escapeHtml(r.roomUrl)}" style="display:inline-block;background:${p.nightInk};color:${p.night};text-decoration:none;border-radius:999px;padding:12px 20px;font:600 14px/1 ${FONT}">Open the room</a>
</td></tr></table>
</td></tr>
<tr><td style="padding:18px 32px 0">${paras(c.t1Context, body)}
<p style="margin:0 0 6px;font:16px/1.6 ${FONT};color:${p.ink}">${escapeHtml(c.t1ReplyLead)}</p>
<table role="presentation" cellpadding="0" cellspacing="0">${menu}</table>
<p style="margin:18px 0 0;font:16px/1.6 ${FONT};color:${p.ink}">${escapeHtml(firstName(b.senderName))}</p>
<p style="margin:0;font:13px/1.6 ${FONT};color:${p.ink};opacity:.65">${escapeHtml(b.signature).replace(/\n/g, '<br>')}</p>
</td></tr>
${footer(r, p.ink, `${p.ink}99`)}`;
  const text = [
    c.t1Greeting,
    '',
    c.t1Opening,
    '',
    `${c.t1CardTitle.toUpperCase()}`,
    c.t1CardBody,
    `Open the room: ${r.roomUrl}`,
    `Specimen ${r.specimenId}, live until ${fmtDate(r.expiresAt, r.timezone)}.`,
    '',
    c.t1Context,
    '',
    c.t1ReplyLead,
    ...MENU.map(([n, l]) => `${n}  ${l}`),
    '',
    firstName(b.senderName),
    b.signature,
    '',
    '--',
    b.address,
    `Not useful? Reply 03 or unsubscribe: ${r.unsubscribeUrl}`,
  ].join('\n');
  return { subject: r.subject, html: shell(r, p.paper, p.paper, inner), text };
}

function renderT2(r: RenderInput): Rendered {
  const b = r.brand;
  const p = b.palette;
  const c = r.copy;
  const body = `margin:0 0 14px;font:15px/1.6 ${FONT};color:${p.nightInk}`;
  const status = r.roomLive ? `Room status: live until ${fmtDate(r.expiresAt, r.timezone)}` : 'Room status: archived. Reply 01 and the files still go out.';
  const inner = `${stripes(b)}
<tr><td style="padding:24px 30px 6px">
<p style="margin:0 0 10px;font:600 11px/1 ${MONO};letter-spacing:.1em;text-transform:uppercase;color:${p.accent3}">Archival notice | Specimen ${escapeHtml(r.specimenId)}</p>
<p style="margin:0 0 16px;font:600 21px/1.3 ${FONT};color:${p.nightInk}">${escapeHtml(c.t2Headline)}</p>
${paras(c.t2Opening, body)}
<p style="margin:0 0 16px;font:13px/1.5 ${MONO};color:${p.nightInk};opacity:.8">${escapeHtml(status)}</p>
${r.roomLive ? `<a href="${escapeHtml(r.roomUrl)}" style="display:inline-block;border:1px solid ${p.nightInk}55;color:${p.nightInk};text-decoration:none;border-radius:999px;padding:11px 18px;font:600 13px/1 ${FONT}">Open the room</a>` : ''}
${paras(c.t2Closing, `margin:18px 0 0;font:15px/1.6 ${FONT};color:${p.nightInk}`)}
<p style="margin:16px 0 0;font:15px/1.6 ${FONT};color:${p.nightInk}">${escapeHtml(firstName(b.senderName))}</p>
</td></tr>
${footer(r, p.nightInk, `${p.nightInk}99`)}`;
  const text = [
    c.t2Headline,
    '',
    c.t2Opening,
    '',
    status,
    r.roomLive ? `Room: ${r.roomUrl}` : '',
    '',
    'Reply 01 for the files, 02 for a 15-minute review, 03 to archive now.',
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
  return { subject: r.subject, html: shell(r, p.night, p.night, inner), text };
}

function renderT3(r: RenderInput): Rendered {
  const b = r.brand;
  const p = b.palette;
  const body = `margin:0 0 14px;font:16px/1.6 ${FONT};color:${p.ink}`;
  const inner = `<tr><td style="padding:26px 32px 4px">${paras(r.copy.t3Body, body)}<p style="${body}">${escapeHtml(firstName(b.senderName))}</p></td></tr>${footer(r, p.ink, `${p.ink}99`)}`;
  const text = [r.copy.t3Body, '', firstName(b.senderName), '', '--', b.address, `Unsubscribe: ${r.unsubscribeUrl}`].join('\n');
  return { subject: r.subject, html: shell(r, p.paper, p.paper, inner), text };
}

export function renderEmail(r: RenderInput): Rendered {
  return r.step === 1 ? renderT1(r) : r.step === 2 ? renderT2(r) : renderT3(r);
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
