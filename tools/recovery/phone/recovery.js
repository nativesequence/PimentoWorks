import {
  MIN,
  DAY,
  workspace,
  perform,
  worklist,
  totals,
  stages,
  openLead,
  readyNow,
  ensure,
  addEvent,
  dispatchJob,
  matchJobs
} from './recovery-core.js';
import { esc as e, icon, localInput, stamp, clock } from './view.js';
import { formatPhone as phone } from './desk.js';
import { phoneOf, timeOf, csvText } from './files.js';

import { audit, auditFile, fileWorkspace, templates as headers, bounds } from './recovery-audit.js';
import { auditScreen, auditRows, scenario } from './audit-view.js';
import { reminderFile } from './owner.js';
import {
  hoursOf,
  localParts,
  nextOpening,
  insights,
  dailySummary,
  action12,
  lostReasons,
  captureFields,
  isLate
} from './insights.js';
import { makePDF, readImage, protect, unprotect } from './assist.js';
import { groups } from './recovery-audit.js';
import { held } from './recovery-core.js';
import {
  dayPlan,
  nextMorning,
  selectQueue,
  sourceStats,
  replyStats,
  updateWithVersion,
  checkContact
} from './recovery-tools.js';

const tabId = crypto.randomUUID();
let myHolder = '',
  period = 'month',
  comparison = null,
  reportData = null,
  assumptions = ['650', '35', '10'],
  auditDetails = null,
  auditLimit = 25;
let scope = 'all',
  queueLimit = 25,
  reportLimit = 25,
  dialogRows = [],
  lastPaint = 0;
let currency = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0
});
let precise = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const groupTime = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
function clearQuery() {
  query = '';
  scope = 'all';
  queueLimit = 25;
  reportLimit = 25;
}
document.title = 'Recovery | Pimento Works';
const $ = (q) => document.querySelector(q),
  app = $('#app'),
  modal = $('#modal'),
  notice = $('#notice');
let session = null,
  locations = [],
  page = 'today',
  lane = 'next',
  selected = '',
  days = 7,
  query = '',
  offline = '',
  timer,
  handler,
  working = false,
  seq = 0,
  autoNext = false,
  afterCall = '',
  pendingImport,
  alertOn = false;
const changes = typeof BroadcastChannel === 'function' ? new BroadcastChannel('pw-recovery-version') : null;
let recognition,
  practice,
  lastBusy = 0;
const today = () => Date.now();
const demo = () => !session;
const model = () => session?.state || practice;

const money = (n) => (n % 100 === 0 ? currency : precise).format(n / 100);
const price = (v) => {
  const text = String(v || '0').replace(/[$,]/g, '');
  ensure(/^\d+(\.\d{1,2})?$/.test(text), 'Check the dollar amount.');
  return Math.round(Number(text) * 100);
};
const count = (n, label) => `${n} ${label}${n === 1 ? '' : 's'}`;
function age(t) {
  const m = Math.max(0, Math.floor((today() - t) / MIN));
  return m < 1
    ? 'Just now'
    : m < 60
      ? m + 'm ago'
      : m < 1440
        ? Math.floor(m / 60) + 'h ago'
        : Math.floor(m / 1440) + 'd ago';
}
const btn = (key, text, symbol = '', klass = '', value = '') =>
  `<button type="button" data-act="${key}" data-val="${e(value)}" class="${klass}">${symbol ? icon(symbol, 18) : ''}${text}</button>`;
const fact = (a, b) => `<div class="fact"><span>${a}</span><strong>${b}</strong></div>`;
const pill = (text, tone = '') => `<span class="pill ${tone}">${text}</span>`;
function fictional() {
  const s = workspace('Peachtree Heating & Air'),
    now = today();
  const data = [
    ['Sarah Mitchell', 'No cooling', 'Google Ads', 24, 'new'],
    ['James Allen', 'Thermostat repair', 'Google Maps', 17, 'new'],
    ['Avery Brooks', 'Furnace tune-up', 'Referral', 4600, 'estimate'],
    ['Dana Pierce', 'Heat pump service', 'Website', 5, 'new'],
    ['Antonio Cruz', 'AC maintenance', 'Business line', 91, 'retry'],
    ['Maya Lee', 'Heat pump install', 'Google Maps', 118, 'review'],
    ['Jordan Bell', 'New thermostat', 'Google Ads', 520, 'booked'],
    ['Olivia Bennett', 'AC repair', 'Google Ads', 1790, 'completed'],
    ['Sam Reyes', 'Duct cleaning', 'Business line', 4590, 'completed'],
    ['David Park', 'AC service', 'Website', 6240, 'declined'],
    ['Lee Morgan', 'System check', 'Referral', 13400, 'declined'],
    ['Jesse Miles', 'Mini split', 'Referral', 17450, 'booked']
  ];
  for (const [i, [name, service, source, mins, stage]] of data.entries()) {
    const at = now - mins * MIN,
      phone = '40455501' + (14 + i);
    const l = addEvent(
      s,
      {
        name,
        service,
        source,
        at,
        phone,
        kind: i === 0 ? 'voicemail' : 'missed',
        summary:
          i === 0 ? 'Upstairs AC stopped cooling. Asked for a visit today and a call before arrival.' : '',
        urgent: i === 0
      },
      at,
      'Demo Data'
    );
    if (!i) addEvent(s, { phone, at: at + 7 * MIN }, at + 7 * MIN, 'Demo Data');
    if (stage === 'completed') {
      dispatchJob(
        s,
        {
          id: 'J-20' + i,
          name,
          service,
          phone,
          status: stage,
          at: at + 6 * MIN,
          updated: at + 120 * MIN,
          invoice: 'INV-20' + i,
          amount: i === 7 ? 85000 : 40000
        },
        at + 120 * MIN,
        'Demo Data'
      );
      matchJobs(s, at + 120 * MIN);
    } else if (stage !== 'new') {
      perform(
        s,
        {
          op: 'outcome',
          stage,
          lead: l.id,
          amount: 67500,
          due: i === 2 ? now - 14 * MIN : now + 35 * MIN,
          attempted: i !== 5,
          note: i === 5 ? 'Same phone number as an existing booking. Confirm first.' : ''
        },
        at + 4 * MIN,
        'Demo Data'
      );
    }
  }

  const demoLead = (i) => s.leads.find((l) => l.phone === '40455501' + (14 + i));
  action12(s, { op: 'preferences', margin: 45 }, now, 'Demo Data');
  demoLead(9).lostReason = 'Availability';
  demoLead(10).lostReason = 'Price';
  const paid = demoLead(7);
  paid.payment = { invoice: paid.invoice.id, by: 'Demo Data', amount: 85000, at: now - 60 * MIN };
  paid.recovery = { confirmed: true, by: 'Demo Data', at: now - 60 * MIN };
  paid.history.unshift({
    at: now - 60 * MIN,
    what: 'Recovery confirmed',
    by: 'Demo Data',
    note: 'Customer booked during a return call.'
  });
  demoLead(0).assignee = 'Owner';
  action12(s, { op: 'spend', source: 'Google Ads', amount: 21000, at: now - DAY }, now, 'Demo Data');
  return s;
}
practice = fictional();
function demoMonth() {
  const s = workspace('Demo Data'),
    { start } = bounds(today(), 'month');
  const names = [
    'Logan Reed',
    'Morgan Brooks',
    'Ellis Hall',
    'Reese Perez',
    'Noah Park',
    'Riley Moore',
    'Jamie Evans',
    'Dakota Ellis',
    'Ari Stone',
    'Parker Hill',
    'Jordan Lake',
    'Cam Drew'
  ];
  for (const [i, name] of names.entries()) {
    const at = start + (2 + i * 2) * DAY + 10 * 60 * MIN;
    const item = {
      name,
      at,
      service: ['AC repair', 'No heat', 'Duct cleaning'][i % 3],
      phone: '40455501' + (40 + i),
      source: 'Demo Data'
    };
    const l = addEvent(s, item, at, 'Demo Data');
    if (i % 3 === 0) addEvent(s, { ...item, at: at + 4 * MIN }, at + 4 * MIN, 'Demo Data');
    if (i >= 4 && i <= 7) {
      const done = i < 7;
      dispatchJob(
        s,
        {
          ...item,
          id: 'D' + i,
          status: done ? 'completed' : 'booked',
          at: at + 20 * MIN,
          updated: at + 90 * MIN,
          invoice: done ? 'DEMO-' + i : '',
          amount: done ? [85000, 32500, 65000][i - 4] : 0
        },
        at + 90 * MIN,
        'Demo Data'
      );
    } else if (i >= 8)
      perform(
        s,
        {
          op: 'outcome',
          lead: l.id,
          stage: ['retry', 'handled', 'declined', 'review'][i - 8],
          attempted: i === 8,
          due: at + 30 * MIN,
          note: i === 11 ? 'Check possible booking.' : ''
        },
        at + 15 * MIN,
        'Demo Data'
      );
    addEvent(s, { phone: '40455501' + (70 + i), kind: 'answered', at }, at, 'Demo Data');
  }
  matchJobs(s, today());
  return s;
}
const sampleMonth = demoMonth();
const staticMonth = () => demo() && period === 'month' && !comparison;
const auditState = () => comparison || (staticMonth() ? sampleMonth : model());
function auditPage() {
  const base = auditState();
  reportData = audit(base, today(), period);
  return auditScreen(
    reportData,
    assumptions,
    comparison ? 'File preview' : demo() ? 'Demo Data' : 'Location records',
    base.jobs.length > 0,
    base.syncIssue || base.skipped || (base.line && today() - base.syncAt > 30 * MIN)
  );
}
function previewFiles() {
  dialog(
    'Compare calls and jobs',
    `<p>Choose one business. This comparison runs in this tab and leaves your queue unchanged. Use dates with time zones. Dates without a zone use this device’s time.</p>
 <div class="strip">${btn('template', 'Call template', 'doc', '', 'calls')}${btn('template', 'Job template', 'doc', '', 'jobs')}</div>
 <label>Calls CSV<input type="file" name="calls" accept=".csv,text/csv" required></label>
 <label>Jobs CSV (optional)<input type="file" name="jobs" accept=".csv,text/csv"></label>
 <label>Period<select name="window">${[
   ['month', 'Last month'],
   ['7', 'Past 7 days'],
   ['30', 'Past 30 days']
 ]
   .map(([k, v]) => `<option value="${k}" ${k === period ? 'selected' : ''}>${v}</option>`)
   .join('')}</select></label>
 <small>Up to 500 rows per file. Include relevant job updates after the period. Use only authorized business records.</small>`,
    'Run audit',
    async (f) => {
      ensure(
        f.calls.size && f.calls.size <= 450000 && f.jobs.size <= 450000,
        'Choose a calls file. Each file must be under 450 KB.'
      );
      if (f.jobs.name) ensure(f.jobs.size, 'The jobs file is empty.');
      comparison = fileWorkspace(await f.calls.text(), f.jobs.size ? await f.jobs.text() : null, today());
      period = f.window;
      close();
      render();
    }
  );
}
function auditList() {
  const { rows } = auditDetails;
  return (
    (rows.slice(0, auditLimit).join('') || '<p>No matching records.</p>') +
    (rows.length > auditLimit ? btn('auditMore', 'Show more', 'down', 'wide') : '')
  );
}
function msg(t) {
  notice.textContent = t;
  notice.classList.add('seen');
  clearTimeout(timer);
  timer = setTimeout(() => notice.classList.remove('seen'), 4000);
}
function close() {
  recognition?.abort();
  recognition = null;
  dialogRows = [];
  auditDetails = null;
  modal.close();
  modal.innerHTML = '';
  handler = null;
  autoNext = false;
  afterCall = '';
  pendingImport = null;
}
function error(err) {
  const el = modal.querySelector('[role=alert]');
  if (el) {
    el.textContent = err.message;
    el.scrollIntoView({ block: 'nearest' });
  } else msg(err.message);
}
function dialog(title, content, submit = '', fn = null) {
  modal.innerHTML = `<form><div class="between"><h2 id="modal-title">${title}</h2><button type="button" class="x" aria-label="Close" data-act="close">${icon('close')}</button></div>${content}<div role="alert"></div>${submit ? `<button type="submit" class="hot wide">${submit}${icon('right')}</button>` : ''}</form>`;
  handler = fn;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
  modal
    .querySelector('input:not([type=checkbox]),select,button[type=submit]')
    ?.focus({ preventScroll: true });
}
function field(label, name, type = 'text', other = '') {
  return `<label>${label}<input name="${name}" type="${type}" ${other}></label>`;
}
const check = (label, name = 'confirm', required = 'required') =>
  `<label class="check"><input type="checkbox" name="${name}" ${required}>${label}</label>`;
