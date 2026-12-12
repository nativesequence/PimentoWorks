import { phoneOf } from './files.js';
import { formatPhone } from './desk.js';
import { esc, button, stamp } from './view.js';
import { businessLog, mergeLine } from './owner.js';

export async function newLine(number) {
  const normalized = phoneOf(number);
  if (!normalized) throw Error('Enter a valid US business phone number.');
  const key = Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) =>
    n.toString(16).padStart(2, '0')
  ).join('');
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  const setupId = Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('');
  return { number: normalized, key, setupId };
}
export function lineSetup(demo) {
  return `<p>Use a dedicated CallRail number that rings your existing mobile. Calls made directly to your personal number stay outside this feed.</p>
    <ol class="steps"><li>Set up forwarding in your provider account.</li><li>Test an answered call, a missed call and voicemail.</li><li>Save the business number here to import its call log or pair it with the read-only connection.</li></ol>
    ${
      demo
        ? button('owner-new', 'Start my list', 'plus', 'btn primary')
        : `<label>Existing tracking number<input required name="number" type="tel" autocomplete="off" placeholder="(404) 555-0123"></label>
    <small>Saving the line here records its number only. Your provider manages billing and forwarding.</small>`
    }`;
}
export function lineSettings(desk) {
  const recent = desk.lineImports?.filter((batch) => batch.number === desk.line.number).at(-1);
  return `<h3>${formatPhone(desk.line.number)}</h3>
    <p>${recent ? 'Last update from ' + esc(recent.source) + ' · ' + stamp(recent.at) : 'No call log imported yet.'}</p>
    <div class="menu">${button('refresh-line', 'Refresh from CallRail', 'history', 'choice')}${button('line-file', 'Import business call CSV', 'upload', 'choice')}</div>
    <details class="pairing"><summary>Connect read-only access</summary>
    <p>Give the setup ID and business number to your Pimento Works administrator. The administrator pairs this location with its CallRail company and tracker. Provider credentials stay on the server.</p>
    <code>${esc(desk.line.setupId)}</code>${button('setup-copy', 'Copy setup ID', 'copy', 'textbtn')}</details>
    <p>Refresh pulls recent inbound calls for this number. Use the provider app to return calls with your business caller ID.</p>
    ${button('detach', 'Remove line from this device', null, 'textbtn')}`;
}
export async function readLine(desk, file) {
  let calls,
    skipped = 0;
  if (file) {
    if (file.size > 10000000) throw Error('Use a file smaller than 10 MB.');
    calls = businessLog(await file.text(), desk.line.number);
  } else {
    let data;
    const response = await fetch('/api/callback-line', {
      method: 'POST',
      headers: { 'X-Callback-Key': desk.line.key },
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(25000)
    });
    try {
      data = await response.json();
    } catch {
      throw Error('Connection unavailable. Use a CSV for this location.');
    }
    if (!response.ok) throw Error(data.error || 'Call log unavailable.');
    if (data.number !== desk.line.number || !Array.isArray(data.calls))
      throw Error('The configured line differs from this location. Check setup.');
    calls = data.calls;
    skipped = data.skipped;
  }
  const next = mergeLine(desk, calls, file ? 'Business CSV' : 'CallRail');
  const log = next.lineImports.at(-1);
  log.skipped = skipped;
  return {
    next,
    body: `<p>${formatPhone(desk.line.number)} · ${file ? 'Business CSV' : 'Recent CallRail calls'}</p>
  <div class="summary"><b>${log.added} new calls · ${log.missed} missed</b><small>${calls.length - log.added} already on file · ${skipped} unusable records skipped</small></div>
  <p>Only inbound calls for your saved business number are included. Review any unresolved calls before returning them.</p>`
  };
}
