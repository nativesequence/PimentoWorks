/* The in-page checks the Worker's phone test sends to Cloudflare Browser Run, run here in local
   Chromium at the same phone size, so the verdicts are tested without spending browser time. */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { loadPlaywright } from './helpers.mjs';
import { phoneProbe } from '../../services/studio-edge/src/phone-test.ts';

const VIEWPORT = '<meta name="viewport" content="width=device-width, initial-scale=1">';

describe('Phone test page probe', () => {
  let browser;
  let page;
  before(async () => {
    const { chromium } = await loadPlaywright();
    browser = await chromium.launch();
    page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  });
  after(async () => { await browser?.close(); });

  const probe = async (body) => { await page.setContent(`${VIEWPORT}${body}`); return page.evaluate(phoneProbe); };

  it('sees a big call button on the first screen and a page that fits', async () => {
    const r = await probe('<a href="tel:+14045550100" style="display:block;height:48px">Call now</a><h1>Decatur Air</h1>');
    assert.equal(r.callVisible, true);
    assert.equal(r.callHeight, 48);
    assert.equal(r.fits, true);
  });

  it('knows a call button that needs scrolling, or is hidden, is not on the first screen', async () => {
    const below = await probe('<div style="height:2000px"></div><a href="tel:1">Call</a>');
    assert.deepEqual([below.callVisible, below.callAnywhere], [false, true]);
    const hidden = await probe('<a href="tel:1" style="display:none">Call</a>');
    assert.deepEqual([hidden.callVisible, hidden.callAnywhere, hidden.callHeight], [false, true, null]);
  });

  it('flags a page wider than the phone', async () => {
    assert.equal((await probe('<div style="width:1200px">Wide table</div>')).fits, false);
  });
});
