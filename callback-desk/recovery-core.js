// Shared by the in-memory practice workspace and the authenticated recovery service.
export const MIN = 60000,
  DAY = 86400000;
export const stages = {
  new: 'New inquiry',
  retry: 'Try again',
  estimate: 'Estimate out',
  review: 'Check first',
  booked: 'Booked',
  completed: 'Completed',
  declined: 'Declined',
  handled: 'Already handled',
  excluded: 'Not a lead',
  canceled: 'Canceled'
};
export const openLead = (l) => ['new', 'retry', 'estimate'].includes(l.stage);
export function ensure(ok, reason) {
  if (!ok) throw new RangeError(reason);
}
export function clean(v, n = 120) {
  return String(v ?? '')
    .replace(/[\u0000-\u001f]+/g, ' ')
    .trim()
    .slice(0, n);
}
export function digitsOf(v) {
  ensure(/^[+\d(). -]+$/.test(String(v ?? '')), 'Invalid phone number.');
  const p = String(v ?? '')
    .replace(/\D/g, '')
    .replace(/^1(?=\d{10}$)/, '');
  ensure(/^[2-9]\d{2}[2-9]\d{6}$/.test(p), 'Enter a US phone number with area code.');
  return p;
}
const norm = (s) => clean(s).toLowerCase().replace(/\s+/g, ' ');
const clash = (a, b) => !!(a && b && norm(a) !== norm(b));
const dateOK = (t, now) => Number.isSafeInteger(t) && t > 946684800000 && t <= now + MIN;
function money(n) {
  ensure(Number.isSafeInteger(n) && n >= 0 && n <= 1000000000, 'Enter a valid amount in cents.');
  return n;
}
export function workspace(name) {
  const label = clean(name, 64);
  ensure(label, 'Enter a business name.');
  return { name: label, leads: [], events: [], jobs: [], busyUntil: 0, syncAt: 0, syncIssue: '', skipped: 0 };
}
function log(l, at, what, by, note = '') {
  l.history.unshift({ at, what, by, note: clean(note, 560) });
}
export const readyNow = (l, now) => openLead(l) && (l.stage === 'new' || l.due <= now);
export function priority(l, now) {
  if (!openLead(l)) return -10;
  if (l.due > now && l.stage !== 'new') return -1;
  return (
    (l.urgent ? 100 : 0) +
    (l.misses > 1 ? 45 : 0) +
    (l.due <= now ? 30 : 0) +
    (l.stage === 'estimate' ? 5 : 0)
  );
}
export function worklist(s, now) {
  return s.leads.filter(openLead).sort((a, b) => priority(b, now) - priority(a, now) || a.due - b.due);
}
export const isMiss = (event) => event.kind === 'missed' || event.kind === 'voicemail';
export const held = (lead, now) => lead.reservation?.until > now;
export function latestAttempt(lead) {
  return lead.history.reduce(
    (at, h) => (/Callback attempted|^Return call detected/.test(h.what) ? Math.max(at, h.at) : at),
    lead.lastAttempt || 0
  );
}
// Calls belong to their actual event dates. Inquiry cohorts and revenue use first contact.
export function missedPeriod(s, start, end) {
  const latest = new Map(),
    counts = new Map();
  let missed = 0;
  for (const ev of s.events) {
    if (!isMiss(ev) || ev.at < start || ev.at >= end) continue;
    missed++;
    latest.set(ev.lead, Math.max(latest.get(ev.lead) || 0, ev.at));
    counts.set(ev.lead, (counts.get(ev.lead) || 0) + 1);
  }
  const inquiries = s.leads.filter((l) => latest.has(l.id));
  const unresolved = inquiries.filter(
    (l) => (openLead(l) || l.stage === 'review') && latestAttempt(l) < latest.get(l.id)
  );
  return { missed, latest, counts, inquiries, unresolved };
}
export function totals(s, now, days = 7) {
  const window = s.leads.filter((l) => l.first >= now - days * DAY && l.first <= now);
  const qualified = window.filter(
    (l) => l.qualified || ['booked', 'completed', 'estimate'].includes(l.stage)
  );
  const { missed, inquiries: missedInquiries, unresolved } = missedPeriod(s, now - days * DAY, now + 1);
  const booked = window.filter((l) => ['booked', 'completed'].includes(l.stage));
  const estimates = window.filter(
    (l) => l.stage === 'estimate' || (l.estimatePending && ['retry', 'review'].includes(l.stage))
  );
  const done = booked.filter((l) => l.stage === 'completed');
  const sum = (a, f) => a.reduce((n, l) => n + f(l), 0);
  return {
    window,
    booked,
    done,
    qualified,
    unresolved,
    missed,
    missedInquiries,
    attempted: window.filter((l) => l.attempts),
    estimates,
    invoiced: sum(done, (l) => l.invoice?.amount || 0),
    reported: sum(done, (l) => (l.invoice ? 0 : l.amount || 0)),
    signed: sum(done, (l) => (l.invoice?.source === 'Dispatch feed' ? l.invoice.amount : 0)),
    outstanding: sum(estimates, (l) => l.amount || 0)
  };
}
function checkFirst(l, at, reason, by) {
  if (!openLead(l) && l.stage !== 'review') return;
  delete l.reservation;
  l.stage = 'review';
  l.reason = reason;
  log(l, at, reason, by);
}
// Index only the current batch. Do not retain customer records between requests.
function bucket(map, key) {
  if (!map.has(key)) map.set(key, []);
  return map.get(key);
}
const channel = (id) =>
  id.startsWith('file:') ? 'file' : id.startsWith('cr:') ? 'cr' : id.startsWith('tw:') ? 'tw' : '';
