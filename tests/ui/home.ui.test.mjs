import test from 'node:test';
import assert from 'node:assert/strict';
import { BASE, collectErrors, loadPlaywright, newContext, noOverflow } from './helpers.mjs';

const pw = await loadPlaywright();

test('Home page v2, /automations/, and /about/ UI & math verification', { skip: !pw && 'playwright not installed' }, async (t) => {
  const browser = await pw.chromium.launch();
  t.after(() => browser.close());

  await t.test('desktop 1440px: zero errors, zero overflow, aligned sample checkup, ROI, Growth Room, and Pricing Compare', async () => {
    const ctx = await newContext(browser, { viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const errors = collectErrors(page);

    for (const route of ['/', '/automations/', '/about/']) {
      await page.goto(`${BASE}${route}`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(200);
      assert.equal(await noOverflow(page), true, `${route} desktop overflow`);
    }

    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(250);

    // 1. Sample Checkup 30-day plan math (4 wins checked = $6,800; uncheck first $1,650 = $5,150)
    await page.click('#ct-plan');
    assert.equal(await page.textContent('#previewWinsTotal'), '$6,800');
    await page.click('[data-win-idx="0"]');
    assert.equal(await page.textContent('#previewWinsTotal'), '$5,150');

    // 2. Name preview updates business title & Studio link
    await page.fill('#previewNameInput', 'Decatur Air Co');
    assert.equal(await page.textContent('#previewBizTitle'), 'Decatur Air Co');
    const studioHref = await page.getAttribute('#previewStudioLink', 'href');
    assert.ok(studioHref.includes('Decatur%20Air%20Co'));

    // 3. ROI calculator net-after-fee & sync to Pricing Compare tab
    assert.ok((await page.textContent('#roiNetVal')).includes('$1,752'));
    await page.locator('#sl-fee').evaluate((el) => {
      el.value = '5500';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    assert.ok((await page.textContent('#roiNetVal')).includes('-$748'));
    await page.click('#pt-compare');
    assert.ok((await page.textContent('#billsHeadline')).includes('We would cost $2,001 more a month'));

    // 4. Interactive Growth Room approval deck
    await page.click('#grApproveBtn');
    await page.click('#grSkipBtn');
    await page.click('#grApproveBtn');
    assert.equal(await page.textContent('#grApprovedCount'), '4');
    assert.equal(await page.isVisible('#grDoneCard'), true);

    // 5. /automations/ shows all 22 workflows by default
    await page.goto(`${BASE}/automations/`, { waitUntil: 'domcontentloaded' });
    assert.equal(await page.locator('.auto-card').count(), 22);

    assert.deepEqual(errors, []);
    await ctx.close();
  });

  await t.test('mobile 390px: zero errors and zero horizontal overflow across /, /automations/, and /about/', async () => {
    const ctx = await newContext(browser, { viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const errors = collectErrors(page);

    for (const route of ['/', '/automations/', '/about/']) {
      await page.goto(`${BASE}${route}`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(200);
      assert.equal(await noOverflow(page), true, `${route} mobile overflow`);
    }

    assert.deepEqual(errors, []);
    await ctx.close();
  });
});
