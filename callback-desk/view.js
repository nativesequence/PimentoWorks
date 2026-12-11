import { minute, day, formatPhone, labels, isBooking } from './desk.js';

const paths = {
  inbox: 'M3 5h18v14H3z M3 13h5l2 3h4l2-3h5',
  chart: 'M4 20h16 M5 16v-5m7 5V4m7 12V8',
  load: 'M4 20h16V8H4z M6 4h12 M10 12h4',
  upload: 'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',
  export: 'M12 3v13m-5-5 5 5 5-5M4 15v5h16v-5',
  down: 'm6 9 6 6 6-6',
  right: 'm9 6 6 6-6 6',
  check: 'm4 12 5 5L20 6',
  close: 'M6 6l12 12M6 18 18 6',
  call: 'M8 3H5c-1 0-2 1-2 2 0 8 8 16 16 16 1 0 2-1 2-2v-3l-5-2-2 2c-3-1-5-3-6-6l2-2z',
  missed: 'M3 15q9-6 18 0v4h-4l-1-3q-4-2-8 0l-1 3H3z M5 3l7 6 7-6M5 8V3h5',
  calendar: 'M3 6h18v15H3zM7 3v5m10-5v5M3 11h18m-13 5 2.5 2 5-4',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v5l3 2',
  user: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2a8 5 0 0 1 16 0v2',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
  filter: 'M3 7h3m4 0h11M3 17h11m4 0h3M6 5h4v4H6zM14 15h4v4h-4z',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 11v6M12 7v.1',
  edit: 'm4 16 12-12q1-1 2 0l2 2q1 1 0 2L8 20H4zM14 6l4 4',
  plus: 'M12 4v16M4 12h16',
  copy: 'M9 8h11v13H9zM5 16H4V3h11v1',
  lock: 'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  building: 'M5 21V3h14v18M3 21h18M9 7h1m4 0h1M9 11h1m4 0h1m-5 10v-5h4v5',
  alert: 'M12 3 2 20h20z M12 9v4m0 3v.2',
  doc: 'M5 3h9l5 5v13H5zM14 3v5h5M9 12h6m-6 4h6',
  history: 'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l3 2',
  note: 'M4 4h16v13H9l-5 4zM8 9h8m-8 4h5',
  sort: 'M7 4v16m-4-4 4 4 4-4m6 4V4m-4 4 4-4 4 4'
};
export const icon = (name, size = 18) =>
  '<svg width="' +
  size +
  '" height="' +
  size +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
  paths[name] +
  '"/></svg>';
export const esc = (value) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
export const button = (action, text, symbol, style = 'btn', attrs = '') =>
  '<button type="button" class="' +
  style +
  '" data-do="' +
  action +
  '" ' +
  attrs +
  '>' +
  (symbol ? icon(symbol) : '') +
  text +
  '</button>';
export const tool = (action, title, symbol, style = 'tool') =>
  button(action, '', symbol, style, 'aria-label="' + title + '" title="' + title + '"');
export const fmt = (t, options) => new Date(t).toLocaleString('en-US', options);
export const clock = (t) => fmt(t, { hour: 'numeric', minute: '2-digit' });
export const date = (t) => fmt(t, { month: 'short', day: 'numeric' });
export const stamp = (t) => date(t) + ' · ' + clock(t);
export const localInput = (t) =>
  new Date(t - new Date(t).getTimezoneOffset() * minute).toISOString().slice(0, 16);
