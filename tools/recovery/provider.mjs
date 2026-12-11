import {
  MIN,
  DAY,
  clean,
  digitsOf,
  ensure,
  addEvent,
  addBatch,
  matchJobs,
  dispatchJob
} from '../../callback-desk/recovery-core.js';
export const utf = (s) => new TextEncoder().encode(s);
export const b64 = (a) => btoa(String.fromCharCode(...new Uint8Array(a)));
export const unb64 = (s) => Uint8Array.from(atob(s), (x) => x.charCodeAt(0));
export const digest = async (s) => b64(await crypto.subtle.digest('SHA-256', utf(s)));
export async function valid(key, signature, body) {
  if (!key || !signature) return false;
  try {
    const k = await crypto.subtle.importKey('raw', utf(key), { name: 'HMAC', hash: 'SHA-256' }, false, [
      'verify'
    ]);
    return await crypto.subtle.verify('HMAC', k, unb64(signature), utf(body));
  } catch {
    return false;
  }
}
export async function vaultKey(env) {
  return crypto.subtle.importKey('raw', unb64(env.DATA_KEY), 'AES-GCM', false, ['encrypt', 'decrypt']);
}
export async function seal(env, id, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return (
    b64(iv) +
    '.' +
    b64(
      await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv, additionalData: utf(id) },
        await vaultKey(env),
        utf(JSON.stringify(value))
      )
    )
  );
}
export async function unlock(env, id, box) {
  if (!box) return {};
  const [iv, body] = box.split('.');
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: unb64(iv), additionalData: utf(id) },
    await vaultKey(env),
    unb64(body)
  );
  return JSON.parse(new TextDecoder().decode(plain));
}
export async function bounded(request, limit = 500000) {
  ensure(Number(request.headers.get('Content-Length') || 0) <= limit, 'Request too large.');
  const r = request.body?.getReader();
  ensure(r, 'Body required.');
  let raw = '',
    size = 0;
  const dec = new TextDecoder('utf-8', { fatal: true });
  for (;;) {
    const part = await r.read();
    if (part.done) break;
    size += part.value.byteLength;
    if (size > limit) {
      await r.cancel();
      ensure(false, 'Request too large.');
    }
    raw += dec.decode(part.value, { stream: true });
  }
  return raw + dec.decode();
}
export function normalizeLine(c) {
  const line = {
    number: digitsOf(c.number),
    token: clean(c.token, 420),
    account: clean(c.account),
    company: clean(c.company),
    tracker: clean(c.tracker),
    key: clean(c.key, 300),
    ai: c.ai === true
  };
  ensure(
    [line.account, line.company, line.tracker].every((x) => /^[\w-]+$/.test(x)) && line.token.length > 8,
    'Check the account, company, tracker and API token.'
  );
  return line;
}
export function providerEvent(row, line, now) {
  ensure(digitsOf(row.tracking_phone_number) === line.number, 'Tracking number mismatch. Import paused.');
  const at = Date.parse(row.start_time);
  if (!row.id || !Number.isFinite(at) || at < now - 8 * DAY || at > now + MIN) return null;
  if (
    !['inbound', 'outbound'].includes(row.direction) ||
    row.call_type === 'in_progress' ||
    typeof row.answered !== 'boolean'
  )
    return null;
  let phone;
  try {
    phone = digitsOf(row.customer_phone_number);
  } catch {
    return null;
  }
  const kind =
    row.direction === 'outbound'
      ? 'outbound'
      : row.voicemail || row.call_type === 'voicemail'
        ? 'voicemail'
        : row.answered
          ? 'answered'
          : 'missed';
  const summary =
    line.ai && kind === 'voicemail'
      ? Array.isArray(row.call_summary)
        ? row.call_summary.join(' ')
        : row.call_summary
      : '';
  return {
    phone,
    at,
    kind,
    summary,
    id: 'cr:' + line.number + ':' + row.id,
    name: row.customer_name,
    source: row.source || row.source_name || 'Business line'
  };
}
export async function pull(state, line, now, send = fetch) {
  const url = new URL('https://api.callrail.com/v3/a/' + line.account + '/calls.json');
  const rows = [],
    seen = new Set();
  let skipped = 0,
    pages = 1;
  for (let page = 1; page <= pages; page++) {
    url.search = new URLSearchParams({
      company_id: line.company,
      tracker_id: line.tracker,
      date_range: 'recent',
      fields: line.ai ? 'source,call_summary' : 'source',
      per_page: '100',
      page: String(page)
    });
    const res = await send(url.href, {
      redirect: 'manual',
      headers: { Authorization: 'Token token=' + line.token },
      signal: AbortSignal.timeout(12000)
    });
    ensure(res.ok, 'CallRail rejected the request. Check access and plan settings.');
    const data = JSON.parse(await bounded(res, 1800000));
    ensure(
      Array.isArray(data.calls) &&
        data.page === page &&
        Number.isInteger(data.total_pages) &&
        data.total_pages >= 0 &&
        data.total_pages <= 10,
      'CallRail returned incomplete results. Review this location.'
    );
    pages = data.total_pages;
    for (const raw of data.calls) {
      const r = providerEvent(raw, line, now);
      if (!r) {
        skipped++;
        continue;
      }
      ensure(!seen.has(r.id), 'Call log changed during the import. Retry.');
      seen.add(r.id);
      rows.push(r);
    }
  }
  addBatch(
    state,
    rows.sort((a, b) => a.at - b.at),
    now,
    'CallRail'
  );
  matchJobs(state, now);
  state.syncAt = now;
  state.skipped = skipped;
  state.syncIssue = '';
}
export async function acceptHook(state, config, kind, raw, signature, now) {
  const isCall = kind === 'call';
  ensure(await valid(isCall ? config.line?.key : config.feed, signature, raw), 'Invalid signature.');
  const data = JSON.parse(raw);
  if (isCall) {
    const r = providerEvent(data, config.line, now);
    if (r) addEvent(state, r, now, 'CallRail');
    else state.skipped++;
  } else {
    ensure(Number.isSafeInteger(data.sentAt) && Math.abs(data.sentAt - now) <= 5 * MIN, 'Expired event.');
    if (data.type === 'job') dispatchJob(state, data.job, now, 'Dispatch feed');
    else {
      ensure(data.type === 'form' && clean(data.id), 'Unsupported event.');
      addEvent(
        state,
        {
          id: 'form:' + data.id,
          kind: 'form',
          phone: data.phone,
          at: data.at,
          name: data.name,
          service: data.service,
          source: data.source || 'Website',
          note: data.note
        },
        now,
        'Website'
      );
    }
  }
  matchJobs(state, now);
  state.lastHook = now;
}
const url64 = (s) => s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export function pushEndpoint(endpoint) {
  const u = new URL(endpoint);
  ensure(
    u.protocol === 'https:' &&
      !u.port &&
      !u.username &&
      !u.password &&
      !u.hash &&
      /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)?push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/.test(
        u.hostname
      ) &&
      u.href.length < 2000,
    'Unsupported push service.'
  );
  return u;
}
// A zero-byte Web Push is sufficient. No caller or workspace details leave this app.
export async function sendAlert(env, endpoint, send = fetch) {
  const u = pushEndpoint(endpoint),
    jwk = JSON.parse(env.VAPID);
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, [
    'sign'
  ]);
  const part = (x) => url64(b64(utf(JSON.stringify(x))));
  const token =
    part({ typ: 'JWT', alg: 'ES256' }) +
    '.' +
    part({ aud: u.origin, exp: Math.floor(Date.now() / 1000) + 3600, sub: 'https://pimentoworks.com/' });
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, utf(token));
  return send(u.href, {
    method: 'POST',
    redirect: 'manual',
    signal: AbortSignal.timeout(6000),
    headers: {
      TTL: '600',
      Urgency: 'normal',
      Authorization: 'vapid t=' + token + '.' + url64(b64(sig)) + ', k=' + env.PUSH_PUBLIC
    },
    body: new Uint8Array(0)
  });
}
