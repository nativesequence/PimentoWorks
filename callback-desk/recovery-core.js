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
export function totals(s, now, days = 7) {
  const window = s.leads.filter((l) => l.first >= now - days * DAY && l.first <= now);
  const qualified = window.filter(
    (l) => l.qualified || ['booked', 'completed', 'estimate'].includes(l.stage)
  );
  const unresolved = window.filter((l) => l.misses && !l.attempts && (openLead(l) || l.stage === 'review'));
  const booked = window.filter((l) => ['booked', 'completed'].includes(l.stage));
  const done = booked.filter((l) => l.stage === 'completed');
  const sum = (a, f) => a.reduce((n, l) => n + f(l), 0);
  return {
    window,
    booked,
    done,
    qualified,
    unresolved,
    missed: sum(window, (l) => l.misses),
    attempted: window.filter((l) => l.attempts),
    estimates: window.filter((l) => l.stage === 'estimate'),
    invoiced: sum(done, (l) => l.invoice?.amount || 0),
    reported: sum(done, (l) => (l.invoice ? 0 : l.amount || 0)),
    signed: sum(done, (l) => (l.invoice?.source === 'Dispatch feed' ? l.invoice.amount : 0)),
    outstanding: sum(
      window.filter((l) => l.stage === 'estimate'),
      (l) => l.amount || 0
    )
  };
}
function checkFirst(l, at, reason, by) {
  if (!openLead(l) && l.stage !== 'review') return;
  l.stage = 'review';
  l.reason = reason;
  log(l, at, reason, by);
}
export function addEvent(s, row, now, by = 'Owner') {
  const phone = digitsOf(row.phone),
    at = row.at ?? now;
  ensure(dateOK(at, now), 'Check the call date and time.');
  const kind = row.kind || 'missed';
  ensure(['missed', 'voicemail', 'answered', 'outbound', 'form'].includes(kind), 'Unknown call type.');
  const id = clean(row.id, 135) || crypto.randomUUID();
  const old = s.events.find(
    (e) =>
      e.id === id ||
      (e.at === at &&
        e.phone === phone &&
        ((id.startsWith('file:') && e.id.startsWith('cr:')) ||
          (id.startsWith('cr:') && e.id.startsWith('file:'))) &&
        (e.kind === 'outbound') === (kind === 'outbound'))
  );
  const summary = clean(row.summary, 560);
  if (old) {
    ensure(old.phone === phone, 'Conflicting provider ID. Check the call log.');
    const hit = s.leads.find((l) => l.id === old.lead);
    if (hit && summary && at >= hit.last) {
      hit.summary = summary;
      hit.urgent = hit.urgent || urgentWords(summary);
    }
    if (hit && kind !== old.kind && kind === 'answered') {
      checkFirst(hit, at, 'Call status changed. Confirm the outcome.', by);
      old.kind = kind;
    }
    if (!hit && old.kind === 'answered' && ['missed', 'voicemail'].includes(kind)) {
      s.events = s.events.filter((x) => x !== old);
      return addEvent(s, row, now, by);
    }
    if (hit && kind === 'voicemail' && old.kind === 'missed') {
      hit.voicemail = true;
      old.kind = kind;
    }
    return hit;
  }
  const name = clean(row.name, 70),
    service = clean(row.service, 90);
  const related = s.leads
    .filter((l) => l.phone === phone && l.first <= at && at - l.last < 7 * DAY)
    .sort((a, b) => b.last - a.last);
  let lead = related.find((l) => openLead(l) || l.stage === 'review');
  if (kind === 'outbound' || kind === 'answered') {
    if (lead && at >= lead.last) {
      if (kind === 'outbound') {
        lead.attempts++;
        lead.lastAttempt = at;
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
    const prior = s.leads.find(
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
      if (s.leads.some((l) => l !== lead && l.phone === phone && Math.abs(l.last - at) < DAY))
        checkFirst(lead, at, 'This number has another inquiry. Check before calling.', by);
      else if (
        s.events.some(
          (e) =>
            e.phone === phone &&
            e.at >= at &&
            e.at - at < 7 * DAY &&
            ['answered', 'outbound'].includes(e.kind)
        )
      )
        checkFirst(lead, at, 'Later call activity found. Check before calling.', by);
      else if (s.leads.some((l) => l !== lead && l.phone === phone && l.stage === 'booked'))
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
  s.events.push({ phone, at, id, kind, lead: lead?.id });
  return lead;
}
const urgentWords = (s) =>
  /\b(urgent|emergency|burst|flood(?:ing|ed)?|no heat|leak(?:ing)?|no cooling|asap)\b/i.test(s);
function bindJob(s, l, j, now) {
  ensure(!s.leads.some((x) => x !== l && x.job === j.id), 'That job is already linked.');
  ensure(!l.job || l.job === j.id, 'An existing job is linked. Review the dispatch record.');
  l.job = j.id;
  l.stage = j.status;
  l.reason = '';
  l.invoice = null;
  if (j.status === 'completed' && j.invoice) {
    ensure(
      !s.leads.some((x) => x !== l && x.invoice?.id === j.invoice),
      'Invoice already linked to another job.'
    );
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
  const free = s.jobs.filter((j) => !s.leads.some((l) => l.job === j.id));
  const pairs = s.leads
    .filter((l) => !l.job && !['canceled', 'excluded', 'declined', 'handled'].includes(l.stage))
    .map((l) => ({
      l,
      possible: free.filter(
        (j) =>
          j.phone === l.phone &&
          j.at >= l.first - 7 * DAY &&
          j.at <= l.last + 7 * DAY &&
          !l.dismissed?.includes(j.id)
      )
    }));
  for (const { l, possible } of pairs) {
    l.options = possible.map((j) => j.id);
    if (!possible.length) continue;
    const j = possible[0];
    const unique = possible.length === 1 && pairs.filter((p) => p.possible.includes(j)).length === 1;
    if (
      unique &&
      j.at >= l.last &&
      j.name &&
      j.service &&
      norm(j.name) === norm(l.name) &&
      norm(j.service) === norm(l.service)
    ) {
      if (l.stage !== 'completed' || j.status !== 'booked') bindJob(s, l, j, now);
    } else if (l.stage !== 'review')
      checkFirst(l, now, 'Possible job match. Confirm before calling.', 'Dispatch');
  }
}
export function perform(s, c, now, actor = 'Owner') {
  if (c.op === 'edit') {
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
    for (const row of c.rows) {
      if (c.type === 'jobs') dispatchJob(s, row, now, 'Job export');
      else
        addEvent(
          s,
          { ...row, id: 'file:' + digitsOf(row.phone) + ':' + row.at + ':' + row.kind, summary: '' },
          now,
          'Call export'
        );
    }
    matchJobs(s, now);
  } else if (c.op === 'outcome') {
    const l = s.leads.find((x) => x.id === c.lead);
    ensure(l, 'Inquiry is no longer available.');
    const k = c.stage;
    if (k === 'link') {
      const job = s.jobs.find((j) => j.id === c.job && l.options?.includes(j.id) && j.phone === l.phone);
      ensure(job && l.stage === 'review', 'Refresh and review the job match.');
      bindJob(s, l, job, now);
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
      l.dismissed = l.options || [];
    }
    if (['retry', 'estimate'].includes(k)) {
      ensure(
        Number.isSafeInteger(c.due) && c.due >= now - 10000 && c.due <= now + 365 * DAY,
        'Choose a valid follow-up time.'
      );
      l.due = c.due;
    }
    if (k === 'estimate' || k === 'completed') l.amount = money(c.amount || 0);
    if (k === 'reopen') l.due = now;
    if (c.attempted) {
      l.attempts++;
      l.lastAttempt = now;
    }
    if (c.qualified || ['booked', 'estimate'].includes(k)) l.qualified = true;
    if (k === 'excluded') l.qualified = false;
    l.stage = k === 'reopen' ? 'new' : k;
    l.reason = k === 'review' ? clean(c.note) || 'Needs operator review' : '';
    log(l, now, stages[l.stage] + (c.attempted ? ' · Callback attempted' : ''), actor, c.note);
  } else ensure(false, 'Unknown operation.');
}
