// Files are read as text in the browser. Only explicitly mapped columns enter the workspace.
export const columns = {
  calls: [
    [
      'phone',
      'Caller phone',
      'phone|callerphone|callernumber|customerphone|customernumber|callerid|from|fromnumber|callernumberformatted|phonenumber|callingnumber|customerphonenumber'
    ],
    [
      'at',
      'Call date & time',
      'calledat|calltime|datetime|timestamp|starttime|startdate|callstart|startedat|calldate|date|time|calldatetime|calldateandtime|startdatetime'
    ],
    [
      'status',
      'Call result',
      'result|status|callstatus|answerstatus|answered|missed|disposition|callresult|outcome|answeredcall|answeredstatus'
    ],
    ['direction', 'Direction', 'direction|calldirection|inboundoutbound'],
    [
      'source',
      'Source',
      'source|campaign|sourcename|leadsource|trackingname|marketingsource|campaignname|callsource'
    ]
  ],
  jobs: [
    ['id', 'Job ID', 'jobid|jobnumber|id|job|workorder|workorderid|workordernumber|jobno|bookingid'],
    [
      'phone',
      'Customer phone',
      'phone|customerphone|phonenumber|mobile|mobilephone|clientphone|customerphonenumber|contactphone|customermobilephone|customercontactphone'
    ],
    [
      'at',
      'Booking created',
      'bookedat|bookingtime|createdat|createdon|createddate|jobcreateddate|created|bookedon|bookingdate|bookeddate|jobcreatedat|jobcreatedon|datecreated|datebooked|timestamp|datetime'
    ],
    ['status', 'Job status', 'status|jobstatus|outcome|workorderstatus|bookingstatus|state']
  ]
};
for (const group of Object.values(columns)) {
  group.push([
    'name',
    'Customer name',
    'name|fullname|customer|customername|client|clientname|caller|callername|contactname'
  ]);
  group.push([
    'service',
    'Service',
    'service|jobtype|request|servicetype|category|reason|jobcategory|jobdescription|servicecategory'
  ]);
}
export const required = ['phone', 'at', 'status', 'id'];
const header = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
export function suggest(headers, kind) {
  return Object.fromEntries(
    columns[kind].map(([field, , aliases]) => {
      for (const alias of aliases.split('|')) {
        const index = headers.findIndex((label) => header(label) === alias);
        if (index >= 0) return [field, String(index)];
      }
      return [field, ''];
    })
  );
}

