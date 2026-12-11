import { emptyDesk, minute, casesFor, recordAction, labels, formatPhone } from './desk.js';
import { phoneOf, timeOf, convert, parseFile, suggest } from './files.js';
import { button, icon, esc, localInput, stamp, fullTime, avatar, dueText } from './view.js';

export function ownerDesk(label) {
  const name = label.trim();
  if (!name) throw Error('Enter a name for this workspace.');
  return { ...emptyDesk(name), flow: 'owner', lineImports: [] };
}
export function addCall(desk, fields, now = Date.now()) {
  const phone = phoneOf(fields.phone.trim());
  if (!phone) throw Error('Enter a US caller number with area code.');
  const at = timeOf(fields.at);
  if (!Number.isFinite(at) || at > now) throw Error('Choose a valid time in the past.');
  const id = phone + ':' + at;
  if (desk.calls.some((c) => c.id === id)) throw Error('This caller and time are already on file.');
  const call = {
    id,
    at,
    phone,
    name: fields.name.trim(),
    service: fields.service.trim(),
    source: fields.source.trim() || 'Personal phone',
    origin: 'Owner entry',
    status: 'missed'
  };
  let next = { ...desk, calls: [...desk.calls, call].sort((a, b) => a.at - b.at) };
  const item = casesFor(next, now).find((c) => c.misses.some((m) => m.id === id));
  if (item.lane === 'closed')
    throw Error('This matches a closed inquiry. Check the closed list before adding another call.');
  next = recordAction(
    next,
    item,
    { label: 'Added missed call', owner: item.owner || 'Owner', notes: fields.notes },
    now
  );
  return { desk: next, id: item.id, lane: item.lane };
}

export function businessLog(text, number) {
  const file = parseFile(text);
  const mapping = suggest(file.headers, 'calls');
  const line = file.headers.findIndex((h) =>
    ['trackingphonenumber', 'trackingnumber', 'trackingphone', 'trackingnumberdialed'].includes(
      h.toLowerCase().replace(/[^a-z]/g, '')
    )
  );
  if (line < 0)
    throw Error('Include a Tracking Number column so only business calls from this line are imported.');
  const rows = file.rows.filter((row) => phoneOf(row[line]) === number);
  if (!rows.length) throw Error('No calls match this business number. Check the line and file.');
  const result = convert({ ...file, rows }, 'calls', mapping);
  if (result.errors.length) throw Error('Check records for this line. ' + result.errors.slice(0, 3).join(' '));
  return result.records;
}

export function mergeLine(desk, calls, source, now = Date.now()) {
  if (desk.flow !== 'owner' || !desk.line?.number)
    throw Error('Choose an owner workspace and set a business number first.');
  const map = new Map(desk.calls.map((c) => [c.id, c]));
  let added = 0,
    missed = 0;
  for (const raw of calls) {
    const phone = phoneOf(raw.phone);
    if (
      !phone ||
      !Number.isFinite(raw.at) ||
      raw.at > now + minute ||
      !['missed', 'answered'].includes(raw.status)
    )
      throw Error('A business call has invalid details.');
    const id = phone + ':' + raw.at;
    const prior = map.get(id);
    if (prior && prior.status !== raw.status)
      throw Error('The result of an earlier call changed. Check the phone log.');
    if (prior) continue;
    map.set(id, {
      id,
      phone,
      at: raw.at,
      status: raw.status,
      source: raw.source || 'Business line',
      service: raw.service || '',
      name: raw.name || '',
      origin: source,
      businessLine: desk.line.number
    });
    added++;
    if (raw.status === 'missed') missed++;
  }
  if (map.size > 100000) throw Error('Start a new workspace for the next period.');
  const batch = { at: now, source, added, missed, number: desk.line.number };
  return {
    ...desk,
    calls: [...map.values()].sort((a, b) => a.at - b.at),
    lineImports: [...(desk.lineImports || []), batch]
  };
}

