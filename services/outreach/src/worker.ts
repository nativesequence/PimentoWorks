/**
 * Pimento Works Outreach Desk (Cloudflare Worker).
 * Owner API for the /outreach/ console and an MCP endpoint (Bearer OUTREACH_ADMIN_KEY), a public
 * one-click unsubscribe (RFC 8058), the Gmail OAuth callback, and a cron that sends approved
 * emails inside the send window and reads replies and bounces. See OUTREACH_BRIEF.md.
 */

import { isAdmin, readJsonBody, resolveOrigin, securityHeaders, type FetchLike } from '../../studio-edge/src/http.ts';
import {
  addOperatorFinding, alertOwner, approveSequence, attachReport, createProspect, deliverabilityReport, DeskError, draftSequence, editDraft, exportCsv, findContact,
  getProspect, logEvent, markReplyHandled, markReviewed, metrics, prospectDetail, searchProspects, sendApprovedReply, sendDue, sourceFromPlaces,
  stopSequence, suppress, syncReplies, today, updateProspect, type Deps, type DeskEnv, type NewProspect
} from './desk.ts';
import { authUrl, disconnect, exchangeCode, gmailConfigured, kvGet, kvSet } from './gmail.ts';
import { verifyUnsubscribe } from './links.ts';
import { handleRpc } from './mcp.ts';
import { etParts } from './time.ts';

export type { DeskEnv } from './desk.ts';

const json = (status: number, body: unknown, origin?: string) => new Response(JSON.stringify(body), { status, headers: securityHeaders(origin) });

function cors(origin: string): Response {
  const h = securityHeaders(origin);
  h.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  h.set('Access-Control-Allow-Headers', 'Authorization, Content-Type, Mcp-Session-Id, Mcp-Protocol-Version');
  h.set('Access-Control-Max-Age', '600');
  return new Response(null, { status: 204, headers: h });
}

function page(title: string, body: string, status = 200): Response {
  const h = securityHeaders(undefined, 'text/html; charset=utf-8');
  h.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
  h.set('Referrer-Policy', 'no-referrer');
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${title}</title>
<style>body{margin:0;background:#f2e8d2;color:#221f1a;font:16px/1.55 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif}main{max-width:520px;margin:12vh auto;padding:0 20px}h1{font-size:1.6rem;line-height:1.15;margin:0 0 12px}button{font:inherit;font-weight:700;padding:12px 18px;border-radius:12px;border:0;background:#a33226;color:#fff;cursor:pointer}button:focus-visible{outline:3px solid #cfa14b;outline-offset:2px}p{color:#4a4438}</style></head><body><main>${body}</main></body></html>`, { status, headers: h });
}

export function withDeps(fetcher: FetchLike, extra: Partial<Deps> = {}): Deps {
  return { fetcher, ...extra };
}

async function body(request: Request, max = 400_000): Promise<Record<string, unknown>> {
  const b = await readJsonBody(request, max);
  if (!b) throw new DeskError(400, 'Send a JSON object.');
  return b;
}

/** Imports up to 200 rows of a CSV with a header row (business, vertical, city, website, email, first_name, phone). */
export function parseCsv(text: string): Array<Record<string, string>> {
  const rows: string[][] = [];
  let cur: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { cur.push(cell); cell = ''; } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      cur.push(cell); cell = '';
      if (cur.some((x) => x.trim())) rows.push(cur);
      cur = [];
    } else cell += c;
  }
  cur.push(cell);
  if (cur.some((x) => x.trim())) rows.push(cur);
  const [head, ...rest] = rows;
  if (!head) return [];
  const keys = head.map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
  return rest.slice(0, 200).map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] || '').trim()])));
}

