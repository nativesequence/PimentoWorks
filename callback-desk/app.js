import { casesFor, labels, recordAction, report, minute, isBooking, formatPhone } from './desk.js';
import { sample } from './sample.js';
import * as owner from './owner.js';
import * as line from './line.js';
import * as ui from './view.js';
import { esc, button, icon, tool, stamp, localInput } from './view.js';
import * as vault from './vault.js';
import { startImport, readPair, mappingView, previewPair, template, timezone } from './importer.js';

const $ = (selector) => document.querySelector(selector);
const phone = matchMedia('(max-width: 980px)');
const modal = $('#modal'),
  mobile = $('#mobile');
const blank = () => ({
  page: 'desk',
  lane: 'queue',
  query: '',
  owner: '',
  focus: '',
  offset: 0,
  id: '',
  reverse: false
});
const demoHome = new URLSearchParams(location.search).get('mode') === 'owner' ? 'owner' : 'desk';
let desk = sample(Date.now()),
  session = null,
  state = { ...blank(), page: demoHome },
  items = [],
  selected;
let pair,
  formHandler,
  noticeTimer,
  busy = false,
  lastActive = Date.now();
function notify(text) {
  const target = $('#notice');
  target.textContent = text;
  target.classList.add('visible');
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => target.classList.remove('visible'), 3900);
}
function download(name, contents, type = 'text/csv;charset=utf-8') {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([contents], { type }));
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
function visibleItems() {
  const term = state.query.trim().toLowerCase();
  const list = items.filter((c) => {
    if (state.lane !== 'all' && c.lane !== state.lane) return false;
    if (state.focus === 'due' && (c.lane !== 'queue' || c.due > Date.now())) return false;
    if (state.focus === 'bookings' && !isBooking(c.status)) return false;
    if (state.owner && state.owner !== (c.owner || 'Unassigned')) return false;
    const terms = [
      c.name,
      c.source,
      c.owner,
      c.service,
      c.phone,
      formatPhone(c.phone),
      c.job?.id,
      labels[c.status]
    ];
    return (
      terms.join(' ').toLowerCase().includes(term) ||
      (/^[+() .0-9-]+$/.test(term) && c.phone.includes(term.replace(/\D/g, '').replace(/^1(?=\d{10})/, '')))
    );
  });
  if (state.lane !== 'queue') list.sort((a, b) => b.last - a.last);
  return state.reverse ? list.reverse() : list;
}
function rows(open = false) {
  if (state.page === 'owner') return ownerRows(open);
  const list = visibleItems();
  if (state.offset >= list.length) state.offset = Math.max(0, Math.floor((list.length - 1) / 12) * 12);
  const slice = list.slice(state.offset, state.offset + 12);
  selected = slice.find((c) => c.id === state.id) || slice[0];
  state.id = selected?.id || '';
  const now = Date.now();
  $('#rows').innerHTML = ui.rowView(list, state, now);
  $('#details').innerHTML = ui.details(selected, now, !session, false, desk.line);
  if (phone.matches && selected && (open || mobile.open)) {
    mobile.innerHTML = ui.details(selected, now, !session, true, desk.line);
    if (!mobile.open) mobile.showModal();
  } else if (mobile.open) mobile.close();
}
function render() {
  const now = Date.now();
  items = casesFor(desk, now);
  let body;
  if (state.page === 'owner') body = owner.ownerQueue(items, state);
  if (state.page === 'desk') body = ui.stats(desk, items, now) + ui.queueShell(items, state);
  if (state.page === 'outcomes') body = ui.outcomes(items, now, !session);
  if (state.page === 'imports') body = ui.imports(desk, !session);
  $('#app').innerHTML =
    ui.header(desk, !session, state.page) +
    '<main class="wrap">' +
    (state.page === 'owner'
      ? owner.ownerHeading(desk, !session, items, now)
      : ui.heading(desk, !session, state.page, now)) +
    body +
    '</main>';
  if (['desk', 'owner'].includes(state.page)) rows();
}
function closeModal() {
  modal.close();
  modal.replaceChildren();
  pair = null;
  formHandler = null;
}
function show(title, html, submit = '', onSubmit = null, extra = '') {
  formHandler = onSubmit;
  modal.innerHTML = `<form><header class="formhead"><h2 id="modal-title">${title}</h2>${tool('cancel', 'Close', 'close')}</header>
    <div class="formbody">${html}<div class="error" role="alert"></div></div>
    ${submit ? `<footer>${extra || button('cancel', 'Cancel', null, 'btn')}<button class="btn primary" type="submit">${submit}</button></footer>` : ''}</form>`;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
  modal
    .querySelector('input:not([type=hidden]),select,textarea,button[type=submit]')
    ?.focus({ preventScroll: true });
}
function fail(error) {
  if (modal.open) {
    const target = modal.querySelector('.error');
    target.textContent = error.message;
    target.scrollIntoView({ block: 'nearest' });
  } else notify(error.message);
}
modal.addEventListener('cancel', (e) => {
  e.preventDefault();
  if (!busy) closeModal();
});
modal.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy || !formHandler) return;
  const submit = e.target.querySelector('[type=submit]');
  busy = true;
  submit.disabled = true;
  try {
    await formHandler(new FormData(e.target));
  } catch (error) {
    fail(error);
  } finally {
    busy = false;
    submit.disabled = false;
  }
});
function reset(d, newSession, message) {
  closeModal();
  if (mobile.open) mobile.close();
  mobile.replaceChildren();
  desk = d;
  session = newSession;
  lastActive = Date.now();
  state = { ...blank(), page: d.flow === 'owner' ? 'owner' : newSession ? 'desk' : demoHome };
  const lanes = casesFor(d);
  if (lanes.length && !lanes.some((c) => c.lane === 'queue'))
    state.lane = lanes.some((c) => c.lane === 'review') ? 'review' : state.page === 'owner' ? 'closed' : 'all';
  render();
  notify(message);
}
function ownerRows(open = false) {
  const list = visibleItems();
  if (state.offset >= list.length) state.offset = Math.max(0, Math.floor((list.length - 1) / 12) * 12);
  const slice = list.slice(state.offset, state.offset + 12);
  selected = slice.find((c) => c.id === state.id) || slice[0];
  state.id = selected?.id || '';
  const now = Date.now();
  $('#owner-rows').innerHTML = owner.ownerRows(list, state, now);
  $('#owner-card').innerHTML = owner.ownerCard(selected, now, !session, desk.line);
  if (open && phone.matches && selected) {
    mobile.innerHTML = owner.ownerCard(selected, now, !session, desk.line, true);
    if (!mobile.open) mobile.showModal();
  }
}
async function saveOwner(next, message, lane = state.lane, id = '', open = false) {
  if (session) session = await vault.save(session, next);
  desk = next;
  if (modal.open) closeModal();
  if (mobile.open) mobile.close();
  state = { ...blank(), page: 'owner', lane, id };
  items = casesFor(desk);
  const index = visibleItems().findIndex((c) => c.id === id);
  if (index >= 0) state.offset = Math.floor(index / 12) * 12;
  render();
  if (open) ownerRows(true);
  notify(message);
}
function ownerCreate() {
  show('Start my list', owner.workspaceForm(), 'Create workspace', async (data) => {
    if (data.get('password') !== data.get('repeat')) throw Error('Passphrases must match.');
    const next = owner.ownerDesk(data.get('location'));
    const key = await vault.newKey(next.name, data.get('password'));
    const saved = await vault.save(key, next);
    reset(next, saved, 'Workspace saved on this device.');
    addMissed();
  });
}
function addMissed() {
  if (!session) return ownerCreate();
  show('Add missed call', owner.entryForm(Date.now()), 'Save call', async (data) => {
    const added = owner.addCall(desk, Object.fromEntries(data));
    await saveOwner(added.desk, 'Missed call saved.', added.lane, added.id, true);
  });
}
function ownerOutcome(key) {
  const item = selected;
  show(owner.actionNames[key], owner.scheduleForm(item, key, Date.now()), 'Save', async (data) => {
    const fresh = casesFor(desk).find((c) => c.id === item.id);
    if (!fresh || fresh.lane !== item.lane) {
      closeModal();
      if (mobile.open) mobile.close();
      render();
      notify('Review the latest call before saving.');
      return;
    }
    const next = owner.applyOutcome(desk, item, key, Object.fromEntries(data));
    const updated = casesFor(next).find((c) => c.id === item.id);
    const scheduled = updated.lane === 'queue';
    await saveOwner(
      next,
      'Saved · ' + owner.actionNames[key],
      scheduled ? 'queue' : state.lane,
      scheduled ? item.id : '',
      scheduled
    );
  });
}
function businessSettings() {
  if (!session) return show('Business line', line.lineSetup(true));
  if (desk.line) return show('Business line', line.lineSettings(desk));
  show('Business line', line.lineSetup(false), 'Save number', async (data) => {
    const config = await line.newLine(data.get('number'));
    await saveOwner({ ...desk, line: config }, 'Business number saved.', 'queue');
    businessSettings();
  });
}
function previewLine(csv) {
  const config = csv
    ? '<label>Business call log<input name="file" type="file" accept=".csv,.tsv" required></label><p>Include Tracking Number, Caller Phone, Call Time and Status. Include Direction for mixed logs. Use a business-only export.</p>'
    : '<p>Check the last seven calendar days for inbound calls to ' +
      formatPhone(desk.line.number) +
      '. Requires a paired CallRail account.</p>';
  show(
    csv ? 'Import business calls' : 'Refresh calls',
    config,
    csv ? 'Preview calls' : 'Check for calls',
    async (data) => {
      const batch = await line.readLine(desk, data.get('file'));
      show('Confirm business calls', batch.body, 'Save calls', async () => {
        await saveOwner(batch.next, 'Business log updated.', 'queue');
      });
    },
    button('line', 'Line settings', null, 'btn')
  );
}
function dial() {
  if (!session)
    return show(
      'Demo call',
      '<p>Sample numbers are for practice. Start your own list to call a customer.</p>' +
        button('owner-new', 'Start my list', 'plus', 'btn primary')
    );
  const item = selected;
  if (!item || item.lane !== 'queue') return;
  show(
    'Call back',
    '<p>Copy the number into your provider app to show your business caller ID. Calling with this phone’s dialer can show your personal number.</p><div class="menu">' +
      button('copy', formatPhone(item.phone) + ' · Copy', 'copy', 'choice') +
      '<a class="btn" href="tel:+1' +
      esc(item.phone) +
      '">Use phone dialer</a></div>'
  );
}