export function workspaceForm() {
  return `<p>Start an empty list on this device. Enter missed business calls yourself or connect a dedicated line.</p>
    <label>Workspace label<input required name="location" maxlength="60" placeholder="Business or location alias"></label>
    <small>The label stays visible when locked. Records are encrypted in this browser.</small>
    <label>Passphrase<input type="password" name="password" minlength="12" required autocomplete="new-password" placeholder="At least 12 characters"></label>
    <label>Repeat passphrase<input type="password" name="repeat" required minlength="12" autocomplete="new-password"></label>
    <small>Keep your passphrase and an encrypted backup. You’ll need both to move devices.</small>`;
}
export function entryForm(now) {
  return `<label>Caller number<input type="tel" name="phone" inputmode="tel" autocomplete="off" maxlength="25" placeholder="(404) 555-0123" required></label>
  <label>Missed at<input type="datetime-local" name="at" required max="${localInput(now)}" value="${localInput(now)}"></label>
  <div class="fields"><label>Customer name<input name="name" maxlength="100" autocomplete="off" placeholder="Optional"></label>
  <label>Service requested<input name="service" maxlength="100" placeholder="Optional"></label></div>
  <label>Source<input name="source" maxlength="80" placeholder="Personal phone" list="sources"><datalist id="sources"><option>Personal phone</option><option>Website</option><option>Google Ads</option><option>Referral</option><option>Google Maps</option></datalist></label>
  <label>Note<textarea name="notes" maxlength="1000" placeholder="What did the caller need?"></textarea></label>`;
}
export const actionNames = {
  booked: 'Booked',
  estimate: 'Estimate sent',
  reminder: 'Remind me later',
  excluded: 'Not a lead',
  completed: 'Completed',
  canceled: 'Canceled',
  ready: 'Reopen callback'
};
export function scheduleForm(item, key, now) {
  const scheduled = ['reminder', 'estimate', 'ready'].includes(key);
  const suggested = now + minute * ({ reminder: 30, estimate: 1440, ready: 30 }[key] || 0);
  return `<div class="summary"><b>${esc(item.name || formatPhone(item.phone))}</b><small>${esc(item.service || 'Service unknown')} · ${formatPhone(item.phone)}</small></div>
  ${
    scheduled
      ? `<label>Follow up at<input type="datetime-local" name="when" min="${localInput(now)}" value="${localInput(suggested)}" required></label>
  <div class="quick-times">${[15, 60, 1440].map((mins, i) => button('delay', ['15 min', '1 hour', '24 hours'][i], null, 'btn small', 'data-delay="' + mins + '"')).join('')}</div>
  <small>Appears in your list when due. Download a calendar reminder from the saved call for an alert outside the app.</small>`
      : ''
  }
  ${key === 'ready' ? '<label class="confirm"><input type="checkbox" required>I checked the booking and this person still needs a callback.</label>' : ''}
  <label>Note<textarea name="notes" maxlength="1000" placeholder="Optional"></textarea></label>`;
}
export function applyOutcome(desk, item, key, values, now = Date.now()) {
  if (!Object.hasOwn(actionNames, key)) throw Error('Choose an outcome.');
  const scheduled = ['reminder', 'estimate', 'ready'].includes(key);
  const due = scheduled ? timeOf(values.when) : item.due;
  if (scheduled && (!Number.isFinite(due) || due <= now)) throw Error('Choose a future follow-up time.');
  const label = labels[key] + (scheduled ? ' · ' + stamp(due) : '');
  return recordAction(
    desk,
    item,
    { status: key, owner: item.owner || 'Owner', due, label, notes: values.notes },
    now
  );
}
export function reminderFile(item, now = Date.now()) {
  if (item.lane !== 'queue' || item.due <= now) throw Error('Choose an upcoming callback.');
  const utc = (t) =>
    new Date(t)
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}/, '');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Pimento Works//Callback Desk//EN',
    'BEGIN:VEVENT',
    'UID:' + crypto.randomUUID() + '@pimentoworks.com',
    'DTSTAMP:' + utc(now),
    'DTSTART:' + utc(item.due),
    'DTEND:' + utc(item.due + 10 * minute),
    'SUMMARY:Check Callback Desk',
    'DESCRIPTION:Open your callback list to review the next inquiry.',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:PT0M',
    'DESCRIPTION:Callback due',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    ''
  ].join('\r\n');
}

