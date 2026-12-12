import { localParts, hoursOf } from './insights.js';
import { MIN, readyNow, openLead } from './recovery-core.js';

export function selectQueue(leads, scope, query, now) {
  const term = query.trim().toLowerCase();
  const digits = /^[\d+().\s-]+$/.test(term) ? term.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '') : '';
  return leads.filter((l) => {
    if (scope === 'ready' && !readyNow(l, now)) return false;
    if (scope === 'later' && readyNow(l, now)) return false;
    if (scope === 'estimates' && !(l.stage === 'estimate' || l.estimatePending)) return false;
    return (
      !term ||
      (digits && l.phone.includes(digits)) ||
      [l.name, l.service, l.source, l.job, l.invoice?.id].some((x) => x && x.toLowerCase().includes(term))
    );
  });
}
export function sourceStats(leads) {
  const sources = new Map();
  for (const lead of leads) {
    const name = lead.source.trim() || 'Unknown';
    const key = name.toLowerCase();
    if (!sources.has(key)) sources.set(key, { name, leads: [], booked: 0, invoiced: 0, attempted: 0 });
    const v = sources.get(key);
    v.leads.push(lead);
    if (lead.attempts) v.attempted++;
    if (['booked', 'completed'].includes(lead.stage)) v.booked++;
    if (lead.stage === 'completed' && lead.invoice) v.invoiced += lead.invoice.amount;
  }
  return [...sources.values()].sort(
    (a, b) => b.leads.length - a.leads.length || a.name.localeCompare(b.name)
  );
}
export function replyStats(leads) {
  const measured = [];
  for (const lead of leads) {
    const evidence = lead.history
      .filter((h) => /Callback attempted|^Return call detected/.test(h.what))
      .map((h) => h.at);
    if (lead.firstAttempt) evidence.push(lead.firstAttempt);
    const times = evidence.filter((t) => t >= lead.first);
    if (!times.length) continue;
    measured.push({ lead, delay: Math.min(...times) - lead.first });
  }
  measured.sort((a, b) => a.delay - b.delay);
  const n = measured.length;
  const median = n
    ? Math.round((measured[Math.floor((n - 1) / 2)].delay + measured[Math.floor(n / 2)].delay) / (2 * MIN))
    : null;
  return {
    median,
    leads: measured.map((x) => x.lead),
    quick: measured.filter((x) => x.delay <= 15 * MIN).map((x) => x.lead)
  };
}

// Retry a stale write once only if another inquiry changed. A conflicting draft stays on the device.
export async function updateWithVersion(session, change, send) {
  const save = (version) => send({ ...change, id: session.id, version });
  try {
    return await save(session.version);
  } catch (err) {
    if (err.status !== 409 || !['edit', 'outcome'].includes(change.op) || change.stage === 'link') throw err;
    const fresh = await send({ op: 'load', id: session.id });
    const before = session.state.leads.find((l) => l.id === change.lead);
    const after = fresh.state.leads.find((l) => l.id === change.lead);
    if (
      !before ||
      !after ||
      fresh.id !== session.id ||
      fresh.owner !== session.owner ||
      JSON.stringify(before) !== JSON.stringify(after)
    ) {
      err.updated = fresh;
      throw err;
    }
    return save(fresh.version);
  }
}

// Check the location, the line and this inquiry before making the dialer available.
export async function checkContact(session, id, send) {
  const before = session.state.leads.find((l) => l.id === id);
  if (!before || !openLead(before)) return null;
  const fresh = await send({ op: 'load', id: session.id, version: session.version });
  if (fresh.unchanged === true) return before;
  if (
    fresh.id !== session.id ||
    fresh.owner !== session.owner ||
    fresh.role !== session.role ||
    fresh.state.paused ||
    fresh.state.line !== session.state.line
  )
    return null;
  const after = fresh.state.leads.find((l) => l.id === id);
  return JSON.stringify(before) === JSON.stringify(after) ? before : null;
}

// Local calendar days follow daylight saving changes on the operator's device.
export function nextMorning(now) {
  const day = new Date(now);
  day.setDate(day.getDate() + 1);
  day.setHours(9, 0, 0, 0);
  return day.getTime();
}

export function dayPlan(s, now) {
  const morning = new Date(now);
  morning.setHours(8, 0, 0, 0);
  const evening = new Date(morning);
  evening.setDate(evening.getDate() - 1);
  evening.setHours(17, 0, 0, 0);
  const end = new Date(now);
  end.setHours(24, 0, 0, 0);
  const open = s.leads.filter(openLead).sort((a, b) => a.due - b.due);
  const review = s.leads.filter((l) => l.stage === 'review');
  if (s.prefs) {
    const h = hoursOf(s),
      today = localParts(now, h.zone).date;
    let prev = Date.parse(today) - 86400000;
    for (let i = 0; i < 110; i++, prev -= 86400000) {
      if (
        h.days.includes(new Date(prev).getUTCDay()) &&
        !h.holidays.includes(new Date(prev).toISOString().slice(0, 10))
      )
        break;
    }
    const after = new Date(prev).toISOString().slice(0, 10) + h.end;
    return {
      overnight: [...open, ...review].filter((l) => {
        const p = localParts(l.last, h.zone),
          key = p.date + p.time;
        return key >= after && key < today + h.start && l.last <= now;
      }),
      overdue: open.filter((l) => l.due <= now),
      scheduled: open.filter((l) => !readyNow(l, now) && localParts(l.due, h.zone).date === today),
      estimates: [...open, ...review].filter((l) => l.stage === 'estimate' || l.estimatePending),
      review
    };
  }
  return {
    overnight: [...open, ...review].filter((l) => l.last >= evening && l.last < morning && l.last <= now),
    overdue: open.filter((l) => l.due <= now),
    scheduled: open.filter((l) => !readyNow(l, now) && l.due < end),
    estimates: [...open, ...review].filter((l) => l.stage === 'estimate' || l.estimatePending),
    review
  };
}
