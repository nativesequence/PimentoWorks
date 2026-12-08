/* UI tests for the Checkup Studio's new screens: self-serve check, 2-minute version,
   claim with booking, server answers with citations, and private-link read receipts.
   Run: npm run test:ui (skips cleanly when Playwright is not installed). */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { BASE, collectErrors, loadPlaywright, newContext, noOverflow } from './helpers.mjs';

const pw = await loadPlaywright();
const EDGE = 'https://edge.test';

const sse = (events) => events.map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join('');
const SCAN = {
  url: 'https://example.com/', finalUrl: 'https://example.com/', httpStatus: 200, ttfbMs: 420, https: true, title: 'Example',
  hasViewportMeta: true, hasTelCta: false, hasFormElement: true, hasLocalBusinessSchema: false, hasGa4OrGtm: true, hasOpenGraph: false,
  collectedAt: '2026-12-08T15:00:00.000Z'
};

const PHONE = {
  finalUrl: 'https://example.com/', loadMs: 3900, mainContentMs: 3400, callVisible: false, callAnywhere: true, callHeightPx: null, fitsScreen: true, blockedRequests: 0,
  speed: 'ok', speedText: 'Main content showed in 3.4 seconds on a phone', callText: 'Call button is there, but only after scrolling', fitText: 'Page fits the phone screen'
};
const SHOT = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABQODxIPDRQSEBIXFRQYHjIhHhwcHj0sLiQySUBMS0dARkVQWnNiUFVtVkVGZIhlbXd7gYKBTmCNl4x9lnN+gXz/2wBDARUXFx4aHjshITt8U0ZTfHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHz/wAARCABUACcDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDqaKKKyLCiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooA//Z';

async function mockEdge(ctx, calls) {
  await ctx.route(`${EDGE}/**`, async (route) => {
    const req = route.request();
    const u = new URL(req.url());
    const body = req.postData();
    calls.push({ path: u.pathname, body: body ? JSON.parse(body) : null, search: u.search });
    const cors = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
    if (u.pathname === '/api/live-checkup') {
      return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'text/event-stream' }, body: sse([
        ['step', { stage: 'ssrf_check', label: 'ok' }],
        ['step', { stage: 'fetch_html', label: 'HTTP 200 · 420ms TTFB', detail: 'HTTPS active' }],
        ['step', { stage: 'phone_test', status: 'running', label: 'Opening your site on a phone-sized screen' }],
        ['step', { stage: 'phone_test', status: 'observed', label: PHONE.speedText, detail: `${PHONE.callText} · ${PHONE.fitText}`, phone: { ...PHONE, screenshot: SHOT } }],
        ['complete', { result: { ...SCAN, phone: PHONE } }]
      ]) });
    }
    if (u.pathname === '/api/lead' || u.pathname === '/api/claim') return route.fulfill({ status: 200, headers: cors, body: JSON.stringify({ ok: true, id: 'inq_test123', stored: true, notified: true }) });
    if (u.pathname === '/api/ask') {
      return route.fulfill({ status: 200, headers: cors, body: JSON.stringify({ status: 'ok', answer: 'You are in the top three at 4 of 25 spots.', citations: [{ id: 'F7', text: 'mapTop3 = 4 of 25' }], unknowns: [], scope: 'answered' }) });
    }
    if (u.pathname === '/api/track') return route.fulfill({ status: 200, headers: cors, body: '{"ok":true}' });
    if (u.pathname === '/api/report') return route.fulfill({ status: 404, headers: cors, body: '{"error":"Report not found"}' });
    return route.fulfill({ status: 404, headers: cors, body: '{}' });
  });
}