function start() {
  if (desk.flow === 'owner') {
    show(
      'Choose an import',
      `<p>Use your business line for a call log. Open a separate workspace to reconcile dispatch jobs.</p><div class="menu">${button('line', 'Business line', 'call', 'choice')}${button('new', 'New dispatch workspace', 'upload', 'choice')}</div>`
    );
    return;
  }
  show(
    session ? 'Import into ' + esc(desk.name) : 'Import client records',
    startImport(desk, !session),
    'Match columns',
    async (data) => {
      pair = await readPair(data, desk, !session);
      mapFields();
    }
  );
}
function mapFields() {
  show(
    'Match columns',
    mappingView(pair),
    'Preview import',
    (data) => {
      const body = previewPair(pair, data, !session);
      show(
        'Confirm import',
        body,
        'Save import',
        async (fields) => {
          let current = session;
          if (!current) {
            if (fields.get('password') !== fields.get('repeat')) throw Error('Passphrases must match.');
            current = await vault.newKey(pair.next.name, fields.get('password'));
          }
          const stored = await vault.save(current, pair.next);
          reset(pair.next, stored, 'Records saved on this device.');
        },
        button('map', 'Back', null, 'btn')
      );
    },
    button('import', 'Change files', null, 'btn')
  );
}
async function workspaces() {
  const locations = await vault.locations();
  show(
    'Workspaces',
    `<p>Each location is stored separately in this browser. Switching locks the current location.</p>
    <div class="menu">${locations.map((l) => button('unlock', esc(l.label), l.id === session?.id ? 'check' : 'lock', 'choice', 'data-id="' + esc(l.id) + '"')).join('')}
    ${button('demo', 'Peachtree Heating & Air · Demo Data', 'building', 'choice')}
    ${button('owner-new', 'Start an owner list', 'user', 'choice')}
    ${button('new', 'Import a new location', 'plus', 'choice')}${button('restore', 'Restore encrypted backup', 'history', 'choice')}</div>
    ${session ? button('lock', 'Lock workspace', 'lock', 'btn') : ''}`
  );
}
function unlock(id) {
  show(
    id ? 'Unlock workspace' : 'Restore encrypted backup',
    (id
      ? ''
      : '<p>Restore as a separate copy on this device.</p><label>Backup file<input name="backup" type="file" required accept=".json"></label>') +
      '<label>Passphrase<input type="password" name="password" required autocomplete="current-password"></label>',
    id ? 'Unlock' : 'Restore',
    async (data) => {
      const loaded = await vault.unlock(id, data.get('password'), id ? null : await data.get('backup').text());
      if (!id) {
        loaded.desk.name = (loaded.desk.name + ' (restored)').slice(0, 90);
        loaded.session.label = loaded.desk.name;
        loaded.session = await vault.save(loaded.session, loaded.desk);
      }
      reset(loaded.desk, loaded.session, 'Workspace unlocked.');
    }
  );
}
function filters() {
  const owners = new Set(items.map((c) => c.owner || 'Unassigned'));
  show(
    'Filter inquiries',
    `<label>Owner<select name="owner"><option value="">Any owner</option>
    ${[...owners].map((o) => '<option ' + (state.owner === o ? 'selected' : '') + '>' + esc(o) + '</option>').join('')}</select></label>
    <label>Show<select name="focus"><option value="">All in this tab</option><option value="due" ${state.focus === 'due' ? 'selected' : ''}>Due now</option><option value="bookings" ${state.focus === 'bookings' ? 'selected' : ''}>Booked and completed</option></select></label>`,
    'Apply filters',
    (data) => {
      state.owner = data.get('owner');
      state.focus = data.get('focus');
      if (state.focus) state.lane = state.focus === 'due' ? 'queue' : 'closed';
      state.offset = 0;
      closeModal();
      render();
    },
    button('clear', 'Clear filters', null, 'btn')
  );
}
function reviewChoices(c) {
  const suggestions = c.options
    .map(
      (job, i) => `<div class="suggestion">
    <b>Job ${esc(job.id)} · ${esc(job.raw)}</b><small>${esc(job.name || 'Name unknown')} · ${esc(job.service || 'Service unknown')} · ${job.dateOnly ? ui.date(job.at) : stamp(job.at)}</small>
    ${
      job.taken
        ? '<small>Linked to another inquiry</small>'
        : job.status === 'uncertain'
          ? '<small>Check this status in dispatch.</small>'
          : '<label class="confirm"><input type="radio" name="result" required value="link' +
            i +
            '">Confirm this match</label>'
    }</div>`
    )
    .join('');
  const ownerFlow = desk.flow === 'owner';
  return `<p>${esc(c.reason)}. Check ${ownerFlow ? 'your recent calls and bookings' : 'current dispatch records'} for ${esc(c.name || 'this caller')} at ${formatPhone(c.phone)} before clearing for a callback.</p>
    ${suggestions}<label class="confirm"><input type="radio" name="result" required value="ready">Checked records, still needs a callback</label>
    <label class="confirm"><input type="radio" name="result" required value="handled">Already handled</label>
    <label class="confirm"><input type="radio" name="result" required value="canceled">Canceled, stop follow-up</label>
    <label class="confirm"><input type="radio" name="result" required value="excluded">Spam, duplicate or existing service</label>`;
}
function activity(mode) {
  const c = selected;
  const edit = mode === 'edit',
    review = mode === 'review';
  const options =
    c.lane === 'closed'
      ? ['completed', 'booked', 'canceled', 'handled', 'excluded', 'ready']
      : ['retry', 'booked', 'completed', 'declined', 'canceled', 'excluded', 'handled'];
  const operators = [...new Set(items.map((x) => x.owner).filter(Boolean))];
  const body = review
    ? reviewChoices(c)
    : edit
      ? ''
      : `<label>Outcome<select name="result" required><option value="">Choose an outcome</option>${options.map((k) => '<option value="' + k + '">' + ({ ready: 'Checked dispatch, reopen callback', retry: 'No answer, try again' }[k] || labels[k]) + '</option>').join('')}</select></label>`;
  const due = edit ? c.due : Math.max(c.due, Date.now() + 30 * minute);
  show(
    edit
      ? 'Edit callback'
      : review
        ? 'Review inquiry'
        : c.lane === 'closed'
          ? 'Update outcome'
          : 'Log callback',
    `
    <div class="summary"><b>${esc(c.name || 'Unknown caller')}</b> · ${formatPhone(c.phone)}<small>${esc(c.service)} · ${c.misses.length} missed · Last call ${stamp(c.last)}</small></div>
    ${body}
    <label>Assigned to<input list="operators" name="owner" maxlength="50" placeholder="Name" value="${esc(c.owner || (desk.flow === 'owner' ? 'Owner' : ''))}"><datalist id="operators">${operators.map((o) => '<option value="' + esc(o) + '"></option>').join('')}</datalist></label>
    <label id="due-field" ${edit && c.lane === 'queue' ? '' : 'hidden'}>Next callback · ${timezone}<input type="datetime-local" name="due" value="${localInput(due)}"></label>
    <label>Note<textarea name="notes" maxlength="1000" placeholder="What happened?"></textarea></label>
    ${session ? '' : '<small>Demo Data · Changes last until you reload or switch locations.</small>'}`,
    edit ? 'Save changes' : review ? 'Save review' : 'Save outcome',
    async (data) => {
      const result = data.get('result');
      const job = result?.startsWith('link') ? c.options[Number(result.slice(4))] : null;
      const status = job?.status || result || '';
      const owner = data.get('owner').trim();
      const nextDue = new Date(data.get('due')).getTime();
      const schedule = ['ready', 'retry'].includes(status) || (edit && c.lane === 'queue');
      if (
        schedule &&
        (!Number.isFinite(nextDue) ||
          (nextDue < Date.now() && !(edit && localInput(c.due) === data.get('due'))))
      )
        throw Error('Choose a future callback time.');
      if (['ready', 'retry'].includes(status) && !owner) throw Error('Assign a dispatcher for this callback.');
      const fresh = casesFor(desk).find((item) => item.id === c.id);
      if (!fresh || fresh.lane !== c.lane) {
        closeModal();
        if (mobile.open) mobile.close();
        render();
        notify('The dispatch record needs another review.');
        return;
      }
      let label = edit
        ? 'Details updated'
        : status === 'retry'
          ? 'Callback attempted'
          : status === 'ready'
            ? 'Cleared for callback'
            : labels[status];
      if (job) label += ' · Job ' + job.id;
      if (owner !== c.owner) label += owner ? ' · Assigned to ' + owner : ' · Unassigned';
      if (schedule && localInput(c.due) !== data.get('due')) label += ' · Due ' + stamp(nextDue);
      const next = recordAction(desk, c, {
        owner,
        due: schedule ? nextDue : c.due,
        status,
        job: job?.id,
        label,
        notes: data.get('notes')
      });
      if (session) session = await vault.save(session, next);
      desk = next;
      closeModal();
      if (mobile.open) mobile.close();
      render();
      notify('Saved · ' + label);
    }
  );
}
function evidence() {
  const latest = desk.imports.at(-1);
  if (!latest)
    return show(
      'How we checked this',
      '<p>Observed · Owner entries and business line imports. Times use ' +
        esc(timezone) +
        '.</p><p>Missed calls for the same phone, name and service are grouped for 24 hours. Check older calls and conflicting records manually. You record each booking or cancellation.</p><p>Call logs refresh only when you import or check for calls. This app has no access to your device call history.</p>'
    );
  show(
    'How we checked this',
    `<p>${session ? 'Observed · Client exports and dispatcher entries' : 'Demo Data · Fictional records for practice'}</p>
    <div class="summary"><b>${esc(latest.calls)} · ${esc(latest.jobs)}</b><small>Imported ${stamp(latest.at)} · ${timezone}</small><small>${new Date(latest.at).toISOString()}</small><small>Dispatch through ${stamp(latest.through)}</small></div>
    <h3>Call matching</h3><p>Missed incoming calls with the same number, compatible names and services are grouped over 24 hours. The default due time is 30 minutes after the first miss. An answered call may require review.</p>
    <p>One job matching phone, name and service, created after the last missed call within seven days, closes the inquiry. Ambiguous matches, older requests and stale dispatch records need a human check. A manual clearance of stale records lasts one hour.</p>
    <h3>Counts and limits</h3><p>Totals cover all imports. Mini charts show counts in half-day intervals for the last seven calendar days by first call, or each individual miss for missed calls. Booked jobs include completions. A match alone cannot establish who caused a booking.</p>
    <p>Refresh both files to pick up new bookings and cancellations. Data is current only through the imported records. Dispatchers handle all customer contact.</p>`
  );
}
function exportMenu() {
  const list = ['desk', 'owner'].includes(state.page) ? visibleItems() : items;
  show(
    'Export records',
    `<p>${session ? 'CSV files include names, phone numbers and dispatcher notes in plain text.' : 'These exports contain Demo Data.'}</p>
    <div class="menu">${button('csv', 'All inquiries (' + items.length + ')', 'export', 'choice')}
    ${['desk', 'owner'].includes(state.page) ? button('subset', 'Current list (' + list.length + ')', 'export', 'choice') : ''}
    ${session ? button('backup', 'Encrypted workspace backup', 'lock', 'choice') : ''}</div>`
  );
}
function go(lane, focus = '') {
  state = { ...blank(), lane, focus };
  render();
}
document.addEventListener('click', async (e) => {
  const target = e.target.closest('[data-do]');
  if (!target || busy) return;
  const { do: action, key, id, page, kind } = target.dataset;
  try {
    switch (action) {
      case 'owner-new':
        ownerCreate();
        break;
      case 'add-call':
        addMissed();
        break;
      case 'owner-pick':
        state.id = id;
        ownerRows(true);
        break;
      case 'owner-tab':
        state = { ...blank(), page: 'owner', lane: key };
        render();
        break;
      case 'outcome':
        ownerOutcome(key);
        break;
      case 'delay':
        modal.querySelector('[name=when]').value = localInput(
          Date.now() + Number(target.dataset.delay) * minute
        );
        break;
      case 'dial':
        dial();
        break;
      case 'calendar':
        download('callback-reminder.ics', owner.reminderFile(selected), 'text/calendar;charset=utf-8');
        break;
      case 'line':
        businessSettings();
        break;
      case 'line-file':
      case 'refresh-line':
        previewLine(action === 'line-file');
        break;
      case 'setup-copy':
        await navigator.clipboard.writeText(desk.line.setupId);
        target.textContent = 'Setup ID copied';
        break;
      case 'detach':
        show(
          'Remove business line?',
          '<p>The saved calls stay in this workspace. Reconnecting requires a new setup ID. Ask the administrator to revoke the old pairing for any backup copies.</p>',
          'Remove line',
          async () => {
            await saveOwner({ ...desk, line: null }, 'Business line removed.', 'queue');
          }
        );
        break;
      case 'page':
        state = { ...blank(), page };
        render();
        break;
      case 'switch':
        await workspaces();
        break;
      case 'unlock':
        unlock(id);
        break;
      case 'restore':
        unlock(null);
        break;
      case 'lock':
      case 'demo':
        reset(sample(Date.now()), null, session ? 'Workspace locked.' : 'Demo Data loaded.');
        break;
      case 'new':
        reset(sample(Date.now()), null, 'New workspace');
        start();
        break;
      case 'pick':
        state.id = id;
        rows(true);
        break;
      case 'metric':
        go({ due: 'queue', bookings: 'closed' }[key] || key, ['due', 'bookings'].includes(key) ? key : '');
        break;
      case 'lane':
        go(key);
        break;
      case 'clear':
        if (modal.open) closeModal();
        go('all');
        break;
      case 'filters':
        filters();
        break;
      case 'sort':
        state.reverse = !state.reverse;
        state.offset = 0;
        render();
        break;
      case 'prev':
      case 'next':
        state.offset += action === 'prev' ? -12 : 12;
        rows();
        break;
      case 'copy':
        await navigator.clipboard.writeText(formatPhone(selected.phone));
        if (modal.open || mobile.open) target.textContent = 'Copied';
        else notify('Phone number copied.');
        break;
      case 'log':
      case 'edit':
      case 'review':
        activity(action);
        break;
      case 'cancel':
        closeModal();
        break;
      case 'dismiss':
        mobile.close();
        break;
      case 'evidence':
        evidence();
        break;
      case 'import':
        start();
        break;
      case 'map':
        mapFields();
        break;
      case 'templates':
        show(
          'CSV templates',
          `<p>Append real records beneath each header. Save as UTF-8 CSV. Use one location per pair.</p><div class="menu">${['calls', 'jobs'].map((k) => button('template', k === 'calls' ? 'Call log' : 'Dispatch jobs', 'export', 'choice', 'data-kind="' + k + '"')).join('')}</div>`
        );
        break;
      case 'template':
        download(kind + '.csv', template(kind));
        break;
      case 'export':
        exportMenu();
        break;
      case 'subset':
      case 'csv':
        download(
          (session ? '' : 'demo-') + 'inquiries.csv',
          report(action === 'csv' ? items : visibleItems(), !session)
        );
        closeModal();
        break;
      case 'backup':
        download('callback-backup.json', await vault.backup(session), 'application/json');
        closeModal();
        break;
    }
    if (!modal.open && !mobile.open && !target.isConnected && e.detail === 0) {
      const selector = page
        ? '[data-page="' + page + '"]'
        : key
          ? '[data-do="' + action + '"][data-key="' + key + '"]'
          : '[data-do="pick"][aria-pressed=true]';
      $(selector)?.focus({ preventScroll: true });
    }
  } catch (error) {
    fail(error);
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'search') {
    state.query = e.target.value;
    state.offset = 0;
    rows();
  }
  if (e.target.dataset.map) {
    const key = e.target.dataset.map;
    $('#' + key).textContent = pair.files[key.split('-')[0]].rows[0]?.[e.target.value] || '';
  }
  if (e.target.name === 'result') $('#due-field').hidden = !['retry', 'ready'].includes(e.target.value);
});
phone.addEventListener('change', () => {
  if (mobile.open) mobile.close();
});
for (const event of ['pointerdown', 'keydown', 'input'])
  document.addEventListener(event, () => {
    lastActive = Date.now();
  });