async function rpc(body) {
  const r = await fetch('/api/recovery', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(40000)
  });
  if (!r.headers.get('Content-Type')?.includes('application/json'))
    throw Error('Sign in to the private pilot to use cloud locations.');
  const x = await r.json();
  if (!r.ok)
    throw Object.assign(Error(x.error || 'Could not connect. Refresh the page.'), { status: r.status });
  return x;
}
async function work(c) {
  seq++;
  c = { ...c, tab: tabId };
  if (demo()) {
    const draft = structuredClone(practice);
    action12(draft, { ...c, holder: tabId }, today(), 'Demo Data');
    practice = draft;
  } else {
    const res = await updateWithVersion(session, c, rpc);
    session = res;
    changes?.postMessage({ id: res.id, version: res.version });
    offline = '';
    const { code, feedKey } = res;
    delete res.code;
    delete res.feedKey;
    if (code || feedKey) return { code, feedKey };
    if (res.redirect) {
      const link = res.redirect;
      delete res.redirect;
      return { redirect: link };
    }
  }
}
async function refresh(force = false) {
  if (
    working ||
    modal.open ||
    document.hidden ||
    (!force && document.activeElement?.matches('input,select,textarea'))
  )
    return;
  const current = ++seq;
  try {
    if (page === 'ops') {
      const r = await rpc({ op: 'list' });
      if (current !== seq) return;
      locations = r.locations;
    }
    if (session && page !== 'ops') {
      const r = await rpc({ op: 'load', id: session.id, version: session.version });
      if (current !== seq || modal.open) return;
      if (
        r.unchanged &&
        !force &&
        !offline &&
        Math.floor(lastPaint / MIN) === Math.floor(today() / MIN) &&
        !(lastBusy && lastBusy <= today())
      )
        return;
      if (!r.unchanged) session = r;
    }
    if (!session && page !== 'ops' && force) {
      await rpc({ op: 'list' });
      if (current !== seq) return;
    }
    if (session || page === 'ops' || force) offline = '';
    render();
    if (force) msg('Up to date');
  } catch (err) {
    if (current !== seq) return;
    if (err.message === 'Location unavailable.') {
      session = null;
      locations = [];
      page = 'ops';
      localStorage.removeItem('pw-recovery');
    }
    offline = err.message;
    render();
  }
}
async function choose(id) {
  seq++;
  const r = id ? await rpc({ op: 'load', id }) : null;
  session = r;
  offline = '';
  if (id) localStorage.setItem('pw-recovery', id);
  else localStorage.removeItem('pw-recovery');
  reset();
}
function reset() {
  close();
  lastBusy = 0;
  comparison = null;
  reportData = null;
  myHolder = '';
  assumptions = ['650', '35', '10'];
  lane = 'next';
  clearQuery();
  selected = '';
  page = 'today';
  render();
  window.scrollTo(0, 0);
}
function header(s) {
  const nav = [
    ['today', 'Today', 'inbox'],
    ['audit', 'Audit', 'doc'],
    ['report', 'Results', 'chart'],
    ['ops', 'Locations', 'building'],
    ['settings', 'Settings', 'filter']
  ];
  return `<header class="top"><div class="shell bar"><div class="brand"><img src="../brand/mark.svg" width="31" alt="">Pimento Works <span>Recovery</span></div>
 <nav>${nav.map(([key, label, i]) => btn('nav', label, i, page === key ? 'active' : '', key)).join('')}</nav>
 <div class="loc">${btn('nav', `<span>${page === 'ops' ? 'Operations' : e(s.name)}</span>${icon('down', 14)}`, '', 'subtle', 'ops')}</div></div></header>`;
}
function status(s) {
  const stale = s.line && s.syncAt && today() - s.syncAt > 30 * MIN;
  const warnings = [
    offline,
    s.paused ? 'Offboarded. Go to Settings to resume.' : '',
    session?.role === 'viewer' ? 'Read-only team access.' : '',
    ...Object.entries(s.connections || {})
      .filter(([, c]) => c.error || c.limited || (c.auto && today() - c.at > 60 * MIN))
      .map(
        ([id, c]) =>
          sources[id][0] +
          ' · ' +
          (c.error || (c.limited ? 'Limited import. Check the provider.' : 'Refresh overdue.'))
      ),
    s.syncIssue,
    session?.storagePercent >= 80
      ? 'Storage at ' + session.storagePercent + '%. Export history and review older closed records.'
      : '',
    stale ? 'Business line overdue for refresh. Check before calling.' : '',
    s.skipped ? `${s.skipped} provider records skipped. Check the call log.` : ''
  ].filter(Boolean);
  return `${warnings.length ? `<div class="warn">${icon('alert')}<span>${e(warnings.join(' '))}</span>${btn('refresh', 'Refresh')}</div>` : ''}
 ${demo() && page !== 'ops' && page !== 'audit' ? `<div class="demo"><div>${pill('Demo Data', 'gold')}<span>Practice with sample calls. Changes stay in this tab.</span></div>${btn('newLocation', 'Create a location', 'plus', 'link')}</div>` : ''}`;
}
function stampLead(l) {
  if (l.stage === 'review') return pill('Check first', 'gold');
  if (!openLead(l)) return pill(stages[l.stage], l.stage === 'canceled' ? '' : 'green');
  if (l.stage === 'estimate') return pill('Estimate', 'gold');
  if (l.urgent) return pill('Priority', 'coral');
  if (l.stage === 'retry') return pill('Retry');
  return '';
}
const fullName = (l) => e(l.name || phone(l.phone));
const initials = (l) =>
  e(
    l.name
      ? l.name
          .split(/\s+/)
          .slice(0, 2)
          .map((p) => p[0])
          .join('')
          .toUpperCase()
      : l.phone.slice(-2)
  );
function row(l) {
  const when = held(l, today())
    ? 'Reserved'
    : openLead(l)
      ? l.due <= today()
        ? 'Due now'
        : l.stage === 'new'
          ? 'New'
          : new Date(l.due).toDateString() === new Date().toDateString()
            ? groupTime.format(l.due)
            : stamp(l.due)
      : stages[l.stage];
  return `<button class="lead" data-act="detail" data-val="${e(l.id)}"><span class="initial i${Number(l.phone.slice(-1)) % 4}">${initials(l)}</span>
 <span class="label"><strong>${fullName(l)} ${l.urgent ? '<i class="dot"></i>' : ''}</strong><small>${l.assignee ? e(l.assignee) + ' · ' : ''}${e(l.service || l.source)} · ${l.stage === 'estimate' || l.estimatePending ? money(l.amount) + ' estimate' : l.scheduled ? 'Scheduled' : l.stage === 'retry' ? 'Try again' : l.misses ? count(l.misses, 'missed call') : 'Web inquiry'}</small></span>
 <span class="when ${openLead(l) && l.due <= today() ? 'red' : ''}">${when}<small>${age(l.last)}</small></span>${icon('right', 16)}</button>`;
}
const filters = (s) => ({
  next: worklist(s, today()),
  review: s.leads.filter((l) => l.stage === 'review'),
  closed: s.leads.filter((l) => !openLead(l) && l.stage !== 'review')
});
function listPart(items, limit, key) {
  const extra = items.length - limit;
  return (
    items.slice(0, limit).map(row).join('') +
    (extra > 0
      ? btn(key, 'Show ' + Math.min(extra, 25) + ' more · ' + extra + ' remaining', 'down', 'wide subtle')
      : '')
  );
}
function inspectList(title, list) {
  dialogRows = list;
  dialog(
    title,
    '<div id="drilldown">' + (listPart(list, 25, 'moreSlice') || '<p>No matching records.</p>') + '</div>'
  );
}
function queueList(s, groups = filters(s)) {
  const list = selectQueue(groups[lane], lane === 'next' ? scope : 'all', query, today());
  const filtered = query || scope !== 'all';
  return (
    listPart(list, queueLimit, 'moreCalls') ||
    `<div class="empty">${icon('check', 26)}<h3>${filtered ? 'No matching calls' : lane === 'next' ? 'All caught up' : 'Nothing here yet'}</h3>${filtered ? btn('clear', 'Clear filters', 'close') : lane === 'next' ? btn('add', 'Add an inquiry', 'plus') : ''}</div>`
  );
}
function queueChips(groups) {
  if (lane !== 'next' || !groups.next.length) return '';
  return (
    '<div class="switches" aria-label="Filter callbacks">' +
    [
      ['all', 'All'],
      ['ready', 'Ready'],
      ['later', 'Later'],
      ['estimates', 'Estimates']
    ]
      .map(([key, label]) => btn('scope', label, '', key === scope ? 'chosen' : '', key))
      .join('') +
    '</div>'
  );
}
const planNames = {
  overnight: 'Overnight',
  overdue: 'Due now',
  scheduled: 'Later today',
  estimates: 'Estimates',
  review: 'Review'
};
function morningPlan(s, now) {
  const plan = dayPlan(s, now),
    amount = plan.estimates.reduce((v, l) => v + l.amount, 0);
  return `<section class="plan panel"><div class="planTitle">${icon('calendar', 22)}<div><strong>Morning briefing</strong><small>${s.prefs ? 'Previous close to ' + e(hoursOf(s).start) : 'Overnight · 5 PM to 8 AM'}</small></div></div>
 <div class="planNumbers">${Object.entries(planNames)
   .map(([k, label]) =>
     btn(
       'plan',
       `<b>${k === 'estimates' ? money(amount) : plan[k].length}</b><span>${label}</span>`,
       '',
       'subtle',
       k
     )
   )
   .join('')}</div></section>`;
}
function home(s) {
  const now = today(),
    groups = filters(s),
    list = groups.next,
    ready = list.filter((l) => readyNow(l, now));
  const pick = ready.find((l) => !held(l, now)),
    t = totals(s, now),
    busy = s.busyUntil > now;
  const title = busy
    ? 'On a job'
    : ready.length
      ? count(ready.length, 'follow-up') + ' waiting'
      : 'You’re caught up';
  const tabs = [
    ['next', 'Callbacks'],
    ['review', 'Review'],
    ['closed', 'Closed']
  ];
  const cover = busy
    ? `<div class="caps">${icon('clock')} UNTIL ${clock(s.busyUntil)}</div><h2>${count(ready.length, 'inquiry').replace('inquirys', 'inquiries')} waiting</h2><p>New leads still arrive. Owner alerts resume when you finish.</p>${btn('doneBusy', 'I’m available', 'check', 'hot wide')}`
    : ready.length && !pick
      ? `<div class="caps">IN PROGRESS</div><h2>Callbacks reserved</h2><p>Open a reserved call to review its status.</p>`
      : pick
        ? `<div class="between"><div class="caps">UP NEXT</div>${stampLead(pick)}</div><h2>${fullName(pick)}</h2><p>${e(pick.service || 'Service unknown')} · ${e(pick.source)}</p>
 <p class="summary">${e(pick.history.find((x) => x.note)?.note || pick.summary || `${count(pick.misses, 'missed call')} · Last contact ${age(pick.last)}`)}</p>${pick.summary && !pick.history.some((x) => x.note) ? `<small>${demo() ? 'Demo Data · Sample voicemail' : 'CallRail AI · Check the original voicemail'}</small>` : ''}
 <div class="strip">${btn('begin', 'Start callbacks', 'call', 'hot', pick.id)}${btn('detail', 'Details', '', 'bare', pick.id)}</div>`
        : `<div class="caps">NEXT UP</div><h2>${list.length ? stamp(list[0].due) : 'No calls due'}</h2><p>${list.length ? fullName(list[0]) + ' · ' + e(stages[list[0].stage]) : groups.review.length ? 'Review held inquiries before calling.' : 'Add a missed call or connect a business number.'}</p>${list.length ? btn('detail', 'Open reminder', 'clock', '', list[0].id) : groups.review.length ? btn('tab', 'Review inquiries', 'search', '', 'review') : btn('add', 'Add an inquiry', 'plus', 'hot')}`;
  return `<div class="heading"><div><div class="caps">${new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }).toUpperCase()}</div><h1>${title}</h1><div class="muted">${groups.review.length + ' held for review'} · ${list.length - ready.length} scheduled</div></div>
 <div class="strip">${btn(busy ? 'doneBusy' : 'busy', busy ? 'Finish job' : 'On a job', 'clock')}${btn('capture', 'Smart capture', 'upload')}${btn('add', 'Add inquiry', 'plus', 'hot')}</div></div>
 ${todayRibbon(s, now)}${morningPlan(s, now)}<div class="layout"><aside><section class="panel featured">${cover}</section>
 ${btn('nav', 'Revenue Recovery Audit', 'doc', 'auditLink', 'audit')}<section class="panel weekly"><div class="between"><b>Last 7 days</b>${btn('nav', 'See results', 'right', 'link', 'report')}</div><div class="spread">${fact('Booked', t.booked.length)}${fact('Completed', t.done.length)}${fact('Invoiced', money(t.invoiced))}</div></section>
 ${!demo() ? btn('nav', s.line ? (s.syncAt ? 'Synced ' + age(s.syncAt) : 'Review connection') : 'Connect a business line', s.line ? 'history' : 'plus', 'subtle wide', 'settings') : ''}</aside>
 <section class="panel queue"><div class="tabs" aria-label="Inquiry status">${tabs.map(([k, v]) => btn('tab', `${v} <b>${groups[k].length}</b>`, '', lane === k ? 'active' : '', k)).join('')}</div><label class="search">${icon('search')}<input id="search" type="search" aria-label="Search inquiries" placeholder="Search by name, phone or service" value="${e(query)}"></label>${queueChips(groups)}<div id="rows">${queueList(s, groups)}</div></section></div>`;
}
function breakdown(leads) {
  const a = sourceStats(leads),
    timing = replyStats(leads);
  if (!leads.length) return '';
  return `<section class="panel analytics"><div class="pad"><div class="caps">FIRST CALLBACK ATTEMPT</div><div class="timing">
 ${btn('times', fact('Median wait', timing.median === null ? 'No data' : timing.median + ' min'), '', 'subtle', 'leads')}
 ${btn('times', fact('Within 15 minutes', timing.quick.length + ' of ' + timing.leads.length), '', 'subtle', 'quick')}</div>
 <small>Only inquiries with a recorded attempt time count here. Select a number to see the calls.</small></div>
 <div class="pad"><h2>Where jobs came from</h2><small>Select a source to see the inquiries behind the numbers.</small></div>
 <div class="sourceRow captions"><span>Source</span><span>Inquiries</span><span>Booked</span><span>Invoiced</span></div>
 ${a.map((v, i) => btn('source', `<span>${e(v.name)}</span><span>${v.leads.length}</span><span>${v.booked}</span><span>${money(v.invoiced)}</span>`, '', 'sourceRow', i)).join('')}</section>`;
}
function report(s) {
  const t = totals(s, today(), days);
  return `<div class="heading"><div><div class="caps">INQUIRIES RECEIVED</div><h1>Recovery results</h1><p>Last ${days} days · ${e(s.name)}</p></div><div class="strip">${[7, 30].map((d) => btn('days', d + ' days', '', days === d ? 'active' : '', d)).join('')}${btn('export', 'CSV', 'export')}</div></div>
 ${dashboard(s)}
 <div class="metrics">${[
   ['Missed calls', t.missed, 'misses'],
   ['Inquiries', t.window.length, 'all'],
   ['Callback attempted', t.attempted.length, 'attempted'],
   ['Jobs booked', t.booked.length, 'booked'],
   ['Completed', t.done.length, 'done'],
   ['Estimates open', money(t.outstanding), 'estimates']
 ]
   .map(([label, num, id]) => btn('slice', fact(label, num), '', 'panel', id))
   .join('')}</div>
 <div class="audit"><div><h2>${days === 30 ? '30-day call checkup' : 'Follow-up check'}</h2><small>Open or held inquiries with no recorded attempt since their latest missed call in this period. Calls placed on a personal phone may be missing.</small></div><div class="strip">${btn('slice', t.qualified.length + ' qualified', 'check', '', 'qualified')}${btn('slice', t.unresolved.length + ' to check', 'search', '', 'unresolved')}</div></div>
 <section class="panel summary-box"><div class="caps">INVOICED ON COMPLETED JOBS</div><h1>${money(t.invoiced)}</h1>
 <div class="spread">${fact('Signed feed', money(t.signed))}${fact(demo() ? 'Demo Data' : 'Other invoices', money(t.invoiced - t.signed))}${fact('Owner reported separately', money(t.reported))}</div>
 <p>Missed calls use the call time. Other totals use the inquiry’s first contact in this period. A booking includes completed work. Each invoice counts once. These totals do not prove incremental revenue or payment.</p></section>
 ${breakdown(t.window)}<section class="panel"><div class="pad between"><h2>Inquiry history</h2>${btn('print', 'Print report', 'doc')}</div>${listPart(t.window, reportLimit, 'moreReport') || '<p class="pad">No inquiries in this period.</p>'}</section>`;
}
function ops() {
  return `<div class="heading"><div><div class="caps">PIMENTO WORKS · OPERATIONS</div><h1>Locations</h1><p>Only locations you own or have joined appear here.</p></div><div class="strip">${btn('join', 'Join with code')}${btn('newLocation', 'Create location', 'plus', 'hot')}</div></div>
 ${portfolio()}
 ${
   locations
     .map(
       (
         l
       ) => `<section class="panel location"><div class="between"><h2>${e(l.name)}</h2>${btn('choose', 'Open', 'right', '', l.id)}</div>
 <p>${e(l.role || 'owner')} · ${l.paused ? 'Offboarded' : (l.providers || 0) + ' other connections'} · ${l.issue && !l.connected ? e(l.issue) : l.connected ? (l.issue ? e(l.issue) : 'CallRail · ' + (l.syncAt ? 'Synced ' + age(l.syncAt) : 'Awaiting first sync')) : 'Manual entry'}${l.skipped ? ' · ' + l.skipped + ' skipped' : ''}${l.busyUntil > today() ? ' · On a job until ' + clock(l.busyUntil) : ''}</p>
 <div class="spread">${fact('Due now', l.due)}${fact('Review', l.review)}${fact('Open estimates · 7d', l.estimates)}${fact('Booked · 7d', l.booked)}${fact('Invoiced · 7d', money(l.amount))}</div></section>`
     )
     .join('') ||
   '<div class="panel pad"><h2>Start with one business</h2><p>Create a location for shared records and owner alerts. Personal phone calls stay private until you enter a business inquiry.</p></div>'
 }
 <div class="pad">${btn('choose', 'Open Demo Data', 'user', 'subtle')}</div>`;
}

