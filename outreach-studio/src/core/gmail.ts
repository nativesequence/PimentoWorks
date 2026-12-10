// Google Workspace Gmail: OAuth (tokens sealed with AES-GCM at rest), send, drafts, incremental
// history sync, and reply parsing (quoted-text stripping, 01/02/03 commands, auto-replies, bounces).
import type { Db } from './db.ts';
import { getMeta, setMeta, deleteMeta } from './db.ts';
import type { AppEnv } from './types.ts';
import { b64urlDecodeText, b64urlEncode, clip, seal, unseal } from './util.ts';
import type { FetchLike } from './scan.ts';

export const GMAIL_SCOPES = ['https://www.googleapis.com/auth/gmail.compose', 'https://www.googleapis.com/auth/gmail.readonly', 'openid', 'email'];
const API = 'https://gmail.googleapis.com/gmail/v1/users/me';

interface GmailState {
  email: string;
  sealedRefresh: string;
  sealedAccess: string | null;
  accessExpiresAt: number;
  historyId: string | null;
  connectedAt: number;
  lastSyncAt: number | null;
  lastSyncError: string | null;
}

export function gmailStatus(db: Db): { connected: boolean; email?: string; connectedAt?: number; lastSyncAt?: number | null; lastSyncError?: string | null } {
  const s = getMeta<GmailState>(db, 'gmail');
  if (!s) return { connected: false };
  return { connected: true, email: s.email, connectedAt: s.connectedAt, lastSyncAt: s.lastSyncAt, lastSyncError: s.lastSyncError };
}

export function authUrl(env: AppEnv, state: string): string {
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.searchParams.set('client_id', env.GOOGLE_CLIENT_ID ?? '');
  u.searchParams.set('redirect_uri', `${env.STUDIO_BASE_URL}/auth/google/callback`);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('scope', GMAIL_SCOPES.join(' '));
  u.searchParams.set('access_type', 'offline');
  u.searchParams.set('prompt', 'consent');
  u.searchParams.set('include_granted_scopes', 'true');
  u.searchParams.set('state', state);
  if (env.SENDER_EMAIL) u.searchParams.set('login_hint', env.SENDER_EMAIL);
  return u.toString();
}

export async function exchangeCode(db: Db, env: AppEnv, f: FetchLike, code: string, now: number): Promise<{ email: string }> {
  if (!env.SIGNING_KEY) throw new Error('SIGNING_KEY is required to store Gmail tokens');
  const res = await f('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID ?? '',
      client_secret: env.GOOGLE_CLIENT_SECRET ?? '',
      redirect_uri: `${env.STUDIO_BASE_URL}/auth/google/callback`,
      grant_type: 'authorization_code',
    }),
  });
  const tok = (await res.json()) as { access_token?: string; refresh_token?: string; expires_in?: number; error?: string };
  if (!res.ok || !tok.access_token || !tok.refresh_token) throw new Error(`Google token exchange failed: ${tok.error ?? res.status}`);
  const prof = await f(`${API}/profile`, { headers: { authorization: `Bearer ${tok.access_token}` } });
  const profile = (await prof.json()) as { emailAddress?: string; historyId?: string };
  if (!profile.emailAddress) throw new Error('Could not read the Gmail profile');
  const state: GmailState = {
    email: profile.emailAddress.toLowerCase(),
    sealedRefresh: await seal(env.SIGNING_KEY, tok.refresh_token),
    sealedAccess: await seal(env.SIGNING_KEY, tok.access_token),
    accessExpiresAt: now + (tok.expires_in ?? 3600) * 1000 - 60_000,
    historyId: profile.historyId ?? null,
    connectedAt: now,
    lastSyncAt: null,
    lastSyncError: null,
  };
  setMeta(db, 'gmail', state);
  return { email: state.email };
}