async function ownerRoutes(request: Request, env: DeskEnv, url: URL, deps: Deps, origin: string, now: Date): Promise<Response> {
  const path = url.pathname.replace(/\/+$/, '');
  const m = request.method;
  const by = request.headers.get('Cf-Access-Authenticated-User-Email') || 'owner';
  const seg = path.split('/').filter(Boolean); // api, outreach, ...

  if (path === '/mcp') {
    if (m === 'GET') return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } });
    const parsed = await readJsonBody<Record<string, unknown>>(request, 200_000).catch(() => null);
    if (!parsed) return json(400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, origin);
    const out = await handleRpc(parsed, env, deps);
    if (out === null) return new Response(null, { status: 202, headers: securityHeaders(origin) });
    return json(200, out, origin);
  }

  if (path === '/api/outreach/today' && m === 'GET') return json(200, await today(env, now), origin);
  if (path === '/api/outreach/metrics' && m === 'GET') return json(200, await metrics(env, now), origin);
  if (path === '/api/outreach/deliverability' && m === 'GET') return json(200, await deliverabilityReport(env, deps, now), origin);
  if (path === '/api/outreach/export.csv' && m === 'GET') {
    const h = securityHeaders(origin, 'text/csv; charset=utf-8');
    h.set('Content-Disposition', 'attachment; filename="pimento-outreach.csv"');
    return new Response(await exportCsv(env), { status: 200, headers: h });
  }
  if (path === '/api/outreach/search' && m === 'GET') return json(200, { results: await searchProspects(env, url.searchParams.get('q') || '') }, origin);

  if (path === '/api/outreach/prospects' && m === 'POST') {
    const r = await createProspect(env, (await body(request)) as unknown as NewProspect, now);
    return json(r.created ? 201 : 200, r, origin);
  }
  if (path === '/api/outreach/import' && m === 'POST') {
    const b = await body(request, 300_000);
    const rows = parseCsv(String(b.csv || ''));
    const out = { created: 0, existing: 0, errors: [] as string[] };
    for (const [i, r] of rows.entries()) {
      try {
        const res = await createProspect(env, { business: r.business || r.name, vertical: r.vertical || String(b.vertical || ''), city: r.city, website: r.website, email: r.email, emailSource: r.email ? (r.email_source || 'imported list (check it was published by the business)') : undefined, firstName: r.first_name, phone: r.phone, source: 'import' }, now);
        if (res.created) out.created++; else out.existing++;
      } catch (err) {
        out.errors.push(`Row ${i + 2}: ${err instanceof Error ? err.message : 'failed'}`);
      }
    }
    return json(200, out, origin);
  }
  if (path === '/api/outreach/source' && m === 'POST') return json(200, await sourceFromPlaces(env, await body(request), deps, now), origin);

  if (path === '/api/outreach/suppressions') {
    if (m === 'GET') {
      const rows = await (env.DB as NonNullable<DeskEnv['DB']>).prepare('SELECT * FROM outreach_suppressions ORDER BY added_at DESC LIMIT 500').all();
      return json(200, { suppressions: rows.results }, origin);
    }
    if (m === 'POST') {
      const b = await body(request);
      return json(201, await suppress(env, String(b.key || ''), String(b.reason || ''), 'operator', now), origin);
    }
  }

  if (path === '/api/outreach/gmail/start' && m === 'POST') {
    if (!gmailConfigured(env)) throw new DeskError(503, 'Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET first.');
    const state = crypto.randomUUID();
    await kvSet(env.DB as NonNullable<DeskEnv['DB']>, `oauth:${state}`, String(now.getTime() + 10 * 60_000), now);
    return json(200, { url: authUrl(env, `${url.origin}/auth/google/callback`, state, String((await body(request).catch((): Record<string, unknown> => ({}))).loginHint || '') || undefined) }, origin);
  }
  if (path === '/api/outreach/gmail' && m === 'DELETE') {
    await disconnect(env);
    return json(200, { ok: true }, origin);
  }
  if (path === '/api/outreach/run' && m === 'POST') {
    const b = await body(request).catch(() => ({} as Record<string, unknown>));
    const what = String(b.what || 'all');
    return json(200, {
      sent: what === 'sync' ? null : await sendDue(env, deps, now),
      sync: what === 'send' ? null : await syncReplies(env, deps, now)
    }, origin);
  }

  if (seg[0] === 'api' && seg[1] === 'outreach' && seg[2] === 'messages' && seg[3] && m === 'PATCH') {
    return json(200, await editDraft(env, seg[3], await body(request), now), origin);
  }
  if (seg[0] === 'api' && seg[1] === 'outreach' && seg[2] === 'replies' && seg[3]) {
    if (seg[4] === 'send' && m === 'POST') {
      const b = await body(request);
      return json(200, await sendApprovedReply(env, seg[3], { body: b.body, by }, deps, now), origin);
    }
    if (seg[4] === 'handled' && m === 'POST') {
      await markReplyHandled(env, seg[3], now);
      return json(200, { ok: true }, origin);
    }
  }

  if (seg[0] === 'api' && seg[1] === 'outreach' && seg[2] === 'prospects' && seg[3]) {
    const id = seg[3];
    const action = seg[4] || '';
    if (!action && m === 'GET') return json(200, await prospectDetail(env, id), origin);
    if (!action && m === 'PATCH') return json(200, await updateProspect(env, id, await body(request), now), origin);
    if (m === 'POST') {
      switch (action) {
        case 'report': return json(200, await attachReport(env, id, (await body(request, 2_000_000)) as never, now), origin);
        case 'finding': return json(201, await addOperatorFinding(env, id, await body(request), now), origin);
        case 'review': return json(200, await markReviewed(env, id, by, now), origin);
        case 'find-contact': return json(200, await findContact(env, id, deps, now), origin);
        case 'draft': {
          const b = await body(request).catch(() => ({} as Record<string, unknown>));
          return json(200, await draftSequence(env, id, { useAi: b.useAi === true }, deps, now), origin);
        }
        case 'approve': return json(200, await approveSequence(env, id, by, now), origin);
        case 'stop': {
          const b = await body(request).catch(() => ({} as Record<string, unknown>));
          const n = await stopSequence(env, id, String(b.reason || 'Stopped by operator'), now);
          await getProspect(env, id);
          return json(200, { cancelled: n }, origin);
        }
        case 'note': {
          const b = await body(request);
          await logEvent(env, id, 'note', String(b.text || ''), now);
          return json(201, { ok: true }, origin);
        }
      }
    }
  }
  return json(404, { error: 'Not found' }, origin);
}

