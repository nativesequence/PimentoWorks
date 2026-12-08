/* Keeps the sending mailbox healthy. Gmail and Yahoo bulk-sender rules (2024+) expect SPF, DKIM,
   DMARC alignment, one-click unsubscribe and a spam rate under 0.3%. Founder outreach is low volume,
   but a new mailbox still needs a gentle warm-up and an automatic stop when signals go bad. */

import type { FetchLike } from '../../studio-edge/src/http.ts';

/** Daily cap that grows each week from the warm-up start, up to the configured ceiling. */
export function dailyCap(warmupStartIso: string | null, nowMs: number, ceiling = 30): number {
  const start = warmupStartIso ? Date.parse(warmupStartIso) : nowMs;
  const weeks = Math.max(0, Math.floor((nowMs - (Number.isFinite(start) ? start : nowMs)) / (7 * 86400_000)));
  return Math.max(1, Math.min(ceiling, 8 + weeks * 6));
}

export interface HealthStats {
  sent: number; // sends in the last 30 days
  bounced: number;
  optOuts: number;
  hostile: number;
}

export interface HealthGate {
  ok: boolean;
  reasons: string[];
  bounceRate: number;
  optOutRate: number;
  hostileRate: number;
}

/** Pauses all sending when bounces or unhappy replies climb. Rates only count once there is enough volume. */
export function healthGate(s: HealthStats): HealthGate {
  const rate = (n: number) => (s.sent ? n / s.sent : 0);
  const g: HealthGate = { ok: true, reasons: [], bounceRate: rate(s.bounced), optOutRate: rate(s.optOuts), hostileRate: rate(s.hostile) };
  if (s.sent >= 20 && g.bounceRate > 0.03) g.reasons.push(`Bounce rate ${(g.bounceRate * 100).toFixed(1)}% is over 3%. Clean the list before sending more.`);
  if (s.sent >= 20 && g.hostileRate > 0.01) g.reasons.push(`${s.hostile} unhappy replies in the last ${s.sent} sends. Review targeting and copy.`);
  if (s.sent >= 40 && g.optOutRate > 0.08) g.reasons.push(`Opt-out rate ${(g.optOutRate * 100).toFixed(1)}% is high. The list or the hook is off.`);
  if (s.hostile >= 3) g.reasons.push('Three or more unhappy replies in 30 days. Sending paused until you review.');
  g.ok = g.reasons.length === 0;
  return g;
}

export interface DnsCheck {
  name: string;
  status: 'pass' | 'warn' | 'fail' | 'unavailable';
  detail: string;
}

async function txt(fetcher: FetchLike, name: string, type = 'TXT'): Promise<string[] | null> {
  try {
    const res = await fetcher(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`, { headers: { accept: 'application/dns-json' } });
    if (!res.ok) return null;
    const data = (await res.json()) as { Answer?: Array<{ data?: string }> };
    return (data.Answer || []).map((a) => String(a.data || '').replace(/^"|"$/g, '').replace(/"\s*"/g, ''));
  } catch {
    return null;
  }
}

/** Live DNS check of the sending domain over DNS-over-HTTPS. Unreachable lookups say so; they never pass silently. */
export async function checkSendingDomain(domain: string, dkimSelector: string, fetcher: FetchLike): Promise<DnsCheck[]> {
  const out: DnsCheck[] = [];
  const [root, dmarc, dkim, mx] = await Promise.all([
    txt(fetcher, domain),
    txt(fetcher, `_dmarc.${domain}`),
    txt(fetcher, `${dkimSelector}._domainkey.${domain}`),
    txt(fetcher, domain, 'MX')
  ]);
  const un = (name: string) => out.push({ name, status: 'unavailable', detail: 'DNS lookup failed. Try again.' });

  if (!root) un('SPF');
  else {
    const spf = root.find((r) => r.toLowerCase().startsWith('v=spf1'));
    if (!spf) out.push({ name: 'SPF', status: 'fail', detail: 'No SPF record. Add v=spf1 include:_spf.google.com ~all.' });
    else if (!/include:_spf\.google\.com/i.test(spf)) out.push({ name: 'SPF', status: 'warn', detail: `SPF does not include Google: ${spf}` });
    else out.push({ name: 'SPF', status: 'pass', detail: spf });
  }
  if (!dmarc) un('DMARC');
  else {
    const rec = dmarc.find((r) => r.toLowerCase().startsWith('v=dmarc1'));
    if (!rec) out.push({ name: 'DMARC', status: 'fail', detail: 'No DMARC record at _dmarc. Gmail requires one for bulk senders.' });
    else if (/p=none/i.test(rec)) out.push({ name: 'DMARC', status: 'warn', detail: 'DMARC is p=none. Move to p=quarantine once reports look clean.' });
    else out.push({ name: 'DMARC', status: 'pass', detail: rec });
  }
  if (!dkim) un('DKIM');
  else out.push(dkim.some((r) => /v=DKIM1|k=rsa|p=/i.test(r))
    ? { name: 'DKIM', status: 'pass', detail: `Selector "${dkimSelector}" found.` }
    : { name: 'DKIM', status: 'fail', detail: `No DKIM key at ${dkimSelector}._domainkey. Turn on DKIM signing in Google Workspace.` });
  if (!mx) un('MX');
  else out.push(mx.length ? { name: 'MX', status: 'pass', detail: 'Replies can be received.' } : { name: 'MX', status: 'fail', detail: 'No MX record. Replies to this domain would bounce.' });
  return out;
}
