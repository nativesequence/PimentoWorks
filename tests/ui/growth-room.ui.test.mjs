/* UI tests for the Client Growth Room's new screens: lead inbox, plain-English answers,
   monthly report, phone alerts, and the smaller first download. Run `npm run build:web` first;
   the tests read the built page in growth-room/. */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { BASE, collectErrors, loadPlaywright, newContext, noOverflow } from './helpers.mjs';

const pw = await loadPlaywright();
const URL_ = `${BASE}/growth-room/`;

describe('Client Growth Room', { skip: !pw && 'Playwright not installed' }, () => {
  let browser;
  before(async () => { browser = await pw.chromium.launch(); });
  after(async () => { await browser?.close(); });

  it('first paint skips the demo store, with no overflow on phone or desktop', async () => {
    for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
      const ctx = await newContext(browser, { viewport });
      const page = await ctx.newPage();
      const errors = collectErrors(page);
      const scripts = [];
      page.on('request', (r) => { if (r.url().endsWith('.js')) scripts.push(r.url()); });
      await page.goto(URL_);
      await page.waitForSelector('#leads');
      await page.waitForTimeout(400);
      assert.ok(await noOverflow(page), `overflow at ${viewport.width}`);
      assert.equal(scripts.some((u) => /browser-demo/.test(u)), false, 'demo store is not part of the first download');
      assert.equal((await page.textContent('.pill--demo')).trim(), 'Demo Data');
      assert.ok(await page.isVisible('.pill--demo'));
      assert.deepEqual(errors, []);
      await ctx.close();
    }
  });

  it('lead inbox matches the week, filters, and remembers outcomes', async () => {
    const ctx = await newContext(browser, { viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.goto(URL_);
    await page.waitForSelector('#leads');
    assert.equal(await page.locator('.inbox .lead').count(), 21);
    await page.click('.lfilter button:has-text("Calls")');
    assert.equal(await page.locator('.inbox .lead').count(), 13);
    await page.click('.lfilter button:has-text("Forms")');
    assert.equal(await page.locator('.inbox .lead').count(), 8);
    await page.click('.lfilter button:has-text("Needs a reply")');
    const waiting = await page.locator('.inbox .lead').count();
    assert.ok(waiting > 0);
    const callBack = await page.getAttribute('.inbox .lead.is-missed a', 'href');
    assert.match(callBack, /^tel:\+14045550\d{3}$/, 'call back uses a fictional 555-01xx number');
    const first = page.locator('.inbox .lead').first().locator('select');
    await first.selectOption('booked');
    assert.equal(await page.locator('.inbox .lead').count(), waiting - 1);
    await page.reload();
    await page.waitForSelector('#leads');
    await page.click('.lfilter button:has-text("Needs a reply")');
    assert.equal(await page.locator('.inbox .lead').count(), waiting - 1, 'outcome kept after reload');
    assert.match(await page.textContent('#leads'), /Demo Data/);
    await ctx.close();
  });

  it('answers in plain English with labeled sources, and never treats a question as a change', async () => {
    const ctx = await newContext(browser);
    const page = await ctx.newPage();
    const errors = collectErrors(page);
    await page.goto(URL_);
    await page.click('.chips button:has-text("What changed on our website?")');
    await page.waitForSelector('.msg--bot .cites');
    const answer = await page.textContent('.msg--bot p');
    assert.match(answer, /^On September 18, we /);
    assert.doesNotMatch(answer, /\b(LCP|GA4|NAP|GBP|CTA|led-\d+|ev-[a-z]+)\b/, 'no jargon or raw ids in the answer');
    assert.match(await page.textContent('.msg--bot .cites'), /Website change, September 18/);

    await page.fill('#askq', 'What did we change in October?');
    await page.press('#askq', 'Enter');
    await page.waitForFunction(() => document.querySelectorAll('.msg--bot').length === 2);
    const second = page.locator('.msg--bot').nth(1);
    assert.match(await second.textContent(), /On October 4, we corrected your business name, address and phone/);
    assert.equal(await second.locator('.flag').count(), 0, 'a question about history is not a change request');

    await page.click('.chips button:has-text("Increase budget")');
    await page.waitForFunction(() => document.querySelectorAll('.msg--bot').length === 3);
    assert.match(await page.locator('.msg--bot').nth(2).textContent(), /can't change it/);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it('approving a decision clears it from the deck', async () => {
    const ctx = await newContext(browser);
    const page = await ctx.newPage();
    await page.goto(URL_);
    const before = Number((await page.textContent('.top__nav a[href="#decide"] .badge-n')).trim());
    assert.ok(before >= 1);
    await page.click('.dcard .btn--go');
    await page.waitForFunction((n) => Number(document.querySelector('.top__nav a[href="#decide"] .badge-n')?.textContent || 0) === n, before - 1);
    await ctx.close();
  });

  it('monthly report opens, prints only the report, and closes with Escape', async () => {
    const ctx = await newContext(browser, { viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.goto(`${URL_}?report=1`);
    await page.waitForSelector('.paper');
    const text = await page.textContent('.paper');
    for (const s of ['Demo Data', '$6,000', '$3,200', '$9,200', '0% markup', '15 of 25', 'November 2026']) assert.ok(text.includes(s), `report shows ${s}`);
    assert.doesNotMatch(text, /\bLCP\b|\bNAP\b|->/);
    assert.match(await page.title(), /Growth report - November 2026/);
    assert.ok(await noOverflow(page));
    await page.emulateMedia({ media: 'print' });
    assert.equal(await page.isVisible('.top'), false, 'app chrome is hidden when printing');
    assert.equal(await page.isVisible('.report__bar'), false);
    assert.ok(await page.isVisible('.paper'));
    await page.emulateMedia({ media: 'screen' });
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.paper').count(), 0);
    await ctx.close();
  });

  it('alerts without a connected account show a labeled sample, and the page offers home-screen install', async () => {
    const ctx = await newContext(browser);
    // Headless Chromium always reports notifications as denied, so stand in for the permission prompt.
    await ctx.addInitScript(() => {
      window.Notification = class { static permission = 'default'; static requestPermission = async () => 'granted'; };
    });
    const page = await ctx.newPage();
    await page.goto(URL_.replace('http:', 'https:'));
    assert.equal(await page.getAttribute('link[rel=manifest]', 'href'), './manifest.webmanifest');
    const manifest = await page.evaluate(async () => (await fetch('./manifest.webmanifest')).json());
    assert.equal(manifest.display, 'standalone');
    assert.ok(manifest.icons.some((i) => i.purpose === 'maskable'));
    await page.click('.keep button:has-text("Turn on alerts")');
    await page.waitForSelector('.toast.is-on');
    assert.match(await page.textContent('.toast'), /Real alerts start once your account is connected/);
    assert.match(await page.textContent('.keep'), /Sample on/);
    assert.ok(await page.isVisible('.keep button:has-text("home screen"), .keep button:has-text("How to add it")'));
    await ctx.close();
  });
});
