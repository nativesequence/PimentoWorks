/* Public intake: Studio plan claims and self-serve checkup unlock requests.
   Stores each inquiry in D1 (when bound), emails the owner (when the send_email binding is set),
   verifies Cloudflare Turnstile (when a secret is set) and rate-limits by salted IP hash.
   If neither storage nor email is configured the route answers 503 `unavailable`, so the page
   can show its email-draft fallback instead of pretending the request was received. */

import {
  EMAIL_PATTERN,
  clean,
  cleanMultiline,
  ipHash,
  json,
  newId,
  notify,
  readJsonBody,
  type D1Like,
  type EmailBindingLike,
  type FetchLike
} from './http.ts';

export interface IntakeEnv {
  DB?: D1Like;
  NOTIFY?: EmailBindingLike;
  NOTIFY_FROM?: string;
  NOTIFY_TO?: string;
  TURNSTILE_SECRET?: string;
  STUDIO_SIGNING_SECRET: string;
  BOOKING_URL?: string;
}

export type InquiryKind = 'claim' | 'lead';

const MAX_PER_HOUR = 8;

export async function verifyTurnstile(
  secret: string,
  token: string,
  remoteIp: string | null,
  fetcher: FetchLike
): Promise<boolean> {
  if (!token || token.length > 4096) return false;
  try {
    const body = new FormData();
    body.append('secret', secret);
    body.append('response', token);
    if (remoteIp) body.append('remoteip', remoteIp);
    const res = await fetcher('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(5000)
    });
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}

function summarizeScan(scan: unknown): string {
  if (!scan || typeof scan !== 'object') return '';
  const s = scan as Record<string, unknown>;
  const yes = (v: unknown) => (v === true ? 'yes' : v === false ? 'no' : 'n/a');
  return [
    `Final URL: ${clean(s.finalUrl, 300) || 'n/a'}`,
    `HTTP ${Number(s.httpStatus) || 'n/a'}, ${Number(s.ttfbMs) || 'n/a'} ms to first byte, HTTPS ${yes(s.https)}`,
    `Viewport ${yes(s.hasViewportMeta)}, tap-to-call ${yes(s.hasTelCta)}, form ${yes(s.hasFormElement)}`,
    `LocalBusiness schema ${yes(s.hasLocalBusinessSchema)}, GA4/GTM ${yes(s.hasGa4OrGtm)}, Open Graph ${yes(s.hasOpenGraph)}`
  ].join('\n');
}

export async function handleInquiry(
  request: Request,
  env: IntakeEnv,
  kind: InquiryKind,
  origin: string,
  fetcher: FetchLike,
  now = new Date()
): Promise<Response> {
  if (!env.DB && !(env.NOTIFY && env.NOTIFY_FROM && env.NOTIFY_TO)) {
    return json(503, { status: 'unavailable', error: 'Intake storage and notifications are not configured on this edge.' }, origin);
  }

  const body = await readJsonBody(request, 48_000);
  if (!body) return json(400, { status: 'error', error: 'Send a JSON body under 48 KB.' }, origin);

  // Honeypot: real visitors never see or fill this field.
  if (clean(body.company_site)) return json(200, { ok: true, id: newId('inq'), stored: false, notified: false }, origin);

  const name = clean(body.name, 120);
  const business = clean(body.business, 160);
  const email = clean(body.email, 254).toLowerCase();
  const phone = clean(body.phone, 40);
  const website = clean(body.website, 300);
  const channel = clean(body.channel, 40);
  const source = clean(body.source, 120) || (kind === 'claim' ? 'studio-claim' : 'studio-self-serve');
  const publicPages = ['/', '/about/', '/automations/', '/foundation-sprint/', '/fieldnotes/', '/fieldnotes/google-maps-grid/'];
  const landingPage = publicPages.includes(String(body.landingPage)) ? String(body.landingPage) : null;
  const planText = cleanMultiline(body.planText, 4000);
  const moves = Array.isArray(body.moves) ? body.moves.map((m) => clean(m, 160)).filter(Boolean).slice(0, 12) : [];

  if (!business) return json(422, { status: 'error', field: 'business', error: 'Business name is required.' }, origin);
  if (!EMAIL_PATTERN.test(email)) return json(422, { status: 'error', field: 'email', error: 'A valid email is required.' }, origin);
  if (kind === 'claim' && !name) return json(422, { status: 'error', field: 'name', error: 'Your name is required.' }, origin);

  const remoteIp = request.headers.get('CF-Connecting-IP');
  if (env.TURNSTILE_SECRET) {
    const ok = await verifyTurnstile(env.TURNSTILE_SECRET, clean(body.turnstileToken, 4096), remoteIp, fetcher);
    if (!ok) return json(403, { status: 'error', error: 'Bot check failed. Refresh the page and try again.' }, origin);
  }

  const hashedIp = await ipHash(request, env.STUDIO_SIGNING_SECRET);
  const id = newId('inq');
  const createdAt = now.toISOString();
  let stored = false;

  if (env.DB) {
    try {
      const since = new Date(now.getTime() - 3600_000).toISOString();
      const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM inquiries WHERE ip_hash = ? AND created_at > ?')
        .bind(hashedIp, since)
        .first<{ n: number }>();
      if (recent && Number(recent.n) >= MAX_PER_HOUR) {
        return json(429, { status: 'error', error: 'Too many requests from this network. Try again in an hour or email hello@pimentoworks.com.' }, origin);
      }
      const payload = JSON.stringify({ moves, planText, landingPage, scan: body.scan ?? null, reportRef: clean(body.reportRef, 120) || null });
      await env.DB.prepare(
        'INSERT INTO inquiries (id, kind, created_at, business, contact_name, email, phone, website, channel, source, payload, ip_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      )
        .bind(id, kind, createdAt, business, name || null, email, phone || null, website || null, channel || null, source, payload, hashedIp)
        .run();
      stored = true;
    } catch {
      stored = false;
    }
  }

  const subject = kind === 'claim' ? `Plan claimed: ${business}` : `Checkup request: ${business}`;
  const lines = [
    kind === 'claim' ? 'A prospect claimed their plan in the Checkup Studio.' : 'A visitor ran a self-serve checkup and asked for the full results.',
    '',
    `Business: ${business}`,
    `Contact: ${name || 'n/a'} <${email}>${phone ? `, ${phone}` : ''}`,
    website ? `Website: ${website}` : '',
    channel ? `Prefers: ${channel}` : '',
    `Source: ${source}`,
    landingPage ? `Landing page: ${landingPage}` : '',
    `Reference: ${id}${stored ? '' : ' (not stored, database unavailable)'}`,
    moves.length ? `\nSelected moves:\n- ${moves.join('\n- ')}` : '',
    body.scan ? `\nPassive scan:\n${summarizeScan(body.scan)}` : '',
    planText ? `\nPlan text:\n${planText}` : '',
    env.BOOKING_URL ? `\nThey were shown the booking calendar: ${env.BOOKING_URL}` : ''
  ].filter((l) => l !== '');
  const notified = await notify(env.NOTIFY, env.NOTIFY_FROM, env.NOTIFY_TO, subject, lines.join('\n'), email);

  if (!stored && !notified) {
    return json(502, { status: 'error', error: 'We could not record this request. Please email hello@pimentoworks.com.' }, origin);
  }
  return json(200, { ok: true, id, stored, notified, bookingUrl: env.BOOKING_URL || null }, origin);
}
