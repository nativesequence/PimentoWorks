import {
  addEvent,
  matchJobs,
  dispatchJob,
  ensure,
  clean,
  digitsOf,
  DAY,
  MIN
} from '../../callback-desk/recovery-core.js';
import { bounded } from './provider.mjs';
import { hoursOf, localParts } from '../../callback-desk/insights.js';
export { supported, syncConnection, billing };
const supported = ['jobber', 'housecall', 'titan', 'quickbooks', 'ads', 'calendar', 'twilio'];
const iso = (at) => new Date(at).toISOString();
function phone(value) {
  try {
    return digitsOf(value);
  } catch {
    return '';
  }
}
const cents = (n) => Math.round(Number(n) * 100);
const positive = (n) => Number.isSafeInteger(n) && n >= 0 && n <= 1e9;
async function read(send, url, headers, body) {
  const res = await send(url, {
    method: body ? 'POST' : 'GET',
    redirect: 'manual',
    signal: AbortSignal.timeout(12000),
    headers,
    body
  });
  ensure(res.ok, 'Provider returned HTTP ' + res.status + '. Check credentials and permissions.');
  const data = JSON.parse(await bounded(res, 3500000));
  ensure(
    data && !data.errors?.length && !data.error && !data.Fault,
    'Provider rejected this query. Check permissions and API version.'
  );
  return data;
}
async function syncConnection(current, id, link, now, send = fetch) {
  const s = structuredClone(current);
  const { token, account, key, scope, auto } = link;
  const stat = { auto: !!auto, checked: now, at: now, count: 0, skipped: 0, limited: false };
  let calls = 0;
  const api = async (url, json, extra = {}) => {
    ensure(++calls <= 28, 'Request limit reached. Narrow the account scope.');
    return read(
      send,
      url,
      {
        Authorization: 'Bearer ' + token,
        Accept: 'application/json',
        ...(json ? { 'Content-Type': 'application/json' } : {}),
        ...extra
      },
      json && JSON.stringify(json)
    );
  };
  const numeric = () => ensure(/^\d{1,24}$/.test(account), 'Enter the numeric account ID.');
  const rows = (arr) => {
    ensure(Array.isArray(arr), 'Provider returned an unexpected format.');
    return arr;
  };
  const customer = (ref, num, name) => {
    if (!num || !ref) return;
    s.customers ??= [];
    const item = { id: id + ':' + ref, name: clean(name, 70), phone: num, at: now };
    const prior = s.customers.find((x) => x.id === item.id);
    if (prior) {
      if (prior.name !== item.name || prior.phone !== num) Object.assign(prior, item);
    } else s.customers.push(item);
  };
  const job = (ref, num, name, service, at, updated, status, src, invoice = '', amount = 0) => {
    if (!num || !ref || !status || !Number.isFinite(at) || !Number.isFinite(updated)) {
      stat.skipped++;
      return;
    }
    dispatchJob(
      s,
      { id: id + ':' + ref, phone: num, name, service, at, updated, status, invoice, amount },
      now,
      src
    );
    stat.count++;
  };
  const quote = (ref, num, name, title, at, amount, status) => {
    if (!num || !ref || !Number.isFinite(at) || !positive(amount)) {
      stat.skipped++;
      return;
    }
    const rid = id + ':' + ref;
    s.quotes = (s.quotes || []).filter((x) => x.id !== rid);
    if (/awaiting|sent|pending|proposed|follow.up/i.test(status))
      s.quotes.push({ id: rid, phone: num, name: clean(name, 70), service: clean(title, 90), at, amount });
    stat.count++;
  };
  try {
    ensure(supported.includes(id), 'Unknown provider.');
    if (id === 'calendar') {
      const cal = account || 'primary';
      const resp = await api('https://www.googleapis.com/calendar/v3/freeBusy', {
        timeMin: iso(now),
        timeMax: iso(now + 15 * DAY),
        items: [{ id: cal }]
      });
      const body = resp.calendars?.[cal];
      ensure(body && !body.errors?.length, 'Calendar availability is unavailable.');
      s.availability = rows(body.busy).map((x) => ({ start: Date.parse(x.start), end: Date.parse(x.end) }));
      ensure(
        s.availability.every((x) => x.start < x.end),
        'Check the calendar time zone.'
      );
      stat.count = s.availability.length;
    } else if (id === 'ads') {
      numeric();
      ensure(key, 'Enter a developer token.');
      const source = clean(scope, 80) || 'Google Ads';
      const resp = await api(
        `https://googleads.googleapis.com/v26/customers/${account}/googleAds:searchStream`,
        {
          query:
            'SELECT customer.currency_code, customer.time_zone, segments.date, metrics.cost_micros FROM customer WHERE segments.date DURING LAST_30_DAYS'
        },
        { 'developer-token': key }
      );
      const h = hoursOf(s);
      for (const item of rows(resp).flatMap((r) => r.results || [])) {
        ensure(
          item.customer?.currencyCode === 'USD' && item.customer?.timeZone === h.zone,
          'Set the same business time zone and use a USD account.'
        );
        const date = item.segments.date,
          amount = Math.round(Number(item.metrics.costMicros) / 10000);
        let at = Date.parse(date + 'T12:00:00Z');
        ensure(positive(amount) && Number.isFinite(at), 'Invalid ad cost.');
        for (let i = 0; i < 24 && localParts(at, h.zone).date !== date; i++)
          at += localParts(at, h.zone).date < date ? 3600000 : -3600000;
        ensure(localParts(at, h.zone).date === date, 'Check the account time zone.');
        const same = (r) => r.date === date && r.source.toLowerCase() === source.toLowerCase();
        ensure(
          !s.spend?.some((r) => same(r) && r.by !== 'Google Ads'),
          'Remove conflicting manual spend before importing.'
        );
        s.spend = (s.spend || []).filter((r) => !same(r));
        s.spend.push({ source, date, at, amount, by: 'Google Ads' });
        stat.count++;
      }
    } else if (id === 'twilio') {
      ensure(/^AC[0-9a-f]{32}$/i.test(account), 'Check the account SID.');
      const line = digitsOf(scope),
        root = `https://api.twilio.com/2010-04-01/Accounts/${account}/Calls.json`;
      const list = await api(
        root +
          '?' +
          new URLSearchParams({
            To: '+1' + line,
            PageSize: '500',
            'StartTime>': iso(now - 8 * DAY).slice(0, 10)
          }),
        null,
        { Authorization: 'Basic ' + btoa(account + ':' + token) }
      );
      stat.limited = !!list.next_page_uri;
      for (const r of rows(list.calls).reverse()) {
        const at = Date.parse(r.start_time || r.date_created),
          num = phone(r.from);
        if (
          !r.sid ||
          r.direction !== 'inbound' ||
          phone(r.to) !== line ||
          !num ||
          !(at >= now - 8 * DAY && at <= now) ||
          !['busy', 'no-answer'].includes(r.status)
        ) {
          stat.skipped++;
          continue;
        }
        addEvent(s, { id: 'tw:' + r.sid, at, phone: num, kind: 'missed', source: 'Twilio' }, now, 'Twilio');
        stat.count++;
      }
    } else if (id === 'jobber') {
      const graph = async (query) =>
        (
          await api(
            'https://api.getjobber.com/api/graphql',
            { query },
            { 'X-JOBBER-GRAPHQL-VERSION': scope || '2026-11-26' }
          )
        ).data;
      const customerFields = 'id name phones { number primary }';
      const data = await graph(`query Recovery {
 clients(first:100){nodes{${customerFields}} pageInfo{hasNextPage}}
 jobs(first:100){nodes{id title createdAt updatedAt jobStatus client{${customerFields}}} pageInfo{hasNextPage}}
 quotes(first:100){nodes{id title createdAt quoteStatus amounts{total} client{${customerFields}}} pageInfo{hasNextPage}}}`);
      const number = (o) => phone((o?.phones?.find((x) => x.primary) || o?.phones?.[0])?.number);
      for (const group of ['clients', 'jobs', 'quotes']) stat.limited ||= !!data[group].pageInfo?.hasNextPage;
      for (const r of rows(data.clients.nodes)) {
        customer(r.id, number(r), r.name);
        if (number(r)) stat.count++;
        else stat.skipped++;
      }
      for (const r of rows(data.jobs.nodes)) {
        const status = {
          active: 'booked',
          scheduled: 'booked',
          late: 'booked',
          today: 'booked',
          completed: 'completed',
          cancelled: 'canceled',
          canceled: 'canceled'
        }[String(r.jobStatus).toLowerCase()];
        job(
          r.id,
          number(r.client),
          r.client?.name,
          r.title,
          Date.parse(r.createdAt),
          Date.parse(r.updatedAt),
          status,
          'Jobber'
        );
      }
      for (const r of rows(data.quotes.nodes))
        quote(
          r.id,
          number(r.client),
          r.client?.name,
          r.title,
          Date.parse(r.createdAt),
          cents(r.amounts?.total),
          r.quoteStatus
        );
    } else if (id === 'housecall') {
      for (const group of ['jobs', 'estimates']) {
        const data = await api(
          `https://api.housecallpro.com/${group}?page_size=100&page=1&sort_by=created_at&sort_direction=desc`,
          null,
          { Authorization: 'Token ' + token }
        );
        stat.limited ||= data.total_pages > 1;
        for (const r of rows(data[group])) {
          const c = r.customer || {},
            num = phone(c.mobile_number || c.home_number || c.work_number),
            name = clean([c.first_name, c.last_name].join(' '));
          customer(c.id, num, name);
          if (group === 'jobs') {
            const status = {
              scheduled: 'booked',
              in_progress: 'booked',
              'in progress': 'booked',
              completed: 'completed',
              complete: 'completed',
              canceled: 'canceled',
              cancelled: 'canceled'
            }[String(r.work_status).toLowerCase()];
            job(
              r.id,
              num,
              name,
              r.description,
              Date.parse(r.created_at),
              Date.parse(r.updated_at || r.created_at),
              status,
              'Housecall Pro',
              r.invoice_number,
              r.invoice_number ? r.total_amount : 0
            );
          } else
            for (const o of r.options || [r])
              quote(
                o.id,
                num,
                name,
                o.name || r.description,
                Date.parse(r.created_at),
                o.total_amount,
                o.approval_status || r.work_status
              );
        }
      }
    } else if (id === 'titan') {
      numeric();
      ensure(key, 'Enter an app key.');
      const st = (path) => api('https://api.servicetitan.io/' + path, null, { 'ST-App-Key': key });
      const list = await st(
        `jpm/v2/tenant/${account}/jobs?pageSize=12&sort=-ModifiedOn&modifiedOnOrAfter=${encodeURIComponent(iso(now - 30 * DAY))}`
      );
      stat.limited = !!list.hasMore;
      for (const j of rows(list.data)) {
        if (!/^\d+$/.test(j.customerId)) {
          stat.skipped++;
          continue;
        }
        const contacts = await st(`crm/v2/tenant/${account}/customers/${j.customerId}/contacts`);
        const num = phone(rows(contacts.data).find((x) => /phone/i.test(x.type) && phone(x.value))?.value);
        const status = {
          Scheduled: 'booked',
          Dispatched: 'booked',
          InProgress: 'booked',
          Completed: 'completed',
          Canceled: 'canceled'
        }[j.jobStatus];
        let invoice = '',
          amount = 0;
        if (status === 'completed' && /^\d+$/.test(j.invoiceId)) {
          const item = await st(`accounting/v2/tenant/${account}/invoices/${j.invoiceId}`);
          if (item.number && positive(cents(item.total))) {
            invoice = String(item.number);
            amount = cents(item.total);
          }
        }
        job(
          j.id,
          num,
          '',
          j.summary,
          Date.parse(j.createdOn),
          Date.parse(j.modifiedOn),
          status,
          'ServiceTitan',
          invoice,
          amount
        );
      }
    } else if (id === 'quickbooks') {
      numeric();
      const host = scope === 'sandbox' ? 'sandbox-quickbooks.api.intuit.com' : 'quickbooks.api.intuit.com';
      const query = async (table) => {
        const sql = `SELECT * FROM ${table} ORDERBY MetaData.LastUpdatedTime DESC MAXRESULTS 500`;
        const item = await api(
          `https://${host}/v3/company/${account}/query?query=` + encodeURIComponent(sql)
        );
        ensure(item.QueryResponse, 'Check QuickBooks access.');
        const data = rows(item.QueryResponse[table] || []);
        stat.limited ||= data.length === 500;
        return data;
      };
      const invoices = await query('Invoice'),
        payments = await query('Payment');
      for (const l of s.leads.filter((x) => x.invoice && x.stage === 'completed')) {
        const matching = invoices.filter(
          (x) =>
            x.DocNumber === l.invoice.id &&
            cents(x.TotalAmt) === l.invoice.amount &&
            (!x.CurrencyRef || x.CurrencyRef.value === 'USD')
        );
        if (matching.length !== 1 || invoices.filter((x) => x.DocNumber === l.invoice.id).length !== 1) {
          if (
            l.payment?.by === 'QuickBooks' &&
            (!stat.limited || invoices.some((x) => x.DocNumber === l.invoice.id))
          )
            delete l.payment;
          stat.skipped++;
          continue;
        }
        const inv = matching[0];
        let amount = 0;
        for (const p of payments) {
          if (
            !p.Id ||
            !p.CustomerRef?.value ||
            p.CustomerRef.value !== inv.CustomerRef?.value ||
            !(p.TotalAmt > 0)
          )
            continue;
          for (const line of p.Line || []) {
            if (
              line.LinkedTxn?.length === 1 &&
              line.LinkedTxn[0].TxnType === 'Invoice' &&
              line.LinkedTxn[0].TxnId === inv.Id
            )
              amount += cents(line.Amount);
          }
        }
        if (
          !positive(amount) ||
          amount !== l.invoice.amount - cents(inv.Balance) ||
          (l.payment && l.payment.by !== 'QuickBooks')
        ) {
          if (l.payment?.by === 'QuickBooks') delete l.payment;
          stat.skipped++;
          continue;
        }
        l.payment = { amount, at: now, invoice: l.invoice.id, by: 'QuickBooks' };
        stat.count++;
      }
    }
    if (['titan', 'jobber', 'housecall', 'twilio'].includes(id)) matchJobs(s, now);
    s.connections = { ...s.connections, [id]: stat };
    return s;
  } catch (e) {
    const out = structuredClone(current);
    out.connections = {
      ...current.connections,
      [id]: {
        ...current.connections?.[id],
        auto: !!auto,
        checked: now,
        error:
          e instanceof RangeError &&
          /^(Provider|Check |Enter |Set |Remove |Calendar |Request )/.test(e.message)
            ? e.message
            : 'Refresh failed. Check access and the provider data format.'
      }
    };
    return out;
  }
}
async function billing(env, row, c, cfg, s, send) {
  ensure(
    env.STRIPE_TEST_KEY?.startsWith('sk_test_') && /^price_\w+$/.test(env.STRIPE_PRICE_ID),
    'Stripe test credentials and a recurring test price are required.'
  );
  const base = 'https://pimento-callback-desk.cgregory.chatgpt.site/?mode=recovery';
  const request = (path, params) =>
    read(
      send,
      'https://api.stripe.com/v1/' + path,
      {
        Authorization: 'Bearer ' + env.STRIPE_TEST_KEY,
        'Stripe-Version': '2026-11-18.endive',
        'Content-Type': 'application/x-www-form-urlencoded',
        ...(params ? { 'Idempotency-Key': row.id + '-' + row.version + '-' + c.mode } : {})
      },
      params ? new URLSearchParams(params).toString() : undefined
    );
  const b = (cfg.billing ??= {});
  if (c.mode === 'checkout') {
    ensure(
      !b.sub || ['canceled', 'incomplete_expired'].includes(s.billing),
      'Manage the existing test subscription.'
    );
    if (b.session && !b.sub) {
      const prior = await request('checkout/sessions/' + b.session);
      ensure(prior.status === 'expired', 'Check the current test checkout before starting again.');
    }
    const r = await request('checkout/sessions', {
      mode: 'subscription',
      'line_items[0][price]': env.STRIPE_PRICE_ID,
      'line_items[0][quantity]': '1',
      client_reference_id: row.id,
      success_url: base + '#billing',
      cancel_url: base + '#billing',
      ...(b.customer ? { customer: b.customer } : {})
    });
    ensure(
      /^cs_test_\w+$/.test(r.id) && r.livemode === false && r.url.startsWith('https://checkout.stripe.com/'),
      'Check Stripe test mode.'
    );
    b.session = r.id;
    delete b.sub;
    s.billing = 'pending';
    return r.url;
  }
  if (c.mode === 'portal') {
    ensure(/^cus_\w+$/.test(b.customer), 'Complete test checkout first.');
    const r = await request('billing_portal/sessions', {
      customer: b.customer,
      return_url: base + '#billing'
    });
    ensure(r.url.startsWith('https://billing.stripe.com/'), 'Invalid portal link.');
    return r.url;
  }
  ensure(b.session, 'Start a test checkout first.');
  const r = await request('checkout/sessions/' + b.session + '?expand[]=subscription');
  ensure(!r.livemode && r.client_reference_id === row.id, 'Check the test account.');
  if (r.status === 'complete' && r.subscription?.id) {
    b.customer = r.customer;
    b.sub = r.subscription.id;
    s.billing = r.subscription.status;
  } else {
    s.billing = r.status;
    if (r.status === 'open' && r.url?.startsWith('https://checkout.stripe.com/')) return r.url;
  }
}
