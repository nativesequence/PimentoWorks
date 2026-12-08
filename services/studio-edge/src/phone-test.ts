/* Phone test for the self-serve checkup: opens the homepage once in a real phone-sized browser
   (Cloudflare Browser Run) and reports what an owner can see for themselves:
   - a screenshot of the first screen,
   - how long the page takes to load and to show its main content,
   - whether a tap-to-call button is visible without scrolling, and big enough to tap,
   - whether the page fits the phone screen without sideways scrolling.

   Passive only: one page load, no clicks, no typing, no form submits. Every request the page makes
   goes through the same public-address check as the basic checkup, and anything that is not a
   GET or HEAD is blocked, so the browser cannot post a form or reach a private address.

   Cost control: browser time is limited per day (BROWSER_DAILY_RUNS, default 40, which keeps the
   Workers Free allowance of 10 browser minutes a day) and per caller (3 a day). When a limit is hit,
   or Browser Run is not switched on, the checkup says so and keeps its basic results. */

import { validatePublicEdgeUrl } from './worker.ts';
import { ipHash, type D1Like } from './http.ts';

export interface BrowserBindingLike {
  fetch: typeof fetch;
}

export interface PhoneTestEnv {
  BROWSER?: BrowserBindingLike;
  DB?: D1Like;
  BROWSER_DAILY_RUNS?: string;
  STUDIO_SIGNING_SECRET: string;
}

export interface PhoneTestResult {
  finalUrl: string;
  /** Milliseconds from starting the load until the page finished loading. */
  loadMs: number;
  /** Largest contentful paint: when the main content appeared. Null when the browser did not report it. */
  mainContentMs: number | null;
  callVisible: boolean;
  callAnywhere: boolean;
  /** Height in CSS pixels of the first visible call button, for the "big enough to tap" check. */
  callHeightPx: number | null;
  fitsScreen: boolean;
  blockedRequests: number;
  /** data:image/jpeg;base64,... of the first screen at 390 x 844. */
  screenshot: string;
}

export type PhoneRunner = (url: string) => Promise<PhoneTestResult>;

const PER_CALLER_DAILY = 3;
const PHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1 PimentoWorksPassiveInspector/2.0';

export type PhoneGate = { ok: true } | { ok: false; reason: string };

/** Reserves one browser run for this caller today, or says why not. */
export async function reservePhoneTest(request: Request, env: PhoneTestEnv, now: Date): Promise<PhoneGate> {
  if (!env.BROWSER) return { ok: false, reason: 'The phone test is not switched on yet. The basics above still count.' };
  if (!env.DB) return { ok: false, reason: 'The phone test needs the database to stay within its daily limit.' };
  const day = now.toISOString().slice(0, 10);
  const cap = Math.max(0, Number(env.BROWSER_DAILY_RUNS || '40'));
  const total = await env.DB.prepare('SELECT COALESCE(SUM(n), 0) AS n FROM browser_runs WHERE day = ?').bind(day).first<{ n: number }>();
  if (Number(total?.n || 0) >= cap) return { ok: false, reason: 'The phone test has hit its daily limit. It resets at midnight UTC; the basics above still count.' };
  const who = await ipHash(request, env.STUDIO_SIGNING_SECRET);
  const mine = await env.DB.prepare('SELECT n FROM browser_runs WHERE day = ? AND ip_hash = ?').bind(day, who).first<{ n: number }>();
  if (Number(mine?.n || 0) >= PER_CALLER_DAILY) return { ok: false, reason: 'You have run the phone test 3 times today. The basics above still count.' };
  await env.DB.prepare('INSERT INTO browser_runs (day, ip_hash, n) VALUES (?, ?, 1) ON CONFLICT(day, ip_hash) DO UPDATE SET n = n + 1')
    .bind(day, who)
    .run();
  return { ok: true };
}

