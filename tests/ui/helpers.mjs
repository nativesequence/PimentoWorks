/* Shared Playwright helpers for the UI tests. Pages are served straight from the repo
   through request interception, so no local web server is needed. */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
export const BASE = 'http://pw.test';

export async function loadPlaywright() {
  try {
    return await import('playwright');
  } catch {
    // Globally installed Playwright is reachable through CommonJS resolution (NODE_PATH).
    try {
      return createRequire(import.meta.url)('playwright');
    } catch {
      return null;
    }
  }
}

export async function newContext(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...opts });
  // Served on both http and https: some browser features (service workers, alerts) need a secure origin.
  await ctx.route(/^https?:\/\/pw\.test\//, (route) => {
    const u = new URL(route.request().url());
    let p = path.join(ROOT, decodeURIComponent(u.pathname));
    if (p.endsWith('/') || p.endsWith(path.sep)) p = path.join(p, 'index.html');
    if (!p.startsWith(ROOT) || !existsSync(p)) return route.fulfill({ status: 404, body: 'not found' });
    return route.fulfill({ status: 200, body: readFileSync(p), headers: { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' } });
  });
  // Never let tests reach real third parties.
  await ctx.route(/^https:\/\/(calendar\.google\.com|calendar\.app\.google|challenges\.cloudflare\.com)\//, (route) => route.fulfill({ status: 200, body: '<!doctype html><title>stub</title>', headers: { 'content-type': 'text/html' } }));
  return ctx;
}

export function collectErrors(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|ERR_|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  return errors;
}

export const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