const slot = (e) =>
  [e.phone, e.at, e.kind === 'outbound' ? 'out' : e.kind === 'form' ? 'form' : 'in'].join(':');
function indexEvent(index, event) {
  index.ids.set(event.id, event);
  if (channel(event.id)) index.slots.set(channel(event.id) + slot(event), event);
  bucket(index.history, event.phone).push(event);
}
function buildIndex(s) {
  const index = { ids: new Map(), slots: new Map(), history: new Map(), leads: new Map(), phones: new Map() };
  for (const l of s.leads) {
    index.leads.set(l.id, l);
    bucket(index.phones, l.phone).push(l);
  }
  for (const e of s.events) indexEvent(index, e);
  return index;
}
export function addBatch(s, rows, now, by) {
  const index = buildIndex(s);
  for (const row of rows) addEvent(s, row, now, by, index);
}
export function addEvent(s, row, now, by = 'Owner', index = buildIndex(s)) {
  const phone = digitsOf(row.phone),
    at = row.at ?? now;
  ensure(dateOK(at, now), 'Check the call date and time.');
  const kind = row.kind || 'missed';
  ensure(['missed', 'voicemail', 'answered', 'outbound', 'form'].includes(kind), 'Unknown call type.');
  const id = clean(row.id, 135) || crypto.randomUUID();
  const source = channel(id);
  const old =
    index.ids.get(id) ||
    (source &&
      kind !== 'form' &&
      kind !== 'outbound' &&
      index.history.get(phone)?.find((ev) => !channel(ev.id) && isMiss(ev) && ev.at === at)) ||
    (source &&
      ['file', 'cr', 'tw']
        .filter((k) => k !== source)
        .map((k) => index.slots.get(k + slot({ phone, at, kind })))
        .find(Boolean)) ||
    (source === 'file' && index.slots.get('file' + slot({ phone, at, kind })));
  const leads = bucket(index.phones, phone);
  const history = bucket(index.history, phone);
  const summary = clean(row.summary, 560);
  if (old) {
    ensure(old.phone === phone, 'Conflicting provider ID. Check the call log.');
    const hit = index.leads.get(old.lead);
    if (hit && summary && at >= hit.last) {
      hit.summary = summary;
      hit.urgent = hit.urgent || urgentWords(summary);
    }
    if (hit && isMiss(old) && kind === 'answered') {
      hit.misses = Math.max(0, hit.misses - 1);
      if (old.kind === 'voicemail' && old.at === hit.last) delete hit.summary;
      hit.voicemail = history.some((e) => e !== old && e.lead === hit.id && e.kind === 'voicemail');
      checkFirst(hit, at, 'Call status changed. Confirm the outcome.', by);
      old.kind = kind;
    }
    if (hit && old.kind === 'answered' && isMiss({ kind })) {
      old.kind = kind;
      hit.misses++;
      hit.voicemail ||= kind === 'voicemail';
      checkFirst(hit, now, 'Call corrected to missed. Confirm whether a callback is needed.', by);
    }
    if (!hit && old.kind === 'answered' && ['missed', 'voicemail'].includes(kind)) {
      s.events = s.events.filter((x) => x !== old);
      Object.assign(index, buildIndex(s));
      return addEvent(s, row, now, by, index);
    }
    if (hit && kind === 'voicemail' && old.kind === 'missed') {
      hit.voicemail = true;
      old.kind = kind;
    }
    return hit;
  }
  const name = clean(row.name, 70),
    service = clean(row.service, 90);
  const related = leads
    .filter((l) => l.phone === phone && l.first <= at && at - l.last < 7 * DAY)
    .sort((a, b) => b.last - a.last);
  let lead = related.find((l) => openLead(l) || l.stage === 'review');
  if (kind === 'outbound' || kind === 'answered') {
    if (lead && at >= lead.last) {
      if (kind === 'outbound') {
        lead.attempts++;
        lead.lastAttempt = Math.max(lead.lastAttempt || 0, at);
        lead.firstAttempt = Math.min(lead.firstAttempt ?? at, at);
      }
      checkFirst(
        lead,
        at,
        kind === 'outbound'
          ? 'Return call detected. Confirm what happened.'
          : 'A later call was answered. Check for a booking.',
        by
      );
    }
  } else {
    const prior = leads.find(
      (l) =>
        l.phone === phone &&
        Math.abs(l.first - at) < DAY &&
        (openLead(l) || l.stage === 'review') &&
        !clash(l.name, name) &&
        !clash(l.service, service)
    );
    if (prior) {
      lead = prior;
      lead.last = Math.max(at, lead.last);
      lead.first = Math.min(at, lead.first);
      lead.name ||= name;
      lead.service ||= service;
      if (
        !lead.scheduled &&
        ['retry', 'estimate'].includes(lead.stage) &&
        at > Math.max(lead.lastAttempt || 0, lead.history[0]?.at || 0)
      ) {
        lead.due = Math.min(lead.due, at);
      }
    } else {
      lead = {
        id: crypto.randomUUID(),
        phone,
        name,
        service,
        first: at,
        last: at,
        due: at + 15 * MIN,
        source: clean(row.source, 80) || 'Personal phone',
        stage: 'new',
        urgent: false,
        history: [],
        misses: 0,
        attempts: 0,
        amount: 0
      };
      s.leads.unshift(lead);
      leads.unshift(lead);
      index.leads.set(lead.id, lead);
      if (leads.some((l) => l !== lead && l.phone === phone && Math.abs(l.last - at) < DAY))
        checkFirst(lead, at, 'This number has another inquiry. Check before calling.', by);
      else if (
        history.some(
          (e) =>
            e.phone === phone &&
            e.at >= at &&
            e.at - at < 7 * DAY &&
            ['answered', 'outbound'].includes(e.kind)
        )
      )
        checkFirst(lead, at, 'Later call activity found. Check before calling.', by);
      else if (leads.some((l) => l !== lead && l.phone === phone && l.stage === 'booked'))
        checkFirst(lead, at, 'An active booking shares this number. Check the request.', by);
      else if (now - at > DAY) checkFirst(lead, now, 'Older inquiry. Confirm current need.', by);
    }
    if (kind !== 'form') lead.misses++;
    if (kind === 'voicemail') lead.voicemail = true;
    if (summary && at >= lead.last) lead.summary = summary;
    lead.urgent = lead.urgent || !!row.urgent || urgentWords([service, summary, row.note].join(' '));
    log(
      lead,
      at,
      { missed: 'Missed call', voicemail: 'Voicemail', form: 'Website inquiry' }[kind],
      by,
      row.note
    );
  }
  const event = { phone, at, id, kind, lead: lead?.id };
  s.events.push(event);
  indexEvent(index, event);
  return lead;
}
const urgentWords = (s) =>
  /\b(urgent|emergency|burst|flood(?:ing|ed)?|no heat|leak(?:ing)?|no cooling|asap)\b/i.test(s);
