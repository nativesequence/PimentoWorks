import {
  MIN,
  DAY,
  isMiss,
  latestAttempt,
  readyNow,
  openLead,
  clean,
  ensure,
  perform,
  totals
} from './recovery-core.js';
export {
  hoursOf,
  localParts,
  duringHours,
  nextOpening,
  insights,
  watchList,
  action12,
  lostReasons,
  dailySummary,
  weeklyReport,
  keepDays,
  captureFields,
  isLate,
  setup
};
const lostReasons = [
  'Price',
  'Availability',
  'Competitor',
  'Outside service area',
  'No response',
  'Changed plans',
  'Other',
  'Unknown'
];
const setup = {
  zone: 'America/New_York',
  start: '08:00',
  end: '17:00',
  days: [1, 2, 3, 4, 5],
  holidays: [],
  delay: 60,
  margin: null,
  daysKept: 0,
  alerts: 'all',
  quiet: false
};
const hoursOf = (s) => ({ ...setup, ...s.prefs });
const zones = new Map();
function localParts(at, zone) {
  if (!zones.has(zone))
    zones.set(
      zone,
      new Intl.DateTimeFormat('en-US', {
        timeZone: zone,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
      })
    );
  const p = Object.fromEntries(
    zones
      .get(zone)
      .formatToParts(at)
      .map((x) => [x.type, x.value])
  );
  return {
    date: [p.year, p.month, p.day].join('-'),
    weekday: new Date(Date.UTC(+p.year, +p.month - 1, +p.day)).getUTCDay(),
    hour: +p.hour,
    time: p.hour + ':' + p.minute
  };
}
function duringHours(h, p) {
  return h.days.includes(p.weekday) && !h.holidays.includes(p.date) && p.time >= h.start && p.time < h.end;
}
function nextOpening(s, now) {
  const h = hoursOf(s);
  for (let t = Math.ceil(now / (15 * MIN)) * 15 * MIN; t < now + 15 * DAY; t += 15 * MIN) {
    if (
      duringHours(h, localParts(t, h.zone)) &&
      !(s.availability || []).some((b) => b.start < t + 15 * MIN && b.end > t)
    )
      return t;
  }
  return null;
}
function isLate(l, now, h) {
  return readyNow(l, now) && now >= l.due + h.delay * MIN;
}
function watchList(s, now) {
  const list = [];
  for (const l of s.leads) {
    if (!(l.estimatePending || l.stage === 'estimate') || !['estimate', 'review', 'retry'].includes(l.stage))
      continue;
    const since = Math.max(
      l.quotedAt || l.history.find((x) => x.what.startsWith('Estimate out'))?.at || l.last,
      latestAttempt(l),
      l.last
    );
    const days = Math.floor((now - since) / DAY);
    list.push({ l, days, since, level: days >= 14 ? 14 : days >= 7 ? 7 : days >= 2 ? 2 : 0 });
  }
  return list.sort((a, b) => b.level - a.level || b.l.amount - a.l.amount || a.since - b.since);
}
function insights(s, now, days = 7) {
  const t = totals(s, now, days),
    prior = totals(s, now - days * DAY - 1, days),
    h = hoursOf(s);
  const heat = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => []));
  const late = s.leads.filter((l) => isLate(l, now, h));
  const watch = watchList(s, now);
  let outside = 0;
  const byId = new Map(s.leads.map((l) => [l.id, l]));
  for (const ev of s.events) {
    if (!isMiss(ev) || ev.at < now - days * DAY || ev.at > now) continue;
    const p = localParts(ev.at, h.zone);
    heat[p.weekday][p.hour].push({ at: ev.at, l: byId.get(ev.lead) });
    if (!duringHours(h, p)) outside++;
  }
  const losses = new Map(),
    sources = new Map();
  const source = (name) => {
    const key = name.trim().toLowerCase();
    if (!sources.has(key))
      sources.set(key, { name, leads: [], spend: null, booked: 0, invoiced: 0, received: null });
    return sources.get(key);
  };
  const missed = t.missedInquiries.filter((l) => l.stage !== 'excluded');
  const firstAttempts = t.window.filter((l) => l.firstAttempt >= l.first);
  const follow = t.window.filter((l) => l.stage !== 'excluded');
  const complete = follow.filter((l) => l.name && l.phone && l.service && l.source);
  const recent = t.window.filter((l) => !['excluded', 'review'].includes(l.stage) && l.due <= now);
  const parts = [
    [
      'Callback coverage',
      25,
      missed.filter((l) => l.attempts && !t.unresolved.includes(l)).length,
      missed.length
    ],
    [
      'Within 15 minutes',
      20,
      firstAttempts.filter((l) => l.firstAttempt - l.first <= 15 * MIN).length,
      firstAttempts.length
    ],
    ['Resolved due inquiries', 20, recent.filter((l) => !openLead(l)).length, recent.length],
    ['Estimates under 48h', 15, watch.filter((x) => !x.level).length, watch.length],
    ['Linked bookings', 10, t.booked.filter((l) => l.job).length, t.booked.length],
    ['Complete records', 10, complete.length, follow.length]
  ];
  const weight = parts.reduce((n, [, w, , d]) => n + (d ? w : 0), 0);
  const score = weight
    ? Math.round((100 * parts.reduce((n, [, w, v, d]) => n + (d ? (w * v) / d : 0), 0)) / weight)
    : null;
  let collected = 0,
    paidCount = 0,
    verified = 0;
  const recovered = [],
    afterAttempt = [];
  for (const l of t.window) {
    const item = source(l.source || 'Unknown');
    item.leads.push(l);
    if (['declined', 'canceled'].includes(l.stage)) {
      const why = l.lostReason || 'Unknown';
      if (!losses.has(why)) losses.set(why, []);
      losses.get(why).push(l);
    }
    if (!['booked', 'completed'].includes(l.stage)) continue;
    item.booked++;
    if (l.misses && l.firstAttempt && l.bookedAt >= l.firstAttempt) afterAttempt.push(l);
    if (l.recovery?.confirmed && l.misses) recovered.push(l);
    if (l.stage !== 'completed') continue;
    item.invoiced += l.invoice?.amount || 0;
    const payment = l.payment;
    if (
      !payment ||
      payment.invoice !== (l.invoice?.id || '') ||
      payment.amount > (l.invoice?.amount ?? l.amount)
    )
      continue;
    item.received = (item.received || 0) + payment.amount;
    collected += payment.amount;
    paidCount++;
    if (payment.by === 'QuickBooks') verified += payment.amount;
  }
  for (const row of s.spend || []) {
    if (row.at < now - days * DAY || row.at > now) continue;
    const item = source(row.source);
    item.spend = (item.spend || 0) + row.amount;
  }
  for (const r of sources.values())
    r.roi =
      r.spend && r.received !== null && h.margin !== null
        ? Math.round((((r.received * h.margin) / 100 - r.spend) / r.spend) * 100)
        : null;
  return {
    h,
    t,
    prior,
    score,
    weight,
    parts,
    heat,
    outside,
    late,
    watch,
    losses: [...losses],
    sources: [...sources.values()],
    collected,
    verified,
    paidCount,
    recovered,
    afterAttempt
  };
}
function dailySummary(s, now) {
  const v = insights(s, now);
  return {
    at: now,
    missed: v.t.missed,
    booked: v.t.booked.length,
    unresolved: v.t.unresolved.length,
    invoiced: v.t.invoiced,
    received: v.paidCount ? v.collected : null,
    score: v.score,
    overdue: v.late.length,
    stale: v.watch.filter((x) => x.level).length,
    recovered: v.recovered.length
  };
}
function weeklyReport(s, now) {
  const h = hoursOf(s),
    p = localParts(now, h.zone);
  if (p.weekday !== 5 || p.hour < 15 || s.reports?.[0]?.date === p.date) return false;
  s.reports = [{ date: p.date, ...dailySummary(s, now) }, ...(s.reports || [])].slice(0, 52);
  return true;
}
function keepDays(s, cut) {
  const active = new Set();
  s.leads = s.leads.filter((l) => {
    const retain =
      !['completed', 'canceled', 'declined', 'excluded', 'handled'].includes(l.stage) ||
      l.last >= cut ||
      l.history.some((h) => h.at >= cut);
    if (retain) active.add(l.id);
    return retain;
  });
  const keepJobs = new Set(s.leads.flatMap((l) => [l.job, ...(l.options || [])]));
  s.jobs = s.jobs.filter((j) => keepJobs.has(j.id) || j.updated >= cut);
  s.events = s.events.filter((ev) => ev.at >= cut || active.has(ev.lead));
  s.customers = s.customers?.filter((c) => c.at >= cut);
  s.quotes = s.quotes?.filter((q) => q.at >= cut);
  s.spend = s.spend?.filter((r) => r.at >= cut);
  s.reports = s.reports?.filter((r) => r.at >= cut);
}
function action12(s, c, now, actor = 'Owner') {
  const l = s.leads.find((x) => x.id === c.lead);
  const note = clean(c.note, 560);
  const change = (what) => l.history.unshift({ at: now, what, by: actor, note });
  if (c.op === 'preferences') {
    const h = { ...hoursOf(s) };
    for (const k of Object.keys(setup)) if (c[k] !== undefined) h[k] = c[k];
    ensure(typeof h.zone === 'string' && h.zone.length < 64, 'Choose a valid time zone.');
    try {
      localParts(now, h.zone);
    } catch {
      ensure(false, 'Choose a valid time zone.');
    }
    ensure(
      [h.start, h.end].every((x) => /^([01]\d|2[0-3]):(00|15|30|45)$/.test(x)) && h.start < h.end,
      'Enter daytime hours in 15-minute increments.'
    );
    ensure(
      Array.isArray(h.days) &&
        h.days.length > 0 &&
        h.days.length <= 7 &&
        h.days.every((x) => Number.isInteger(x) && x >= 0 && x < 7),
      'Choose open days.'
    );
    ensure(
      Array.isArray(h.holidays) &&
        h.holidays.length <= 100 &&
        h.holidays.every(
          (x) =>
            /^\d{4}-\d\d-\d\d$/.test(x) &&
            Number.isFinite(Date.parse(x)) &&
            new Date(x).toISOString().startsWith(x)
        ),
      'Enter holiday dates as YYYY-MM-DD.'
    );
    ensure(
      h.margin === null || (Number.isInteger(h.margin) && h.margin >= 0 && h.margin <= 100),
      'Enter a margin from 0 to 100 percent.'
    );
    ensure(
      [15, 30, 60, 120, 240].includes(h.delay) &&
        [0, 30, 60, 90, 180, 365].includes(h.daysKept) &&
        ['all', 'urgent', 'weekly', 'off'].includes(h.alerts) &&
        typeof h.quiet === 'boolean',
      'Check alert and retention settings.'
    );
    s.prefs = h;
    return;
  }
  if (c.op === 'assign') {
    ensure(l && (openLead(l) || l.stage === 'review'), 'Choose an open inquiry.');
    l.assignee = clean(c.assignee, 60);
    change(l.assignee ? 'Assigned to ' + l.assignee : 'Assignment cleared');
    return;
  }
  if (c.op === 'spend') {
    const name = clean(c.source, 80),
      amount = c.amount;
    ensure(
      name &&
        Number.isSafeInteger(amount) &&
        amount >= 0 &&
        amount <= 1e9 &&
        Number.isSafeInteger(c.at) &&
        c.at <= now &&
        c.at > 946684800000,
      'Check the source, date and amount.'
    );
    const date = localParts(c.at, hoursOf(s).zone).date;
    s.spend = (s.spend || []).filter(
      (r) => !(r.source.toLowerCase() === name.toLowerCase() && r.date === date && r.by !== 'Google Ads')
    );
    ensure(
      !s.spend.some(
        (r) => r.date === date && r.source.toLowerCase() === name.toLowerCase() && r.by === 'Google Ads'
      ),
      'This day already has connected ad spend.'
    );
    if (!c.remove) s.spend.push({ source: name, amount, at: c.at, date, by: actor });
    return;
  }
  if (c.op === 'evidence') {
    ensure(l && ['completed', 'booked'].includes(l.stage), 'Choose booked or completed work.');
    if (c.confirm) ensure(l.misses && note, 'Describe how the callback led to this booking.');
    if (c.amount !== undefined) {
      ensure(
        l.stage === 'completed' &&
          Number.isSafeInteger(c.amount) &&
          c.amount >= 0 &&
          c.amount <= (l.invoice?.amount ?? l.amount),
        'Check the collected amount against the job amount.'
      );
      ensure(l.payment?.by !== 'QuickBooks', 'Reconcile this payment in QuickBooks first.');
      l.payment = { at: now, amount: c.amount, by: actor, invoice: l.invoice?.id || '' };
    }
    l.recovery = { at: now, confirmed: !!c.confirm, by: actor };
    change(c.confirm ? 'Recovery confirmed' : 'Evidence updated');
    return;
  }
  if (c.op === 'outcome' && c.lostReason) ensure(lostReasons.includes(c.lostReason), 'Choose a loss reason.');
  if (c.op === 'busy' && c.minutes) s.busySince = now;
  if (c.op === 'quote') {
    const q = s.quotes?.find((x) => x.id === c.idQuote);
    ensure(
      q && l && q.phone === l.phone && openLead(l) && !s.leads.some((x) => x.quote === q.id) && c.confirm,
      'Confirm a matching open inquiry.'
    );
    perform(
      s,
      {
        op: 'outcome',
        lead: l.id,
        stage: 'estimate',
        amount: q.amount,
        due: Math.max(now, q.at + 2 * DAY),
        holder: c.holder,
        note: 'Linked ' + q.id
      },
      now,
      actor
    );
    l.quotedAt = q.at;
    l.quote = q.id;
    return;
  }
  perform(s, c, now, actor);
  if (c.op === 'outcome') {
    if (c.stage === 'estimate') l.quotedAt = now;
    if (c.stage === 'booked') l.bookedAt = now;
    if (['declined', 'canceled'].includes(c.stage)) l.lostReason = c.lostReason || 'Unknown';
  }
}
function captureFields(raw) {
  const text = String(raw).slice(0, 10000);
  const numbers = [
    ...new Set(
      [
        ...text.matchAll(/(?<!\d)(?:\+?1[ .-]*)?\(?([2-9]\d{2})\)?[ .-]*([2-9]\d{2})[ .-]*(\d{4})(?!\d)/g)
      ].map((m) => m[1] + m[2] + m[3])
    )
  ];
  const name =
    text
      .match(
        /(?:this is|my name is|caller[: ]+|name:|call back|call)\s*([a-zA-Z'-]{2,24}(?: [A-Z][a-z'-]+)?)/i
      )?.[1]
      ?.replace(/\s+(?:at|for|tomorrow|about|on|my|to|and|from)$/i, '') || '';
  const service =
    text.match(/\b(?:about|need help with|need|service:|regarding)\s+([^,.!\n]{2,90})/i)?.[1] || '';
  return { numbers, name, service, note: clean(text, 560) };
}
