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

    // 3. ROI calculator net-after-fee (opens at the $2,500/mo Growth starting retainer, DECISIONS.md) & sync to Pricing Compare tab
    assert.equal(await page.inputValue('#sl-fee'), '2500');
    assert.ok((await page.textContent('#roiNetVal')).includes('$2,252'));
    assert.equal(await page.textContent('#roiYear1Val'), '+$24,524 yr 1');
    assert.equal(await page.textContent('#roiPaybackVal'), '1.1 mo');
    await page.locator('#sl-fee').evaluate((el) => {
      el.value = '5500';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    assert.ok((await page.textContent('#roiNetVal')).includes('-$748'));
    await page.click('#pt-compare');
    // Typical bills ($3,499/mo) minus a $5,500 retainer is -$2,001, offset by $4,752/mo of modeled job profit.
    assert.equal((await page.textContent('#billsHeadline')).trim(), '+$2,751/mo');
    assert.ok((await page.textContent('#billsBody')).includes('Our retainer is $2,001/mo more than your current bills'));
    assert.equal((await page.textContent('#billsPwFee')).trim(), '$5,500/mo');

    // 4. Interactive Growth Room approval deck: approve, skip, approve (2 already logged + 2 approved)
    const nextCard = (step) => page.waitForFunction((s) => document.querySelector('#grDecStep').textContent !== s || !document.querySelector('#grDoneCard').hidden, step);
    for (const btn of ['#grApproveBtn', '#grSkipBtn', '#grApproveBtn']) {
      const step = await page.textContent('#grDecStep');
      await page.click(btn);
      await nextCard(step);
    }
    assert.equal(await page.textContent('#grApprovedCount'), '4');
    assert.equal(await page.isVisible('#grDoneCard'), true);

    // 5. /automations/ shows all 26 workflows by default
    await page.goto(`${BASE}/automations/`, { waitUntil: 'domcontentloaded' });
    assert.equal(await page.locator('#autoGrid [data-workflow-id]').count(), 26);
    const nums = (await page.locator('#autoGrid .wfc__num').allTextContents()).map((n) => Number(n.replace('#', ''))).sort((x, y) => x - y);
    assert.deepEqual(nums, Array.from({ length: 26 }, (_, i) => i + 1), 'workflows #01-#26 each appear once');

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

  await t.test('small phones 320px and 390px: page fits and the header checkup button and menu are fully on screen', async () => {
    for (const width of [320, 390]) {
      const ctx = await newContext(browser, { viewport: { width, height: 760 } });
      const page = await ctx.newPage();
      for (const route of ['/', '/automations/', '/about/']) {
        await page.goto(`${BASE}${route}`, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(150);
        assert.equal(await noOverflow(page), true, `${route} overflow at ${width}`);
        const edges = await page.evaluate(() => ['.site-header .btn--pimento', '#menuBtn'].map((s) => { const b = document.querySelector(s).getBoundingClientRect(); return { s, left: b.left, right: b.right }; }));
        for (const e of edges) assert.ok(e.left >= 0 && e.right <= width, `${route} ${e.s} is cut off at ${width}px (${Math.round(e.left)}..${Math.round(e.right)})`);
      }
      await ctx.close();
    }
  });
});
