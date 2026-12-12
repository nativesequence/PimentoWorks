import {
  workspace,
  perform,
  worklist,
  totals,
  clean,
  ensure,
  MIN,
  DAY,
  readyNow
} from '../../callback-desk/recovery-core.js';
import {
  valid,
  utf,
  seal,
  unlock,
  bounded,
  digest,
  normalizeLine,
  pull,
  acceptHook,
  pushEndpoint,
  sendAlert
} from './provider.mjs';
const answer = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' }
  });
const secret = () => crypto.randomUUID().replaceAll('-', '') + crypto.randomUUID().replaceAll('-', '');
const q = (env, sql, ...args) => env.DB.prepare(sql).bind(...args);
function brief(row, state, now) {
  const list = worklist(state, now),
    t = totals(state, now);
  return {
    id: row.id,
    name: state.name,
    total: list.length,
    due: list.filter((l) => readyNow(l, now)).length,
    review: state.leads.filter((l) => l.stage === 'review').length,
    syncAt: state.syncAt,
    issue: state.syncIssue,
    skipped: state.skipped,
    busyUntil: state.busyUntil,
    connected: !!state.line,
    booked: t.booked.length,
    amount: t.invoiced,
    estimates: t.estimates.length
  };
}
// Plain v7 snapshots remain readable. Compress large snapshots before crossing the D1 row guard.
// Keep both the physical row and the in-memory document bounded.
const packedLimit = 1450000,
  logicalLimit = 6000000;
