import { csvText } from './files.js';

export const minute = 60000,
  hour = 60 * minute,
  day = 24 * hour;
export const labels = {
  review: 'Needs review',
  ready: 'Callback due',
  retry: 'Try again',
  estimate: 'Estimate sent',
  reminder: 'Reminder',
  booked: 'Booked',
  completed: 'Completed',
  canceled: 'Canceled',
  excluded: 'Not a lead',
  declined: 'Declined',
  handled: 'Already handled'
};
export const formatPhone = (value) => '(' + value.slice(0, 3) + ') ' + value.slice(3, 6) + '-' + value.slice(6);
export const isBooking = (status) => ['booked', 'completed'].includes(status);
export function emptyDesk(name) {
  return { version: 1, name, calls: [], jobs: [], edits: [], imports: [] };
}
const clean = (s) => (s || '').trim().toLowerCase().replace(/\s+/g, ' ');
const differs = (a, b) => a && b && clean(a) !== clean(b);
function byPhone(list) {
  const index = new Map();
  for (const item of list) {
    if (!index.has(item.phone)) index.set(item.phone, []);
    index.get(item.phone).push(item);
  }
  return index;
}
function combine(prior, incoming) {
  const map = new Map(prior.map((x) => [x.id, x]));
  for (const item of incoming) {
    const old = map.get(item.id);
    if (old && (old.status === 'missed') !== (item.status === 'missed')) {
      throw Error('A call changed between answered and missed. Check call results against the earlier export.');
    }
    if (old && old.phone !== item.phone)
      throw Error('A job ID changed phone numbers. Check the location and job ID mapping.');
    map.set(item.id, item);
  }
  return [...map.values()].sort((a, b) => a.at - b.at);
}
export function reconcile(desk, calls, jobs, batch) {
  if (batch.through < desk.imports.at(-1)?.through)
    throw Error('Use a dispatch export at least as current as your last import.');
  if (jobs.some((j) => j.at > batch.through))
    throw Error('A booking was created after your dispatch cutoff. Check the date and time.');
  const merged = {
    ...desk,
    flow: 'dispatch',
    calls: combine(desk.calls, calls),
    jobs: combine(desk.jobs, jobs)
  };
  if (merged.calls.length > 100000 || merged.jobs.length > 100000)
    throw Error('Start a new workspace for the next period.');
  const log = {
    ...batch,
    newCalls: merged.calls.length - desk.calls.length,
    newJobs: merged.jobs.length - desk.jobs.length
  };
  merged.imports = [...desk.imports, log];
  return merged;
}

