/* Eastern Time calendar math for the Outreach Desk.
   Local owners in Metro Atlanta read email early, so sends go out in short weekday windows in
   America/New_York, skip weekends and US federal holidays, and carry a small per-prospect offset
   so a batch never lands at the same minute. */

export const TZ = 'America/New_York';

/** US federal holidays (observed dates) plus the day after Thanksgiving and Christmas Eve. */
export const HOLIDAYS = new Set([
  '2026-01-01', '2026-01-19', '2026-05-25', '2026-06-19', '2026-07-03', '2026-09-07', '2026-11-11', '2026-11-26', '2026-11-27', '2026-12-24', '2026-12-25',
  '2027-01-01', '2027-01-18', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-11', '2027-11-25', '2027-11-26', '2027-12-23', '2027-12-24', '2027-12-31'
]);

/** Send windows in Eastern minutes after midnight, by weekday (0 = Sunday). Friday is morning only. */
export const SEND_WINDOWS: Record<number, Array<[number, number]>> = {
  1: [[7 * 60 + 10, 10 * 60 + 45], [13 * 60, 15 * 60 + 30]],
  2: [[7 * 60 + 10, 10 * 60 + 45], [13 * 60, 15 * 60 + 30]],
  3: [[7 * 60 + 10, 10 * 60 + 45], [13 * 60, 15 * 60 + 30]],
  4: [[7 * 60 + 10, 10 * 60 + 45], [13 * 60, 15 * 60 + 30]],
  5: [[7 * 60 + 10, 10 * 60 + 15]]
};

const WEEKDAY: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const fmt = new Intl.DateTimeFormat('en-US', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  weekday: 'short',
  hourCycle: 'h23'
});

export interface EtParts {
  date: string; // YYYY-MM-DD in Eastern Time
  weekday: number; // 0 = Sunday
  minutes: number; // minutes after Eastern midnight
}

export function etParts(ms: number): EtParts {
  const parts = Object.fromEntries(fmt.formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    weekday: WEEKDAY[parts.weekday] ?? 0,
    minutes: Number(parts.hour) * 60 + Number(parts.minute)
  };
}

export function isBusinessDay(ms: number): boolean {
  const p = etParts(ms);
  return p.weekday >= 1 && p.weekday <= 5 && !HOLIDAYS.has(p.date);
}

/** Moves forward n business days (Eastern), keeping roughly the same time of day. */
export function addBusinessDays(fromMs: number, n: number): number {
  let ms = fromMs;
  let left = n;
  while (left > 0) {
    ms += 24 * 3600_000;
    if (isBusinessDay(ms)) left--;
  }
  return ms;
}

/** Stable 0..span-1 offset from a string, so each prospect gets its own minute inside a window. */
export function jitterMinutes(seed: string, span = 35): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return Math.abs(h) % span;
}

export function inSendWindow(ms: number): boolean {
  if (!isBusinessDay(ms)) return false;
  const p = etParts(ms);
  return (SEND_WINDOWS[p.weekday] || []).some(([a, b]) => p.minutes >= a && p.minutes < b);
}

/**
 * The first allowed send minute at or after fromMs, shifted by the prospect's offset when the
 * search has to jump to a window opening. Scans minute by minute in 5-minute steps (bounded).
 */
export function nextSendSlot(fromMs: number, seed = ''): number {
  const offset = jitterMinutes(seed) * 60_000;
  let ms = Math.ceil(fromMs / 60_000) * 60_000;
  if (inSendWindow(ms)) return ms;
  for (let i = 0; i < 14 * 24 * 12; i++) {
    ms += 5 * 60_000;
    if (inSendWindow(ms)) {
      const shifted = ms + offset;
      return inSendWindow(shifted) ? shifted : ms;
    }
  }
  return ms;
}

/** "Friday, December 18" in Eastern Time, for "this link stays up until ..." lines. */
export function friendlyDate(ms: number): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'long', month: 'long', day: 'numeric' }).format(new Date(ms));
}

export function utcDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}