function settings(s) {
  const owned = session?.owner;
  const panel = (title, text, actions) =>
    `<section class="panel pad"><h2>${title}</h2><p>${text}</p><div class="strip">${actions}</div></section>`;
  return `<div class="heading"><div><div class="caps">WORKSPACE</div><h1>${e(s.name)}</h1></div>${btn('nav', 'Switch location', 'building', '', 'ops')}</div>
 <div class="setgrid">
 ${settings12(s, panel)}
 ${demo() ? panel('Practice mode', 'Practice data lives in this tab. Create a cloud location to save inquiries, connect a line or receive alerts.', btn('newLocation', 'Create location', 'plus', 'hot') + btn('reset', 'Reset demo')) : ''}
 ${panel('Business line', s.line ? phone(s.line) + ' · ' + (s.syncAt ? 'Updated ' + stamp(s.syncAt) : 'Awaiting sync') + '<br>' + (s.webhook ? 'Post-call and modification URL <code>' + e(session.hook + 'call') + '</code>' : 'Periodic import enabled.') + (s.ai ? ' · AI summaries requested when available.' : '') : 'Use a dedicated tracking number that forwards to your existing phone. Calls directly to your personal number require manual entry.', (s.line ? btn('pull', 'Refresh', 'history') : '') + (owned ? btn('line', s.line ? 'Update line' : 'Connect CallRail', 'call') + (s.line ? btn('disconnect', 'Disconnect') : '') : demo() ? btn('newLocation', 'Set up a location', 'plus') : ''))}
 ${panel('Owner notifications', 'Get a private alert when work is waiting or the Friday digest is due. On a job pauses alerts for this location. Add this site to your home screen on iPhone before enabling push.', demo() ? '' : btn('alerts', alertOn ? 'Turn off on this device' : 'Enable and test', 'clock'))}
 ${panel('Calls and dispatch', 'Import up to 500 rows. Match jobs by phone, name, service and time. Check ambiguous matches in Review.', btn('import', 'Import CSV', 'upload') + btn('exportAll', 'Export all', 'export'))}
 ${owned ? panel('Website and job updates', s.feed ? 'Send signed website and job events to <code>' + e(session.hook + 'dispatch') + '</code>' : 'Connect a website form or dispatcher using signed events. No CRM records are changed.', btn('feed', s.feed ? 'Rotate signing key' : 'Set up feed', 'lock') + (s.feed ? btn('feedOff', 'Disable') : '') + btn('guide', 'Format', 'doc')) : ''}
 ${owned && session.shared ? panel('Legacy operator', 'This operator can update this location.', btn('revoke', 'Revoke access')) : ''}
  ${panel('Local Callback Desk', 'Your original passphrase-protected workspaces stay in this browser. Export calls and jobs separately if you want cloud copies.', '<a class="btn" href="./?mode=owner">Owner Mode</a><a class="btn" href="./?mode=desk">Dispatcher</a>')}
 ${owned ? panel('Retention', 'Export your records before permanently removing closed inquiries older than 30 days.', btn('archive', 'Review removal')) : ''}
 </div>`;
}
function render() {
  lastPaint = today();
  const oldFocus = document.activeElement;
  const s = model(),
    focus = $('#search') === document.activeElement && $('#search'),
    pos = focus?.selectionStart;
  app.innerHTML =
    header(s) +
    `<main class="shell">${status(s)}${page === 'today' ? home(s) : page === 'audit' ? auditPage() : page === 'report' ? report(s) : page === 'ops' ? ops() : settings(s)}
 <footer><span>Pimento Works · Recovery v12</span>${demo() ? 'Demo Data' : btn('refresh', 'Refresh', 'history', 'subtle')}<a href="./?mode=owner">Local desk</a></footer></main>`;
  if (session?.role === 'viewer' || s.paused)
    for (const b of app.querySelectorAll('[data-act]'))
      if (
        [
          'busy',
          'doneBusy',
          'add',
          'begin',
          'pull',
          'import',
          'line',
          'feed',
          'alerts',
          'capture',
          'disconnect',
          'feedOff',
          'invite',
          'archive',
          'preferences',
          'team',
          'connectors',
          'spend',
          'revoke'
        ].includes(b.dataset.act)
      )
        b.hidden = true;
  for (const el of app.querySelectorAll(
    '.switches button,.tabs button,nav button,.auditBar [data-act=period]'
  )) {
    el.setAttribute(
      'aria-pressed',
      String(el.classList.contains('active') || el.classList.contains('chosen'))
    );
  }
  if (focus && $('#search')) {
    $('#search').focus();
    $('#search').setSelectionRange(pos, pos);
  }
  if (oldFocus?.matches('button[data-act]') && !modal.open) {
    [...app.querySelectorAll('button[data-act]')]
      .find((el) => el.dataset.act === oldFocus.dataset.act && el.dataset.val === oldFocus.dataset.val)
      ?.focus({ preventScroll: true });
  }
  if (lastBusy && lastBusy <= today() && s.busyUntil === lastBusy && !modal.open) {
    lastBusy = 0;
    if (page === 'today') briefing();
  } else if (s.busyUntil > today()) lastBusy = s.busyUntil;
}
function briefing() {
  const s = model(),
    v = worklist(s, today()).filter((l) => readyNow(l, today()));
  dialog(
    'Back on the job list',
    `<p>${s.events.filter((ev) => ev.at >= (s.busySince || today()) && ['missed', 'voicemail', 'form'].includes(ev.kind)).length} incoming while away · ${v.filter((l) => l.urgent).length} priority</p><div class="strip">${btn('focusList', 'Escalations', '', '', 'late')}${btn('focusList', 'Held for review', '', '', 'review')}${btn('focusList', 'All ready', '', '', 'due')}</div><p>${v.length} ready · ${filters(s).review.length} to check</p>${v.slice(0, 4).map(row).join('')}${v.length ? btn('begin', 'Start callbacks', 'call', 'hot wide', v[0].id) : btn('close', 'Done', 'check', 'wide')}`
  );
}
// Enable contact only after checking the shared record. A tel link always needs a second, human action.
let contactRequest = 0;
function contactBlock(lead) {
  if (!readyNow(lead, today()))
    return `<p class="previewNote">Scheduled for ${stamp(lead.due)}. Calling opens when due.</p>`;
  if (held(lead, today()) && lead.reservation.holder !== myHolder)
    return (
      `<p class="warn">Reserved by ${e(lead.reservation.by)} until ${clock(lead.reservation.until)}.</p>` +
      btn('resolve', 'Check again', 'history', 'wide')
    );
  if (demo()) return btn('simulate', 'Simulate callback', 'call', 'hot wide');
  if (!held(lead, today()))
    return (
      btn('reserve', 'Prepare callback', 'call', 'wide hot') +
      '<small>Reserve this number for 10 minutes before dialing.</small>'
    );
  return (
    '<div id="contact" aria-live="polite"></div>' +
    btn('release', 'Release reservation · ' + clock(lead.reservation.until), 'lock', 'wide subtle')
  );
}
function canDial(l) {
  return !!l && held(l, today()) && l.reservation.holder === myHolder && readyNow(l, today());
}
function scheduleDialog(l) {
  const next = l.scheduled && l.due > today() ? l.due : today() + 30 * MIN;
  dialog(
    l.scheduled ? 'Reschedule callback' : 'Schedule callback',
    `<p>${fullName(l)} · ${phone(l.phone)}</p>${field('Follow up', 'due', 'datetime-local', `required value="${localInput(next)}"`)}
   <div class="strip">${btn('later', '30 min', '', '', 30)}${btn('later', '2 hours', '', '', 120)}${btn('later', 'Tomorrow 9 AM', '', '', 'morning')}</div>
   ${btn('free', 'Next open 15 minutes', 'calendar', 'wide')}<small>${model().connections?.calendar ? 'Uses imported busy times as of ' + stamp(model().connections.calendar.at) + '. Check before promising a slot.' : 'Uses location business hours.'}</small>
   <label>Note<textarea name="note" maxlength="560" placeholder="Optional"></textarea></label>
   <small>Uses local time. The reminder leaves callback attempts and open estimates unchanged.</small>`,
    'Save reminder',
    async (f) => {
      const due = timeOf(f.due);
      ensure(due > today() && localInput(due) === f.due, 'Choose an upcoming local time.');
      await work({ op: 'schedule', lead: l.id, due, note: f.note });
      const next =
        autoNext && worklist(model(), today()).find((x) => readyNow(x, today()) && !held(x, today()));
      close();
      render();
      if (next) {
        autoNext = true;
        showDetail(next.id);
        return;
      }
      dialog(
        'Callback scheduled',
        `<p>${fullName(l)} · ${stamp(due)}</p><p>Look under Later until it’s due. Calendar downloads are separate and won’t change if the call is rescheduled or booked.</p>${btn('calendar', 'Download calendar reminder', 'calendar', 'wide', l.id)}${btn('close', 'Done', 'check', 'wide hot')}`
      );
    }
  );
}
async function verifyContact() {
  const box = $('#contact');
  if (!box || !session || !modal.open || document.hidden) return;
  const id = selected,
    context = session,
    attempt = ++contactRequest;
  const current = () =>
    attempt === contactRequest && context === session && selected === id && box.isConnected && modal.open;
  box.innerHTML = '<small>Checking the latest inquiry…</small>';
  try {
    const lead = await checkContact(context, id, rpc);
    if (!current()) return;
    if (lead && !held(lead, today())) {
      box.innerHTML =
        '<p>Reservation expired. Check the latest status before calling.</p>' +
        btn('resolve', 'Review latest record', 'history', 'wide');
      return;
    }
    if (!canDial(lead)) {
      box.innerHTML =
        '<p class="warn">The inquiry or business line changed. Check the latest record before calling.</p>' +
        btn('resolve', 'Review latest record', 'history', 'wide');
      return;
    }
    const line = context.state.line;
    box.innerHTML =
      (line
        ? '<p>Use your provider app to show the business number. Your dialer may show your personal number.</p>' +
          btn('provider', 'Copy number for provider app', 'copy', 'wide hot')
        : '<small>Your dialer may show your personal number.</small>') +
      `<a class="btn wide ${line ? '' : 'hot'}" data-act="dial" href="tel:+1${lead.phone}">${icon('call')} ${line ? 'Use phone dialer' : 'Call back'}</a>`;
    box.dataset.checked = String(today());
  } catch {
    if (current())
      box.innerHTML =
        '<p class="warn">Could not check for a new booking. Check your connection and try again.</p>' +
        btn('verify', 'Check again', 'history', 'wide');
  }
}
function showDetail(id, mode = 'view') {
  const l = model().leads.find((l) => l.id === id);
  ensure(l, 'Refresh this inquiry.');
  selected = id;
  const relatives = model()
    .leads.filter((x) => x.phone === l.phone && x.id !== l.id)
    .sort((a, b) => b.last - a.last);
  const ready = openLead(l),
    review = l.stage === 'review';
  let actions = '';
  if (ready || review) {
    const keys = review
      ? [
          ['handled', 'Handled'],
          ['retry', 'Call still needed'],
          ['booked', 'Booked'],
          ['declined', 'Declined'],
          ['excluded', 'Not a lead']
        ]
      : [
          ['booked', 'Booked'],
          ['retry', 'No answer'],
          ['estimate', 'Estimate sent'],
          ['handled', 'Handled'],
          ['declined', 'Declined'],
          ['excluded', 'Not a lead']
        ];
    if (ready && mode !== 'after') {
      actions = contactBlock(l);
      if (!held(l, today()) || l.reservation.holder === myHolder) {
        actions += btn(
          'schedule',
          l.scheduled ? 'Reschedule callback' : 'Schedule callback',
          'clock',
          'wide'
        );
        if (!readyNow(l, today()))
          actions += btn('calendar', 'Download calendar reminder', 'calendar', 'wide subtle', l.id);
      }
    }
    if (review) {
      if (l.previousStage)
        actions += `<p>Previously ${e(stages[l.previousStage])}. Verify the dispatch change before counting this job.</p>`;
      actions += `<p class="warn">${e(l.reason)}</p>`;
      for (const j of model().jobs.filter(
        (j) => l.options?.includes(j.id) && !model().leads.some((x) => x.job === j.id)
      )) {
        actions += btn(
          'link',
          `Link ${e(j.id)} · ${e(j.name)} · ${e(j.service)} · ${e(stages[j.status])} · ${stamp(j.at)}`,
          'doc',
          'wide',
          j.id
        );
      }
    }
    if (ready && mode === 'after')
      actions += btn('quickRetry', 'No answer · Retry in 30 min', 'clock', 'wide');
    const availableKeys =
      held(l, today()) && l.reservation.holder !== myHolder
        ? keys.filter(([k]) => ['booked', 'handled'].includes(k))
        : l.previousStage
          ? [['dismiss', 'Keep original outcome']]
          : ready && !readyNow(l, today())
            ? keys.filter(([k]) => k !== 'retry')
            : keys;
    actions += `<h3>${mode === 'after' ? 'How did the call go?' : 'Record outcome'}</h3><div class="choices">${availableKeys.map(([k, v]) => btn('outcome', v, k === 'booked' ? 'check' : '', k === 'booked' ? 'positive' : '', k)).join('')}</div>`;
    if (!l.previousStage) actions += btn('edit', 'Update details', 'edit', 'subtle wide');
    if (ready) actions += btn('flag', 'Send to review', 'alert', 'subtle wide');
  } else if (l.stage === 'booked')
    actions =
      btn('outcome', 'Complete job', 'check', 'hot wide', 'completed') +
      btn('outcome', 'Cancel booking', 'close', 'wide', 'canceled');
  else if (!l.job && !['completed', 'canceled'].includes(l.stage))
    actions = btn('outcome', 'Reopen', 'history', 'wide', 'reopen');
  dialog(
    fullName(l),
    `<div class="between">${pill(stages[l.stage])}<b>${phone(l.phone)}</b></div>
 <p>${e(l.service || 'Unknown service')} · ${e(l.source)}<br>${l.misses} missed · Last ${stamp(l.last)}${ready ? '<br>Follow up ' + stamp(l.due) : ''}
 ${l.job ? '<br>Job ' + e(l.job) : ''}${l.invoice ? '<br>Invoice ' + e(l.invoice.id) + ' · ' + money(l.invoice.amount) + ' · ' + e(l.invoice.source) : l.amount && (l.stage === 'estimate' || l.estimatePending) ? '<br>Open estimate ' + money(l.amount) : l.amount && l.stage === 'completed' ? '<br>Owner reported ' + money(l.amount) : ''}</p>
 ${l.summary ? `<blockquote>${e(l.summary)}<small>${demo() ? 'Demo Data' : 'CallRail AI summary · Check voicemail'}</small></blockquote>` : ''}
 ${details12(l)}${session?.role === 'viewer' || model().paused ? '' : actions}${relatives.length ? `<h3>Same number</h3><small>Confirm the caller’s identity before using past details.</small>${relatives.slice(0, 4).map(row).join('')}` : ''}<h3>Activity</h3>${l.history
   .slice()
   .sort((a, b) => b.at - a.at)
   .map(
     (h) =>
       `<div class="activity">${e(h.what)}<small>${stamp(h.at)} · ${e(h.by)}${h.due ? ' · Due ' + stamp(h.due) : ''}</small>${h.note ? '<p>' + e(h.note) + '</p>' : ''}</div>`
   )
   .join('')}`
  );
  if (ready && !demo() && mode !== 'after' && session.role !== 'viewer' && !model().paused)
    void verifyContact();
}
function outcome(stage) {
  const l = model().leads.find((l) => l.id === selected);
  const schedule = ['retry', 'estimate'].includes(stage),
    checked = stage === 'reopen' || (schedule && l.stage === 'review');
  const attempted = afterCall === selected || (stage === 'retry' && l.stage !== 'review');
  const nextTime = localInput(today() + MIN * (stage === 'estimate' ? 1440 : 30));
  dialog(
    {
      dismiss: 'Keep original outcome',
      reopen: 'Reopen',
      review: 'Send to review',
      canceled: 'Cancel booking',
      retry: 'Try again'
    }[stage] || e(stages[stage]),
    `<p>${fullName(l)} · ${phone(l.phone)}</p>
 ${['estimate', 'completed'].includes(stage) ? field('Amount in dollars (optional)', 'amount', 'number', 'step="0.01" min="0" inputmode="decimal"') : ''}
 ${schedule ? field('Follow up', 'due', 'datetime-local', `required value="${nextTime}"`) + `<div class="strip">${[15, 60, 1440].map((m, i) => btn('later', ['15 min', '1 hour', 'Tomorrow'][i], '', '', m)).join('')}</div>` : ''}
 ${checked ? check('I checked bookings and this person still needs a callback.') : ''}
 ${stage === 'dismiss' ? check('I checked dispatch. The suggested jobs are unrelated.') : ''}
 ${['declined', 'canceled'].includes(stage) ? selectField('Reason lost', 'lostReason', ['Unknown', ...lostReasons.slice(0, -1)], 'Unknown') : ''}
 ${stage === 'canceled' ? check('Close this booking and stop reminders.') : ''}
 ${stage !== 'dismiss' && (openLead(l) || l.stage === 'review') ? check('I attempted this callback', 'attempted', attempted ? 'checked' : '') : ''}
 <label>Note<textarea name="note" maxlength="560" placeholder="Optional"></textarea></label>`,
    autoNext ? 'Save and continue' : 'Save outcome',
    async (f) => {
      await work({
        op: 'outcome',
        stage,
        lead: l.id,
        lostReason: f.lostReason,
        amount: price(f.amount),
        due: f.due ? Date.parse(f.due) : undefined,
        confirm: !!f.confirm,
        note: f.note,
        attempted: !!f.attempted
      });
      const next =
        autoNext &&
        worklist(model(), today()).find((x) => x.id !== l.id && readyNow(x, today()) && !held(x, today()));
      close();
      render();
      msg('Outcome saved');
      if (next) {
        autoNext = true;
        showDetail(next.id);
      }
    }
  );
}
function download(name, rows) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csvText(rows)], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
function exportRows(list) {
  download('pimento-recovery.csv', [
    [
      'Location',
      'Record type',
      'Inquiry',
      'Name',
      'Phone',
      'Source',
      'Service',
      'First UTC',
      'Last UTC',
      'Missed',
      'Attempts',
      'Status',
      'Due UTC',
      'Job ID',
      'Invoice',
      'Invoice source',
      'Invoice USD',
      'Reported or estimate USD',
      'History'
    ],
    ...list.map((l) => [
      model().name,
      demo() ? 'Demo Data' : 'Location record',
      l.id,
      l.name,
      l.phone,
      l.source,
      l.service,
      new Date(l.first).toISOString(),
      new Date(l.last).toISOString(),
      l.misses,
      l.attempts,
      stages[l.stage],
      openLead(l) ? new Date(l.due).toISOString() : '',
      l.job,
      l.invoice?.id,
      l.invoice?.source,
      l.invoice ? l.invoice.amount / 100 : '',
      l.amount ? l.amount / 100 : '',
      JSON.stringify(l.history)
    ])
  ]);
}
function loadCSV() {
  dialog(
    'Import records',
    `<p>Use a single location. Calls support missed, voicemail, answered, outbound or form. Jobs support booked, completed or canceled. Use ISO dates with time zone.</p>
 <div class="strip">${btn('template', 'Call template', 'doc', '', 'calls')}${btn('template', 'Job template', 'doc', '', 'jobs')}</div>
 <label>File type<select name="type"><option value="calls">Calls</option><option value="jobs">Jobs</option></select></label><label>CSV file<input type="file" name="file" accept=".csv,text/csv" required></label>`,
    'Preview',
    async (f) => {
      ensure(f.file.size <= 450000, 'Use smaller batches.');
      const rows = auditFile(await f.file.text(), f.type, today());
      pendingImport = { op: 'batch', type: f.type, rows };
      const test = structuredClone(model());
      perform(test, pendingImport, today());
      dialog(
        'Review import',
        `<p>${rows.length} rows · ${e(f.type)}<br>${test.leads.length - model().leads.length} new inquiries · ${filters(test).review.length} total held for review.</p>${check('I checked the location and file.')}`,
        'Import records',
        async () => {
          await work(pendingImport);
          reset();
          msg('Import saved');
        }
      );
    }
  );
}
function connect() {
  dialog(
    'Connect CallRail',
    `<p>Use your forwarding number. The first sync checks recent business calls. The API token and signing key stay encrypted on the server.</p>${field('Tracking phone', 'number', 'tel', 'required')}${field('Account ID', 'account', 'text', 'required')}${field('Company ID', 'company', 'text', 'required')}${field('Tracker ID', 'tracker', 'text', 'required')}${field('API token', 'token', 'password', 'required autocomplete="off"')}${field('Company signing key for webhooks (optional)', 'key', 'password', 'autocomplete="off"')}${check('Import CallRail AI voicemail summaries if included in my plan.', 'ai', '')}${check('This number is dedicated to this business. I am authorized to connect it.')}`,
    'Check and connect',
    async (f) => {
      await work({ ...f, op: 'line', ai: !!f.ai });
      close();
      render();
      msg('Connected and refreshed');
    }
  );
}
async function push() {
  ensure(
    session && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window,
    'Use a browser with push support. On iPhone, open from your home screen.'
  );
  const key = session.pushKey;
  if (!alertOn)
    ensure(
      (await Notification.requestPermission()) === 'granted',
      'Allow notifications in your browser to continue.'
    );
  await navigator.serviceWorker.register('./recovery-sw.js');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub && !alertOn)
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  if (sub) {
    await rpc({ id: session.id, op: alertOn ? 'unsubscribe' : 'subscribe', endpoint: sub.endpoint });
    if (alertOn) await sub.unsubscribe();
  }
  alertOn = !alertOn;
  render();
  msg(alertOn ? 'Test sent. Alerts enabled.' : 'Alerts disabled on this device.');
}