export async function handleRequest(request: Request, env: DeskEnv, deps: Deps, now = new Date()): Promise<Response> {
  const url = new URL(request.url);
  const origin = resolveOrigin(request, env.ALLOWED_ORIGIN);
  if (request.method === 'OPTIONS') return cors(origin);

  try {
    // Public: one-click unsubscribe. GET shows a button (link scanners prefetch GETs); POST acts (RFC 8058).
    if (url.pathname.startsWith('/u/')) {
      const token = decodeURIComponent(url.pathname.slice(3));
      const id = await verifyUnsubscribe(token, env.OUTREACH_SIGNING_SECRET);
      if (!id) return page('Link not recognized', '<h1>This link is not recognized.</h1><p>Reply to the email with "remove me" and we will take you off by hand.</p>', 404);
      if (request.method === 'POST') {
        const p = await getProspect(env, id).catch(() => null);
        if (p?.email) await suppress(env, p.email, 'Unsubscribed (one click)', 'unsubscribe', now);
        else if (p?.domain) await suppress(env, p.domain, 'Unsubscribed (one click)', 'unsubscribe', now);
        return page('Unsubscribed', '<h1>Done. You will not hear from us again.</h1><p>Your address is on our permanent do-not-contact list. Nothing else is needed.</p>');
      }
      return page('Unsubscribe', `<h1>Stop emails from Pimento Works?</h1><p>One click and your address goes on our permanent do-not-contact list.</p><form method="post"><button type="submit">Yes, unsubscribe me</button></form>`);
    }

    if (url.pathname === '/auth/google/callback') {
      const state = url.searchParams.get('state') || '';
      const code = url.searchParams.get('code') || '';
      const DB = env.DB;
      const exp = DB && /^[0-9a-f-]{36}$/.test(state) ? await kvGet(DB, `oauth:${state}`) : null;
      if (!DB || !exp || Number(exp) < now.getTime() || !code) return page('Gmail not connected', '<h1>That sign-in link expired.</h1><p>Start again from the Outreach Desk.</p>', 400);
      await DB.prepare('DELETE FROM outreach_kv WHERE key = ?').bind(`oauth:${state}`).run();
      try {
        const { email } = await exchangeCode(env, code, `${url.origin}/auth/google/callback`, deps.fetcher, now);
        const back = env.CONSOLE_URL ? `<p><a href="${env.CONSOLE_URL.replace(/[<>&"]/g, '')}?gmail=connected">Back to the Outreach Desk</a></p>` : '';
        return page('Gmail connected', `<h1>Connected ${email.replace(/[<>&"]/g, '')}.</h1><p>The desk can now send approved emails and read replies in its own threads.</p>${back}`);
      } catch (err) {
        return page('Gmail not connected', `<h1>Gmail was not connected.</h1><p>${(err instanceof Error ? err.message : 'Unknown error').replace(/[<>&"]/g, '')}</p>`, 400);
      }
    }

    if (url.pathname === '/robots.txt') return new Response('User-agent: *\nDisallow: /\n', { headers: { 'Content-Type': 'text/plain' } });
    if (url.pathname === '/' || url.pathname === '/health') return json(200, { service: 'pimento-outreach', ok: true }, origin);

    if (url.pathname.startsWith('/api/outreach') || url.pathname === '/mcp') {
      if (!isAdmin(request, env.OUTREACH_ADMIN_KEY)) return json(401, { error: 'Owner key required (Authorization: Bearer OUTREACH_ADMIN_KEY).' }, origin);
      return await ownerRoutes(request, env, url, deps, origin, now);
    }
    return json(404, { error: 'Not found' }, origin);
  } catch (err) {
    if (err instanceof DeskError) return json(err.status, { error: err.message }, origin);
    console.error('outreach error', err);
    return json(500, { error: 'Something went wrong. Nothing was sent.' }, origin);
  }
}