describe('Checkup Studio', { skip: !pw && 'Playwright not installed' }, () => {
  let browser;
  before(async () => { browser = await pw.chromium.launch(); });
  after(async () => { await browser?.close(); });

  it('loads cleanly with no horizontal overflow on phone and desktop', async () => {
    for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
      const ctx = await newContext(browser, { viewport });
      const page = await ctx.newPage();
      const errors = collectErrors(page);
      await page.goto(`${BASE}/studio/?nointro`);
      await page.waitForSelector('#heroTitle');
      await page.waitForTimeout(600);
      assert.ok(await noOverflow(page), `overflow at ${viewport.width}`);
      assert.deepEqual(errors, []);
      assert.equal(await page.textContent('#originPill'), 'Demo Data');
      await ctx.close();
    }
  });

  it('2-minute version keeps only the hero, the summary, the plan and the claim', async () => {
    const ctx = await newContext(browser, { viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.goto(`${BASE}/studio/?nointro`);
    await page.click('#quickBtn');
    await page.waitForTimeout(400);
    assert.equal(await page.isVisible('#quick'), true);
    assert.equal(await page.isVisible('#skyline'), false);
    assert.equal(await page.isVisible('#mine'), false);
    assert.equal(await page.locator('#quickList li').count(), 4);
    assert.match(await page.textContent('#quickList'), /pays back in/);
    assert.match(page.url(), /quick=1/);
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.click('#quickBtn');
    await page.waitForTimeout(300);
    assert.ok((await page.evaluate(() => document.documentElement.scrollHeight)) > height * 2, 'full version is much longer');
    await ctx.close();
  });

  it('without an edge: self-serve check and claim fall back honestly to email and the calendar', async () => {
    const ctx = await newContext(browser);
    const page = await ctx.newPage();
    const errors = collectErrors(page);
    await page.goto(`${BASE}/studio/?nointro&preset=dental`);
    await page.fill('#mineForm [name=business]', 'Example Dental');
    await page.fill('#mineForm [name=website]', 'example.com');
    await page.click('#mineGo');
    await page.waitForSelector('#mineUnlock:not([hidden])');
    assert.match(await page.textContent('#mineSteps'), /switched off/);
    await page.fill('#mineUnlock [name=name]', 'Dana Example');
    await page.fill('#mineUnlock [name=email]', 'dana@example.com');
    await page.click('#mineUnlockBtn');
    await page.waitForSelector('#mineDone:not([hidden])');
    assert.match(await page.getAttribute('#mineDone a[href^="mailto:"]', 'href'), /Example%20Dental/);

    await page.click('#claimForm [data-step="1"] [data-next]');
    await page.fill('#claimForm [name=name]', 'Dana Example');
    assert.equal(await page.inputValue('#claimForm [name=business]'), 'Example Dental', 'prefilled from the self-serve check');
    await page.fill('#claimForm [name=email]', 'dana@example.com');
    await page.click('#claimSubmit');
    await page.waitForSelector('.step--done.is-on');
    assert.equal(await page.isVisible('#emailFallback'), true);
    assert.match(await page.getAttribute('#bookFrame', 'src'), /calendar\.google\.com\/calendar\/appointments\/schedules\/.+gv=true/);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it('with an edge: streams the check, sends the lead with the scan, posts the claim and shows cited AI answers', async () => {
    const ctx = await newContext(browser);
    const calls = [];
    await mockEdge(ctx, calls);
    const page = await ctx.newPage();
    const errors = collectErrors(page);
    await page.goto(`${BASE}/studio/?nointro&api=${encodeURIComponent(EDGE)}`);
    await page.fill('#mineForm [name=business]', 'Example Air');
    await page.fill('#mineForm [name=website]', 'example.com');
    await page.click('#mineGo');
    await page.waitForSelector('.mres__score');
    assert.match(await page.textContent('.mres__score'), /4\s*of 7 basics/);
    assert.equal(await page.locator('.mres__list .is-miss').count(), 5, '3 basics, plus a slower-than-good load and a call button below the fold');
    assert.equal(await page.getAttribute('.mres__shot img', 'src'), SHOT);
    assert.match(await page.textContent('.mres__phone'), /3\.4 seconds.*only after scrolling.*fits the phone screen/s);
    assert.equal(await page.textContent('.mres__badge'), 'Okay');
    await page.fill('#mineUnlock [name=name]', 'Sam Owner');
    await page.fill('#mineUnlock [name=email]', 'sam@example.com');
    await page.click('#mineUnlockBtn');
    await page.waitForSelector('#mineDone:not([hidden])');
    const lead = calls.find((c) => c.path === '/api/lead');
    assert.equal(lead.body.website, 'example.com');
    assert.equal(lead.body.scan.ttfbMs, 420);
    assert.equal(lead.body.scan.phone.callText, PHONE.callText);
    assert.ok(!JSON.stringify(lead.body).includes('base64'), 'the screenshot is not emailed');

    await page.fill('#askInput', 'How many spots am I in the top three?');
    await page.press('#askInput', 'Enter');
    await page.waitForSelector('.msg--bot .cites');
    const ask = calls.find((c) => c.path === '/api/ask');
    assert.equal(ask.body.report.label, 'Demo Data');
    assert.match(await page.textContent('.msg--bot .cites'), /From this report \(1\)/);
    assert.match(await page.textContent('#askEngine'), /only this report/);

    await page.click('#claimForm [data-step="1"] [data-next]');
    await page.fill('#claimForm [name=name]', 'Sam Owner');
    await page.fill('#claimForm [name=email]', 'sam@example.com');
    await page.click('#claimSubmit');
    await page.waitForSelector('.step--done.is-on');
    assert.equal(await page.isVisible('#emailFallback'), false, 'no email fallback once the edge has the claim');
    assert.match(await page.textContent('#doneKicker'), /Received/);
    const claim = calls.find((c) => c.path === '/api/claim');
    assert.ok(claim.body.moves.length >= 1);
    assert.equal(calls.some((c) => c.path === '/api/track'), false, 'public demo is never tracked');
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it('private links: shows the notice, sends read receipts, and stops when turned off or when GPC is on', async () => {
    const ctx = await newContext(browser);
    const calls = [];
    await mockEdge(ctx, calls);
    const page = await ctx.newPage();
    await page.goto(`${BASE}/studio/?nointro&token=signed.token&api=${encodeURIComponent(EDGE)}`);
    await page.waitForSelector('#trackNote:not([hidden])');
    await page.waitForTimeout(400);
    const opens = calls.filter((c) => c.path === '/api/track');
    assert.equal(opens.length, 1);
    assert.equal(opens[0].body.events[0].t, 'open');
    assert.equal(opens[0].body.token, 'signed.token');
    await page.click('#trackOff');
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForTimeout(1500);
    await page.evaluate(() => dispatchEvent(new Event('pagehide')));
    await page.waitForTimeout(300);
    assert.equal(calls.filter((c) => c.path === '/api/track').length, 1, 'nothing more after opting out');
    await ctx.close();

    const gpcCtx = await newContext(browser);
    const gpcCalls = [];
    await mockEdge(gpcCtx, gpcCalls);
    await gpcCtx.addInitScript(() => Object.defineProperty(navigator, 'globalPrivacyControl', { value: true }));
    const gpc = await gpcCtx.newPage();
    await gpc.goto(`${BASE}/studio/?nointro&token=signed.token&api=${encodeURIComponent(EDGE)}`);
    await gpc.waitForTimeout(800);
    assert.equal(gpcCalls.filter((c) => c.path === '/api/track').length, 0);
    assert.equal(await gpc.isVisible('#trackNote'), false);
    await gpcCtx.close();
  });
});