export function parseFile(raw) {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const first = text.split('\n', 1)[0].replace(/"[^"]*"/g, '');
  const delimiter = [',', '\t', ';'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  let quoted = false,
    afterQuote = false,
    value = '',
    row = [];
  const rows = [];
  for (let i = 0; i <= text.length; i++) {
    const char = text[i] ?? '\n';
    if (quoted) {
      if (char !== '"') value += char;
      else if (text[i + 1] === '"') {
        value += '"';
        i++;
      } else {
        quoted = false;
        afterQuote = true;
      }
    } else if (char === delimiter || char === '\n') {
      row.push(value.trim());
      value = '';
      afterQuote = false;
      if (row.length > 250) throw Error('Use 250 columns or fewer.');
      if (char === '\n') {
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else if (afterQuote && char.trim()) throw Error('Unexpected text after a closing quote.');
    else if (char === '"' && !value.trim() && !afterQuote) {
      value = '';
      quoted = true;
    } else value += char;
  }
  if (quoted) throw Error('A quoted field is missing its closing quote.');
  const headers = rows.shift();
  if (headers?.length < 2 || !headers || headers.some((h) => !h) || new Set(headers).size !== headers.length) {
    throw Error('Use a CSV with unique, nonempty column titles in the first row.');
  }
  if (rows.length > 20000) throw Error('Split this file into exports of up to 20,000 rows.');
  return { headers, rows };
}

export function timeOf(text) {
  const m = text
    .trim()
    .match(
      /^(\d{1,4})[-/](\d{1,2})[-/](\d{1,4})(?:[T ,]+(\d{1,2}):(\d\d)(?::(\d\d)(?:\.\d+)?)?\s*(am|pm)?\s*(Z|[+-]\d\d:?\d\d)?)?$/i
    );
  if (!m) return NaN;
  const [, a, b, c, h, min, sec, ampm, zone] = m;
  const [year, month, day] = (a.length === 4 ? [a, b, c] : [c, a, b]).map(Number);
  let hour = Number(h || 0);
  if (ampm) {
    if (hour < 1 || hour > 12) return NaN;
    hour = (hour % 12) + (ampm.toLowerCase() === 'pm' ? 12 : 0);
  }
  if (
    year < 2000 ||
    year > 2100 ||
    hour > 23 ||
    +min > 59 ||
    +sec > 59 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > new Date(Date.UTC(year, month, 0)).getUTCDate()
  )
    return NaN;
  const date = new Date(year, month - 1, day, hour, +min || 0, +sec || 0);
  if (!zone) return date.getHours() === hour ? date.getTime() : NaN;
  const sign = zone[0] === '-' ? -1 : 1;
  const digits = zone.slice(1).replace(':', '');
  if (+digits.slice(0, 2) > 23 || +digits.slice(2) > 59) return NaN;
  const offset = sign * (+digits.slice(0, 2) * 60 + Number(digits.slice(2)));
  return Date.UTC(year, month - 1, day, hour, +min || 0, +sec || 0) - offset * 60000;
}

export function phoneOf(text) {
  if (!/^[\d\s+().-]+$/.test(text)) return '';
  const digits = text.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(digits) ? digits : '';
}
function callResult(raw, title) {
  const code = header(raw);
  if (
    [
      'missed',
      'unanswered',
      'noanswer',
      'notanswered',
      'abandoned',
      'voicemail',
      'busy',
      'missedcall',
      'unansweredcall',
      'missedvoicemail',
      'declined'
    ].includes(code)
  )
    return 'missed';
  if (['answered', 'connected', 'received', 'answeredcall'].includes(code)) return 'answered';
  if (['yes', 'true', '1', 'no', 'false', '0'].includes(code) && /^(missed|answered)/.test(header(title))) {
    const yes = ['yes', 'true', '1'].includes(code);
    return yes === header(title).startsWith('missed') ? 'missed' : 'answered';
  }
  return '';
}
function jobResult(text) {
  const code = header(text);
  if (['cancelled', 'canceled', 'void', 'voided', 'deleted'].includes(code)) return 'canceled';
  if (['completed', 'complete', 'done', 'paid', 'finished'].includes(code)) return 'completed';
  if (['booked', 'scheduled', 'confirmed', 'inprogress', 'dispatched', 'working', 'enroute'].includes(code))
    return 'booked';
  return 'uncertain';
}

export function convert(file, kind, mapping) {
  const { headers, rows } = file;
  const choices = Object.values(mapping).filter((x) => x !== '');
  if (new Set(choices).size !== choices.length) throw Error('Choose a different column for each field.');
  const missing = columns[kind].find(([field]) => required.includes(field) && !mapping[field]);
  if (missing) throw Error('Choose the column for ' + missing[1] + '.');
  if (!rows.length && kind === 'calls') throw Error('Include at least one incoming call.');
  const errors = [],
    records = new Map();
  let duplicates = 0,
    outbound = 0;
  for (const [index, row] of rows.entries()) {
    const fail = (msg) => errors.push('Row ' + (index + 2) + ' • ' + msg);
    if (row.length !== headers.length) {
      fail('Column count differs from the header.');
      continue;
    }
    const get = (key) => row[mapping[key]] || '';
    const direction = header(get('direction'));
    if (['outbound', 'outgoing', 'out'].includes(direction)) {
      outbound++;
      continue;
    }
    if (mapping.direction && !['inbound', 'incoming', 'in'].includes(direction)) {
      fail('Unknown direction. Use inbound or outbound.');
      continue;
    }
    const phone = phoneOf(get('phone'));
    if (!phone) {
      fail('Use a 10-digit US phone number.');
      continue;
    }
    const raw = get('at'),
      at = timeOf(raw);
    if (!Number.isFinite(at) || (kind === 'calls' && !raw.includes(':'))) {
      fail('Use a valid date' + (kind === 'calls' ? ' with a call time.' : '.'));
      continue;
    }
    if (at > Date.now() + 60000) {
      fail('Date is in the future. Use booking creation time.');
      continue;
    }
    const result = get('status');
    const item = { phone, at, name: get('name'), service: get('service') };
    if (kind === 'calls') {
      item.status = mapping.status === 'missedOnly' ? 'missed' : callResult(result, headers[mapping.status]);
      if (!item.status) {
        fail('Unknown call result. Use missed, voicemail, abandoned or answered.');
        continue;
      }
      item.source = get('source');
      item.id = phone + ':' + at;
    } else {
      item.id = get('id');
      if (!item.id || !result) {
        fail('Job ID and status are required.');
        continue;
      }
      item.status = jobResult(result);
      item.raw = result;
      item.dateOnly = !raw.includes(':');
    }
    if (Object.values(item).some((v) => typeof v === 'string' && v.length > 300)) {
      fail('Keep mapped fields under 301 characters.');
      continue;
    }
    const existing = records.get(item.id);
    if (existing && JSON.stringify(existing) !== JSON.stringify(item)) {
      fail('Conflicting rows share a job ID or a caller and timestamp.');
      continue;
    }
    if (existing) duplicates++;
    records.set(item.id, item);
  }
  return { records: [...records.values()], errors, duplicates, outbound };
}

export function csvText(rows) {
  return rows
    .map((row) =>
      row
        .map((value) => {
          const plain = String(value ?? '');
          const safe = /^[\s\u0000-\u001f]*[=+\-@＝＋－＠]/.test(plain) ? "'" + plain : plain;
          return '"' + safe.replaceAll('"', '""') + '"';
        })
        .join(',')
    )
    .join('\r\n');
}