export const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
export const fullTime = (t, now) => (sameDay(t, now) ? clock(t) : stamp(t));
const displayName = (item) => esc(item.name || 'Unknown caller');
export const avatar = (item) => {
  const initials = item.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toUpperCase();
  return (
    '<span class="avatar shade' +
    (Number(item.phone.slice(-2)) % 6) +
    '">' +
    (esc(initials) || icon('user')) +
    '</span>'
  );
};
export function header(desk, demo, page) {
  const nav = [
    ['desk', 'Work queue', 'inbox'],
    ['owner', 'Owner mode', 'user'],
    ['outcomes', 'Outcomes', 'chart'],
    ['imports', 'Imports', 'load']
  ];
  return `<header class="top"><div class="wrap bar">
    <div class="brand"><img src="../brand/mark.svg" alt="" width="34" height="34">Pimento Works</div>
    <nav aria-label="Main">${nav.map(([key, label, symbol]) => button('page', label, symbol, 'navbtn', 'data-page="' + key + '" aria-pressed="' + (page === key) + '"')).join('')}</nav>
    <div class="workspace">${demo ? '<span class="demo">Demo Data</span>' : tool('lock', 'Lock workspace', 'lock')}
    <button class="switch" data-do="switch" title="Switch workspace" aria-label="Switch workspace, ${esc(desk.name)}"><span>${esc(desk.name)}</span>${icon('down', 16)}</button></div>
  </div></header>`;
}
export function heading(desk, demo, page, now) {
  const last = desk.imports.at(-1);
  const title = { desk: 'Callback desk', outcomes: 'Outcomes', imports: 'Imports' }[page];
  return `<section class="heading"><div><h1>${title}</h1>
    <div class="sub">${fmt(now, { weekday: 'long', month: 'long', day: 'numeric' })} <i></i>
    <button data-do="evidence">${demo ? '' : 'Observed · '}${last ? 'Dispatch through ' + fullTime(last.through, now) : desk.flow === 'owner' ? 'Owner records' : 'No imports'} ${icon('info', 15)}</button></div></div>
    <div class="actions">${button('export', 'Export', 'export')}${button('import', 'Import CSV', 'upload', 'btn primary')}</div></section>`;
}
function bars(times, now) {
  const end = new Date(now);
  end.setHours(24, 0, 0, 0);
  const buckets = [];
  for (let n = 0; n < 14; n++) {
    const hi = +end;
    end.setHours(end.getHours() - 12);
    const count = times.filter((t) => t >= +end && t < hi).length;
    buckets.unshift(count);
  }
  const max = Math.max(1, ...buckets);
  return (
    '<span class="bars" title="Half-day counts over seven calendar days" aria-hidden="true">' +
    buckets
      .map(
        (n) => '<i style="height:' + Math.max(5, (n / max) * 100) + '%;opacity:' + (n ? 0.8 : 0.2) + '"></i>'
      )
      .join('') +
    '</span>'
  );
}
export function stats(desk, items, now) {
  const metrics = [
    ['Missed calls', 'missed', 'cream', desk.calls.filter((c) => c.status === 'missed'), 'all'],
    ['Callbacks due', 'clock', 'coral', items.filter((c) => c.lane === 'queue' && c.due <= now), 'due'],
    ['Needs review', 'search', 'amber', items.filter((c) => c.lane === 'review'), 'review'],
    ['Jobs booked', 'calendar', 'green', items.filter((c) => isBooking(c.status)), 'bookings']
  ];
  return (
    '<section class="metrics" aria-label="All imports for this location">' +
    metrics
      .map(
        ([label, symbol, color, list, key]) =>
          `<button class="metric ${color}" data-do="metric" data-key="${key}"><span class="m-label">${icon(symbol, 17)}${label}</span><span class="numbers"><strong>${list.length}</strong>${bars(
            list.map((c) => c.at),
            now
          )}</span></button>`
      )
      .join('') +
    '</section>'
  );
}
export function dueText(t, now) {
  const n = Math.ceil(Math.abs(t - now) / minute);
  if (n < 1) return 'Due now';
  const elapsed =
    n >= 1440 ? Math.floor(n / 1440) + 'd' : n >= 60 ? Math.floor(n / 60) + 'h ' + (n % 60) + 'm' : n + 'm';
  return t < now ? elapsed + ' late' : 'In ' + elapsed;
}
export function tabs(items, state) {
  const tabs = [
    ['queue', 'Callbacks'],
    ['review', 'Review'],
    ['closed', 'Closed'],
    ['all', 'All']
  ];
  return `<div class="tabs" aria-label="Queue">
    ${tabs.map(([key, title]) => button('lane', title + ' <small>' + items.filter((i) => key === 'all' || key === i.lane).length + '</small>', null, 'tab', 'data-key="' + key + '" aria-pressed="' + (state.lane === key) + '"')).join('')}
    </div>`;
}
export function queueShell(items, state) {
  return `<section class="board"><div class="panel list">${tabs(items, state)}
    <div class="list-tools"><label class="search">${icon('search')}<input type="search" id="search" value="${esc(state.query)}" autocomplete="off" placeholder="Search inquiries" aria-label="Search inquiries"></label>
    ${button('filters', state.owner || state.focus ? 'Filtered' : 'Filters', 'filter', 'btn small' + (state.owner || state.focus ? ' active' : ''), 'aria-label="Filter inquiries"')}
    ${tool('sort', state.reverse ? 'Reset order' : 'Reverse order', 'sort', 'btn small sort')}</div>
    <div id="rows"></div></div><aside class="panel detail" id="details" aria-label="Selected inquiry"></aside></section>`;
}
export function rowView(items, state, now) {
  if (!items.length)
    return (
      '<div class="empty">' +
      icon('inbox', 28) +
      '<h3>No matching inquiries</h3>' +
      button('clear', 'View all inquiries', null, 'textbtn') +
      '</div>'
    );
  const rows = items.slice(state.offset, state.offset + 12);
  return (
    `<div class="colhead grid"><span>Caller</span><span>Service / Source</span><span>${state.lane === 'queue' ? 'Due' : 'Status'}</span><span>Owner</span></div>` +
    rows
      .map(
        (
          c
        ) => `<button class="row grid" data-do="pick" data-id="${esc(c.id)}" aria-pressed="${c.id === state.id}">
    <span class="person">${avatar(c)}<span><b>${displayName(c)}</b><small>${formatPhone(c.phone)}</small></span></span>
    <span class="service"><b>${esc(c.service) || 'Unspecified'}</b><small>${esc(c.source) || 'Source unknown'}</small></span>
    <span class="due">${
      c.lane === 'queue'
        ? '<b class="' +
          (c.due <= now ? 'coral' : '') +
          '">' +
          dueText(c.due, now) +
          '</b><small>' +
          fullTime(c.due, now) +
          '</small>'
        : '<b class="' +
          (isBooking(c.status) ? 'green' : c.lane === 'review' ? 'amber' : '') +
          '">' +
          labels[c.status] +
          '</b><small>' +
          fullTime(c.at, now) +
          '</small>'
    }</span>
    <span class="owner ${c.owner ? '' : 'dim'}">${esc(c.owner) || 'Unassigned'}</span>${icon('right', 15)}</button>`
      )
      .join('') +
    `<div class="paging"><span>${state.offset + 1}–${state.offset + rows.length} of ${items.length} inquiries</span>${state.offset ? button('prev', 'Previous', null, 'textbtn') : ''}${items.length > state.offset + 12 ? button('next', 'Next', null, 'textbtn') : ''}</div>`
  );
}

