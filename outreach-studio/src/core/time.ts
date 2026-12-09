// Timezone-aware business-day math. Skips weekends, US federal holidays (observed) and operator quiet days.

export const HOUR = 3_600_000;
export const DAY = 86_400_000;

export interface ZonedParts {
  y: number;
  m: number;
  d: number;
  hh: number;
  mm: number;
  weekday: number; // 0 Sunday .. 6 Saturday
}

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string): Intl.DateTimeFormat {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      weekday: 'short',
    });
    fmtCache.set(tz, f);
  }
  return f;
}

export function validTimezone(tz: string | null | undefined): string | null {
  if (!tz) return null;
  try {
    fmt(tz).format(0);
    return tz;
  } catch {
    return null;
  }
}

const WD: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function zonedParts(ts: number, tz: string): ZonedParts {
  const parts: Record<string, string> = {};
  for (const p of fmt(tz).formatToParts(new Date(ts))) parts[p.type] = p.value;
  return {
    y: Number(parts.year),
    m: Number(parts.month),
    d: Number(parts.day),
    hh: Number(parts.hour) % 24,
    mm: Number(parts.minute),
    weekday: WD[parts.weekday] ?? 0,
  };
}

export function zonedToUtc(y: number, m: number, d: number, hh: number, mm: number, tz: string): number {
  // Start from the naive UTC guess and correct by the zone offset twice (handles DST edges).
  let guess = Date.UTC(y, m - 1, d, hh, mm);
  for (let i = 0; i < 3; i++) {
    const p = zonedParts(guess, tz);
    const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.hh, p.mm);
    const target = Date.UTC(y, m - 1, d, hh, mm);
    const diff = target - asUtc;
    if (diff === 0) break;
    guess += diff;
  }
  return guess;
}

export function ymd(ts: number, tz: string): string {
  const p = zonedParts(ts, tz);
  return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
}

function iso(y: number, m: number, d: number): string {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toISOString().slice(0, 10);
}

function nthWeekday(y: number, m: number, weekday: number, n: number): string {
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const day = 1 + ((weekday - first + 7) % 7) + (n - 1) * 7;
  return iso(y, m, day);
}

function lastWeekday(y: number, m: number, weekday: number): string {
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const last = new Date(Date.UTC(y, m - 1, lastDay)).getUTCDay();
  return iso(y, m, lastDay - ((last - weekday + 7) % 7));
}

function observed(y: number, m: number, d: number): string {
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  if (wd === 6) return iso(y, m, d - 1);
  if (wd === 0) return iso(y, m, d + 1);
  return iso(y, m, d);
}

const holidayCache = new Map<number, Set<string>>();
export function usHolidays(y: number): Set<string> {
  let set = holidayCache.get(y);
  if (set) return set;
  set = new Set([
    observed(y, 1, 1),
    nthWeekday(y, 1, 1, 3), // MLK Day
    nthWeekday(y, 2, 1, 3), // Presidents Day
    lastWeekday(y, 5, 1), // Memorial Day
    observed(y, 6, 19), // Juneteenth
    observed(y, 7, 4),
    nthWeekday(y, 9, 1, 1), // Labor Day
    nthWeekday(y, 10, 1, 2), // Columbus / Indigenous Peoples Day
    observed(y, 11, 11),
    nthWeekday(y, 11, 4, 4), // Thanksgiving
    observed(y, 12, 25),
  ]);
  if (new Date(Date.UTC(y + 1, 0, 1)).getUTCDay() === 6) set.add(iso(y, 12, 31)); // New Year observed on Dec 31
  holidayCache.set(y, set);
  return set;
}

export function isBusinessDay(ts: number, tz: string, quiet: string[] = []): boolean {
  const p = zonedParts(ts, tz);
  if (p.weekday === 0 || p.weekday === 6) return false;
  const key = ymd(ts, tz);
  return !usHolidays(p.y).has(key) && !quiet.includes(key);
}

/** Same local wall-clock time, n business days later. */
export function addBusinessDays(ts: number, n: number, tz: string, quiet: string[] = []): number {
  const p = zonedParts(ts, tz);
  let day = Date.UTC(p.y, p.m - 1, p.d, 12);
  let added = 0;
  while (added < n) {
    day += DAY;
    const probe = zonedToUtc(new Date(day).getUTCFullYear(), new Date(day).getUTCMonth() + 1, new Date(day).getUTCDate(), 12, 0, tz);
    if (isBusinessDay(probe, tz, quiet)) added++;
  }
  const d = new Date(day);
  return zonedToUtc(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), p.hh, p.mm, tz);
}

function hm(s: string): [number, number] {
  const [h, m] = s.split(':').map((x) => Number(x));
  return [Number.isFinite(h) ? h : 9, Number.isFinite(m) ? m : 0];
}

/**
 * Earliest moment at or after `ts` that falls inside the [start, end) window on a business day in `tz`.
 * `jitterMinutes` spreads sends so they do not land on the exact same minute.
 */
export function nextSendWindow(ts: number, tz: string, start: string, end: string, quiet: string[] = [], jitterMinutes = 0): number {
  const [sh, sm] = hm(start);
  const [eh, em] = hm(end);
  let cursor = ts;
  for (let i = 0; i < 20; i++) {
    const p = zonedParts(cursor, tz);
    const open = zonedToUtc(p.y, p.m, p.d, sh, sm, tz);
    const close = zonedToUtc(p.y, p.m, p.d, eh, em, tz);
    if (isBusinessDay(cursor, tz, quiet)) {
      if (cursor < open) return Math.min(open + jitterMinutes * 60_000, close - 60_000);
      if (cursor < close) return cursor;
    }
    const next = new Date(Date.UTC(p.y, p.m - 1, p.d + 1));
    cursor = zonedToUtc(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), 0, 1, tz);
  }
  return ts;
}

export function startOfLocalDay(ts: number, tz: string): number {
  const p = zonedParts(ts, tz);
  return zonedToUtc(p.y, p.m, p.d, 0, 0, tz);
}

export function endOfLocalDay(ts: number, tz: string): number {
  const p = zonedParts(ts, tz);
  const next = new Date(Date.UTC(p.y, p.m - 1, p.d + 1));
  return zonedToUtc(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), 0, 0, tz) - 1;
}