async function act(key, val) {
  const s = model();
  if (await actionStudio(key, val, s)) return;
  switch (key) {
    case 'schedule':
      scheduleDialog(s.leads.find((l) => l.id === selected));
      break;
    case 'calendar': {
      const l = s.leads.find((x) => x.id === val);
      ensure(l && openLead(l) && !readyNow(l, today()), 'Check this reminder first.');
      const data = reminderFile({ lane: 'queue', due: l.due });
      const a = document.createElement('a');
      a.download = 'callback-reminder.ics';
      a.href = URL.createObjectURL(new Blob([data], { type: 'text/calendar;charset=utf-8' }));
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 3000);
      break;
    }
    case 'reserve':
    case 'release': {
      try {
        await work({ op: key, lead: selected });
      } catch (err) {
        if (err.status !== 409) throw err;
        session = await rpc({ op: 'load', id: session.id });
        close();
        render();
        if (model().leads.some((x) => x.id === selected)) showDetail(selected);
        else msg('Inquiry changed. Check the queue.');
        break;
      }
      if (key === 'reserve') myHolder = model().leads.find((x) => x.id === selected).reservation.holder;
      render();
      showDetail(selected);
      break;
    }
    case 'verify':
      return verifyContact();
    case 'resolve': {
      const id = selected;
      if (demo()) {
        showDetail(id);
        break;
      }
      const fresh = await rpc({ op: 'load', id: session.id });
      session = fresh;
      close();
      render();
      if (id && model().leads.some((l) => l.id === id)) showDetail(id);
      break;
    }
    case 'close':
      close();
      break;
    case 'nav':
      if (val !== 'audit') {
        comparison = null;
        reportData = null;
      }
      page = val;
      history.replaceState(
        null,
        '',
        location.pathname +
          location.search +
          (page === 'audit'
            ? '#audit'
            : page === 'report'
              ? '#insights'
              : page === 'settings'
                ? '#settings'
                : '')
      );
      clearQuery();
      render();
      window.scrollTo(0, 0);
      if (page === 'ops') {
        const v = await rpc({ op: 'list' });
        locations = v.locations;
        offline = '';
        render();
      }
      break;
    case 'choose':
      await choose(val);
      break;
    case 'tab':
      lane = val;
      clearQuery();
      render();
      break;
    case 'plan':
      inspectList(planNames[val], dayPlan(s, today())[val]);
      break;
    case 'period':
      period = val;
      render();
      break;
    case 'auditFile':
      previewFiles();
      break;
    case 'clearAudit':
      comparison = null;
      render();
      break;
    case 'auditHelp':
      dialog(
        'How it works',
        '<p>Compare calls and job records for one location. The audit groups repeat calls, matches a unique job by phone, name, service and time, and sets uncertain records aside for review.</p><p>Last month covers the previous full calendar month on this device. The 7 and 30 day options are rolling windows. Jobs can close after the selected dates.</p><p>File comparisons are temporary. To save a business history, open a location and import the files in Settings.</p>' +
          btn('auditFile', 'Compare files', 'upload', 'hot wide')
      );
      break;
    case 'auditSlice':
      auditDetails = auditRows(reportData, val, auditState(), !comparison && !staticMonth());
      auditLimit = 25;
      dialog(
        auditDetails.title,
        '<p>' + e(auditDetails.description) + '</p><div id="auditList">' + auditList() + '</div>'
      );
      break;
    case 'auditMore':
      auditLimit += 25;
      $('#auditList').innerHTML = auditList();
      break;
    case 'printAudit':
      window.print();
      break;
    case 'days':
      reportLimit = 25;
      days = Number(val);
      render();
      break;
    case 'scope':
      scope = val;
      queueLimit = 25;
      render();
      break;
    case 'clear':
      clearQuery();
      render();
      break;
    case 'moreCalls':
      queueLimit += 25;
      $('#rows').innerHTML = queueList(s);
      break;
    case 'moreReport':
      reportLimit += 25;
      render();
      break;
    case 'moreSlice': {
      const limit = $('#drilldown').querySelectorAll('.lead').length + 25;
      $('#drilldown').innerHTML = listPart(dialogRows, limit, 'moreSlice');
      break;
    }
    case 'source': {
      const src = sourceStats(totals(s, today(), days).window)[Number(val)];
      if (src) inspectList(e(src.name), src.leads);
      break;
    }
    case 'times':
      inspectList('First attempts', replyStats(totals(s, today(), days).window)[val]);
      break;
    case 'slice': {
      const t = totals(s, today(), days);
      const arr = val === 'misses' ? t.missedInquiries : val === 'all' ? t.window : t[val];
      inspectList('Included inquiries', arr);
      break;
    }
    case 'add':
      dialog(
        'Add inquiry',
        `${demo() ? pill('Demo Data · Temporary', 'gold') : ''}${btn('capture', 'Paste, dictate or scan', 'upload', 'wide')}${field('Customer phone', 'phone', 'tel', 'required placeholder="(404) 555-0123" autocomplete="off"')}
   <div id="samePhone" aria-live="polite"></div>${field('Customer name', 'name', 'text', 'maxlength="70" placeholder="Optional"')}${field('Service', 'service', 'text', 'placeholder="Optional" maxlength="90"')}
   ${check('Mark as a priority', 'urgent', '')}
   <details class="entry"><summary>Time, source and notes</summary>
   <label>Inquiry type<select name="kind"><option value="missed">Missed call</option><option value="form">Website form</option><option value="voicemail">Voicemail</option></select></label>
   ${field('Received', 'when', 'datetime-local', `required value="${localInput(today())}"`)}
   ${field('Source', 'source', 'text', 'placeholder="Personal phone, ads, referral…"')}${field('Note', 'note', 'text', 'maxlength="560"')}</details>
   <small id="entrySummary">Missed call · Personal phone · ${clock(today())}</small>`,
        'Save inquiry',
        async (f) => {
          await work({
            ...f,
            source: f.source || (f.kind === 'form' ? 'Website' : 'Personal phone'),
            op: 'add',
            urgent: !!f.urgent,
            at: timeOf(f.when)
          });
          close();
          page = 'today';
          lane = 'next';
          clearQuery();
          render();
          msg('Inquiry saved');
        }
      );
      break;
    case 'busy':
      dialog(
        'On a job',
        `<p>Pause owner alerts for this location. New calls and reminders keep their place in line.</p><div class="choices">${[15, 30, 60, 120, 240].map((m, i) => btn('pause', ['15 minutes', '30 minutes', '1 hour', '2 hours', '4 hours'][i], 'clock', '', m)).join('')}</div>`
      );
      break;
    case 'pause':
      await work({ op: 'busy', minutes: Number(val) });
      close();
      render();
      break;
    case 'doneBusy':
      await work({ op: 'busy', minutes: 0 });
      lastBusy = 0;
      render();
      briefing();
      break;
    case 'begin':
      autoNext = true;
      showDetail(val);
      break;
    case 'detail':
      autoNext = false;
      showDetail(val);
      break;
    case 'quickRetry': {
      await work({ op: 'outcome', stage: 'retry', lead: selected, attempted: true, due: today() + 30 * MIN });
      const next =
        autoNext &&
        worklist(model(), today()).find(
          (l) => l.id !== selected && readyNow(l, today()) && !held(l, today())
        );
      close();
      render();
      msg('Retry scheduled in 30 minutes');
      if (next) {
        autoNext = true;
        showDetail(next.id);
      }
      break;
    }
    case 'simulate':
      afterCall = selected;
      showDetail(selected, 'after');
      break;
    case 'provider':
      await navigator.clipboard.writeText('+1' + s.leads.find((l) => l.id === selected).phone);
      afterCall = selected;
      showDetail(selected, 'after');
      msg('Number copied. Use the provider app.');
      break;
    case 'edit': {
      const l = s.leads.find((l) => l.id === selected);
      dialog(
        'Update inquiry',
        field('Name', 'name', 'text', 'maxlength="70" value="' + e(l.name) + '"') +
          field('Service', 'service', 'text', 'maxlength="90" value="' + e(l.service) + '"') +
          field('Note', 'note', 'text', 'maxlength="560"') +
          check('Priority', 'urgent', l.urgent ? 'checked' : '') +
          check('Qualified business inquiry', 'qualified', l.qualified ? 'checked' : ''),
        'Save details',
        async (f) => {
          await work({
            op: 'edit',
            lead: selected,
            name: f.name,
            service: f.service,
            note: f.note,
            urgent: !!f.urgent,
            qualified: !!f.qualified
          });
          close();
          render();
          msg('Details updated');
        }
      );
      break;
    }
    case 'outcome':
      outcome(val);
      break;
    case 'flag':
      outcome('review');
      break;
    case 'later':
      modal.querySelector('[name=due]').value = localInput(
        val === 'morning' ? nextMorning(today()) : today() + Number(val) * MIN
      );
      break;
    case 'link':
      dialog(
        'Confirm dispatch match',
        `<p>Link job ${e(val)} to ${fullName(s.leads.find((l) => l.id === selected))}?</p>${check('I verified the customer and job.')}`,
        'Link job',
        async () => {
          await work({ op: 'outcome', stage: 'link', job: val, lead: selected });
          close();
          render();
        }
      );
      break;
    case 'newLocation':
      newLocation();
      break;
    case 'join':
      dialog(
        'Join a location',
        field('One-time code', 'code', 'password', 'required autocomplete="off"'),
        'Join',
        async (f) => {
          const r = await rpc({ op: 'join', code: f.code });
          session = r;
          localStorage.setItem('pw-recovery', r.id);
          offline = '';
          reset();
        }
      );
      break;
    case 'line':
      connect();
      break;
    case 'pull':
      await work({ op: 'pull' });
      render();
      msg('Recent calls checked');
      break;
    case 'alerts':
      await push();
      break;
    case 'feed':
    case 'invite': {
      const feed = key === 'feed';
      dialog(
        feed ? 'Set up signed events' : 'One-time invitation',
        `<p>${feed ? 'Creating a signing key invalidates any previous key. Save it in your integration’s secret store.' : 'A code lets one signed-in operator view and edit this location. It expires after 30 minutes.'}</p>`,
        feed ? 'Generate key' : 'Generate code',
        async () => {
          const res = await work({ op: key });
          render();
          dialog(
            feed ? 'Signing key' : 'Join code',
            `<p>Copy now. This value appears only once.</p><code>${e(res.feedKey || res.code)}</code>${btn('copy', 'Copy', 'copy', 'wide')}`
          );
        }
      );
      break;
    }
    case 'copy':
      await navigator.clipboard.writeText(modal.querySelector('code').textContent);
      msg('Copied');
      break;
    case 'disconnect':
    case 'feedOff':
    case 'revoke':
    case 'archive': {
      const title = {
        disconnect: 'Disconnect CallRail',
        feedOff: 'Disable incoming events',
        revoke: 'Revoke operator and pending invitations',
        archive: 'Remove closed records older than 30 days'
      }[key];
      dialog(
        title,
        `<p>${key === 'archive' ? 'This permanently removes old closed inquiries and unlinked older events. Export a copy first.' : 'Existing inquiries remain saved.'}</p>${check('Confirm this change')}`,
        'Confirm',
        async () => {
          await work({ op: key, confirm: true, before: today() - 30 * DAY - 60000 });
          close();
          render();
          msg('Saved');
        }
      );
      break;
    }
    case 'guide':
      dialog(
        'Feed format',
        `<p>POST a JSON body with a Signature-256 header containing the Base64 HMAC-SHA256 of the raw request, using the signing key. Use Unix milliseconds for all times. The sender must set sentAt within five minutes.</p><code>${e(JSON.stringify({ type: 'job', sentAt: Date.now(), job: { id: 'job-1', phone: '4045550123', name: 'Sample', service: 'Repair', status: 'completed', at: Date.now() - 3600000, updated: Date.now(), invoice: 'INV-1', amount: 18500 } }, null, 2))}</code><p>Amounts are in cents. Use booked, completed or canceled. For a website inquiry use type form with id, sentAt, at, phone, name, service and source on the top level.</p>`
      );
      break;
    case 'reset':
      practice = fictional();
      reset();
      break;
    case 'exportAll':
    case 'export':
      dialog(
        'Export customer details',
        `<p>Includes names, phone numbers and notes. Save the file in a private location.</p>`,
        'Download CSV',
        () => {
          exportRows(key === 'exportAll' ? s.leads : totals(s, today(), days).window);
          close();
        }
      );
      break;
    case 'import':
      loadCSV();
      break;
    case 'template':
      download('recovery-' + val + '.csv', [headers[val]]);
      break;
    case 'print':
      const before = reportLimit;
      reportLimit = Infinity;
      render();
      window.print();
      reportLimit = before;
      render();
      break;
  }
}
async function transact(fn) {
  if (working) return;
  working = true;
  seq++;
  document.body.setAttribute('aria-busy', 'true');
  try {
    await fn();
  } catch (err) {
    if (err.status === 409) {
      if (modal.open) {
        const target = modal.querySelector('[role=alert]');
        target.textContent =
          'This record changed. Your entry was not saved. Copy any notes before checking the latest version.';
        target.insertAdjacentHTML('afterend', btn('resolve', 'Review latest record', 'history', 'wide'));
        const submit = modal.querySelector('[type=submit]');
        if (submit) submit.disabled = true;
        handler = null;
        target.scrollIntoView({ block: 'nearest' });
      } else {
        working = false;
        await refresh(true);
        msg('Record changed. Check the latest update.');
      }
    } else error(err);
  } finally {
    working = false;
    document.body.removeAttribute('aria-busy');
  }
}
document.addEventListener('click', (event) => {
  const el = event.target.closest('[data-act]');
  if (!el) return;
  const { act: key, val } = el.dataset;
  if (
    (key === 'dial' || key === 'provider') &&
    (working ||
      !canDial(model().leads.find((l) => l.id === selected)) ||
      today() - Number($('#contact')?.dataset.checked || 0) > 30000)
  ) {
    event.preventDefault();
    if (!working) void verifyContact();
    return;
  }
  if (key === 'dial') {
    afterCall = selected;
    setTimeout(() => {
      if (afterCall && $('#contact')) showDetail(selected, 'after');
    }, 250);
    return;
  }
  event.preventDefault();
  if (key === 'refresh') refresh(true);
  else transact(() => act(key, val));
});
modal.addEventListener('cancel', (event) => {
  event.preventDefault();
  if (!working) close();
});
modal.addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  if (handler) transact(() => handler(Object.fromEntries(new FormData(form))));
});
document.addEventListener('input', (event) => {
  if (event.target.closest('#assumptions')) {
    assumptions = [...document.querySelectorAll('#assumptions input')].map((x) => x.value);
    $('#projection').innerHTML = scenario(reportData, assumptions);
  }
  if ($('#entrySummary')) {
    const f = new FormData(modal.querySelector('form'));
    const kind = modal.querySelector('select[name=kind]').selectedOptions[0].text;
    const digits = phoneOf(f.get('phone')),
      existing = model()
        .leads.filter((x) => x.phone === digits)
        .sort((a, b) => b.last - a.last);
    $('#samePhone').innerHTML = existing.length
      ? '<div class="match"><b>Already on file</b><small>Check before adding another call.</small>' +
        existing.slice(0, 2).map(row).join('') +
        '</div>'
      : '';
    $('#entrySummary').textContent = [
      kind,
      f.get('source').trim() || (f.get('kind') === 'form' ? 'Website' : 'Personal phone'),
      f.get('when') ? stamp(Date.parse(f.get('when'))) : 'Choose a time'
    ].join(' · ');
  }
  if (event.target.id === 'search') {
    query = event.target.value;
    queueLimit = 25;
    $('#rows').innerHTML = queueList(model());
  }
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && $('#contact')) void verifyContact();
  else if (!document.hidden) refresh();
});
document.addEventListener('keydown', (event) => {
  if (!event.target.closest('.tabs') || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  const buttons = [...document.querySelectorAll('.tabs button')],
    idx = buttons.indexOf(event.target);
  const next = buttons[(idx + (event.key === 'ArrowRight' ? 1 : 2)) % buttons.length];
  next.focus();
  next.click();
});
async function init() {
  const route = location.hash;
  window.addEventListener('online', () => {
    if (!session && localStorage.getItem('pw-recovery'))
      msg('Back online. Open Locations before adding real inquiries.');
    else void refresh(true);
  });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./recovery-sw.js').catch(() => {});
  const wantAudit = route === '#audit';
  if (wantAudit) page = 'audit';
  try {
    const prev = localStorage.getItem('pw-recovery');
    if (prev) {
      app.innerHTML = '<div class="shell pad">Opening your location…</div>';
      await choose(prev);
      if (wantAudit) {
        page = 'audit';
        render();
      }
    } else {
      render();
      const current = seq;
      const r = await rpc({ op: 'list' });
      if (!wantAudit && seq === current && !modal.open && r.locations.length > 0) {
        locations = r.locations;
        page = 'ops';
        render();
      }
    }
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration('./');
      alertOn = !!(await reg?.pushManager?.getSubscription());
    }
  } catch (err) {
    if (err.message === 'Location unavailable.') {
      localStorage.removeItem('pw-recovery');
      page = 'ops';
    }
    offline = err.message;
    render();
  }
  setInterval(() => {
    if (
      modal.open &&
      !working &&
      modal.querySelector('[data-act=schedule]') &&
      !$('#contact') &&
      !document.hidden
    ) {
      const l = model().leads.find((x) => x.id === selected);
      if (
        l &&
        readyNow(l, today()) &&
        !modal.querySelector('[data-act=reserve],[data-act=simulate]') &&
        !held(l, today())
      )
        showDetail(l.id);
    } else if ($('#contact')?.querySelector('[data-act=dial]') && !working) void verifyContact();
    else void refresh();
  }, 6000);
  changes?.addEventListener('message', (ev) => {
    if (session?.id === ev.data?.id && session?.version < ev.data?.version) void refresh();
  });
  if (route === '#insights' || route === '#settings' || route === '#billing' || route === '#capture') {
    page = route === '#insights' ? 'report' : route === '#capture' ? 'today' : 'settings';
    render();
    if (route === '#capture') capture();
    if (route === '#billing' && session?.owner) billingDialog();
  }
}
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const writers = () => !model().paused && session?.role !== 'viewer';
const admin = () => demo() || session?.owner;
const selectField = (label, key, options, value) =>
  `<label>${label}<select name="${key}">${options
    .map((option) => {
      const [v, name] = Array.isArray(option) ? option : [option, option];
      return `<option value="${e(v)}" ${String(value) === String(v) ? 'selected' : ''}>${e(name)}</option>`;
    })
    .join('')}</select></label>`;
