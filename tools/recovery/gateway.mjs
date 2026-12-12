// Only mount behind Sites identity. Never trust browser-supplied user identifiers on a public origin.
export async function gateway(request, env, send = fetch) {
  const error = (message, code) =>
    Response.json({ error: message }, { status: code, headers: { 'Cache-Control': 'no-store' } });
  const user = request.headers.get('oai-authenticated-user-id');
  if (!user) return error('Sign in to use your cloud locations.', 401);
  if (
    request.method !== 'POST' ||
    request.headers.get('Origin') !== new URL(request.url).origin ||
    !request.headers.get('Content-Type')?.startsWith('application/json')
  )
    return error('Open Recovery in its own tab and try again.', 403);
  try {
    const limit = 480000,
      reader = request.body.getReader();
    const enc = new TextEncoder(),
      decoder = new TextDecoder();
    let raw = '',
      size = 0;
    for (;;) {
      const item = await reader.read();
      if (item.done) break;
      size += item.value.byteLength;
      if (size > limit) {
        await reader.cancel();
        return error('Use a smaller batch.', 413);
      }
      raw += decoder.decode(item.value, { stream: true });
    }
    const identity = await crypto.subtle.digest('SHA-256', enc.encode('pimento-recovery-v1:' + user));
    const body = JSON.stringify({
      user: btoa(String.fromCharCode(...new Uint8Array(identity))),
      command: JSON.parse(raw + decoder.decode()),
      time: Date.now()
    });
    return await signed(env, send, body, error);
  } catch {
    return error('Invalid recovery request.', 400);
  }
}
export async function health(env, send = fetch, check = 'database') {
  const report = (ok, step, status) =>
    Response.json(
      { ok, step, status },
      { status: ok ? 200 : 503, headers: { 'Cache-Control': 'private, no-store' } }
    );
  let cause;
  const response = await signed(env, send, JSON.stringify({ check, time: Date.now() }), (_, status, step) => {
    cause = { step, status };
    return null;
  });
  if (cause) return report(false, cause.step, cause.status);
  if (!response.ok) return report(false, 'upstream', response.status);
  const ok = (await response.json().catch(() => ({}))).ok === true;
  return report(ok, ok ? 'ready' : 'database', response.status);
}
async function signed(env, send, body, error) {
  const enc = new TextEncoder();
  if (!env.GATE_KEY || !/^https:\/\/pimento-recovery-pilot\.[a-z0-9-]+\.workers\.dev$/.test(env.RECOVERY_URL))
    return error('Cloud connection unavailable.', 503, env.GATE_KEY ? 'address' : 'signing');
  let part = 'key';
  try {
    const key = await crypto.subtle.importKey(
      'raw',
      enc.encode(env.GATE_KEY),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    part = 'sign';
    const mac = await crypto.subtle.sign('HMAC', key, enc.encode(body));
    part = 'fetch';
    const res = await send(env.RECOVERY_URL + '/private', {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(35000),
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/json',
        'X-Desk-Signature': btoa(String.fromCharCode(...new Uint8Array(mac)))
      }
    });
    part = 'response';
    if (res.type === 'opaqueredirect' || (res.status >= 300 && res.status < 400))
      return error('The recovery service redirected the request. Nothing was forwarded.', 502, 'redirect');
    if (!res.headers.get('Content-Type')?.includes('application/json'))
      return error('The recovery service sent an unexpected response.', 502, 'response');
    return new Response(res.body, {
      status: res.status,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'private, no-store',
        'X-Robots-Tag': 'noindex, nofollow'
      }
    });
  } catch {
    return error('The cloud service could not be reached. Refresh to check the last save.', 502, part);
  }
}