function bindJob(s, l, j, now, index) {
  ensure(
    index ? !index.linked.has(j.id) : !s.leads.some((x) => x !== l && x.job === j.id),
    'That job is already linked.'
  );
  ensure(!l.job || l.job === j.id, 'An existing job is linked. Review the dispatch record.');
  index?.linked.add(j.id);
  delete l.reservation;
  delete l.scheduled;
  delete l.previousStage;
  l.job = j.id;
  l.estimatePending = false;
  l.stage = j.status;
  if (j.status !== 'canceled') l.bookedAt = j.at;
  l.reason = '';
  l.invoice = null;
  if (j.status === 'completed' && j.invoice) {
    ensure(
      index ? !index.invoices.has(j.invoice) : !s.leads.some((x) => x !== l && x.invoice?.id === j.invoice),
      'Invoice already linked to another job.'
    );
    index?.invoices.add(j.invoice);
    l.invoice = { id: j.invoice, amount: j.amount, source: j.source };
  }
  l.amount = 0;
  log(l, now, 'Job ' + j.id + ' · ' + stages[l.stage], j.source);
}
export function dispatchJob(s, row, now, source) {
  const id = clean(row.id, 90),
    phone = digitsOf(row.phone),
    status = row.status;
  ensure(
    id && ['booked', 'completed', 'canceled'].includes(status),
    'Use a job ID and a booked, completed or canceled status.'
  );
  ensure(
    dateOK(row.at, now) && dateOK(row.updated, now) && row.updated >= row.at,
    'Check the job creation and update times.'
  );
  const j = {
    id,
    phone,
    status,
    name: clean(row.name, 70),
    service: clean(row.service, 90),
    at: row.at,
    updated: row.updated,
    invoice: clean(row.invoice, 80),
    amount: money(row.amount ?? 0),
    source
  };
  const old = s.jobs.find((x) => x.id === id);
  if (old) {
    ensure(old.phone === phone, 'Job number belongs to another customer.');
    if (old.updated > j.updated) return;
    if (old.updated === j.updated) {
      ensure(
        old.status === status && old.invoice === j.invoice && old.amount === j.amount,
        'The same job has two versions. Update the timestamp.'
      );
      return;
    }
    ensure(!(old.status === 'canceled' && status !== 'canceled'), 'Create a new job for a canceled booking.');
    ensure(
      !(old.status === 'completed' && status === 'booked'),
      'Review the completed job before rescheduling.'
    );
  }
  const linked = s.leads.find((l) => l.job === id);
  if (linked) {
    if (linked.stage !== 'canceled' || status === 'canceled') bindJob(s, linked, j, now);
    else log(linked, now, 'New job status conflicts with cancellation. Check dispatch.', source);
  }
  s.jobs = s.jobs.filter((x) => x.id !== id);
  s.jobs.push(j);
}
export function matchJobs(s, now) {
  const index = {
    linked: new Set(s.leads.map((l) => l.job).filter(Boolean)),
    invoices: new Set(s.leads.map((l) => l.invoice?.id).filter(Boolean))
  };
  const free = new Map(),
    candidates = new Map(),
    pairs = [];
  for (const j of s.jobs) if (!index.linked.has(j.id)) bucket(free, j.phone).push(j);
  for (const l of s.leads) {
    if (l.job || ['canceled', 'excluded', 'declined', 'handled'].includes(l.stage)) continue;
    const possible = (free.get(l.phone) || []).filter(
      (j) => j.at >= l.first - 7 * DAY && j.at <= l.last + 7 * DAY && !l.dismissed?.includes(j.id)
    );
    for (const j of possible) candidates.set(j.id, (candidates.get(j.id) || 0) + 1);
    pairs.push({ l, possible });
  }
  for (const { l, possible } of pairs) {
    l.options = possible.map((j) => j.id);
    if (!possible.length) continue;
    const j = possible[0];
    const unique = possible.length === 1 && candidates.get(j.id) === 1;
    if (
      unique &&
      j.at >= l.last &&
      j.name &&
      j.service &&
      norm(j.name) === norm(l.name) &&
      norm(j.service) === norm(l.service)
    ) {
      if ((l.previousStage || l.stage) !== 'completed' || j.status !== 'booked') {
        bindJob(s, l, j, now, index);
        continue;
      }
    }
    if (['booked', 'completed'].includes(l.stage)) {
      l.previousStage = l.stage;
      l.stage = 'review';
      checkFirst(l, now, 'Possible dispatch change. Confirm the original outcome.', 'Dispatch');
    } else if (l.stage !== 'review')
      checkFirst(l, now, 'Possible job match. Confirm before calling.', 'Dispatch');
  }
}
export function perform(s, c, now, actor = 'Owner') {
  if (c.op === 'reserve' || c.op === 'release') {
    const l = s.leads.find((x) => x.id === c.lead);
    ensure(l && c.holder, 'Refresh this inquiry first.');
    ensure(
      !held(l, now) || l.reservation.holder === c.holder,
      'Another dispatcher has reserved this callback.'
    );
    if (c.op === 'release') {
      delete l.reservation;
      return;
    }
    ensure(readyNow(l, now), 'This callback is no longer due. Check the schedule and bookings.');
    ensure(
      !s.leads.some((x) => x !== l && x.phone === l.phone && held(x, now)),
      'This number is already reserved.'
    );
    l.reservation = { holder: c.holder, by: actor, until: now + 10 * MIN };
  } else if (c.op === 'schedule') {
    const l = s.leads.find((x) => x.id === c.lead);
    ensure(l && openLead(l), 'Check the current booking status first.');
    ensure(
      !held(l, now) || l.reservation.holder === c.holder,
      'Another dispatcher has reserved this callback.'
    );
    ensure(
      Number.isSafeInteger(c.due) && c.due > now && c.due <= now + 365 * DAY,
      'Choose a future time within one year.'
    );
    delete l.reservation;
    l.due = c.due;
    l.scheduled = true;
    if (l.stage === 'new') l.stage = 'retry';
    log(l, now, 'Callback scheduled', actor, c.note);
    l.history[0].due = c.due;
  } else if (c.op === 'edit') {
    const l = s.leads.find((x) => x.id === c.lead);
    ensure(l && ['new', 'review', 'retry', 'estimate'].includes(l.stage), 'Check this inquiry first.');
    l.name = clean(c.name, 70);
    l.service = clean(c.service, 90);
    l.urgent = c.urgent === true;
    l.qualified = c.qualified === true;
    log(l, now, 'Details updated', actor, c.note);
    matchJobs(s, now);
  } else if (c.op === 'busy') {
    ensure([0, 15, 30, 60, 120, 240].includes(c.minutes), 'Choose an available time.');
    s.busyUntil = c.minutes ? now + c.minutes * MIN : 0;
  } else if (c.op === 'add') {
    const phone = digitsOf(c.phone),
      at = c.at ?? now;
    ensure(
      !s.events.some(
        (ev) =>
          ev.phone === phone &&
          Math.floor(ev.at / MIN) === Math.floor(at / MIN) &&
          (c.kind === 'form' ? ev.kind === 'form' : ev.kind !== 'outbound' && ev.kind !== 'form')
      ),
      'This number already has an entry in that minute. Check the existing record or correct the time.'
    );
    addEvent(
      s,
      {
        phone: c.phone,
        name: c.name,
        service: c.service,
        at: c.at,
        source: c.source,
        kind: ['form', 'voicemail'].includes(c.kind) ? c.kind : 'missed',
        urgent: c.urgent,
        note: c.note
      },
      now,
      actor
    );
    matchJobs(s, now);
  } else if (c.op === 'batch') {
    ensure(Array.isArray(c.rows) && c.rows.length && c.rows.length <= 500, 'Use 1 to 500 rows at a time.');
    if (c.type === 'jobs') {
      for (const row of c.rows) dispatchJob(s, row, now, 'Job export');
    } else {
      ensure(c.type === 'calls', 'Choose calls or jobs.');
      const rows = c.rows.map((row) => ({
        ...row,
        id: 'file:' + digitsOf(row.phone) + ':' + row.at + ':' + row.kind,
        summary: ''
      }));
      addBatch(s, rows, now, 'Call export');
    }
    matchJobs(s, now);
  } else if (c.op === 'outcome') {
    const l = s.leads.find((x) => x.id === c.lead);
    ensure(l, 'Inquiry is no longer available.');
    const k = c.stage;
    ensure(
      !held(l, now) ||
        l.reservation.holder === c.holder ||
        ['booked', 'handled', 'review', 'excluded', 'declined'].includes(k),
      'Another dispatcher has reserved this callback.'
    );
    if (k === 'link') {
      const job = s.jobs.find((j) => j.id === c.job && l.options?.includes(j.id) && j.phone === l.phone);
      ensure(job && l.stage === 'review', 'Refresh and review the job match.');
      bindJob(s, l, job, now);
      matchJobs(s, now);
      return;
    }
    if (l.previousStage) {
      ensure(k === 'dismiss' && c.confirm, 'Resolve the dispatch conflict first.');
      l.dismissed = [...new Set([...(l.dismissed || []), ...(l.options || [])])];
      l.stage = l.previousStage;
      delete l.previousStage;
      l.reason = '';
      log(l, now, 'Original outcome confirmed', actor, c.note);
      matchJobs(s, now);
      return;
    }
    const allowed =
      openLead(l) || l.stage === 'review'
        ? ['booked', 'retry', 'estimate', 'declined', 'handled', 'excluded', 'review']
        : l.stage === 'booked'
          ? ['completed', 'canceled']
          : ['reopen'];
    ensure(allowed.includes(k), 'Check the current status before changing it.');
    if (k === 'reopen') {
      ensure(
        c.confirm && !l.job && !l.invoice && !['completed', 'canceled'].includes(l.stage),
        'Create a separate inquiry for this job.'
      );
    }
    if (l.stage === 'review' && ['retry', 'estimate'].includes(k)) {
      ensure(c.confirm, 'Check existing bookings first.');
      l.dismissed = [...new Set([...(l.dismissed || []), ...(l.options || [])])];
    }
    if (['retry', 'estimate'].includes(k)) {
      ensure(
        Number.isSafeInteger(c.due) && c.due >= now - 10000 && c.due <= now + 365 * DAY,
        'Choose a valid follow-up time.'
      );
      l.due = c.due;
    }
    delete l.reservation;
    delete l.scheduled;
    if (k === 'estimate' || k === 'completed') l.amount = money(c.amount || 0);
    if (k === 'estimate') l.estimatePending = true;
    if (['canceled', 'booked', 'completed', 'declined', 'handled', 'excluded'].includes(k))
      l.estimatePending = false;
    if (k === 'reopen') l.due = now;
    if (c.attempted) {
      l.attempts++;
      l.lastAttempt = now;
      l.firstAttempt ??= now;
    }
    if (c.qualified || ['booked', 'estimate'].includes(k)) l.qualified = true;
    if (k === 'excluded') l.qualified = false;
    if (l.stage === 'estimate' && ['retry', 'review'].includes(k)) l.estimatePending = true;
    l.stage = k === 'reopen' ? 'new' : k;
    l.reason = k === 'review' ? clean(c.note) || 'Needs operator review' : '';
    log(l, now, stages[l.stage] + (c.attempted ? ' · Callback attempted' : ''), actor, c.note);
    if (['retry', 'estimate'].includes(k)) l.history[0].due = c.due;
  } else ensure(false, 'Unknown operation.');
}