/** Plain-English verdicts the page and the lead email both use. */
export function phoneVerdicts(r: PhoneTestResult) {
  const shown = r.mainContentMs ?? r.loadMs;
  return {
    speed: shown <= 2500 ? 'good' : shown <= 4000 ? 'ok' : 'bad',
    speedText: `Main content showed in ${(shown / 1000).toFixed(1)} seconds on a phone`,
    callText: r.callVisible
      ? (r.callHeightPx !== null && r.callHeightPx < 40 ? 'Call button is visible, but small to tap' : 'Call button is visible without scrolling')
      : r.callAnywhere ? 'Call button is there, but only after scrolling' : 'No tap-to-call button on the first screen',
    fitText: r.fitsScreen ? 'Page fits the phone screen' : 'Page is wider than the phone, so people scroll sideways'
  };
}

/** Runs inside the page: main-content time, the call button on the first screen, and fit.
    Self-contained so it can be sent to the browser as-is. */
export function phoneProbe(): Promise<{ lcp: number | null; callVisible: boolean; callAnywhere: boolean; callHeight: number | null; fits: boolean }> {
  return new Promise((resolve) => {
    let lcp: number | null = null;
    try {
      new PerformanceObserver((list) => { for (const e of list.getEntries()) lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
    } catch { /* older engines */ }
    setTimeout(() => {
      const links = Array.from(document.querySelectorAll('a[href^="tel:"]')) as HTMLElement[];
      const visible = links.filter((a) => {
        const r = a.getBoundingClientRect();
        const s = getComputedStyle(a);
        return r.width > 0 && r.height > 0 && r.top < innerHeight && r.bottom > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.1;
      });
      resolve({
        lcp: lcp === null ? null : Math.round(lcp),
        callVisible: visible.length > 0,
        callAnywhere: links.length > 0,
        callHeight: visible.length ? Math.round(Math.max(...visible.map((a) => a.getBoundingClientRect().height))) : null,
        // Phones zoom out to fit wide pages, which widens innerWidth, so compare with the screen too.
        fits: document.documentElement.scrollWidth <= Math.min(innerWidth, screen.width || innerWidth) + 4
      });
    }, 250);
  });
}

/** The real runner, on Cloudflare Browser Run through @cloudflare/puppeteer. */
export function browserRunner(binding: BrowserBindingLike): PhoneRunner {
  return async (url: string) => {
    const { default: puppeteer } = await import('@cloudflare/puppeteer');
    const browser = await puppeteer.launch(binding as never, { keep_alive: 60_000 });
    let blocked = 0;
    try {
      const page = await browser.newPage();
      await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await page.setUserAgent(PHONE_UA);
      await page.setRequestInterception(true);
      page.on('request', (req) => {
        const u = req.url();
        if (u.startsWith('data:') || u.startsWith('blob:')) return void req.continue();
        const method = req.method();
        if ((method !== 'GET' && method !== 'HEAD') || !validatePublicEdgeUrl(u).ok) {
          blocked++;
          return void req.abort();
        }
        return void req.continue();
      });
      const started = Date.now();
      const nav = await page.goto(url, { waitUntil: 'load', timeout: 20_000 });
      const loadMs = Date.now() - started;
      const finalUrl = page.url() || nav?.url() || url;
      if (!validatePublicEdgeUrl(finalUrl).ok) throw new Error('The page redirected to an address we do not visit.');
      await new Promise((r) => setTimeout(r, 700));
      const seen = await page.evaluate(phoneProbe);
      const shot = (await page.screenshot({ type: 'jpeg', quality: 55, encoding: 'base64' })) as string;
      return {
        finalUrl,
        loadMs,
        mainContentMs: seen.lcp,
        callVisible: seen.callVisible,
        callAnywhere: seen.callAnywhere,
        callHeightPx: seen.callHeight,
        fitsScreen: seen.fits,
        blockedRequests: blocked,
        screenshot: `data:image/jpeg;base64,${shot}`
      };
    } finally {
      await browser.close().catch(() => {});
    }
  };
}

/** Turns runner failures into a sentence an owner can read. */
export function phoneFailure(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/429|time limit|rate/i.test(msg)) return 'The phone test is busy right now. Try again in a minute; the basics above still count.';
  if (/timeout|timed out/i.test(msg)) return 'Your site took more than 20 seconds to load on a phone, so we stopped waiting.';
  if (/redirect/i.test(msg)) return msg;
  return 'The phone test could not open your site this time. The basics above still count.';
}