export function details(c, now, demo, mobile = false, businessLine = false) {
  if (!c) return '<div class="empty">Select an inquiry to see its history.</div>';
  const queue = c.lane === 'queue',
    review = c.lane === 'review';
  const events = c.misses.map((m) => ({
    at: m.at,
    title: 'Missed call',
    text: m.source || 'Source unknown',
    symbol: 'missed',
    color: 'coral'
  }));
  if (c.answer) events.push({ at: c.answer.at, title: 'Answered call', text: c.answer.source, symbol: 'call' });
  for (const h of c.history) events.push({ at: h.at, title: h.action, text: h.notes, symbol: 'note' });
  if (c.job)
    events.push({
      at: c.job.at,
      title: 'Job ' + c.job.id + ' created',
      text: c.job.raw,
      symbol: 'calendar',
      color: 'green'
    });
  const status = queue ? (c.status === 'retry' ? 'Try again' : 'Needs callback') : labels[c.status];
  return `<div class="detail-head"><span class="status ${queue ? 'coral' : review ? 'amber' : isBooking(c.status) ? 'green' : ''}">${status}</span>
    ${mobile ? tool('dismiss', 'Close details', 'close') : button('edit', 'Edit', 'edit', 'edit')}</div>
    <div class="identity">${avatar(c)}<div><h2>${displayName(c)}</h2>
    <div class="number">${queue && !demo && !businessLine && !c.misses.some((m) => m.businessLine) ? '<a class="dial" href="tel:+1' + esc(c.phone) + '">' + icon('call', 16) + ' ' + formatPhone(c.phone) + '</a>' : formatPhone(c.phone)} ${tool('copy', 'Copy phone number', 'copy')}</div></div></div>
    <div class="facts"><div><span>Service</span><b>${esc(c.service) || 'Unspecified'}</b></div>
    <div><span>Source</span><b>${esc(c.source) || 'Unknown'}</b></div>
    <div><span>Owner</span><button class="inline" data-do="edit">${esc(c.owner) || 'Assign owner'} ${icon('edit', 14)}</button></div>
    <div><span>${queue ? 'Callback due' : 'Last missed call'}</span><b class="${queue && c.due < now ? 'coral' : ''}">${fullTime(queue ? c.due : c.last, now)}</b></div></div>
    ${
      queue
        ? `<div class="detail-actions">${button('log', 'Log callback', 'call', 'btn primary')}${button('edit', 'Reschedule', 'clock', 'btn')}</div>`
        : `<div class="reason">${icon(review ? 'alert' : 'info', 16)}<span>${esc(c.reason)}</span></div>
      <div class="detail-actions">${button(review ? 'review' : 'log', review ? 'Review inquiry' : 'Update outcome', review ? 'search' : 'edit', 'btn primary')}${button('edit', 'Edit', 'edit', 'btn')}</div>`
    }
    <section class="history"><h3>Activity <small>${events.length}</small></h3>
    ${events
      .sort((a, b) => b.at - a.at)
      .map(
        (e) =>
          `<div class="event"><span class="event-icon ${e.color || ''}">${icon(e.symbol, 15)}</span><div><b>${esc(e.title)}</b><small>${esc(e.text)}</small></div><time>${fullTime(e.at, now)}</time></div>`
      )
      .join('')}</section>
    <button class="textbtn muted" data-do="evidence">${icon('info', 15)} How we checked this</button>`;
}
export function outcomes(items, now, demo) {
  const booked = items.filter((c) => isBooking(c.status));
  const completed = booked.filter((c) => c.status === 'completed');
  const other = items.filter((c) => c.lane === 'closed' && !isBooking(c.status));
  const sources = new Map();
  for (const c of items) {
    const source = c.source || 'Unknown';
    if (!sources.has(source)) sources.set(source, []);
    sources.get(source).push(c);
  }
  return `<section class="panel report"><h2>From missed call to completed job</h2>
    <p>${demo ? 'Demo Data' : 'Observed records and manual updates'} · All inquiries · Bookings include completed jobs. Totals show recorded outcomes, without attributing extra revenue to callbacks.</p>
    <div class="totals">${[
      ['Inquiries', items],
      ['Booked', booked],
      ['Completed', completed],
      ['Other closures', other]
    ]
      .map(([label, group]) => '<div><span>' + label + '</span><strong>' + group.length + '</strong></div>')
      .join('')}</div>
    <h3>By first call source</h3><div class="table-scroll"><table><thead><tr><th>Source</th><th>Inquiries</th><th>Open</th><th>Booked</th><th>Completed</th></tr></thead><tbody>${[...sources].map(([name, list]) => `<tr><td>${esc(name)}</td><td>${list.length}</td><td>${list.filter((c) => c.lane !== 'closed').length}</td><td>${list.filter((c) => isBooking(c.status)).length}</td><td>${list.filter((c) => c.status === 'completed').length}</td></tr>`).join('')}</tbody></table></div>
    ${button('metric', 'Inspect booked jobs', 'calendar', 'btn', 'data-key="bookings"')}</section>`;
}
export function imports(desk, demo) {
  return `<section class="panel report"><h2>Import history</h2>
  <p>${demo ? 'Import files to start a separate client workspace.' : 'Records stay encrypted in this browser. Save an encrypted backup before clearing site data or changing devices.'}</p>
  ${button('templates', 'Download CSV templates', 'export', 'btn')}
  ${desk.flow === 'owner' ? button('line', 'Business line', 'call', 'btn') : ''}
  ${[...(desk.lineImports || [])]
    .reverse()
    .map(
      (b) =>
        `<article class="batch">${icon('call', 23)}<div><b>${esc(b.source)} · ${formatPhone(b.number)}</b><small>${stamp(b.at)} · ${b.skipped || 0} records skipped</small></div><b>${b.added} new calls · ${b.missed} missed</b></article>`
    )
    .join('')}
  ${[...desk.imports]
    .reverse()
    .map(
      (batch) =>
        `<article class="batch">${icon('doc', 23)}<div><b>${esc(batch.calls)} · ${esc(batch.jobs)}</b><small>Imported ${stamp(batch.at)} · Dispatch through ${stamp(batch.through)}</small></div><b>${batch.newCalls} new calls · ${batch.newJobs} new jobs</b></article>`
    )
    .join('')}</section>`;
}