function groupInquiries(desk) {
  // Anchor manual history to individual calls so overlapping exports can add earlier calls.
  const changes = new Map(desk.edits.map((edit) => [edit.id, edit]));
  const terminal = ['booked', 'completed', 'excluded', 'declined', 'canceled', 'handled'];
  const groups = [];
  for (const calls of byPhone(desk.calls).values()) {
    let current;
    const sameNumber = [];
    for (const call of calls) {
      if (call.status !== 'missed') {
        for (const group of sameNumber) {
          if (call.at - group.last <= 7 * day) group.answer = call;
        }
        continue;
      }
      const decision = changes.get(call.id);
      if (
        !current ||
        call.at - current.at >= day ||
        differs(current.service, call.service) ||
        differs(current.name, call.name) ||
        (decision && current.edit) ||
        (terminal.includes(current.edit?.status) && current.edit.at < call.at)
      ) {
        current = { ...call, misses: [], options: [] };
        const previous = sameNumber.at(-1);
        if (previous && call.at - previous.last < day) {
          previous.sharedNumber = true;
          current.sharedNumber = true;
        }
        sameNumber.push(current);
        groups.push(current);
      }
      current.last = call.at;
      current.misses.push(call);
      current.name ||= call.name;
      current.service ||= call.service;
      if (decision) {
        current.edit = decision;
        current.id = call.id;
      }
    }
  }
  return groups;
}
function attachJobs(groups, jobs) {
  const byNumber = byPhone(groups);
  const assigned = new Map(groups.filter((group) => group.edit?.job).map((group) => [group.edit.job, group]));
  for (const job of jobs) {
    const linked = assigned.get(job.id);
    const samePhone = byNumber.get(job.phone) || [];
    const plausible = samePhone.filter((g) => {
      const activeBeforeCall = job.status === 'booked' && job.at < g.at;
      return activeBeforeCall || (job.at >= g.at - 7 * day && job.at <= g.last + 7 * day);
    });
    if (linked && !plausible.includes(linked)) plausible.push(linked);
    for (const g of plausible) {
      g.options.push({ ...job, taken: !!linked && linked !== g, shared: plausible.length > 1 });
    }
  }
}
function describe(group, through, now, ownerFlow) {
  const { edit, options, misses, answer, last } = group;
  const record = {
    ...group,
    owner: edit?.owner || '',
    due: edit?.due || group.at + 30 * minute,
    history: edit?.history || [],
    reason: '',
    stale: now - through > day || last > through
  };
  const evidence = JSON.stringify([misses, answer, options, group.sharedNumber]);
  record.evidence = evidence;
  const linked = edit?.job && options.find((o) => o.id === edit.job);
  const unique = options.length === 1 && !options[0].shared && options[0];
  const exact =
    unique &&
    !unique.dateOnly &&
    unique.at >= last &&
    unique.status !== 'uncertain' &&
    group.name &&
    clean(unique.name) === clean(group.name) &&
    group.service &&
    clean(group.service) === clean(unique.service);
  const current =
    edit &&
    (edit.evidence === evidence ||
      (!group.sharedNumber && edit.evidence === JSON.stringify([misses, answer, options])));
  const closed = edit && ['excluded', 'declined', 'canceled', 'handled'].includes(edit.status);
  function result(status, reason, job) {
    const lane =
      status === 'review'
        ? 'review'
        : ['ready', 'retry', 'estimate', 'reminder'].includes(status)
          ? 'queue'
          : 'closed';
    return { ...record, status, reason, lane, job };
  }
  if (linked && linked.status !== 'uncertain')
    return result(linked.status, 'Dispatcher linked job ' + linked.id, linked);
  if (closed) return result(edit.status, ownerFlow ? 'Closed by owner' : 'Closed by dispatch');
  if (edit && isBooking(edit.status) && (current || ownerFlow))
    return result(edit.status, ownerFlow ? 'Recorded by owner' : 'Recorded by dispatch');
  if (exact && !current) return result(unique.status, 'Phone, name, service and time match', unique);
  if (record.stale && !(current && edit.checked && now - edit.checked < hour)) {
    return result(
      'review',
      last > through ? 'Call is newer than dispatch' : 'Dispatch snapshot is over 24 hours old'
    );
  }
  if (current && edit.status && !linked)
    return result(edit.status, edit.status === 'ready' ? 'Cleared for callback' : labels[edit.status]);
  if (edit && isBooking(edit.status)) return result('review', 'New evidence after a recorded booking');
  if (options.length)
    return result(
      'review',
      options.length > 1 ? 'Multiple possible jobs' : 'Check the possible dispatch match'
    );
  if (answer && answer.at >= last) return result('review', 'A later call was answered');
  if (group.sharedNumber) return result('review', 'Multiple inquiries share this phone number');
  if (now - last > day) return result('review', 'Older inquiry, check current need');
  return result('ready', group.origin ? 'Missed business call' : 'No matching dispatch job');
}
export function casesFor(desk, now = Date.now()) {
  const groups = groupInquiries(desk);
  attachJobs(groups, desk.jobs);
  // An owner is the source of booking decisions until a dispatch file is connected.
  const through = desk.flow === 'owner' ? now : desk.imports.at(-1)?.through || 0;
  return groups.map((g) => describe(g, through, now, desk.flow === 'owner')).sort((a, b) => a.due - b.due);
}

export function recordAction(desk, item, action, at = Date.now()) {
  const edit = { ...item.edit, id: item.id, at };
  const owner = action.owner?.trim() || '';
  const due = action.due || item.due;
  if (action.job) {
    const job = item.options.find((j) => j.id === action.job && !j.taken && j.status !== 'uncertain');
    if (!job || job.status !== action.status) throw Error('Recheck the job before linking it.');
  }
  if (action.status) {
    edit.status = action.status;
    edit.job = action.job || '';
    edit.evidence = item.evidence;
    if (action.status === 'ready') edit.checked = at;
  }
  edit.owner = owner;
  edit.due = due;
  edit.history = [...item.history, { at, owner, due, action: action.label, notes: action.notes?.trim() || '' }];
  return { ...desk, edits: [...desk.edits.filter((e) => e.id !== item.id), edit] };
}

export function report(items, demo) {
  const rows = [
    [
      'Evidence',
      'Caller',
      'Phone',
      'Service',
      'Source',
      'Missed calls',
      'First call UTC',
      'Last call UTC',
      'Status',
      'Reason',
      'Owner',
      'Due UTC',
      'Job ID',
      'Job created UTC',
      'Latest action',
      'Latest note',
      'Activity history'
    ]
  ];
  const iso = (t) => new Date(t).toISOString();
  for (const item of items)
    rows.push([
      demo ? 'Demo Data' : item.origin || 'Imported and manually reviewed records',
      item.name,
      item.phone,
      item.service,
      item.source,
      item.misses.length,
      iso(item.at),
      iso(item.last),
      labels[item.status],
      item.reason,
      item.owner,
      item.lane === 'closed' ? '' : iso(item.due),
      item.job?.id,
      item.job && iso(item.job.at),
      item.history.at(-1)?.action,
      item.history.at(-1)?.notes,
      item.history.map((h) => [iso(h.at), h.action, h.notes].filter(Boolean).join(' · ')).join('\n')
    ]);
  return csvText(rows);
}
