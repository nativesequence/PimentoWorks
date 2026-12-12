// Server secret PIMENTO_CALLRAIL_LINES maps the SHA-256 setup ID to
// {token, accountId, companyId, trackerId, number}. Only the unlocked location holds the random key.
const reply = (status, body) =>
  Response.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' }
  });
const unavailable = () =>
  reply(403, {
    error: 'Line setup required. Use the setup ID in Business line to configure read-only access.'
  });
const digits = (value) =>
  String(value || '')
    .replace(/[^0-9]/g, '')
    .replace(/^1(?=\d{10}$)/, '');
export async function setupId(secret) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  return Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('');
}
export async function callbackLine(request, env, send = fetch) {
  if (request.method !== 'POST' || request.headers.get('Origin') !== new URL(request.url).origin)
    return unavailable();
  const key = request.headers.get('X-Callback-Key');
  if (!key || !/^[a-f0-9]{64}$/.test(key)) return unavailable();
  let line;
  try {
    const configured = JSON.parse(env.PIMENTO_CALLRAIL_LINES || '{}');
    line = configured[await setupId(key)];
  } catch {
    return unavailable();
  }
  if (
    !line?.token ||
    ![line.accountId, line.companyId, line.trackerId].every((s) => /^[a-zA-Z0-9_-]+$/.test(s || '')) ||
    !/^[2-9]\d{2}[2-9]\d{6}$/.test(digits(line.number))
  )
    return unavailable();
  const result = [],
    seen = new Set();
  let skipped = 0,
    pages = 1;
  const url = new URL('https://api.callrail.com/v3/a/' + line.accountId + '/calls.json');
  url.search = new URLSearchParams({
    company_id: line.companyId,
    tracker_id: line.trackerId,
    direction: 'inbound',
    date_range: 'recent',
    fields: 'source',
    per_page: '100'
  });
  try {
    for (let page = 1; page <= pages; page++) {
      url.searchParams.set('page', String(page));
      const response = await send(url.toString(), {
        headers: { Authorization: 'Token token=' + line.token },
        redirect: 'manual',
        signal: AbortSignal.timeout(10000)
      });
      if (!response.ok) throw Error();
      const data = await response.json();
      if (
        !Array.isArray(data.calls) ||
        data.page !== page ||
        !Number.isInteger(data.total_pages) ||
        data.total_pages < 0
      )
        throw Error();
      if (data.total_pages > 15)
        return reply(422, { error: 'This line has too many recent calls. Use a CSV export.' });
      pages = data.total_pages;
      for (const row of data.calls) {
        if (row.direction !== 'inbound' || digits(row.tracking_phone_number) !== digits(line.number))
          throw Error();
        if (!row.id || seen.has(row.id)) throw Error();
        seen.add(row.id);
        const phone = digits(row.customer_phone_number);
        const at = Date.parse(row.start_time);
        if (
          !/^[2-9]\d{2}[2-9]\d{6}$/.test(phone) ||
          !Number.isFinite(at) ||
          typeof row.answered !== 'boolean'
        ) {
          skipped++;
          continue;
        }
        result.push({
          phone,
          at: Math.floor(at / 1000) * 1000,
          name: String(row.customer_name || '').slice(0, 100),
          source: String(row.source || 'Business line').slice(0, 100),
          status: row.voicemail || !row.answered ? 'missed' : 'answered'
        });
      }
    }
    return reply(200, { number: digits(line.number), calls: result, skipped });
  } catch {
    return reply(502, { error: 'Could not verify the complete call log. Check the provider and try again.' });
  }
}