function todayRibbon(s, now) {
  const d = dailySummary(s, now);
  return `<div class="pulse">${btn('nav', `<b>${d.score ?? 'N/A'}</b> Recovery Score`, 'chart', '', 'report')}${btn('focusList', `<b>${d.stale}</b> Estimates 48h+`, '', '', 'watch')}${btn('focusList', `<b>${d.overdue}</b> Escalated`, '', '', 'late')}${btn('focusList', `<b>${s.leads.filter((l) => l.assignee === (session?.me || 'Owner') && (openLead(l) || l.stage === 'review')).length}</b> Assigned to me`, '', '', 'mine')}</div>`;
}
function dashboard(s) {
  const v = insights(s, today(), days),
    { t, prior, score, h, watch, late, losses } = v;
  const diff = (a, b) =>
    `<small>${a === b ? 'No change' : (a > b ? '+' : '') + (a - b)} vs prior ${days}d</small>`;
  const cells = v.heat.map((day, d) => day.map((arr, i) => ({ n: arr.length, d, i })));
  const max = Math.max(1, ...cells.flat().map((x) => x.n));
  const peak = cells.flat().sort((a, b) => b.n - a.n)[0];
  const grid = [1, 2, 3, 4, 5, 6, 0]
    .map(
      (d) =>
        `<div class="heatRow"><small>${weekdays[d]}</small>${cells[d].map(({ n, i }) => (n ? `<button data-act="hour" data-val="${d}/${i}" title="${weekdays[d]} ${i}:00 · ${n} missed" aria-label="${weekdays[d]} ${i}:00, ${n} missed calls" style="--heat:${0.32 + (0.68 * n) / max}"></button>` : '<i></i>')).join('')}</div>`
    )
    .join('');
  const recovered = v.recovered.reduce((n, l) => n + (l.invoice?.amount || 0), 0);
  return `<div class="insightGrid">
 <section class="panel pad scorePanel"><div class="between"><div class="caps">Recovery Score</div>${btn('score', 'How it works', 'info', 'link')}</div>
 <div class="scoreBody"><div class="scoreWheel"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="51"/><circle class="fill" cx="60" cy="60" r="51" pathLength="100" stroke-dasharray="${score || 0} 100"/></svg><strong>${score ?? 'N/A'}</strong><small>of 100</small></div>
 <div class="trend">${fact('Missed calls', t.missed)}${diff(t.missed, prior.missed)}${fact('Bookings', t.booked.length)}${diff(t.booked.length, prior.booked.length)}</div></div>
 <div class="strip">${btn('weekly', 'Owner report', 'doc')}${btn('weeklyPdf', 'Weekly PDF', 'export', 'subtle')}</div></section>
 <section class="panel pad"><div class="caps">Missed calls by hour</div><h2>${t.missed ? `${weekdays[peak.d]} at ${peak.i}:00 · ${peak.n} missed` : 'No missed calls'}</h2><small>${v.outside} outside business hours · ${e(h.zone)}</small>
 <div class="heat">${grid}<div class="times"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div></div><small>Select a colored hour to review calls. Brighter means more calls.</small></section>
 <section class="panel pad span"><div class="caps">Revenue evidence</div><div class="ledger">
 ${btn('focusList', fact('Confirmed recoveries', v.recovered.length), '', '', 'recovered')}${fact('Recovery invoices', money(recovered))}${fact('All invoiced', money(t.invoiced))}${fact('Collected', v.paidCount ? money(v.collected) : 'Unknown')}</div>
 <small>Recovery invoices are part of all invoices. A team member confirms each recovery. ${v.paidCount} payment records · ${money(v.verified)} matched to QuickBooks. Missing payments stay unknown.</small>
 </section>
 <section class="panel pad"><div class="between"><h2>Estimate Watchdog</h2>${btn('focusList', 'All ' + watch.length, 'right', 'link', 'estimates')}</div><small>Time since the latest inquiry, quote or attempt. Current open work across all dates.</small>
 ${[2, 7, 14]
   .map((d, i) => {
     const list = watch.filter((x) => x.level === d);
     return btn(
       'focusList',
       `<span>${['48 hours to 6 days', '7 to 13 days', '14 days or more'][i]}</span><b>${list.length} · ${money(list.reduce((n, x) => n + x.l.amount, 0))}</b>`,
       '',
       'lineItem',
       'w' + d
     );
   })
   .join('')}
 ${btn('focusList', late.length + ' escalated follow-ups', 'clock', 'subtle wide', 'late')}</section>
 <section class="panel pad"><h2>Why jobs were lost</h2><small>Declined inquiries and canceled bookings</small>
 ${losses.map(([why, list], i) => btn('loss', `<span>${e(why)}</span><b>${list.length}</b>`, '', 'lineItem', i)).join('') || '<p>No losses recorded for these inquiries.</p>'}</section>
 <section class="panel pad span"><div class="between"><h2>Marketing return</h2>${admin() && writers() ? btn('spend', 'Edit spend', 'plus') : ''}</div><p>Source names link spend to inquiries. Return on ad spend uses recorded collections divided by spend. Partial payment coverage can understate returns. ${h.margin === null ? 'Set your contribution margin in Settings to estimate ROI.' : 'Modeled ROI applies a ' + h.margin + '% contribution margin to collections, subtracts spend and divides by spend.'}</p>
 ${v.sources.map((row, i) => `<div class="sourceLine">${btn('channel', e(row.name), 'right', 'link', i)}${fact('Booked', row.booked + ' / ' + row.leads.length)}${fact('Spend', row.spend === null ? 'Unknown' : money(row.spend))}${fact('Collected', row.received === null ? 'Unknown' : money(row.received))}${fact('ROAS', row.spend && row.received !== null ? (row.received / row.spend).toFixed(2) + '×' : 'N/A')}${fact('Modeled ROI', row.roi === null ? 'N/A' : row.roi + '%')}</div>`).join('') || '<small>Record a source on an inquiry to start comparing channels.</small>'}
 </section></div>`;
}
function portfolio() {
  if (!locations.length) return '';
  const total = (k) => locations.reduce((n, x) => n + (x[k] || 0), 0);
  return `<section class="panel pad"><div class="caps">Pimento Works · Location overview</div><div class="ledger">${fact('Locations', locations.length)}${fact('Escalated', total('overdue'))}${fact('Sync issues', locations.filter((x) => x.issue).length)}${fact('Invoiced · 7d', money(total('amount')))}</div><small>Combined totals for locations you can access. Check duplicate imports across locations.</small></section>`;
}
function saveBlob(name, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
function summaryFields(r) {
  return [
    ['Recovery Score', r.score ?? 'N/A'],
    ['Missed calls', r.missed],
    ['Still need a callback check', r.unresolved],
    ['Escalated now', r.overdue],
    ['Estimates waiting 48 hours or more', r.stale],
    ['Booked including completed', r.booked],
    ['Confirmed recoveries', r.recovered],
    ['Invoiced on completed work', money(r.invoiced)],
    ['Collected', r.received == null ? 'Unknown' : money(r.received)]
  ];
}
function reportPDF(a) {
  const s = model(),
    now = today(),
    label = comparison && a ? 'File preview' : demo() ? 'Demo Data' : 'Location records';
  const date = (n) =>
    new Date(n).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  const stale =
    s.syncIssue ||
    s.skipped ||
    Object.values(s.connections || {}).some((c) => c.limited || c.error || c.skipped) ||
    (s.line && now - s.syncAt > 30 * MIN);
  const pdf = a
    ? makePDF(
        'Revenue Recovery Audit',
        label + '  /  ' + (comparison ? 'Imported records' : s.name.slice(0, 40)),
        date(a.start) + ' to ' + date(a.end - 1) + '  /  As of ' + date(a.now),
        [
          ['Inbound calls', a.inbound],
          ['Missed calls', a.missed],
          ['Distinct missed inquiries', a.inquiries.length],
          ['Repeat inquiries', a.repeat.length],
          ...Object.entries(groups).map(([key, name]) => [name, a.rows[key].length]),
          ['Invoiced on completed work', money(a.dollars)]
        ],
        [
          'Check dispatch and recent callbacks before contacting anyone.',
          'Missed calls can include repeat callers. Invoiced dollars do not establish payment.',
          !auditState().jobs.length
            ? 'No dispatch data supplied. Verify outcomes separately.'
            : 'Counts use the available call and dispatch records.',
          stale && !comparison
            ? 'Some imports are incomplete or overdue.'
            : 'Only aggregate figures are included.'
        ]
      )
    : makePDF(
        'Weekly owner report',
        label + '  /  ' + s.name.slice(0, 40),
        date(now - 7 * DAY) + ' to ' + date(now),
        summaryFields(dailySummary(s, now)),
        [
          'Call counts use event time. Booking and revenue totals use first inquiry date.',
          'Recoveries are confirmed by the team. Collections require a payment record.',
          'Escalations and estimate ages include all open work.',
          stale ? 'Check incomplete or overdue imports.' : 'Review the oldest estimates first.'
        ]
      );
  saveBlob(a ? 'revenue-recovery-audit.pdf' : 'weekly-recovery.pdf', pdf);
}
function details12(l) {
  const related = (model().quotes || []).filter(
    (q) => q.phone === l.phone && !model().leads.some((x) => x.quote === q.id)
  );
  const who = (model().customers || []).filter((x) => x.phone === l.phone).map((x) => e(x.name));
  return `${l.assignee ? pill('Assigned to ' + e(l.assignee)) : ''}${l.lostReason ? pill(e(l.lostReason)) : ''}${l.recovery?.confirmed ? pill('Recovery confirmed') : ''}${l.payment ? pill('Collected ' + money(l.payment.amount)) : ''}${who.length ? `<p>Directory match · ${who.join(', ')}. Confirm the customer.</p>` : ''}
 ${writers() && (openLead(l) || l.stage === 'review') ? btn('assign', l.assignee ? 'Change assignment' : 'Assign inquiry', 'user', 'wide subtle') : ''}
 ${writers() && openLead(l) ? related.map((q) => btn('attachQuote', 'Review ' + e(q.id) + ' · ' + money(q.amount), 'doc', 'wide', q.id)).join('') : ''}
 ${writers() && ['booked', 'completed'].includes(l.stage) ? btn('evidence', 'Recovery and payment', 'doc', 'wide') : ''}`;
}
function editEvidence(l) {
  dialog(
    'Recovery and payment',
    `<p>${fullName(l)} · ${e(stages[l.stage])}</p>${l.misses ? check('A callback recovered this job', 'confirm', l.recovery?.confirmed ? 'checked' : '') : ''}
 ${l.stage !== 'completed' ? '' : l.payment?.by === 'QuickBooks' ? `<p>QuickBooks · ${money(l.payment.amount)}</p>` : field('Collected to date in dollars', 'amount', 'number', `step="0.01" min="0" max="${(l.invoice?.amount ?? l.amount) / 100}" value="${l.payment ? l.payment.amount / 100 : ''}"`)}
 <label>Evidence<textarea name="note" maxlength="560" placeholder="How did the callback lead to a booking?"></textarea></label><small>Confirm recoveries only with evidence. Leave payment blank to keep the existing value.</small>`,
    'Save evidence',
    async (f) => {
      await work({
        op: 'evidence',
        lead: l.id,
        note: f.note,
        amount: f.amount ? price(f.amount) : undefined,
        confirm: !!f.confirm
      });
      finish('Evidence saved');
    }
  );
}
function finish(text) {
  close();
  render();
  if (text) msg(text);
}
function spendDialog() {
  const s = model(),
    h = hoursOf(s);
  dialog(
    'Daily marketing spend',
    `${field('Inquiry source', 'source', 'text', 'required maxlength="80" list="channels" placeholder="Google Ads"')}<datalist id="channels">${[...new Set(s.leads.map((l) => l.source))].map((x) => `<option value="${e(x)}"></option>`).join('')}</datalist>
 ${field('Business date', 'date', 'date', `required value="${localParts(today(), h.zone).date}"`)}${field('Ad spend in dollars', 'amount', 'number', 'min="0" step=".01"')}
 ${check('Remove manual spend for this day', 'remove', '')}<small>A save replaces this day’s manual value for the source. Imported Google Ads costs stay locked.</small>
 ${(s.spend || [])
   .slice(-15)
   .reverse()
   .map((x) => `<p>${e(x.date)} · ${e(x.source)} · ${money(x.amount)} · ${e(x.by)}</p>`)
   .join('')}`,
    'Update spend',
    async (f) => {
      ensure(f.remove || f.amount, 'Enter a cost.');
      const date = localParts(today(), h.zone).date;
      ensure(f.date <= date, 'Choose a past or current day.');
      let at = f.date === date ? today() : Date.parse(f.date + 'T12:00:00Z');
      for (let i = 0; i < 24 && localParts(at, h.zone).date !== f.date; i++)
        at += localParts(at, h.zone).date < f.date ? 60 * MIN : -60 * MIN;
      await work({ op: 'spend', source: f.source, amount: price(f.amount), at, remove: !!f.remove });
      finish('Spend updated');
    }
  );
}
const sources = {
  jobber: ['Jobber', 'Customer directory, estimates and dispatch', '', '', 'API version (optional)'],
  housecall: ['Housecall Pro', 'Jobs, customers and estimates'],
  titan: ['ServiceTitan', 'Recent dispatch, contacts and invoices', 'Tenant ID', 'ST-App-Key'],
  quickbooks: [
    'QuickBooks Online',
    'Match payments by unique invoice number and amount',
    'Company ID',
    '',
    'Enter sandbox for a test company'
  ],
  ads: [
    'Google Ads',
    'Thirty days of daily USD costs',
    'Customer ID without dashes',
    'Developer token',
    'Source label (defaults to Google Ads)'
  ],
  calendar: ['Google Calendar', 'Busy periods for the next 15 days', 'Calendar ID or primary'],
  twilio: [
    'Twilio',
    'Inbound busy and no-answer calls only',
    'Account SID',
    '',
    'Business line with area code'
  ]
};
function settings12(s, panel) {
  if (s.paused)
    return panel(
      'Offboarded',
      'Team access and data connections are disabled. Resuming keeps these disconnected.',
      btn('resume', 'Resume location') + btn('portable', 'Download records') + btn('billing', 'Test billing')
    );
  const h = hoursOf(s);
  return (
    panel(
      'Work schedule',
      `${e(h.zone)} · ${h.start} to ${h.end}<br>${h.days.map((i) => weekdays[i]).join(', ')} · Escalate after ${h.delay} minutes`,
      admin() ? btn('preferences', 'Hours and alerts', 'clock') : ''
    ) +
    panel(
      'Smart capture',
      'Review a screenshot, voicemail transcript, pasted note or dictation. Unlock offline drafts on this device.',
      writers() ? btn('capture', 'Open capture', 'upload') : ''
    ) +
    panel(
      'Connections',
      `${Object.keys(s.connections || {}).length} connected · Import calls, dispatch, invoices, spend and availability. No changes are sent to these accounts.`,
      btn('connectors', 'Integration health', 'history')
    ) +
    (session?.owner
      ? panel(
          'Team access',
          `${session.team?.length || 0} members and invites. Invitations require independent access to the private site.`,
          btn('team', 'Manage team', 'user')
        ) +
        panel(
          'Backups and privacy',
          `Daily copies are kept for seven days. ${h.daysKept ? 'Closed records expire after ' + h.daysKept + ' days.' : 'Automatic removal is off.'}`,
          btn('backups', 'Restore or back up', 'history') +
            btn('portable', 'Download records', 'export') +
            btn('offboard', 'Offboard')
        ) +
        panel(
          'Subscription',
          'Test mode · ' + e(s.billing || 'No subscription') + '. No live charges.',
          btn('billing', 'Manage test billing')
        )
      : '')
  );
}
function preferences(name) {
  const h = hoursOf(name ? {} : model());
  const list = Intl.supportedValuesOf?.('timeZone') || [
    'America/New_York',
    'America/Chicago',
    'America/Denver',
    'America/Los_Angeles'
  ];
  dialog(
    name ? '2 of 3 · Business hours' : 'Hours and alerts',
    `${field('Time zone', 'zone', 'text', `list="zones" required value="${e(h.zone)}"`)}<datalist id="zones">${list.map((x) => `<option value="${e(x)}"></option>`).join('')}</datalist>
 <div class="choices">${field('Opens', 'start', 'time', `required step="900" value="${h.start}"`)}${field('Closes', 'end', 'time', `required step="900" value="${h.end}"`)}</div><div class="strip">${weekdays.map((day, i) => check(day, 'open' + i, h.days.includes(i) ? 'checked' : '')).join('')}</div>
 ${field('Closed dates, separated by commas', 'holidays', 'text', `placeholder="2026-12-25, 2027-01-01" value="${h.holidays.join(', ')}"`)}
 ${field('Contribution margin for modeled ROI (%)', 'margin', 'number', `min="0" max="100" step="1" value="${h.margin ?? ''}" placeholder="Optional"`)}
 ${selectField('Escalate minutes after due', 'delay', [15, 30, 60, 120, 240], h.delay)}
 ${selectField(
   'Location alerts',
   'alerts',
   [
     ['all', 'Queue, issues and Friday report'],
     ['urgent', 'Urgent, escalated and sync issues'],
     ['weekly', 'Friday report only'],
     ['off', 'Off']
   ],
   h.alerts
 )}
 ${check('Pause alerts outside business hours', 'quiet', h.quiet ? 'checked' : '')}
 ${name ? '' : selectField('Automatically remove inactive closed records', 'daysKept', [[0, 'Keep until manually removed'], ...[30, 60, 90, 180, 365].map((n) => [n, n + ' days'])], h.daysKept) + '<small>Retention deletes old closed inquiries and old unlinked data on the next scheduled check. Backups expire separately after seven days.</small>'}`,
    name ? 'Create location' : 'Save preferences',
    async (f) => {
      const prefs = {
        margin: f.margin === '' ? null : Number(f.margin),
        zone: f.zone,
        start: f.start,
        end: f.end,
        days: weekdays.map((_, i) => i).filter((i) => f['open' + i]),
        holidays: f.holidays
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
        quiet: !!f.quiet,
        delay: +f.delay,
        daysKept: +(f.daysKept || 0),
        alerts: f.alerts
      };
      if (!name) {
        if (
          prefs.daysKept &&
          prefs.daysKept !== h.daysKept &&
          !confirm(
            'Automatically delete eligible records after ' +
              prefs.daysKept +
              ' days? Export a copy before enabling this.'
          )
        )
          return;
        await work({ op: 'preferences', ...prefs });
        finish('Preferences saved');
        return;
      }
      session = await rpc({ op: 'create', name, prefs });
      offline = '';
      localStorage.setItem('pw-recovery', session.id);
      reset();
      dialog(
        '3 of 3 · Start your queue',
        `<p>${e(name)} is ready. Choose how to bring in your first business inquiry.</p>${btn('capture', 'Personal phone', 'call', 'wide')}${btn('import', 'Import calls or jobs', 'upload', 'wide')}${btn('connectors', 'Connect a provider', 'history', 'wide')}${btn('close', 'Go to Today', 'right', 'wide hot')}`
      );
    }
  );
}
function newLocation() {
  dialog(
    '1 of 3 · Create a location',
    `<p>Each location has separate records, team members and connections. Use a business alias.</p>${field('Business or location name', 'name', 'text', 'required maxlength="64"')}`,
    'Business hours',
    (f) => preferences(f.name.trim())
  );
}
function team() {
  dialog(
    'Manage team',
    `<p>Operators work inquiries. Viewers can read records. Only the owner manages access, connections, retention and billing. Each person must also have permission to open this private site.</p>
 ${(session.team || []).map((m) => `<div class="between"><span>${e(m.label)} · ${e(m.role)}<small>${m.expires ? (m.expires > today() ? 'Pending' : 'Expired') : 'Active'}</small></span>${btn('removeMember', 'Remove', '', '', m.label)}</div>`).join('')}
 ${field('Team member name', 'label', 'text', 'required maxlength="40"')}${selectField(
   'Permissions',
   'role',
   [
     ['operator', 'Operator'],
     ['viewer', 'Viewer']
   ],
   'operator'
 )}`,
    'Create single-use code',
    async (f) => {
      const { code } = await work({ op: 'teamAdd', ...f });
      render();
      dialog(
        'Private invitation',
        `<p>Give this code directly to ${e(f.label)}. It expires in 30 minutes. They can enter it under Locations.</p><code>${e(code)}</code>${btn('copyCode', 'Copy code', '', 'wide', code)}`
      );
    }
  );
}
async function backups(create = false) {
  const data = await rpc({ op: create ? 'snapshot' : 'backups', id: session.id, version: session.version });
  dialog(
    'Backups and activity',
    `<p>Only inquiry, dispatch, customer, estimate and reporting data will be restored. A safety copy is made before restore. Assignments are cleared. Connections and team access stay unchanged.</p>
 ${btn('snapshot', 'Save a backup now', 'plus', 'wide')}
 ${data.backups.map((x) => btn('restore', 'Restore ' + e(new Date(x.at).toLocaleString()), 'history', 'wide', x.at)).join('') || '<p>No copies yet. Scheduled backups run daily.</p>'}
 <h3>Recent changes</h3>${data.activity.map((x) => `<div class="activity">${e(x.actor)} · ${e(x.action)}<small>${stamp(x.at)}</small></div>`).join('')}`
  );
}
function billingDialog() {
  const s = model();
  dialog(
    'Test subscription',
    `<p>${e(s.billing || 'No test subscription')} · Live payments are disabled.</p>${
      session.billingReady
        ? (!s.billing || ['expired', 'canceled', 'incomplete_expired'].includes(s.billing)
            ? btn('pay', 'Start test checkout', '', 'wide', 'checkout')
            : '') +
          (s.billing ? btn('pay', 'Refresh or resume checkout', '', 'wide', 'status') : '') +
          (s.billing && !['pending', 'open', 'expired'].includes(s.billing)
            ? btn('pay', 'Manage in Stripe test portal', '', 'wide', 'portal')
            : '')
        : '<p>Setup required. Add a Stripe test key and recurring test price to the service to enable Checkout and the customer portal.</p>'
    }`
  );
}
function connections() {
  const s = model();
  dialog(
    'Integration health',
    `<p>Read-only imports. File imports and signed forms are also available in Settings.</p>${Object.entries(
      sources
    )
      .map(([id, [name, desc]]) => {
        const c = s.connections?.[id];
        return `<section class="connection"><div class="between"><b>${name}</b>${pill(c ? (c.error ? 'Check access' : c.auto ? 'Auto' : 'Manual') : 'Disconnected')}</div><small>${desc}</small>
 ${c ? `<p>${c.at ? `${stamp(c.at)} · ${c.count} processed · ${c.skipped} skipped` : 'No successful refresh'}${c.limited ? ' · Partial import, more pages available' : ''}</p>${c.error ? `<p class="warn">${e(c.error)}</p>` : ''}` : ''}
 <div class="strip">${session?.owner ? btn('connect', c ? 'Replace' : 'Connect', 'plus', '', id) + (c ? btn('sync', 'Refresh', 'history', '', id) + btn('unlink', 'Remove', '', 'subtle', id) : '') : demo() ? btn('connect', 'View setup', 'right', 'link', id) : ''}</div></section>`;
      })
      .join('')}`
  );
}
function configure(id) {
  const [title, desc, account, key, scope] = sources[id];
  const cap = {
    jobber: 'Up to 100 records per category.',
    housecall: 'Up to 100 recent jobs and 100 estimates.',
    titan: '12 most recently modified jobs in 30 days.',
    quickbooks: 'Latest 500 invoices and payments. Only matching USD invoices qualify.',
    twilio: 'Up to 500 calls over eight days.'
  };
  const help = `<p>${desc}. ${cap[id] || ''} Use one location per account. Imports can contain customer details. Renew expired tokens here.</p>`;
  if (demo())
    return dialog(
      title,
      help +
        `<p>Requires a ${id === 'housecall' ? 'Housecall Pro API key' : id === 'twilio' ? 'Twilio auth token' : 'provider access token'}${[
          account,
          key,
          scope
        ]
          .filter(Boolean)
          .map((x) => ' · ' + e(x))
          .join(
            ''
          )}. Credentials are disabled in Demo Data.</p>${btn('newLocation', 'Create a location', 'plus', 'wide')}`
    );
  dialog(
    title,
    help +
      (account ? field(account, 'account', 'text', id === 'calendar' ? 'value="primary"' : 'required') : '') +
      field(
        id === 'twilio' ? 'Auth token' : id === 'housecall' ? 'API key' : 'Read-only access token',
        'token',
        'password',
        'required autocomplete="off" maxlength="3600"'
      ) +
      (key ? field(key, 'key', 'password', 'required autocomplete="off"') : '') +
      (scope ? field(scope, 'scope', 'text', id === 'twilio' ? 'required' : '') : '') +
      check('Refresh automatically while access is valid', 'auto', '') +
      check('I have permission to import this location’s data.'),
    'Test and import',
    async (f) => {
      await work({ op: 'integration', mode: 'connect', provider: id, ...f, auto: !!f.auto });
      render();
      connections();
    }
  );
}
const draftPrefix = 'pw-private-capture-';
const drafts = () => Object.keys(localStorage).filter((k) => k.startsWith(draftPrefix));
function capture(text = '', draft = '') {
  dialog(
    'Smart capture',
    `<p>Paste a missed call, dictate a note or import a voicemail transcript. Review the details before saving.</p>
 <label>Call details<textarea id="captureText" name="raw" rows="4" maxlength="10000" placeholder="This is Pat. Call 404-555-0118 about a leaking water heater.">${e(text)}</textarea></label>
 <div class="strip">${btn('voice', 'Dictate', 'call')}${btn('scan', 'Read screenshot', 'upload')}${btn('transcript', 'Import text', 'doc')}</div>
 <input type="file" id="photo" accept="image/png,image/jpeg,image/webp" hidden><input type="file" id="transcript" accept=".txt,text/plain" hidden>
 <small>Recognition runs locally after a one-time engine download. Your browser may send dictation audio to its speech service.</small><p role="status" id="scanState"></p>
 ${selectField(
   'Type',
   'kind',
   [
     ['missed', 'Missed call'],
     ['voicemail', 'Voicemail'],
     ['form', 'Website form']
   ],
   'missed'
 )}
 <details class="entry" ${!navigator.onLine ? 'open' : ''}><summary>Encrypted drafts on this device (${drafts().length})</summary>
 ${field('Passphrase · 12 characters or more', 'pass', 'password', 'autocomplete="off"')}<small>Only the text above is saved. Losing the passphrase or clearing browser storage loses the draft. Delete drafts after review.</small>${btn('lockDraft', 'Save encrypted draft', 'lock', 'wide')}${drafts()
   .map(
     (k, i) =>
       `<div class="between">${btn('unlockDraft', 'Unlock draft ' + (i + 1), '', '', '' + 'subtle', k)}${btn('deleteDraft', 'Delete', '', '', k)}</div>`
   )
   .join('')}</details>
 ${draft ? '<p>Unlocked draft · It stays here until deleted.</p>' : ''}${demo() ? '<p>Demo Data · Saving an inquiry here is temporary. Use encrypted drafts for real notes until you open your location.</p>' : ''}`,
    'Review inquiry',
    async (f) => {
      const x = captureFields(f.raw);
      ensure(f.raw.trim(), 'Enter a note first.');
      recognition?.abort();
      if (x.numbers.length > 1) {
        dialog(
          'Choose a business number',
          `<p>Several numbers were found. For privacy, the full text will be omitted.</p>${selectField('Phone', 'number', x.numbers, x.numbers[0])}`,
          'Review',
          (f2) => prefill({ numbers: [f2.number], note: '', name: '', service: '' }, f.kind)
        );
        return;
      }
      await prefill(x, f.kind);
    }
  );
  const box = $('#captureText'),
    status = $('#scanState');
  for (const input of [$('#photo'), $('#transcript')])
    input.onchange = async () => {
      try {
        const file = input.files[0];
        if (!file) return;
        const pic = input.id === 'photo';
        ensure(pic || file.size < 50000, 'Use a transcript under 50 KB.');
        status.textContent = pic ? 'Reading screenshot locally…' : 'Opening transcript…';
        const result = pic ? await readImage(file) : await file.text();
        if (!box.isConnected) return;
        box.value = result.slice(0, 10000);
        if (!pic) modal.querySelector('[name=kind]').value = 'voicemail';
        status.textContent = 'Check the number and remove private details before continuing.';
      } catch (err) {
        status.textContent = err.message;
      }
    };
}
async function prefill(x, kind) {
  await act('add', '');
  const f = modal.querySelector('form').elements;
  for (const [key, val] of Object.entries({
    name: x.name,
    phone: x.numbers[0] || '',
    note: x.note,
    service: x.service,
    kind
  }))
    f.namedItem(key).value = val;
  modal.querySelector('details').open = true;
  f.namedItem('phone').dispatchEvent(new Event('input', { bubbles: true }));
}
async function actionStudio(key, val, s) {
  const l = s.leads.find((x) => x.id === selected);
  switch (key) {
    case 'preferences':
      preferences();
      break;
    case 'capture':
      capture();
      break;
    case 'scan':
      $('#photo').click();
      break;
    case 'transcript':
      $('#transcript').click();
      break;
    case 'voice': {
      const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
      ensure(Speech, 'Use the dictation key on your device keyboard.');
      if (recognition) {
        recognition.stop();
        break;
      }
      const box = $('#captureText'),
        status = $('#scanState'),
        rec = new Speech();
      recognition = rec;
      rec.lang = 'en-US';
      status.textContent = 'Listening… Tap Dictate again to finish.';
      rec.onresult = (event) => {
        box.value = (box.value + ' ' + event.results[0][0].transcript).trim().slice(0, 10000);
        status.textContent = 'Review the transcript.';
      };
      rec.onend = () => {
        recognition = null;
        if (status.textContent.startsWith('Listening')) status.textContent = 'No speech received.';
      };
      rec.onerror = () => (status.textContent = 'Dictation unavailable. Try keyboard dictation.');
      rec.start();
      break;
    }
    case 'lockDraft': {
      const text = $('#captureText').value;
      ensure(
        text.trim() && drafts().length < 30,
        'Enter text or remove an old draft. This device holds 30 drafts.'
      );
      const key = draftPrefix + crypto.randomUUID();
      localStorage.setItem(key, await protect(text, modal.querySelector('[name=pass]').value, key));
      capture();
      $('#scanState').textContent = 'Encrypted draft saved.';
      break;
    }
    case 'unlockDraft':
      ensure(drafts().includes(val), 'Draft unavailable.');
      capture(await unprotect(localStorage.getItem(val), modal.querySelector('[name=pass]').value, val), val);
      break;
    case 'deleteDraft':
      if (drafts().includes(val) && confirm('Delete this encrypted draft permanently?')) {
        localStorage.removeItem(val);
        capture($('#captureText').value);
      }
      break;
    case 'free': {
      ensure(
        !s.connections?.calendar ||
          (!s.connections.calendar.error && today() - s.connections.calendar.at < 60 * MIN),
        'Refresh Google Calendar before choosing an opening.'
      );
      const next = nextOpening(s, today() + MIN);
      ensure(next, 'No openings found in the next 15 days.');
      modal.querySelector('[name=due]').value = localInput(next);
      break;
    }
    case 'weeklyPdf':
      reportPDF();
      break;
    case 'auditPdf':
      reportPDF(reportData);
      break;
    case 'weekly': {
      const r = dailySummary(s, today());
      dialog(
        'Weekly owner report',
        `<p>${demo() ? 'Demo Data · ' : ''}Trailing seven days · Updated ${stamp(r.at)}</p>${summaryFields(r)
          .map(([a, b]) => `<div class="between connection"><span>${a}</span><b>${b}</b></div>`)
          .join('')}
 ${btn('weeklyPdf', 'Download private PDF', 'export', 'hot wide')}
 <h3>Friday archive</h3><small>Saved automatically after 3 PM in the location time zone. Escalations and estimates include older open records.</small>
 ${
   (s.reports || [])
     .map(
       (x) =>
         `<details class="entry"><summary>${e(x.date)} · ${x.booked} booked</summary>${summaryFields(x)
           .map(([k, n]) => `<p>${k} · ${n}</p>`)
           .join('')}</details>`
     )
     .join('') || '<p>No archived weeks yet.</p>'
 }`
      );
      break;
    }
    case 'score': {
      const v = insights(s, today(), days);
      dialog(
        'Recovery Score',
        `<p>Computed from ${days} days of activity and current open estimates. Each fraction earns its share of the weight. Empty measures are skipped and the total is scaled to 100.</p>
 ${v.parts.map(([name, w, n, d]) => `<div class="between connection"><span>${name}<small>Weight ${w}</small></span><b>${d ? n + ' / ' + d : 'No data'}</b></div>`).join('')}<small>Personal phone activity is incomplete until entered. A high score does not guarantee additional jobs.</small>`
      );
      break;
    }
    case 'hour':
    case 'loss':
    case 'channel':
    case 'focusList': {
      const v = insights(s, today(), days);
      if (key === 'hour') {
        const [d, i] = val.split('/').map(Number);
        inspectList(`${weekdays[d]} at ${i}:00 · Inquiries`, [
          ...new Set(v.heat[d][i].map((x) => x.l).filter(Boolean))
        ]);
      } else if (key === 'loss') inspectList(e(v.losses[val][0]), v.losses[val][1]);
      else if (key === 'channel') inspectList(e(v.sources[val].name), v.sources[val].leads);
      else {
        const lists = {
          watch: ['Waiting 48 hours or more', v.watch.filter((x) => x.level).map((x) => x.l)],
          late: ['Escalated', v.late],
          review: ['Held for review', filters(s).review],
          recovered: ['Confirmed recoveries', v.recovered],
          due: ['Ready now', worklist(s, today()).filter((x) => readyNow(x, today()))],
          mine: [
            'Assigned to me',
            s.leads.filter(
              (x) => x.assignee === (session?.me || 'Owner') && (openLead(x) || x.stage === 'review')
            )
          ],
          estimates: ['All open estimates', v.watch.map((x) => x.l)]
        };
        inspectList(
          ...(lists[val] || [
            'Estimate Watchdog',
            v.watch.filter((x) => 'w' + x.level === val).map((x) => x.l)
          ])
        );
      }
      break;
    }
    case 'evidence':
      editEvidence(l);
      break;
    case 'assign': {
      const names = [
        'Owner',
        ...(demo() ? ['Alex', 'Jordan'] : session.shared ? ['Operator'] : []),
        ...(session?.team || []).filter((x) => !x.expires && x.role === 'operator').map((x) => x.label)
      ];
      dialog(
        'Assign inquiry',
        selectField('Responsible person', 'assignee', [['', 'Unassigned'], ...names], l.assignee || '') +
          field('Handoff note', 'note') +
          '<small>Overdue follow-ups are flagged for the team. The location alert schedule applies.</small>',
        'Save assignment',
        async (f) => {
          await work({ op: 'assign', lead: l.id, ...f });
          finish('Assignment updated');
        }
      );
      break;
    }
    case 'attachQuote': {
      const q = s.quotes.find((x) => x.id === val);
      dialog(
        'Confirm estimate',
        `<p>${e(q.name)} · ${e(q.service)} · ${money(q.amount)} · ${stamp(q.at)}</p>${check('I checked that this belongs to the open inquiry.')}`,
        'Link estimate',
        async () => {
          await work({ op: 'quote', idQuote: val, lead: l.id, confirm: true });
          finish('Estimate linked');
        }
      );
      break;
    }
    case 'spend':
      spendDialog();
      break;
    case 'connectors':
      connections();
      break;
    case 'connect':
      configure(val);
      break;
    case 'sync':
    case 'unlink':
      if (key === 'unlink' && !confirm('Remove this connection? Previously imported records stay here.'))
        break;
      await work({ op: 'integration', provider: val, mode: key === 'sync' ? 'refresh' : 'remove' });
      render();
      connections();
      break;
    case 'team':
      team();
      break;
    case 'copyCode':
      await navigator.clipboard.writeText(val);
      msg('Code copied');
      break;
    case 'removeMember':
      if (confirm('Revoke access for ' + val + '?')) {
        await work({ op: 'teamRemove', label: val });
        render();
        team();
      }
      break;
    case 'snapshot':
    case 'backups':
      await backups(key === 'snapshot');
      break;
    case 'restore':
      dialog(
        'Restore backup',
        `<p>Replace current records with ${e(new Date(+val).toLocaleString())}? The service will take a safety copy first.</p>${check('Replace records and clear assignments.')}`,
        'Restore',
        async () => {
          await work({ op: 'restore', at: +val, confirm: true });
          finish('Backup restored');
        }
      );
      break;
    case 'portable':
      dialog(
        'Private data export',
        `<p>Includes customer names, phone numbers, history, notes, expenses and job records. Connection keys are excluded. Store the file securely.</p>${check('Download to this device.')}`,
        'Download JSON',
        () => {
          saveBlob(
            'recovery-records.json',
            new Blob([JSON.stringify({ version: 12, exported: today(), state: s })], {
              type: 'application/json'
            })
          );
          close();
        }
      );
      break;
    case 'offboard':
      dialog(
        'Offboard location',
        `<p>Revokes team access, disconnects feeds, removes credentials and pauses this location. Existing records remain available for export. Manage any test subscription separately. Type ${e(s.name)} to proceed.</p>${field('Location name', 'confirm', 'text', 'required')}`,
        'Offboard',
        async (f) => {
          await work({ op: 'offboard', confirm: f.confirm });
          finish('Location offboarded');
        }
      );
      break;
    case 'resume':
      await work({ op: 'resume' });
      finish('Location resumed');
      break;
    case 'billing':
      billingDialog();
      break;
    case 'pay': {
      const result = await work({ op: 'billing', mode: val });
      if (result?.redirect) location.assign(result.redirect);
      else {
        render();
        billingDialog();
      }
      break;
    }
    default:
      return false;
  }
  return true;
}
init();