export async function disconnect(db: Db, env: AppEnv, f: FetchLike): Promise<void> {
  const s = getMeta<GmailState>(db, 'gmail');
  if (s && env.SIGNING_KEY) {
    const refresh = await unseal(env.SIGNING_KEY, s.sealedRefresh);
    if (refresh) await f(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(refresh)}`, { method: 'POST' }).catch(() => undefined);
  }
  deleteMeta(db, 'gmail');
}

export class Gmail {
  db: Db;
  env: AppEnv;
  f: FetchLike;
  now: () => number;
  constructor(db: Db, env: AppEnv, f: FetchLike, now: () => number) {
    this.db = db;
    this.env = env;
    this.f = f;
    this.now = now;
  }

  state(): GmailState | null {
    return getMeta<GmailState>(this.db, 'gmail');
  }

  patchState(patch: Partial<GmailState>): void {
    const s = this.state();
    if (s) setMeta(this.db, 'gmail', { ...s, ...patch });
  }

  async token(force = false): Promise<string> {
    const s = this.state();
    if (!s) throw new Error('Gmail is not connected');
    if (!this.env.SIGNING_KEY) throw new Error('SIGNING_KEY is not configured');
    if (!force && s.sealedAccess && s.accessExpiresAt > this.now()) {
      const t = await unseal(this.env.SIGNING_KEY, s.sealedAccess);
      if (t) return t;
    }
    const refresh = await unseal(this.env.SIGNING_KEY, s.sealedRefresh);
    if (!refresh) throw new Error('Stored Gmail token could not be decrypted; reconnect Gmail');
    const res = await this.f('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: this.env.GOOGLE_CLIENT_ID ?? '', client_secret: this.env.GOOGLE_CLIENT_SECRET ?? '', refresh_token: refresh, grant_type: 'refresh_token' }),
    });
    const tok = (await res.json()) as { access_token?: string; expires_in?: number; error?: string };
    if (!res.ok || !tok.access_token) throw new Error(`Gmail token refresh failed: ${tok.error ?? res.status}`);
    this.patchState({ sealedAccess: await seal(this.env.SIGNING_KEY, tok.access_token), accessExpiresAt: this.now() + (tok.expires_in ?? 3600) * 1000 - 60_000 });
    return tok.access_token;
  }

  async call<T>(path: string, init: RequestInit = {}): Promise<T> {
    let token = await this.token();
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await this.f(`${API}${path}`, {
        ...init,
        headers: { ...(init.headers as Record<string, string>), authorization: `Bearer ${token}`, ...(init.body ? { 'content-type': 'application/json' } : {}) },
        signal: AbortSignal.timeout(30_000),
      });
      if (res.status === 401 && attempt === 0) {
        token = await this.token(true);
        continue;
      }
      if (!res.ok) {
        const err = new Error(`Gmail ${path.split('?')[0]} HTTP ${res.status}: ${clip(await res.text(), 200)}`) as Error & { status?: number };
        err.status = res.status;
        throw err;
      }
      return (await res.json()) as T;
    }
    throw new Error('Gmail request failed');
  }

  async send(raw: string, threadId?: string | null): Promise<{ id: string; threadId: string }> {
    return this.call('/messages/send', { method: 'POST', body: JSON.stringify({ raw: b64urlEncode(raw), ...(threadId ? { threadId } : {}) }) });
  }

  async draft(raw: string, threadId?: string | null): Promise<{ id: string; message: { id: string; threadId: string } }> {
    return this.call('/drafts', { method: 'POST', body: JSON.stringify({ message: { raw: b64urlEncode(raw), ...(threadId ? { threadId } : {}) } }) });
  }

  async currentDraftMessage(draftId: string): Promise<string | null> {
    const d = await this.call<{ message?: { id?: string } }>(
      '/drafts/' + encodeURIComponent(draftId) + '?format=minimal',
    );
    return d.message?.id ?? null;
  }

  async isDraftMessage(messageId: string): Promise<boolean> {
    const m = await this.call<GmailMessage>('/messages/' + encodeURIComponent(messageId) + '?format=minimal');
    return !!m.labelIds?.includes('DRAFT');
  }

  async messageHeader(id: string, name: string): Promise<string | null> {
    const m = await this.call<GmailMessage>(`/messages/${id}?format=metadata&metadataHeaders=${encodeURIComponent(name)}`);
    return header(m, name);
  }

  async message(id: string): Promise<GmailMessage> {
    return this.call(`/messages/${id}?format=full`);
  }

  async thread(id: string): Promise<{ id: string; messages: GmailMessage[] }> {
    return this.call(`/threads/${id}?format=full`);
  }

  async profile(): Promise<{ emailAddress: string; historyId: string }> {
    return this.call('/profile');
  }

  /** New message ids since the stored history id. Returns null when the history id is too old. */
  async history(startHistoryId: string): Promise<{ added: Array<{ id: string; threadId: string; labelIds: string[] }>; historyId: string } | null> {
    const added: Array<{ id: string; threadId: string; labelIds: string[] }> = [];
    let pageToken: string | undefined;
    let latest = startHistoryId;
    for (let page = 0; page < 10; page++) {
      try {
        const q = new URLSearchParams({ startHistoryId, historyTypes: 'messageAdded', maxResults: '500' });
        if (pageToken) q.set('pageToken', pageToken);
        const r = await this.call<{ history?: Array<{ messagesAdded?: Array<{ message: { id: string; threadId: string; labelIds?: string[] } }> }>; historyId: string; nextPageToken?: string }>(`/history?${q}`);
        latest = r.historyId ?? latest;
        for (const h of r.history ?? []) for (const m of h.messagesAdded ?? []) added.push({ id: m.message.id, threadId: m.message.threadId, labelIds: m.message.labelIds ?? [] });
        if (!r.nextPageToken) break;
        pageToken = r.nextPageToken;
      } catch (err) {
        if ((err as { status?: number }).status === 404) return null;
        throw err;
      }
    }
    return { added, historyId: latest };
  }
}

export interface GmailPart {
  mimeType?: string;
  headers?: Array<{ name: string; value: string }>;
  body?: { data?: string; size?: number };
  parts?: GmailPart[];
}

export interface GmailMessage {
  id: string;
  threadId: string;
  labelIds?: string[];
  snippet?: string;
  internalDate?: string;
  payload?: GmailPart;
}

export function header(m: GmailMessage, name: string): string | null {
  const h = m.payload?.headers?.find((x) => x.name.toLowerCase() === name.toLowerCase());
  return h ? h.value : null;
}

export function emailFromHeader(value: string | null): string | null {
  if (!value) return null;
  const m = value.match(/<([^>]+)>/) ?? value.match(/([^\s<>"]+@[^\s<>"]+)/);
  return m ? m[1].trim().toLowerCase() : null;
}

function findPart(part: GmailPart | undefined, mime: string): string | null {
  if (!part) return null;
  if (part.mimeType === mime && part.body?.data) return b64urlDecodeText(part.body.data);
  for (const p of part.parts ?? []) {
    const r = findPart(p, mime);
    if (r) return r;
  }
  return null;
}

export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/<blockquote[\s\S]*?<\/blockquote>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|li|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n');
}

export function bodyText(m: GmailMessage): string {
  const plain = findPart(m.payload, 'text/plain');
  if (plain) return plain;
  const html = findPart(m.payload, 'text/html');
  return html ? htmlToText(html) : (m.snippet ?? '');
}

/** Remove the quoted original (so the 01/02/03 menu inside our own email never counts as a reply). */
export function stripQuoted(text: string): string {
  const t = text.replace(/\r\n/g, '\n');
  const markers = [
    /\n[ \t]*On [^\n]{0,240}(?:\n[^\n]{0,240})?\bwrote:[ \t]*\n/i,
    /\n[ \t]*Le [^\n]{0,240}a écrit\s*:[ \t]*\n/i,
    /\n[ \t]*Am [^\n]{0,240}schrieb[^\n]*:[ \t]*\n/i,
    /\n[ \t]*-{2,}\s*Original Message\s*-{2,}/i,
    /\n[ \t]*-{2,}\s*Forwarded message\s*-{2,}/i,
    /\n[ \t]*_{8,}\s*\n/,
    /\n[ \t]*From:\s[^\n]+\n[ \t]*(?:Sent|Date):\s/i,
    /\n[ \t]*Sent from my (?:iPhone|iPad|Android|mobile)/i,
  ];
  let cut = t.length;
  for (const re of markers) {
    const m = ('\n' + t).match(re);
    if (m && m.index !== undefined) cut = Math.min(cut, Math.max(0, m.index - 1));
  }
  return t
    .slice(0, cut)
    .split('\n')
    .filter((l) => !/^\s*>/.test(l))
    .join('\n')
    .trim();
}

export function detectCommand(replyText: string): '01' | '02' | '03' | null {
  const lines = stripQuoted(replyText)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 3);
  for (const line of lines) {
    const m = line.match(/^(?:(?:option|choice|number|no\.?|#)\s*)?0?([123])(?:[.)!:,\s-]|$)/i);
    if (m && (line.length <= 40 || /^0[123]\b/.test(line))) return `0${m[1]}` as '01' | '02' | '03';
  }
  return null;
}

const UNSUB = /\b(unsubscribe|remove me|take me off|stop emailing|do not contact|don't contact|no more emails|not interested)\b/i;
export function looksLikeOptOut(text: string): boolean {
  return UNSUB.test(stripQuoted(text).slice(0, 600));
}

export function isAutoReply(m: GmailMessage): boolean {
  const auto = header(m, 'Auto-Submitted');
  if (auto && auto.toLowerCase() !== 'no') return true;
  if (header(m, 'X-Autoreply') || header(m, 'X-Autorespond') || header(m, 'X-Auto-Response-Suppress')) return true;
  const prec = (header(m, 'Precedence') ?? '').toLowerCase();
  if (['auto_reply', 'bulk', 'junk'].includes(prec)) return true;
  return /^(automatic reply|auto(?:matic)?[- ]?(?:reply|response)|out of (?:the )?office|ooo\b|away from|on vacation|abwesend|r[ée]ponse automatique)/i.test(header(m, 'Subject') ?? '');
}

export function isBounce(m: GmailMessage): boolean {
  const from = (header(m, 'From') ?? '').toLowerCase();
  if (/mailer-daemon|postmaster@|mail delivery (subsystem|system)/.test(from)) return true;
  const ct = (header(m, 'Content-Type') ?? '').toLowerCase();
  return ct.includes('multipart/report') && ct.includes('delivery-status');
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** Best-effort return date from an out-of-office message. Null if none found. */
export function parseReturnDate(text: string, now: number): number | null {
  const t = text.slice(0, 2000);
  const named = t.match(/\b(?:back|return(?:ing)?|returns|until|through|in the office)\b[^.\n]{0,40}?\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})/i);
  const numeric = t.match(/\b(?:back|return(?:ing)?|returns|until|through)\b[^.\n]{0,40}?\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/i);
  const year = new Date(now).getUTCFullYear();
  let month: number | null = null;
  let day: number | null = null;
  let y = year;
  if (named) {
    month = MONTHS.indexOf(named[1].slice(0, 3).toLowerCase());
    day = Number(named[2]);
  } else if (numeric) {
    month = Number(numeric[1]) - 1;
    day = Number(numeric[2]);
    if (numeric[3]) y = Number(numeric[3].length === 2 ? `20${numeric[3]}` : numeric[3]);
  }
  if (month === null || day === null || month < 0 || month > 11 || day < 1 || day > 31) return null;
  let ts = Date.UTC(y, month, day, 14);
  if (ts < now - 86_400_000) ts = Date.UTC(y + 1, month, day, 14);
  if (ts > now + 60 * 86_400_000) return null;
  return ts;
}

export function failedRecipient(m: GmailMessage): string | null {
  const text = bodyText(m);
  const hit = text.match(/Final-Recipient:\s*rfc822;\s*([^\s]+)/i) ?? text.match(/(?:wasn't delivered to|delivery to the following recipient[s]? failed[^\n]*\n\s*)([^\s<>]+@[^\s<>]+)/i);
  return hit ? hit[1].toLowerCase().replace(/[<>]/g, '') : header(m, 'X-Failed-Recipients')?.toLowerCase() ?? null;
}
