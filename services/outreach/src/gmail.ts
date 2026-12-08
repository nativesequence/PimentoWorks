/* Gmail API for the sending mailbox (a Google Workspace user on the outreach domain).
   Scopes: gmail.send to send, gmail.readonly to read replies and bounces in our own threads.
   The refresh token is stored AES-GCM sealed in D1; the access token lives only in memory. */

import type { D1Like, FetchLike } from '../../studio-edge/src/http.ts';
import { seal, unseal } from './links.ts';

export interface GmailEnv {
  DB?: D1Like;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  OUTREACH_SIGNING_SECRET: string;
}

export const GMAIL_SCOPES = ['https://www.googleapis.com/auth/gmail.send', 'https://www.googleapis.com/auth/gmail.readonly'];
const TOKEN_KEY = 'gmail:oauth';

export function gmailConfigured(env: GmailEnv): boolean {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

export function authUrl(env: GmailEnv, redirectUri: string, state: string, loginHint?: string): string {
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.searchParams.set('client_id', env.GOOGLE_CLIENT_ID || '');
  u.searchParams.set('redirect_uri', redirectUri);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('scope', GMAIL_SCOPES.join(' '));
  u.searchParams.set('access_type', 'offline');
  u.searchParams.set('prompt', 'consent');
  u.searchParams.set('include_granted_scopes', 'true');
  u.searchParams.set('state', state);
  if (loginHint) u.searchParams.set('login_hint', loginHint);
  return u.toString();
}

interface StoredAuth { refresh: string; email: string; connectedAt: string }

async function kvGet(db: D1Like, key: string): Promise<string | null> {
  const row = await db.prepare('SELECT value FROM outreach_kv WHERE key = ?').bind(key).first<{ value: string }>();
  return row?.value ?? null;
}

export async function kvSet(db: D1Like, key: string, value: string, now = new Date()): Promise<void> {
  await db.prepare('INSERT INTO outreach_kv (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at')
    .bind(key, value, now.toISOString())
    .run();
}

export { kvGet };

export async function exchangeCode(env: GmailEnv, code: string, redirectUri: string, fetcher: FetchLike, now = new Date()): Promise<{ email: string }> {
  if (!env.DB) throw new Error('No database bound.');
  const res = await fetcher('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID || '', client_secret: env.GOOGLE_CLIENT_SECRET || '', redirect_uri: redirectUri, grant_type: 'authorization_code' })
  });
  if (!res.ok) throw new Error(`Google token exchange failed (${res.status}).`);
  const tok = (await res.json()) as { access_token?: string; refresh_token?: string; scope?: string };
  if (!tok.refresh_token || !tok.access_token) throw new Error('Google did not return a refresh token. Remove the app at myaccount.google.com/permissions and connect again.');
  const granted = String(tok.scope || '').split(' ');
  for (const s of GMAIL_SCOPES) if (!granted.includes(s)) throw new Error(`Permission not granted: ${s}`);
  const prof = await fetcher('https://gmail.googleapis.com/gmail/v1/users/me/profile', { headers: { Authorization: `Bearer ${tok.access_token}` } });
  const email = prof.ok ? String(((await prof.json()) as { emailAddress?: string }).emailAddress || '') : '';
  const stored: StoredAuth = { refresh: tok.refresh_token, email, connectedAt: now.toISOString() };
  await kvSet(env.DB, TOKEN_KEY, await seal(JSON.stringify(stored), env.OUTREACH_SIGNING_SECRET), now);
  return { email };
}

export async function connectedMailbox(env: GmailEnv): Promise<{ email: string; connectedAt: string } | null> {
  if (!env.DB) return null;
  const sealed = await kvGet(env.DB, TOKEN_KEY);
  if (!sealed) return null;
  const plain = await unseal(sealed, env.OUTREACH_SIGNING_SECRET);
  if (!plain) return null;
  const s = JSON.parse(plain) as StoredAuth;
  return { email: s.email, connectedAt: s.connectedAt };
}

export async function disconnect(env: GmailEnv): Promise<void> {
  await env.DB?.prepare('DELETE FROM outreach_kv WHERE key = ?').bind(TOKEN_KEY).run();
}

export class Gmail {
  private token = '';
  private expires = 0;
  email = '';
  private env: GmailEnv;
  private fetcher: FetchLike;

  constructor(env: GmailEnv, fetcher: FetchLike) {
    this.env = env;
    this.fetcher = fetcher;
  }