export function ownerHeading(desk, demo, items, now) {
  const due = items.filter((c) => c.lane === 'queue' && c.due <= now).length;
  const upcoming = items.filter((c) => c.lane === 'queue' && c.due > now).length;
  return `<section class="heading owner-head"><div><h1>My callbacks</h1><div class="sub">${due} due now · ${upcoming} upcoming · ${items.filter((i) => i.lane === 'review').length} to review</div></div>
    <div class="actions">${button('export', 'Export', 'export')}
    ${demo ? button('owner-new', 'Start my list', 'plus', 'btn primary') : button('add-call', 'Add missed call', 'plus', 'btn primary')}</div></section>
    <div class="linebar"><span>${icon('call', 16)} ${demo ? 'Demo Data · Try a sample call' : desk.line ? 'Business line · ' + formatPhone(desk.line.number) : desk.flow === 'owner' ? 'Personal phone · Manual entry' : 'Dispatch workspace'}</span>
    ${desk.line ? button('refresh-line', 'Refresh calls', 'history', 'textbtn') : ''}
    ${demo || desk.flow === 'owner' ? button('line', 'Business line', 'edit', 'textbtn') : button('import', 'Update files', 'upload', 'textbtn')}</div>`;
}
export function ownerQueue(items, state) {
  const tabs = [
    ['queue', 'Callbacks'],
    ['review', 'Review'],
    ['closed', 'Closed']
  ];
  return `<div class="owner-grid"><section class="owner-list panel">
    <div class="tabs">${tabs.map(([lane, name]) => button('owner-tab', name + ' <small>' + items.filter((c) => c.lane === lane).length + '</small>', null, 'tab', 'data-key="' + lane + '" aria-pressed="' + (state.lane === lane) + '"')).join('')}</div>
    <div class="list-tools"><label class="search">${icon('search')}<input type="search" id="search" aria-label="Search calls" placeholder="Search calls" value="${esc(state.query)}"></label></div>
    <div id="owner-rows"></div></section><aside id="owner-card" class="panel"></aside></div>`;
}
export function ownerRows(list, state, now) {
  const visible = list.slice(state.offset, state.offset + 12);
  if (!visible.length)
    return (
      '<div class="empty">' +
      icon('check', 27) +
      '<h3>' +
      (state.query
        ? 'No matching calls'
        : state.lane === 'queue'
          ? 'No callbacks waiting'
          : state.lane === 'review'
            ? 'Nothing to review'
            : 'No closed calls') +
      '</h3></div>'
    );
  return (
    visible
      .map(
        (
          c
        ) => `<button class="owner-row" data-do="owner-pick" data-id="${esc(c.id)}" aria-pressed="${state.id === c.id}">
    ${avatar(c)}<span><b>${esc(c.name) || formatPhone(c.phone)}</b><small>${esc(c.service) || esc(c.source) || 'Service unknown'} · ${c.misses.length} missed</small></span>
    <span class="timing ${c.lane === 'queue' && c.due <= now ? 'coral' : ''}">${c.lane === 'queue' ? dueText(c.due, now) : labels[c.status]}</span>${icon('right', 15)}</button>`
      )
      .join('') +
    (list.length > 12
      ? `<div class="paging"><span>${state.offset + 1}–${state.offset + visible.length} of ${list.length}</span>${state.offset ? button('prev', 'Previous', null, 'textbtn') : ''}${state.offset + 12 < list.length ? button('next', 'Next', null, 'textbtn') : ''}</div>`
      : '')
  );
}
export function ownerCard(item, now, demo, line, mobile = false) {
  if (!item) return '<div class="empty">' + icon('call', 28) + '<h3>Select a call</h3></div>';
  const queue = item.lane === 'queue',
    review = item.lane === 'review';
  const choices = queue
    ? ['booked', 'estimate', 'reminder', 'excluded']
    : item.status === 'booked'
      ? ['completed', 'canceled', 'ready']
      : ['ready'];
  const dial =
    demo || line || item.misses.some((c) => c.businessLine)
      ? button('dial', 'Call back', 'call', 'btn primary')
      : '<a class="btn primary" href="tel:+1' + esc(item.phone) + '">' + icon('call') + 'Call back</a>';
  const history = item.history
    .slice()
    .reverse()
    .map(
      (entry) =>
        `<article><b>${esc(entry.action)}</b><small>${stamp(entry.at)}</small>${entry.notes ? '<p>' + esc(entry.notes) + '</p>' : ''}</article>`
    )
    .join('');
  return `<div class="detail-head"><span class="status ${review ? 'amber' : queue ? 'coral' : 'green'}">${labels[item.status]}</span>${mobile ? button('dismiss', 'Close', 'close', 'textbtn muted') : ''}</div>
    <div class="identity">${avatar(item)}<div><h2>${esc(item.name) || 'Unknown caller'}</h2><div class="number">${formatPhone(item.phone)} ${button('copy', 'Copy', 'copy', 'textbtn muted')}</div></div></div>
    <div class="facts"><div><span>Service</span><b>${esc(item.service) || 'Unknown'}</b></div><div><span>Last missed call</span><b>${fullTime(item.last, now)}</b></div>
    <div><span>Source</span><b>${esc(item.source) || 'Unknown'}</b></div><div><span>${queue ? 'Follow up' : 'Missed calls'}</span><b>${queue ? fullTime(item.due, now) : item.misses.length}</b></div></div>
    ${queue ? dial : ''}
    ${
      review
        ? `<p>${esc(item.reason)}</p>${button('review', 'Review inquiry', 'search', 'btn primary')}`
        : `<div class="decide">${choices.map((key) => button('outcome', actionNames[key], { booked: 'check', estimate: 'doc', reminder: 'clock', excluded: 'close', ready: 'history', completed: 'check', canceled: 'close' }[key], 'btn', 'data-key="' + key + '"')).join('')}${item.lane === 'closed' ? button('log', 'Other outcome', 'edit', 'btn') : ''}</div>`
    }
    ${queue && item.due > now ? button('calendar', 'Download calendar reminder', 'calendar', 'textbtn muted') : ''}
    <div class="activity"><h3>Activity</h3>${history}${item.misses
      .slice()
      .reverse()
      .map((m) => '<article><b>Missed call</b><small>' + stamp(m.at) + '</small></article>')
      .join(
        ''
      )}${item.answer ? '<article><b>Answered call</b><small>' + stamp(item.answer.at) + '</small></article>' : ''}
    ${item.job ? '<article><b>Job ' + esc(item.job.id) + '</b><small>' + esc(item.job.raw) + '</small></article>' : ''}</div>`;
}
