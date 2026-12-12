import { groups, project } from './recovery-audit.js';
import { stages, latestAttempt } from './recovery-core.js';
import { esc as e, stamp, icon } from './view.js';
import { formatPhone } from './desk.js';
export { scenario, auditScreen, auditRows };
const dollar = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2
});
const money = (cents) => dollar.format(cents / 100);
const palette = ['#ff9075', '#f4cc80', '#94b8ed', '#9fdaae', '#899183'];
const count = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
const formatDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const dateRange = (a) => `${formatDate.format(a.start)} to ${formatDate.format(a.end - 1)}`;
const action = (key, value, content, klass = '') =>
  `<button type="button" data-act="${key}" data-val="${e(value)}" class="${klass}">${content}</button>`;
function scenario(a, inputs) {
  const p = project(a.rows.pending.length, ...inputs);
  if (!p)
    return '<strong>Check inputs</strong><small>Enter a job value, a rate from 0 to 100 and a whole number of jobs.</small>';
  return `<strong>${money(p.gross)}</strong><small>${a.rows.pending.length} to check × ${e(inputs[1])}% × ${money(Number(inputs[0]) * 100)} per job. Limited to ${e(inputs[2])} available ${Number(inputs[2]) === 1 ? 'slot' : 'slots'}.</small>`;
}
function ring(a) {
  let offset = 0;
  const arcs = Object.values(a.rows)
    .map((list, i) => {
      const length = (list.length * 100) / (a.inquiries.length || 1);
      const arc = length
        ? `<circle cx="60" cy="60" r="51" pathLength="100" stroke="${palette[i]}" stroke-dasharray="${length} ${100 - length}" stroke-dashoffset="${-offset}"/>`
        : '';
      offset += length;
      return arc;
    })
    .join('');
  return `<div class="ring"><svg viewBox="0 0 120 120" fill="none" stroke-width="11" aria-hidden="true"><circle cx="60" cy="60" r="51" stroke="#384034"/>${arcs}</svg>
  ${action('auditSlice', 'inquiries', `<strong>${a.inquiries.length}</strong><span>${a.inquiries.length === 1 ? 'inquiry' : 'inquiries'}</span>`, 'ringLabel')}</div>`;
}
function auditScreen(a, inputs, origin, hasDispatch, stale) {
  const file = origin === 'File preview',
    demo = origin === 'Demo Data';
  const period = [
    ['7', '7 days'],
    ['30', '30 days'],
    ['month', 'Last month']
  ];
  const metrics = [
    ['inbound', 'Incoming calls', a.inbound],
    ['misses', 'Missed calls', a.missed],
    ['repeat', 'Repeat inquiries', a.repeat.length],
    ['invoiced', 'Invoiced', money(a.dollars)]
  ];
  const modelField = (id, label, value, extra) =>
    `<label>${label}<input type="number" min="0" inputmode="decimal" name="${id}" value="${e(value)}" ${extra}></label>`;
  return `<div class="auditPage"><div class="heading"><div><div class="caps">PIMENTO WORKS · ${e(origin)}</div><h1>Revenue Recovery Audit</h1>
    <p>${dateRange(a)} · ${e(Intl.DateTimeFormat().resolvedOptions().timeZone)}<br><small>Outcomes as of ${stamp(a.now)}</small></p></div>
    <div class="strip">${action('auditFile', '', icon('upload') + 'Compare files', 'hot')}${action('auditPdf', '', 'Download PDF')}${action('printAudit', '', icon('doc') + 'Print summary')}</div></div>
    <div class="auditBar"><div class="strip" aria-label="Audit period">${period.map(([k, label]) => action('period', k, label, a.period === k ? 'active' : 'subtle')).join('')}</div>
      ${file ? action('clearAudit', '', 'Clear file preview', 'link') : action('auditHelp', '', icon('info') + 'How it works', 'link')}</div>
    ${file ? '<p class="previewNote">Private file preview · No records saved. Clear this preview or leave Audit to discard it.</p>' : ''}
    ${demo ? '<p class="previewNote">Demo Data · Sample calls, jobs and invoices. Try different assumptions below.</p>' : ''}
    ${!hasDispatch ? '<p class="warn">No dispatch records here. Check bookings separately before treating gaps as opportunities.</p>' : ''}
    ${stale ? '<p class="warn">Some call records may be missing. Check the connection before sharing this summary.</p>' : ''}
    <div class="auditMetrics">${metrics.map(([key, label, n]) => action('auditSlice', key, `<span>${label}</span><strong>${n}</strong>`, 'panel')).join('')}</div>
    <div class="auditGrid">
      <section class="panel pad outcomes"><div class="caps">Missed calls by inquiry</div><h2>Where things stand</h2>
        ${
          a.inquiries.length
            ? `<div class="ringGrid">${ring(a)}<div class="legend">${Object.entries(groups)
                .map(([k, label], i) =>
                  action(
                    'auditSlice',
                    k,
                    `<i style="background:${palette[i]}"></i><span>${label}</span><b>${a.rows[k].length}</b>`
                  )
                )
                .join('')}</div></div>
        <small>Each inquiry counts once. A repeat means two or more missed calls on the same inquiry in this period. Select a count to inspect its records.</small>`
            : `<p>No missed inquiries in these records for this period. Check the dates or compare call and job files.</p>`
        }
      </section>
      <section class="panel pad opportunity"><div class="caps">Modeled gross opportunity</div><div id="projection" aria-live="polite">${scenario(a, inputs)}</div>
        <div id="assumptions">${modelField('average', 'Job value ($)', inputs[0], 'step="0.01"')}${modelField('rate', 'Booking (%)', inputs[1], 'max="100" step="0.1"')}${modelField('slots', 'Open slots', inputs[2], 'step="1"')}</div>
        <small>Editable assumptions. Only unresolved inquiries with no later attempt enter this estimate. Confirm eligibility first. This amount is neither invoiced nor collected.</small>
        ${a.rows.pending.length ? action('auditSlice', 'pending', icon('search') + `Check ${a.rows.pending.length} ${a.rows.pending.length === 1 ? 'inquiry' : 'inquiries'}`, 'hot wide') : ''}
      </section>
    </div>
    <section class="panel pad evidence"><div><h2>Invoice evidence</h2><p>Completed jobs linked to missed inquiries. Each invoice ID counts once. A match alone cannot establish payment or incremental revenue.</p></div>
      <div class="strip">${action('auditSlice', 'invoiced', `<span>${count(a.invoiced.length, 'invoice')}</span><strong>${money(a.dollars)}</strong>`, 'auditStat')}${action('auditSlice', 'reported', `<span>Owner reported</span><strong>${money(a.ownerAmount)}</strong>`, 'auditStat')}</div>
    </section>
    <section class="method"><b>How we counted</b><p>Incoming calls include answered calls, missed calls and voicemail by call time. Forms and outbound calls are excluded. Outcomes reflect the latest saved status. A subsequent attempt, scheduled callback, open estimate or conflicting job keeps an inquiry out of the estimate. Personal calls and missing dispatch records can change the results.</p></section></div>`;
}
function auditRows(a, key, s, allowOpen) {
  const events = key === 'inbound' || key === 'misses';
  const title =
    groups[key] ||
    {
      inbound: 'Incoming calls',
      misses: 'Missed calls',
      inquiries: 'Missed inquiries',
      repeat: 'Repeat inquiries',
      invoiced: 'Completed invoices',
      reported: 'Owner reported'
    }[key];
  const leads = new Map(s.leads.map((l) => [l.id, l]));
  const bucket = events
    ? s.events
        .filter(
          (ev) =>
            ev.at >= a.start &&
            ev.at < a.end &&
            (['missed', 'voicemail'].includes(ev.kind) || (key === 'inbound' && ev.kind === 'answered'))
        )
        .sort((x, y) => y.at - x.at)
    : a.rows[key] || a[key];
  const description =
    {
      pending:
        'No recorded attempt since the latest miss. Check personal calls and dispatch before contacting anyone.',
      verify:
        'Review possible matches, later answers, estimates and scheduled follow-ups. These are excluded from the model.',
      booked: 'Current bookings and completed work, including owner entries. Cancellations are excluded.'
    }[key] || dateRange(a);
  const rows = bucket.map((item) => {
    const l = events ? leads.get(item.lead) : item;
    if (!l)
      return `<div class="activity">${e(formatPhone(item.phone))}<small>${e(item.kind)} · ${stamp(item.at)}</small></div>`;
    const attempt = latestAttempt(l);
    const header = events
      ? `${e(item.kind)} · ${stamp(item.at)}`
      : `${count(a.counts.get(l.id), 'missed call')} · Latest ${stamp(a.latest.get(l.id))}`;
    const texts = [
      header,
      e(l.service),
      e(stages[l.stage]),
      l.reason && e(l.reason),
      l.scheduled && 'Scheduled ' + stamp(l.due),
      attempt && 'Attempt ' + stamp(attempt),
      l.job && 'Job ' + e(l.job),
      l.invoice
        ? e(l.invoice.id) + ' · ' + money(l.invoice.amount) + ' · ' + e(l.invoice.source)
        : l.stage === 'completed' && l.amount
          ? 'Owner reported ' + money(l.amount)
          : ''
    ].filter(Boolean);
    const body = `<b>${e(l.name || formatPhone(l.phone))}</b><small>${texts.join(' · ')}</small>`;
    return allowOpen ? action('detail', l.id, body, 'auditRecord') : `<div class="activity">${body}</div>`;
  });
  return { title, description, rows };
}