  private async access(): Promise<string> {
    if (this.token && Date.now() < this.expires - 60_000) return this.token;
    if (!this.env.DB) throw new Error('No database bound.');
    const sealed = await kvGet(this.env.DB, TOKEN_KEY);
    const plain = sealed ? await unseal(sealed, this.env.OUTREACH_SIGNING_SECRET) : null;
    if (!plain) throw new Error('Gmail is not connected.');
    const s = JSON.parse(plain) as StoredAuth;
    this.email = s.email;
    const res = await this.fetcher('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: this.env.GOOGLE_CLIENT_ID || '', client_secret: this.env.GOOGLE_CLIENT_SECRET || '', refresh_token: s.refresh, grant_type: 'refresh_token' })
    });
    if (!res.ok) throw new Error(`Gmail token refresh failed (${res.status}). Reconnect Gmail.`);
    const tok = (await res.json()) as { access_token: string; expires_in?: number };
    this.token = tok.access_token;
    this.expires = Date.now() + (tok.expires_in || 3000) * 1000;
    return this.token;
  }

  private async api<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await this.fetcher(`https://gmail.googleapis.com/gmail/v1/users/me/${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${await this.access()}`, 'Content-Type': 'application/json', ...(init.headers || {}) }
    });
    if (!res.ok) throw new Error(`Gmail API ${path.split('?')[0]} answered ${res.status}.`);
    return (await res.json()) as T;
  }

  async send(rawMime: string, threadId?: string): Promise<{ id: string; threadId: string; rfcMessageId: string | null }> {
    const raw = btoa(Array.from(new TextEncoder().encode(rawMime), (b) => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const sent = await this.api<{ id: string; threadId: string }>('messages/send', { method: 'POST', body: JSON.stringify(threadId ? { raw, threadId } : { raw }) });
    let rfcMessageId: string | null = null;
    try {
      const meta = await this.api<GmailMessage>(`messages/${encodeURIComponent(sent.id)}?format=metadata&metadataHeaders=Message-ID`);
      rfcMessageId = header(meta, 'message-id') || null;
    } catch { /* threadId is enough for threading */ }
    return { id: sent.id, threadId: sent.threadId, rfcMessageId };
  }

  thread(threadId: string): Promise<{ messages?: GmailMessage[] }> {
    return this.api(`threads/${encodeURIComponent(threadId)}?format=full`);
  }

  async search(q: string, max = 25): Promise<GmailMessage[]> {
    const list = await this.api<{ messages?: Array<{ id: string }> }>(`messages?q=${encodeURIComponent(q)}&maxResults=${max}`);
    const out: GmailMessage[] = [];
    for (const m of (list.messages || []).slice(0, max)) out.push(await this.api<GmailMessage>(`messages/${encodeURIComponent(m.id)}?format=full`));
    return out;
  }
}

export interface GmailPart { mimeType?: string; headers?: Array<{ name?: string; value?: string }>; body?: { data?: string }; parts?: GmailPart[] }
export interface GmailMessage { id: string; threadId?: string; labelIds?: string[]; internalDate?: string; snippet?: string; payload?: GmailPart }

export function header(m: GmailMessage, name: string): string {
  return m.payload?.headers?.find((h) => h.name?.toLowerCase() === name)?.value || '';
}

export function headerMap(m: GmailMessage): Record<string, string> {
  return Object.fromEntries((m.payload?.headers || []).map((h) => [String(h.name || '').toLowerCase(), String(h.value || '')]));
}

function decode(data?: string): string {
  if (!data) return '';
  try {
    const bin = atob(data.replace(/-/g, '+').replace(/_/g, '/'));
    return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  } catch {
    return '';
  }
}

/** Plain text of a message, falling back to stripped HTML. */
export function plainBody(m: GmailMessage): string {
  const walk = (p?: GmailPart): { text: string; html: string } => {
    if (!p) return { text: '', html: '' };
    if (p.mimeType === 'text/plain') return { text: decode(p.body?.data), html: '' };
    if (p.mimeType === 'text/html') return { text: '', html: decode(p.body?.data) };
    let text = '';
    let html = '';
    for (const c of p.parts || []) { const r = walk(c); text ||= r.text; html ||= r.html; }
    return { text, html };
  };
  const { text, html } = walk(m.payload);
  return text || html.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
}

export function fromAddress(m: GmailMessage): string {
  const v = header(m, 'from');
  return (v.match(/<([^>]+)>/)?.[1] || v).trim().toLowerCase();
}
