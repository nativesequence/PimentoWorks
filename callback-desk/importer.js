import { columns, required, parseFile, suggest, convert, csvText } from './files.js';
import { emptyDesk, reconcile, casesFor, day } from './desk.js';
import { esc, icon, button, localInput, stamp } from './view.js';

export const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const kinds = ['calls', 'jobs'];
const titles = { calls: 'Call log', jobs: 'Dispatch jobs' };
export function template(kind) {
  return csvText([
    kind === 'calls'
      ? ['Caller Phone', 'Called At', 'Status', 'Direction', 'Name', 'Service', 'Source']
      : ['Job ID', 'Customer Phone', 'Booked At', 'Status', 'Name', 'Service']
  ]);
}
export function startImport(desk, demo) {
  const now = Date.now();
  return `<p>${demo ? 'Start a new location with your own records. Demo Data stays separate.' : 'Add records to ' + esc(desk.name) + '. Use the same location and include updated jobs in each export.'}</p>
    ${demo ? '<label>Workspace label<input name="location" maxlength="60" required placeholder="Business or location alias"></label><small>Visible on this device while locked. Use an alias for privacy.</small>' : ''}
    ${kinds
      .map(
        (
          kind
        ) => `<div class="file"><div class="filehead"><b>${icon(kind === 'calls' ? 'call' : 'calendar')}${titles[kind]}</b>${button('template', 'CSV template', 'export', 'textbtn', 'data-kind="' + kind + '"')}</div>
    <input type="file" required aria-label="${titles[kind]} CSV" name="${kind}" accept=".csv,.tsv,text/csv,text/tab-separated-values">
    <small>${kind === 'calls' ? 'Incoming calls with caller number, date, time and result.' : 'Job ID, customer number, booking creation date and current status. Include canceled jobs.'}</small></div>`
      )
      .join('')}
    <label>Dispatch export current through<input type="datetime-local" name="through" required max="${localInput(now + 60000)}" value="${localInput(now)}"></label>
    <small>Use the export time in ${timezone}. Call and job times without offsets use this time zone.</small>`;
}
export async function readPair(data, desk, demo) {
  const files = {};
  const name = demo ? data.get('location').trim() : desk.name;
  if (!name) throw Error('Enter a workspace label.');
  const batch = { through: new Date(data.get('through')).getTime() + 59999, at: Date.now() };
  batch.through = Math.min(batch.through, batch.at);
  for (const kind of kinds) {
    const file = data.get(kind);
    batch[kind] = file.name;
    if (file.size > 10000000) throw Error('Use files smaller than 10 MB each.');
    const content = await file.text();
    try {
      if (content.includes('\u0000') || content.includes('\uFFFD'))
        throw Error('Export this file as UTF-8 CSV.');
      files[kind] = parseFile(content);
    } catch (e) {
      throw Error(titles[kind] + ': ' + e.message);
    }
  }
  return { files, batch, base: demo ? emptyDesk(name) : desk };
}
export function mappingView(pair) {
  return `<p>Check each column against the first row. Use the date the job was created. Times use ${timezone} unless an offset is present.</p>
    ${kinds
      .map((kind) => {
        const { headers, rows } = pair.files[kind];
        const mapping = pair.mapping?.[kind] || suggest(headers, kind);
        return `<h3>${titles[kind]} · ${rows.length} rows</h3><div class="fields">
      ${columns[kind]
        .map(([field, title]) => {
          const key = kind + '-' + field,
            selected = mapping[field];
          const options = headers
            .map(
              (h, i) =>
                '<option value="' +
                i +
                '" ' +
                (selected === String(i) ? 'selected' : '') +
                '>' +
                esc(h) +
                '</option>'
            )
            .join('');
          return `<label>${title}${required.includes(field) ? ' *' : ''}
          <select name="${key}" data-map="${key}" ${required.includes(field) ? 'required' : ''}><option value="">${required.includes(field) ? 'Choose a column' : 'Skip'}</option>${options}
          ${key === 'calls-status' ? '<option value="missedOnly" ' + (selected === 'missedOnly' ? 'selected' : '') + '>All rows are missed calls</option>' : ''}</select>
          <small id="${key}">${esc(rows[0]?.[selected])}</small></label>`;
        })
        .join('')}</div>`;
      })
      .join('')}
    <small>Use US phone numbers and dates like 12/11/2026 9:30 AM or 2026-12-11 09:30. If direction is skipped, all calls are treated as incoming. Unknown job statuses go to review.</small>`;
}
export function previewPair(pair, data, demo) {
  const results = {};
  pair.mapping = {};
  for (const kind of kinds) {
    const mapping = Object.fromEntries(columns[kind].map(([key]) => [key, data.get(kind + '-' + key)]));
    pair.mapping[kind] = mapping;
    const result = convert(pair.files[kind], kind, mapping);
    if (result.errors.length)
      throw Error(
        titles[kind] +
          ': ' +
          result.errors.length +
          ' invalid rows. Fix the mapping or files before continuing. ' +
          result.errors.slice(0, 4).join(' ')
      );
    results[kind] = result;
  }
  if (!results.calls.records.length) throw Error('Include at least one incoming call.');
  const { calls, jobs } = results;
  const next = reconcile(pair.base, calls.records, jobs.records, pair.batch);
  const batch = next.imports.at(-1);
  const items = casesFor(next);
  pair.next = next;
  return `<p>Review the combined records for <b>${esc(next.name)}</b> before saving.</p>
    <div class="summary"><p>${batch.newCalls} new calls · ${batch.newJobs} new jobs</p>
    <p>${calls.duplicates + jobs.duplicates} duplicate rows · ${calls.outbound} outbound calls skipped</p>
    <p>${calls.records.length - batch.newCalls} existing calls · ${jobs.records.length - batch.newJobs} existing jobs refreshed</p></div>
    <p>${items.length} inquiries after grouping · ${items.filter((c) => c.lane === 'queue').length} in callback queue · ${items.filter((c) => c.lane === 'review').length} for review · ${items.filter((c) => c.lane === 'closed').length} closed</p>
    <small>Dispatch through ${stamp(batch.through)}. Existing jobs update by job ID. Missing rows stay in history. ${Date.now() - batch.through > day ? 'Older records need review before follow-up.' : ''}</small>
    ${
      demo
        ? `<h3>Protect this location</h3><p>Saved in this browser only. Keep the passphrase and an encrypted backup. A lost passphrase cannot be reset.</p>
    <label>Passphrase<input required type="password" name="password" minlength="12" autocomplete="new-password" placeholder="At least 12 characters"></label>
    <label>Repeat passphrase<input required type="password" name="repeat" minlength="12" autocomplete="new-password"></label>`
        : ''
    }
    <label class="confirm"><input type="checkbox" required>Both exports cover the same location and I checked the dispatch cutoff.</label>`;
}