export async function packState(value) {
  const raw = utf(value);
  ensure(raw.length < logicalLimit, 'Workspace is near its limit. Export and archive closed records.');
  if (raw.length < 1000000) return value;
  const zipped = await new Response(
    new Response(raw).body.pipeThrough(new CompressionStream('gzip'))
  ).arrayBuffer();
  const bytes = new Uint8Array(zipped);
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 8192)
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  const packed = 'gz1:' + btoa(binary);
  ensure(packed.length < packedLimit, 'Workspace is near its limit. Export and archive closed records.');
  return packed;
}
async function expandRow(row) {
  if (row?.state?.startsWith('gz1:')) {
    row.packedBytes = row.state.length;
    const bytes = Uint8Array.from(atob(row.state.slice(4)), (v) => v.charCodeAt(0));
    const stream = new Response(bytes).body.pipeThrough(new DecompressionStream('gzip'));
    row.state = await bounded(new Response(stream), logicalLimit);
  }
  return row;
}
export async function getRow(env, id, user) {
  const row = await q(
    env,
    'SELECT * FROM locations WHERE id=? AND (owner=? OR assistant=?)',
    id,
    user,
    user
  ).first();
  ensure(row, 'Location unavailable.');
  return expandRow(row);
}
export async function save(env, row, state, config = row.config) {
  const value = JSON.stringify(state);
  const packed = await packState(value);
  const result = await q(
    env,
    'UPDATE locations SET state=?,config=?,version=version+1 WHERE id=? AND version=?',
    packed,
    config,
    row.id,
    row.version
  ).run();
  ensure(result.meta.changes === 1, 'A newer update arrived. Refresh before retrying.');
  row.version++;
  row.state = value;
  row.packedBytes = packed === value ? 0 : packed.length;
  row.config = config;
}
function client(env, row, user, extra = {}) {
  const owner = row.owner === user;
  const state = JSON.parse(row.state);
  return {
    id: row.id,
    version: row.version,
    owner,
    state,
    shared: !!row.assistant,
    storagePercent: Math.ceil(
      100 * Math.max((row.packedBytes || 0) / packedLimit, utf(row.state).length / logicalLimit)
    ),
    hook: owner ? env.RECOVERY_URL + '/hooks/' + row.id + '/' : '',
    pushKey: env.PUSH_PUBLIC,
    ...extra
  };
}
export function alertKey(state, now) {
  if (state.busyUntil > now) return '';
  const due = worklist(state, now).filter((l) => readyNow(l, now));
  const check = state.leads.filter((l) => l.stage === 'review');
  const friday = new Date(now).getUTCDay() === 5 && new Date(now).getUTCHours() >= 20;
  if (!due.length && !check.length && !state.syncIssue && !friday) return '';
  return JSON.stringify([
    state.busyUntil,
    due.map((l) => [l.id, l.last, l.due]),
    check.map((l) => l.id),
    state.syncIssue,
    friday ? Math.floor(now / DAY) : 0
  ]);
}
async function alertDevices(env, row, s, now) {
  const key = alertKey(s, now);
  if (!key) return;
  const mark = await digest(row.id + key);
  const devices = (
    await q(
      env,
      'SELECT * FROM devices WHERE principal IN (?,?) AND sent_at<? LIMIT 8',
      row.owner,
      row.assistant || '',
      now - 10 * MIN
    ).all()
  ).results;
  for (const d of devices) {
    const prior = JSON.parse(d.last_alert || '{}');
    if (prior[row.id] === mark) continue;
    try {
      const res = await sendAlert(env, await unlock(env, d.endpoint_key, d.endpoint));
      if (res.status === 410 || res.status === 404)
        await q(env, 'DELETE FROM devices WHERE endpoint_key=?', d.endpoint_key).run();
      if (res.ok)
        await q(
          env,
          'UPDATE devices SET sent_at=?,last_alert=? WHERE endpoint_key=?',
          now,
          JSON.stringify({ ...prior, [row.id]: mark }),
          d.endpoint_key
        ).run();
    } catch {
      console.warn({ event: 'push_delivery_failed' });
    }
  }
}
export async function tick(env, now = Date.now(), send = fetch) {
  const rows = (
    await q(env, 'SELECT * FROM locations WHERE next_poll<=? ORDER BY next_poll LIMIT 4', now).all()
  ).results;
  for (const row of rows) {
    const locked = await q(
      env,
      'UPDATE locations SET next_poll=? WHERE id=? AND next_poll=?',
      now + 2 * MIN,
      row.id,
      row.next_poll
    ).run();
    if (!locked.meta.changes) continue;
    try {
      await expandRow(row);
      let state = JSON.parse(row.state);
      const cfg = await unlock(env, row.id, row.config);
      if (cfg.line && now - state.syncAt >= 5 * MIN) {
        try {
          await pull(state, cfg.line, now, send);
        } catch {
          state = JSON.parse(row.state);
          state.syncIssue = 'Automatic refresh failed. Check CallRail. The last saved list is intact.';
        }
        if (JSON.stringify(state) !== row.state) await save(env, row, state);
      }
      await alertDevices(env, row, state, now);
    } catch {
      console.warn({ event: 'location_refresh_deferred' });
    }
  }
}
async function webhook(request, env, id, kind, now) {
  const row = await q(env, 'SELECT * FROM locations WHERE id=?', id).first();
  if (!row?.config) return answer({ error: 'Unavailable' }, 403);
  await expandRow(row);
  const raw = await bounded(request, 350000);
  const cfg = await unlock(env, row.id, row.config);
  const state = JSON.parse(row.state);
  try {
    await acceptHook(state, cfg, kind, raw, request.headers.get('Signature-256'), now);
  } catch (e) {
    return answer({ error: 'Event rejected' }, e.message === 'Invalid signature.' ? 403 : 422);
  }
  if (JSON.stringify(state) !== row.state) await save(env, row, state);
  return answer({ ok: true });
}
export async function command(env, user, c, now = Date.now(), send = fetch) {
  ensure(user && typeof user === 'string', 'Sign in first.');
  if (c.op === 'list') {
    const rows = (
      await q(
        env,
        'SELECT id,state FROM locations WHERE owner=? OR assistant=? ORDER BY rowid DESC LIMIT 40',
        user,
        user
      ).all()
    ).results;
    const locations = [];
    for (const row of rows) {
      const expanded = await expandRow(row);
      locations.push(brief(row, JSON.parse(expanded.state), now));
      row.state = null;
    }
    return {
      locations: locations.sort(
        (a, b) => Number(!!b.issue) - Number(!!a.issue) || b.review - a.review || b.due - a.due
      )
    };
  }
  if (c.op === 'create') {
    const count = await q(
      env,
      'SELECT count(*) AS total FROM locations WHERE owner=? OR assistant=?',
      user,
      user
    ).first();
    ensure(count.total < 40, 'This pilot supports 40 locations per account.');
    const row = {
      id: crypto.randomUUID(),
      owner: user,
      version: 1,
      state: JSON.stringify(workspace(c.name))
    };
    await q(
      env,
      'INSERT INTO locations(id,owner,version,state) VALUES (?,?,?,?)',
      row.id,
      user,
      1,
      row.state
    ).run();
    return client(env, row, user);
  }
  if (c.op === 'join') {
    const count = await q(
      env,
      'SELECT count(*) AS total FROM locations WHERE owner=? OR assistant=?',
      user,
      user
    ).first();
    ensure(count.total < 40, 'This pilot supports 40 locations per account.');
    const hash = await digest(clean(c.code));
    const row = await q(
      env,
      'UPDATE locations SET assistant=?,invite=NULL,expires=NULL,version=version+1 WHERE invite=? AND expires>? AND owner<>? AND assistant IS NULL RETURNING *',
      user,
      hash,
      now,
      user
    ).first();
    ensure(row, 'Invitation expired or unavailable.');
    await expandRow(row);
    return client(env, row, user);
  }
  if (c.op === 'load') {
    // Keep polling inexpensive. An unchanged version never crosses the D1 binding.
    const row = await q(
      env,
      `SELECT id,owner,assistant,version,
      CASE WHEN version=? THEN NULL ELSE state END AS state
      FROM locations WHERE id=? AND (owner=? OR assistant=?)`,
      Number.isSafeInteger(c.version) ? c.version : -1,
      clean(c.id),
      user,
      user
    ).first();
    ensure(row, 'Location unavailable.');
    return row.state === null ? { unchanged: true } : client(env, await expandRow(row), user);
  }
  const row = await getRow(env, clean(c.id), user);
  const owner = row.owner === user;

  if (c.op === 'subscribe' || c.op === 'unsubscribe') {
    const url = pushEndpoint(c.endpoint).href;
    const id = await digest(url);
    if (c.op === 'subscribe') {
      const encrypted = await seal(env, id, url);
      const test = await sendAlert(env, url, send);
      ensure(test.ok, 'The push service rejected the test. Check browser permissions.');
      await q(
        env,
        'INSERT OR REPLACE INTO devices(endpoint_key,principal,endpoint) VALUES (?,?,?)',
        id,
        user,
        encrypted
      ).run();
    } else await q(env, 'DELETE FROM devices WHERE principal=? AND endpoint_key=?', user, id).run();
    return { ok: true };
  }
  ensure(c.version === row.version, 'A newer update arrived. Refresh before retrying.');
  const s = JSON.parse(row.state);
  if (c.op === 'invite' || c.op === 'revoke') {
    ensure(owner, 'Only the owner can manage access.');
    ensure(c.op === 'revoke' || !row.assistant, 'Remove the previous operator first.');
    const code = c.op === 'invite' ? secret() : null;
    const updated = await q(
      env,
      'UPDATE locations SET assistant=NULL,invite=?,expires=?,version=version+1 WHERE id=? AND version=? RETURNING *',
      code ? await digest(code) : null,
      code ? now + 30 * MIN : null,
      row.id,
      row.version
    ).first();
    ensure(updated, 'Refresh before retrying.');
    return client(env, await expandRow(updated), user, { code });
  }
  if (['line', 'disconnect', 'feed', 'feedOff', 'pull'].includes(c.op)) {
    ensure(owner || c.op === 'pull', 'Only the owner can manage integrations.');
    const cfg = await unlock(env, row.id, row.config);
    let feedKey;
    if (c.op === 'line') {
      cfg.line = normalizeLine(c);
      ensure(!s.line || s.line === cfg.line.number, 'Use a new location for another number.');
      await pull(s, cfg.line, now, send);
      s.line = cfg.line.number;
      s.webhook = !!cfg.line.key;
      s.ai = cfg.line.ai;
    }
    if (c.op === 'disconnect') {
      delete cfg.line;
      s.line = '';
      s.webhook = false;
      s.ai = false;
      s.syncIssue = '';
      s.syncAt = 0;
      s.skipped = 0;
    }
    if (c.op === 'pull') {
      ensure(cfg.line, 'Connect a line first.');
      await pull(s, cfg.line, now, send);
    }
    if (c.op === 'feed') {
      feedKey = secret();
      cfg.feed = feedKey;
      s.feed = true;
    }
    if (c.op === 'feedOff') {
      delete cfg.feed;
      s.feed = false;
    }
    await save(env, row, s, await seal(env, row.id, cfg));
    return client(env, row, user, { feedKey });
  }
  if (c.op === 'archive') {
    ensure(
      owner && c.confirm && c.before <= now - 30 * DAY,
      'Only closed inquiries older than 30 days can be removed.'
    );
    const expired = s.leads.filter(
      (l) =>
        ['completed', 'canceled', 'handled', 'excluded', 'declined'].includes(l.stage) &&
        l.last < c.before &&
        l.history.every((h) => h.at < c.before)
    );
    s.leads = s.leads.filter((l) => !expired.includes(l));
    s.events = s.events.filter((e) => e.at >= c.before || s.leads.some((l) => l.id === e.lead));
    s.jobs = s.jobs.filter(
      (j) => j.updated >= c.before || s.leads.some((l) => l.job === j.id || l.options?.includes(j.id))
    );
  } else {
    if (c.op === 'reserve' || c.op === 'release')
      ensure(/^[0-9a-f-]{36}$/.test(c.tab), 'Refresh the tab before preparing a call.');
    const holder = c.tab ? await digest(JSON.stringify([user, c.tab])) : '';
    perform(s, { ...c, holder }, now, owner ? 'Owner' : 'Operator');
  }
  await save(env, row, s);
  return client(env, row, user);
}
export async function recoveryRequest(request, env) {
  const path = new URL(request.url).pathname,
    now = Date.now();
  if (request.method !== 'POST') return answer({ error: 'Unavailable' }, 404);
  try {
    const hook = /^\/hooks\/([a-f0-9-]{36})\/(call|dispatch)$/.exec(path);
    if (hook) return await webhook(request, env, hook[1], hook[2], now);
    if (path !== '/private') return answer({ error: 'Unavailable' }, 404);
    const raw = await bounded(request);
    if (!(await valid(env.GATE_KEY, request.headers.get('X-Desk-Signature'), raw)))
      return answer({ error: 'Sign-in required.' }, 401);
    const msg = JSON.parse(raw);
    if (!Number.isSafeInteger(msg.time) || Math.abs(msg.time - now) > 60000)
      return answer({ error: 'Expired.' }, 401);
    if (msg.check === 'roundtrip') {
      // No input from a visitor. The fixture exists only inside a single D1 transaction.
      const id = crypto.randomUUID(),
        owner = 'probe-' + crypto.randomUUID();
      const state = workspace('Recovery system check');
      perform(state, { op: 'add', phone: '4045550101', name: 'Demo Data', at: now }, now);
      const lead = state.leads[0].id;
      perform(state, { op: 'schedule', lead, due: now + MIN }, now);
      ensure(!readyNow(state.leads[0], now) && !state.leads[0].attempts, 'Reminder check failed.');
      perform(state, { op: 'reserve', lead, holder: 'first' }, now + MIN);
      let rejected = false;
      try {
        perform(state, { op: 'reserve', lead, holder: 'second' }, now + MIN);
      } catch (err) {
        rejected = err instanceof RangeError && err.message.includes('reserved');
      }
      ensure(rejected, 'Reservation check failed.');
      const first = JSON.stringify(state);
      perform(state, { op: 'outcome', lead, stage: 'booked', holder: 'first' }, now + MIN);
      const result = await env.DB.batch([
        q(env, 'INSERT INTO locations(id,owner,version,state) VALUES (?,?,1,?)', id, owner, first),
        q(
          env,
          'UPDATE locations SET version=2,state=? WHERE id=? AND owner=? AND version=1',
          JSON.stringify(state),
          id,
          owner
        ),
        q(env, 'SELECT state FROM locations WHERE id=? AND owner=? AND version=2', id, owner),
        q(env, 'SELECT id FROM locations WHERE id=? AND owner=?', id, 'other-' + owner),
        q(env, 'UPDATE locations SET version=3 WHERE id=? AND owner=? AND version=1', id, owner),
        q(env, 'DELETE FROM locations WHERE id=? AND owner=?', id, owner)
      ]);
      return answer({
        ok:
          result[0].meta.changes === 1 &&
          result[1].meta.changes === 1 &&
          JSON.parse(result[2].results[0].state).leads[0].stage === 'booked' &&
          !result[3].results.length &&
          !result[4].meta.changes &&
          result[5].meta.changes === 1
      });
    }
    if (msg.check === 'database') {
      const probe = await env.DB.prepare(
        'SELECT EXISTS(SELECT 1 FROM locations LIMIT 1) AS populated'
      ).first();
      return answer({ ok: !!probe });
    }
    if (!msg.user) return answer({ error: 'Sign-in required.' }, 401);
    return answer(await command(env, msg.user, msg.command, now));
  } catch (e) {
    if (e instanceof RangeError)
      return answer({ error: e.message }, e.message.includes('newer update') ? 409 : 422);
    return answer({ error: 'Could not finish. Check the connection and refresh before retrying.' }, 503);
  }
}
export default {
  fetch: recoveryRequest,
  async scheduled(controller, env) {
    await tick(env);
  }
};