/** Cron: every 10 minutes. Sends what is due, reads replies every 20 minutes, emails a 7 AM digest on weekdays. */
export async function runTick(env: DeskEnv, deps: Deps, now = new Date()) {
  const out: Record<string, unknown> = {};
  if (!env.DB) return { skipped: 'No database bound.' };
  out.send = await sendDue(env, deps, now);
  const last = await kvGet(env.DB, 'sync:last');
  if (!last || now.getTime() - Date.parse(last) >= 20 * 60_000) out.sync = await syncReplies(env, deps, now);
  const p = etParts(now.getTime());
  const digestKey = `digest:${p.date}`;
  if (p.weekday >= 1 && p.weekday <= 5 && p.minutes >= 7 * 60 && p.minutes < 8 * 60 && !(await kvGet(env.DB, digestKey)) && env.NOTIFY_TO) {
    await kvSet(env.DB, digestKey, '1', now);
    const t = await today(env, now);
    const lines = [
      `Replies to answer: ${t.replies.length}`,
      `Reading their checkup (call them): ${t.hot.map((h) => `${h.business}${h.phone ? ` ${h.phone}` : ''}`).join('; ') || 'none'}`,
      `Checkups to fact-check: ${t.toReview.length}`,
      `Sequences to approve: ${t.toApprove.length}`,
      `Failed sends: ${t.failed.length}`,
      `Sending: ${t.health.ok ? `healthy, ${t.health.cap} a day` : `paused (${t.health.reasons.join(' ')})`}`
    ];
    out.digest = await alertOwner(env, deps, 'Outreach Desk: today', lines.join('\n'));
  }
  return out;
}

export default {
  async fetch(request: Request, env: DeskEnv): Promise<Response> {
    return handleRequest(request, env, withDeps((input, init) => fetch(input, init)));
  },
  async scheduled(_controller: unknown, env: DeskEnv, ctx: { waitUntil(p: Promise<unknown>): void }): Promise<void> {
    ctx.waitUntil(runTick(env, withDeps((input, init) => fetch(input, init))).then((r) => console.log('outreach tick', JSON.stringify(r))));
  }
};
