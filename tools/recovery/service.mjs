import {
  action12,
  hoursOf,
  localParts,
  duringHours,
  weeklyReport,
  keepDays,
  isLate,
  watchList
} from '../../callback-desk/insights.js';
import { syncConnection, billing, supported } from './connect.mjs';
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
    role: row.role,
    overdue: list.filter((l) => isLate(l, now, hoursOf(state))).length,
    paused: !!state.paused,
    providers: Object.keys(state.connections || {}).length,
    issue: state.syncIssue || Object.values(state.connections || {}).find((x) => x.error)?.error || '',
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
  logicalLimit = 16000000;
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

  return packed;
}
async function expandRow(row, env) {
  if (row?.state?.startsWith('parts:')) {
    const parts = (
      await q(
        env,
        'SELECT body FROM segments WHERE location=? AND pointer=? ORDER BY part',
        row.id,
        row.state
      ).all()
    ).results;
    ensure(parts.length, 'Missing workspace segment. Refresh before retrying.');
    row.state = parts.map((x) => x.body).join('');
  }

  if (row?.state?.startsWith('gz1:')) {
    row.packedBytes = row.state.length;
    const bytes = Uint8Array.from(atob(row.state.slice(4)), (v) => v.charCodeAt(0));
    const stream = new Response(bytes).body.pipeThrough(new DecompressionStream('gzip'));
    row.state = await bounded(new Response(stream), logicalLimit);
  }
  return row;
}
const accessSQL = ' FROM locations l JOIN access_list a ON a.id=l.id WHERE l.id=? AND a.principal=?';
async function resolveTeam(env, row) {
  row.team = (
    await q(env, 'SELECT label,role,expires FROM members WHERE location=? ORDER BY label', row.id).all()
  ).results;
  return expandRow(row, env);
}
async function getRow(env, id, user) {
  const row = await q(env, 'SELECT l.*,a.role,a.label' + accessSQL, id, user).first();
  ensure(row, 'Location unavailable.');
  return resolveTeam(env, row);
}
async function snapshot(env, row, now, force = false) {
  const latest = await q(env, 'SELECT max(at) AS at FROM snapshots WHERE location=?', row.id).first();
  if (!force && latest.at && now - latest.at < DAY) return;
  await q(
    env,
    'INSERT OR IGNORE INTO snapshots(location,at,state) SELECT id,?,state FROM locations WHERE id=? AND version=?',
    now,
    row.id,
    row.version
  ).run();
  await env.DB.batch([
    q(env, 'DELETE FROM snapshots WHERE location=? AND at<?', row.id, now - 7 * DAY),
    q(env, 'DELETE FROM activity WHERE location=? AND at<?', row.id, now - 30 * DAY),
    q(
      env,
      `DELETE FROM segments WHERE location=? AND pointer NOT IN (SELECT state FROM locations WHERE id=? UNION ALL SELECT state FROM snapshots WHERE location=?)`,
      row.id,
      row.id,
      row.id
    )
  ]);
}
// Maintain non-contact query rows in the same version-guarded transaction as the snapshot.
function indexChanges(env, row, state) {
  const tag = (l) =>
    JSON.stringify([
      l.id,
      l.stage,
      l.due,
      l.first,
      l.assignee || '',
      +(l.estimatePending || l.stage === 'estimate'),
      l.stage === 'completed' ? l.invoice?.amount || 0 : 0
    ]);
  const old = new Map(JSON.parse(row.state).leads.map((l) => [l.id, tag(l)]));
  const changed = [];
  for (const l of state.leads) {
    const v = tag(l);
    if (v !== old.get(l.id)) changed.push(v);
    old.delete(l.id);
  }
  const guard = ' WHERE EXISTS(SELECT 1 FROM locations WHERE id=? AND version=?)';
  const tasks = [];
  const links = Object.values(state.connections || {});
  tasks.push(
    q(
      env,
      'INSERT OR REPLACE INTO location_status SELECT ?,?,?,?,?,?,?,?,?,?' + guard,
      row.id,
      state.name,
      state.syncAt || 0,
      state.syncIssue || links.find((x) => x.error)?.error || '',
      state.skipped || 0,
      state.busyUntil || 0,
      Number(!!state.line),
      Number(!!state.paused),
      links.length,
      hoursOf(state).delay,
      row.id,
      row.version
    )
  );
  for (let i = 0; i < changed.length; i += 2000)
    tasks.push(
      q(
        env,
        `INSERT OR REPLACE INTO inquiry_index SELECT ?,value->>0,value->>1,value->>2,value->>3,value->>4,value->>5,value->>6 FROM json_each(?)` +
          guard,
        row.id,
        '[' + changed.slice(i, i + 2000).join(',') + ']',
        row.id,
        row.version
      )
    );
  if (old.size)
    tasks.push(
      q(
        env,
        'DELETE FROM inquiry_index WHERE location=? AND id IN (SELECT value FROM json_each(?)) AND EXISTS(SELECT 1 FROM locations WHERE id=? AND version=?)',
        row.id,
        JSON.stringify([...old.keys()]),
        row.id,
        row.version
      )
    );
  return tasks;
}
async function save(env, row, state, config = row.config, extra = []) {
  const value = JSON.stringify(state),
    packed = await packState(value);
  const split = packed.length >= packedLimit,
    ptr = split ? 'parts:' + crypto.randomUUID() : packed;
  const jobs = [...extra, ...indexChanges(env, row, state)];
  if (split)
    for (let i = 0; i < packed.length; i += 900000) {
      jobs.push(
        q(
          env,
          'INSERT INTO segments SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM locations WHERE id=? AND version=?)',
          row.id,
          ptr,
          i,
          packed.slice(i, i + 900000),
          row.id,
          row.version
        )
      );
    }
  jobs.push(
    q(
      env,
      'UPDATE locations SET state=?,config=?,version=version+1 WHERE id=? AND version=?',
      ptr,
      config ?? null,
      row.id,
      row.version
    )
  );
  const result = await env.DB.batch(jobs);
  ensure(result.at(-1).meta.changes === 1, 'A newer update arrived. Refresh before retrying.');
  row.version++;
  row.state = value;
  row.config = config;
}
export { save, getRow };
function client(env, row, user, extra = {}) {
  const owner = row.owner === user;
  const state = JSON.parse(row.state);
  return {
    id: row.id,
    version: row.version,
    owner,
    state,
    role: owner ? 'owner' : row.role || 'operator',
    me: owner ? 'Owner' : row.label || 'Operator',
    team: (row.team || []).filter((x) => owner || !x.expires),
    billingReady: !!(owner && env.STRIPE_TEST_KEY?.startsWith('sk_test_') && env.STRIPE_PRICE_ID),
    shared: !!row.assistant,
    storagePercent: Math.ceil((100 * utf(row.state).length) / logicalLimit),
    hook: owner ? env.RECOVERY_URL + '/hooks/' + row.id + '/' : '',
    pushKey: env.PUSH_PUBLIC,
    ...extra
  };
}
export function alertKey(state, now) {
  const h = hoursOf(state),
    p = localParts(now, h.zone);
  if (state.paused || state.busyUntil > now || h.alerts === 'off' || (h.quiet && !duringHours(h, p)))
    return '';
  const all = h.alerts === 'all',
    friday = p.weekday === 5 && p.hour >= 15 && h.alerts !== 'urgent';
  const due = worklist(state, now).filter(
    (l) => readyNow(l, now) && (all || (h.alerts === 'urgent' && (l.urgent || isLate(l, now, h))))
  );
  const check = all ? state.leads.filter((l) => l.stage === 'review') : [];
  const stale = all
    ? watchList(state, now)
        .filter((x) => x.level)
        .map((x) => [x.l.id, x.level])
    : [];
  const issue =
    h.alerts !== 'weekly' &&
    (state.syncIssue || Object.values(state.connections || {}).find((x) => x.error)?.error);
  if (!due.length && !check.length && !stale.length && !issue && !friday) return '';
  return JSON.stringify([
    state.busyUntil,
    due.map((l) => [l.id, l.last, l.due]),
    check.map((l) => l.id),
    issue,
    stale,
    due.filter((l) => isLate(l, now, h)).map((l) => l.id),
    friday ? p.date : ''
  ]);
}
async function alertDevices(env, row, s, now) {
  const key = alertKey(s, now);
  if (!key) return;
  const mark = await digest(row.id + key);
  const devices = (
    await q(
      env,
      "SELECT * FROM devices WHERE principal IN (SELECT principal FROM access_list WHERE id=? AND role<>'viewer') AND sent_at<? ORDER BY sent_at LIMIT 32",
      row.id,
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
      await expandRow(row, env);
      let state = JSON.parse(row.state);
      const cfg = await unlock(env, row.id, row.config);
      if (state.paused) {
        await env.DB.batch([
          q(env, 'DELETE FROM snapshots WHERE location=? AND at<?', row.id, now - 7 * DAY),
          q(env, 'DELETE FROM activity WHERE location=? AND at<?', row.id, now - 30 * DAY),
          q(
            env,
            'DELETE FROM segments WHERE location=? AND pointer NOT IN (SELECT state FROM locations WHERE id=? UNION ALL SELECT state FROM snapshots WHERE location=?)',
            row.id,
            row.id,
            row.id
          )
        ]);
        continue;
      }
      if (cfg.line && now - state.syncAt >= 5 * MIN) {
        try {
          await pull(state, cfg.line, now, send);
        } catch {
          state = JSON.parse(row.state);
          state.syncIssue = 'Automatic refresh failed. Check CallRail. The last saved list is intact.';
        }
      }
      const next = Object.entries(cfg.links || {})
        .filter(([id, link]) => link.auto && now - (state.connections?.[id]?.checked || 0) >= 15 * MIN)
        .sort(([a], [b]) => state.connections[a].checked - state.connections[b].checked)[0];
      if (next) state = await syncConnection(state, next[0], next[1], now, send);
      weeklyReport(state, now);
      const h = hoursOf(state);
      if (h.daysKept) keepDays(state, now - h.daysKept * DAY);
      if (JSON.stringify(state) !== row.state) await save(env, row, state);
      await snapshot(env, row, now);
      await alertDevices(env, row, state, now);
    } catch {
      console.warn({ event: 'location_refresh_deferred' });
    }
  }
}
async function webhook(request, env, id, kind, now) {
  const row = await q(env, 'SELECT * FROM locations WHERE id=?', id).first();
  if (!row?.config) return answer({ error: 'Unavailable' }, 403);
  await expandRow(row, env);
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
        `SELECT l.id,a.role,p.name,CASE WHEN p.location IS NULL THEN l.state END AS state,
 p.sync_at AS syncAt,p.issue,p.skipped,p.busy AS busyUntil,p.connected,p.paused,p.providers,
 count(i.id) FILTER (WHERE i.stage IN ('new','retry','estimate')) AS total,
 count(i.id) FILTER (WHERE i.stage='new' OR (i.stage IN ('retry','estimate') AND i.due<=?1)) AS due,
 count(i.id) FILTER (WHERE i.stage IN ('new','retry','estimate') AND i.due+p.delay*60000<=?1) AS overdue,
 count(i.id) FILTER (WHERE i.stage='review') AS review,
 count(i.id) FILTER (WHERE i.first_at BETWEEN ?2 AND ?1 AND i.stage IN ('completed','booked')) AS booked,
 count(i.id) FILTER (WHERE i.first_at BETWEEN ?2 AND ?1 AND i.estimate=1 AND i.stage IN ('retry','review','estimate')) AS estimates,
 coalesce(sum(i.invoice) FILTER (WHERE i.first_at BETWEEN ?2 AND ?1),0) AS amount
 FROM access_list a JOIN locations l ON l.id=a.id
 LEFT JOIN location_status p ON l.id=p.location
 LEFT JOIN inquiry_index i ON l.id=i.location
 WHERE a.principal=?3 GROUP BY l.id ORDER BY l.rowid DESC LIMIT 40`,
        now,
        now - 7 * DAY,
        user
      ).all()
    ).results;
    const locations = [];
    for (const row of rows) {
      if (row.state !== null) {
        const expanded = await expandRow(row, env);
        locations.push(brief(row, JSON.parse(expanded.state), now));
      } else {
        delete row.state;
        locations.push({ ...row, paused: !!row.paused, connected: !!row.connected });
      }
    }
    return {
      locations: locations.sort(
        (a, b) => Number(!!b.issue) - Number(!!a.issue) || b.review - a.review || b.due - a.due
      )
    };
  }
  if (c.op === 'create') {
    const count = await q(env, 'SELECT count(*) AS total FROM access_list WHERE principal=?', user).first();
    ensure(count.total < 40, 'This pilot supports 40 locations per account.');
    const state = workspace(c.name);
    if (c.prefs) action12(state, { ...c.prefs, op: 'preferences' }, now);
    const row = {
      id: crypto.randomUUID(),
      owner: user,
      version: 1,
      state: JSON.stringify(state)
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
    const count = await q(env, 'SELECT count(*) AS total FROM access_list WHERE principal=?', user).first();
    ensure(count.total < 40, 'This pilot supports 40 locations per account.');
    const hash = await digest(clean(c.code));
    const joined = await q(
      env,
      `UPDATE members SET principal=?,invite=NULL,expires=NULL WHERE invite=? AND expires>? AND NOT EXISTS(SELECT 1 FROM access_list a WHERE a.id=members.location AND a.principal=?) RETURNING location`,
      user,
      hash,
      now,
      user
    ).first();
    if (joined) {
      await q(env, 'UPDATE locations SET version=version+1 WHERE id=?', joined.location).run();
      return client(env, await getRow(env, joined.location, user), user);
    }
    const row = await q(
      env,
      'UPDATE locations SET assistant=?,invite=NULL,expires=NULL,version=version+1 WHERE invite=? AND expires>? AND owner<>? AND assistant IS NULL AND NOT EXISTS(SELECT 1 FROM members WHERE location=locations.id AND principal=?) RETURNING *',
      user,
      hash,
      now,
      user,
      user
    ).first();
    ensure(row, 'Invitation expired or unavailable.');
    return client(env, await getRow(env, row.id, user), user);
  }
  if (c.op === 'load') {
    // Keep polling inexpensive. An unchanged version never crosses the D1 binding.
    const row = await q(
      env,
      'SELECT l.id,l.owner,l.assistant,l.version,a.role,a.label,CASE WHEN l.version=? THEN NULL ELSE l.state END AS state' +
        accessSQL,
      Number.isSafeInteger(c.version) ? c.version : -1,
      clean(c.id),
      user
    ).first();
    ensure(row, 'Location unavailable.');
    return row.state === null ? { unchanged: true } : client(env, await resolveTeam(env, row), user);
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
  ensure(row.role !== 'viewer', 'Read-only access. Ask the owner to change your role.');
  ensure(
    !s.paused || ['resume', 'backups', 'billing'].includes(c.op),
    'Resume this location before editing.'
  );
  if (
    [
      'spend',
      'preferences',
      'teamAdd',
      'teamRemove',
      'backups',
      'snapshot',
      'restore',
      'offboard',
      'resume',
      'integration',
      'billing'
    ].includes(c.op)
  )
    ensure(owner, 'Only the owner can manage this location.');
  const guard = ' AND EXISTS (SELECT 1 FROM locations WHERE id=? AND version=?)';
  const logChange = () =>
    q(
      env,
      'INSERT INTO activity SELECT ?,?,?,? WHERE 1' + guard,
      row.id,
      now,
      row.label,
      c.op,
      row.id,
      row.version
    );
  if (c.op === 'backups' || c.op === 'snapshot') {
    if (c.op === 'snapshot') await snapshot(env, row, now, true);
    const backups = (
      await q(
        env,
        'SELECT at FROM snapshots WHERE location=? AND at>=? ORDER BY at DESC LIMIT 40',
        row.id,
        now - 7 * DAY
      ).all()
    ).results;
    const activity = (
      await q(
        env,
        'SELECT at,actor,action FROM activity WHERE location=? ORDER BY at DESC LIMIT 30',
        row.id
      ).all()
    ).results;
    return { backups, activity };
  }
  if (c.op === 'restore') {
    ensure(
      c.confirm === true && Number.isSafeInteger(c.at) && c.at >= now - 7 * DAY,
      'Confirm a backup from the last seven days.'
    );
    const backup = await q(
      env,
      'SELECT location AS id,state FROM snapshots WHERE location=? AND at=?',
      row.id,
      c.at
    ).first();
    ensure(backup, 'Backup unavailable.');
    await snapshot(env, row, now, true);
    const data = JSON.parse((await expandRow(backup, env)).state);
    for (const key of ['leads', 'events', 'jobs', 'reports', 'spend', 'customers', 'quotes'])
      s[key] = data[key];
    for (const l of s.leads) {
      delete l.reservation;
      delete l.assignee;
    }
    s.busyUntil = 0;
    await save(env, row, s, row.config, [logChange()]);
    return client(env, row, user);
  }
  if (['offboard', 'teamAdd', 'teamRemove'].includes(c.op)) {
    const jobs = [logChange()];
    const label = clean(c.label, 40);
    let code,
      config = row.config;
    if (c.op === 'teamAdd') {
      ensure(
        /^[a-z0-9 .'-]{2,40}$/i.test(label) &&
          !['owner', 'operator', 'quickbooks', 'google ads'].includes(label.toLowerCase()) &&
          !row.team.some((x) => x.label.toLowerCase() === label.toLowerCase()),
        'Choose a unique team name.'
      );
      ensure(
        ['operator', 'viewer'].includes(c.role) && row.team.length < 30,
        'Check role or remove a pending invitation.'
      );
      code = secret();
      jobs.push(
        q(
          env,
          'INSERT INTO members(location,label,role,invite,expires) SELECT ?,?,?,?,? WHERE 1' + guard,
          row.id,
          label,
          c.role,
          await digest(code),
          now + 30 * MIN,
          row.id,
          row.version
        )
      );
    } else if (c.op === 'teamRemove') {
      ensure(
        row.team.some((x) => x.label === label),
        'Choose a team member.'
      );
      jobs.push(
        q(env, 'DELETE FROM members WHERE location=? AND label=?' + guard, row.id, label, row.id, row.version)
      );
      for (const l of s.leads) if (l.assignee === label) delete l.assignee;
    } else {
      ensure(c.confirm === s.name, 'Type the location name to confirm.');
      const cfg = await unlock(env, row.id, row.config);
      config = await seal(env, row.id, { billing: cfg.billing });
      jobs.push(
        q(env, 'DELETE FROM members WHERE location=?' + guard, row.id, row.id, row.version),
        q(
          env,
          'UPDATE locations SET invite=NULL,expires=NULL,assistant=NULL WHERE id=? AND version=?',
          row.id,
          row.version
        )
      );
      Object.assign(s, {
        paused: true,
        connections: {},
        availability: [],
        line: '',
        feed: false,
        webhook: false,
        ai: false,
        syncAt: 0,
        syncIssue: '',
        busyUntil: 0
      });
      for (const l of s.leads) {
        delete l.assignee;
        delete l.reservation;
      }
    }
    await save(env, row, s, config, jobs);
    return client(env, await getRow(env, row.id, user), user, { code });
  }
  if (c.op === 'resume') {
    s.paused = false;
    await save(env, row, s, row.config, [logChange()]);
    return client(env, row, user);
  }
  if (c.op === 'integration' || c.op === 'billing') {
    const cfg = await unlock(env, row.id, row.config);
    let state = s,
      redirect;
    if (c.op === 'billing') {
      redirect = await billing(env, row, c, cfg, s, send);
    } else {
      const id = c.provider;
      ensure(supported.includes(id), 'Choose a supported connection.');
      cfg.links ??= {};
      s.connections ??= {};
      if (c.mode === 'remove') {
        delete cfg.links[id];
        delete s.connections[id];
        if (id === 'calendar') s.availability = [];
      } else {
        const link =
          c.mode === 'connect'
            ? {
                account: clean(c.account),
                token: clean(c.token, 3600),
                key: clean(c.key, 500),
                scope: clean(c.scope),
                auto: c.auto === true
              }
            : cfg.links[id];
        ensure(link?.token && link.token.length > 8, 'Connect a valid read-only account first.');
        state = await syncConnection(s, id, link, now, send);
        if (c.mode === 'connect') ensure(!state.connections[id].error, state.connections[id].error);
        cfg.links[id] = link;
      }
    }
    await save(env, row, state, await seal(env, row.id, cfg), [logChange()]);
    return client(env, row, user, { redirect });
  }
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
    return client(env, await resolveTeam(env, updated), user, { code });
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
    if (c.op === 'assign' && c.assignee)
      ensure(
        [
          'Owner',
          ...(row.assistant ? ['Operator'] : []),
          ...row.team.filter((x) => !x.expires && x.role !== 'viewer').map((x) => x.label)
        ].includes(c.assignee),
        'Choose an active team member.'
      );
    action12(s, { ...c, holder }, now, row.label);
  }
  await save(env, row, s, row.config, [logChange()]);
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
        ...indexChanges(env, { id, version: 2, state: JSON.stringify(workspace('Probe')) }, state),
        q(
          env,
          "SELECT count(*) AS booked FROM inquiry_index i JOIN access_list a ON a.id=i.location WHERE i.location=? AND a.principal=? AND stage='booked'",
          id,
          owner
        ),
        q(env, 'DELETE FROM inquiry_index WHERE location=?', id),
        q(env, 'DELETE FROM location_status WHERE location=?', id),
        q(env, 'DELETE FROM locations WHERE id=? AND owner=?', id, owner)
      ]);
      return answer({
        ok:
          result[0].meta.changes === 1 &&
          result[1].meta.changes === 1 &&
          JSON.parse(result[2].results[0].state).leads[0].stage === 'booked' &&
          !result[3].results.length &&
          !result[4].meta.changes &&
          result.at(-4).results[0].booked === 1 &&
          result.at(-3).meta.changes === 1 &&
          result.at(-2).meta.changes === 1 &&
          result.at(-1).meta.changes === 1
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
