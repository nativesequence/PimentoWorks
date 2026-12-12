import {
  DAY,
  MIN,
  ensure,
  latestAttempt,
  missedPeriod,
  openLead,
  perform,
  workspace
} from './recovery-core.js';
import { parseFile, timeOf, phoneOf, suggest } from './files.js';

export const templates = {
  calls: ['phone', 'name', 'service', 'kind', 'at', 'source'],
  jobs: ['id', 'phone', 'name', 'service', 'status', 'created_at', 'updated_at', 'invoice', 'amount_usd']
};
export const groups = {
  pending: 'No later attempt',
  verify: 'Check with dispatch',
  tried: 'Attempt recorded',
  booked: 'Booked or completed',
  closed: 'Otherwise closed'
};
export function bounds(now, period) {
  const d = new Date(now);
  if (period === 'month') {
    const year = d.getFullYear(),
      month = d.getMonth();
    return { start: new Date(year, month - 1, 1).getTime(), end: new Date(year, month, 1).getTime() };
  }
  ensure(['7', '30'].includes(String(period)), 'Choose a report period.');
  return { start: now - Number(period) * DAY, end: now + 1 };
}
export function audit(s, now, period) {
  const { start, end } = bounds(now, period);
  const { missed, latest, counts, inquiries } = missedPeriod(s, start, end);
  const rows = Object.fromEntries(Object.keys(groups).map((k) => [k, []]));
  const answered = s.events.filter((ev) => ev.kind === 'answered' && ev.at >= start && ev.at < end);
  const inbound = missed + answered.length;
  const jobs = new Map(s.jobs.map((j) => [j.id, j]));
  const answeredAfter = new Set();
  const first = new Map();
  for (const ev of s.events) {
    if (ev.kind === 'answered' && ev.at >= latest.get(ev.lead)) answeredAfter.add(ev.lead);
    if (['missed', 'voicemail'].includes(ev.kind) && ev.at >= start && ev.at < end)
      first.set(ev.lead, Math.min(first.get(ev.lead) ?? Infinity, ev.at));
  }
  const invoices = new Set(),
    invoiced = [],
    reported = [],
    scheduled = [];
  let dollars = 0,
    ownerAmount = 0,
    signed = 0;
  for (const l of inquiries.sort((a, b) => latest.get(b.id) - latest.get(a.id))) {
    const job = jobs.get(l.job);
    if (['booked', 'completed'].includes(l.stage)) {
      if (job && job.at < first.get(l.id)) {
        rows.verify.push(l);
        continue;
      }
      rows.booked.push(l);
      if (l.stage === 'completed') {
        if (l.invoice && !invoices.has(l.invoice.id)) {
          invoices.add(l.invoice.id);
          dollars += l.invoice.amount;
          if (l.invoice.source === 'Dispatch feed') signed += l.invoice.amount;
          invoiced.push(l);
        } else if (!l.invoice && l.amount) {
          reported.push(l);
          ownerAmount += l.amount;
        }
      }
    } else if (!openLead(l) && l.stage !== 'review') rows.closed.push(l);
    else if (
      l.options?.some((id) => !l.dismissed?.includes(id)) ||
      answeredAfter.has(l.id) ||
      l.estimatePending ||
      l.stage === 'estimate' ||
      (l.stage === 'review' && !l.reason?.startsWith('Older inquiry.'))
    )
      rows.verify.push(l);
    else if (latestAttempt(l) >= latest.get(l.id)) rows.tried.push(l);
    else if (l.stage === 'retry' && l.due > now) scheduled.push(l);
    else rows.pending.push(l);
  }
  // A scheduled callback isn't an additional revenue opportunity.
  rows.verify.push(...scheduled);
  return {
    start,
    end,
    now,
    period,
    missed,
    inbound,
    answered,
    inquiries,
    latest,
    counts,
    rows,
    scheduled,
    invoiced,
    reported,
    dollars,
    signed,
    ownerAmount,
    repeat: inquiries.filter((l) => counts.get(l.id) > 1)
  };
}
export function project(total, avg, rate, capacity) {
  const value = String(avg).trim(),
    pct = String(rate).trim(),
    slots = String(capacity).trim();
  if (
    !/^\d{1,7}(\.\d{1,2})?$/.test(value) ||
    !/^\d{1,3}(\.\d{1,2})?$/.test(pct) ||
    Number(pct) > 100 ||
    !/^\d{1,6}$/.test(slots)
  )
    return null;
  const jobs = Math.min(Number(slots), (total * Number(pct)) / 100);
  return { jobs, gross: Math.round(jobs * Math.round(Number(value) * 100)) };
}
const keyOf = (s) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
const aliases = {
  kind: ['calltype', 'result', 'callresult', 'disposition', 'status', 'callstatus'],
  updated_at: ['updatedat', 'updatedon', 'lastmodified', 'lastupdated', 'modifiedat'],
  amount_usd: ['amountusd', 'invoiceamount', 'invoiceamountusd', 'invoicetotal'],
  invoice: ['invoice', 'invoiceid', 'invoicenumber', 'invoiceno']
};
const statuses = {
  missed: 'missed',
  unanswered: 'missed',
  noanswer: 'missed',
  abandoned: 'missed',
  missedcall: 'missed',
  voicemail: 'voicemail',
  answered: 'answered',
  connected: 'answered',
  outbound: 'outbound',
  outgoing: 'outbound',
  form: 'form'
};
const jobStates = {
  scheduled: 'booked',
  booked: 'booked',
  confirmed: 'booked',
  completed: 'completed',
  complete: 'completed',
  canceled: 'canceled',
  cancelled: 'canceled'
};
// Only mapped fields leave the parser. The audit preview never submits files to the service.
export function auditFile(raw, type, now) {
  const { headers, rows } = parseFile(raw);
  ensure(rows.length > 0 && rows.length <= 500, 'Choose a file with 1 to 500 data rows.');
  const keys = headers.map(keyOf);
  ensure(new Set(keys).size === keys.length, 'Column names must be distinct.');
  const guesses = suggest(headers, type);
  const mapping = {};
  for (const field of templates[type]) {
    const exact = keys.indexOf(keyOf(field));
    const alias = keys.findIndex((k) => aliases[field]?.includes(k));
    const guess = guesses[field === 'created_at' ? 'at' : field];
    mapping[field] = exact >= 0 ? exact : alias >= 0 ? alias : guess ? Number(guess) : -1;
  }
  const required =
    type === 'calls' ? ['phone', 'at', 'kind'] : ['id', 'phone', 'status', 'created_at', 'updated_at'];
  for (const k of required)
    ensure(mapping[k] >= 0, 'Missing ' + k + ' column. Check the ' + type + ' template.');
  const direction = keys.findIndex((k) => ['direction', 'calldirection'].includes(k));
  const events = new Map();
  return rows
    .map((row, i) => {
      const err = (condition, reason) => ensure(condition, type + ' row ' + (i + 2) + ' · ' + reason);
      err(row.length === headers.length, 'Column count differs from header.');
      const fields = Object.fromEntries(Object.entries(mapping).map(([k, n]) => [k, row[n] || '']));
      const date = (raw) => {
        const at = timeOf(raw);
        err(
          /\d:\d\d/.test(raw) && Number.isFinite(at) && at <= now + MIN,
          'Check the date and time. Include hours and minutes.'
        );
        return at;
      };
      const phone = phoneOf(fields.phone);
      err(phone, 'Check the phone number and area code.');
      const base = { phone, name: fields.name, service: fields.service };
      err(fields.name.length <= 70 && fields.service.length <= 90, 'Shorten the customer name or service.');
      if (type === 'calls') {
        const dir = direction >= 0 ? keyOf(row[direction]) : '';
        err(
          !dir || ['inbound', 'outbound', 'outgoing', 'incoming', 'in', 'out'].includes(dir),
          'Unknown direction.'
        );
        const kind = ['outbound', 'outgoing', 'out'].includes(dir)
          ? 'outbound'
          : statuses[keyOf(fields.kind)];
        err(kind, 'Use missed, answered, voicemail, outbound or form.');
        const at = date(fields.at),
          key = [phone, at, kind === 'form' ? 'form' : kind === 'outbound' ? 'out' : 'in'].join(':');
        const item = { ...base, at, kind, source: fields.source || 'Call export' };
        err(
          !events.has(key) || events.get(key) === JSON.stringify(item),
          'Different records share a number and time. Check the call log.'
        );
        events.set(key, JSON.stringify(item));
        return item;
      }
      const status = jobStates[keyOf(fields.status)],
        at = date(fields.created_at),
        updated = date(fields.updated_at);
      err(
        status && fields.id && fields.id.length <= 90 && fields.invoice.length <= 80 && updated >= at,
        'Check ID, status and job dates.'
      );
      const usd = fields.amount_usd.replace(/^\$/, '');
      err(!usd || /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(usd), 'Use a nonnegative USD amount.');
      const amount = Math.round(Number(usd.replaceAll(',', '')) * 100);
      err(
        amount <= 1e9 && (!amount || fields.invoice) && (!fields.invoice || usd),
        'Provide both invoice ID and amount in dollars for billed work.'
      );
      return { ...base, id: fields.id, status, at, updated, invoice: fields.invoice, amount };
    })
    .sort((a, b) => a.at - b.at || (a.updated || 0) - (b.updated || 0));
}
export function fileWorkspace(calls, jobs, now) {
  const s = workspace('File preview');
  perform(s, { op: 'batch', type: 'calls', rows: auditFile(calls, 'calls', now) }, now);
  if (jobs !== null) perform(s, { op: 'batch', type: 'jobs', rows: auditFile(jobs, 'jobs', now) }, now);
  return s;
}