function refresh() {
  if (busy) return;
  if (session && Date.now() - lastActive >= 15 * minute)
    return reset(sample(Date.now()), null, 'Locked after 15 minutes of inactivity.');
  if (modal.open) return;
  if (state.page === 'owner') {
    const current = casesFor(desk);
    if (mobile.open && current.some((c) => c.id === state.id && c.lane === selected?.lane)) return;
    if (mobile.open) mobile.close();
    if (document.activeElement === document.body) render();
    else {
      const oldLane = selected?.lane;
      const newLane = current.find((c) => c.id === selected?.id)?.lane;
      if (oldLane !== newLane) render();
    }
    return;
  }
  if (state.page !== 'desk') return;
  const focused = document.activeElement;
  items = casesFor(desk);
  $('.metrics').outerHTML = ui.stats(desk, items, Date.now());
  if (mobile.open && !items.some((c) => c.id === state.id && c.lane === selected?.lane)) mobile.close();
  if (!mobile.open && !focused.closest('.row, #details, .paging')) {
    if (!focused.closest('.tabs')) $('.list .tabs').outerHTML = ui.tabs(items, state);
    rows();
  }
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refresh();
});
setInterval(refresh, 30000);
render();
// Bring returning dispatchers straight to their locked workspace list.
vault
  .locations()
  .then((locations) => {
    if (locations.length && !session && !modal.open) return workspaces();
  })
  .catch(() => notify('Browser storage unavailable. Demo Data only.'));
