// Post-deploy IndexNow ping (Bing, which feeds ChatGPT Search and Copilot, plus
// Yandex, Seznam and Naver through the shared api.indexnow.org endpoint).
//
//   npm run indexnow:ping -- --confirm-production [--dry-run] [url ...]
//
// Safety gates: refuses to run without --confirm-production, and only pings
// after confirming the live production host serves the key file. With no URLs
// given, it submits every <loc> in the local sitemap.xml.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE } from './discovery/site.config.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');

if (!args.includes('--confirm-production')) {
  console.error('Refusing to ping: pass --confirm-production after a verified production deploy of https://pimentoworks.com.');
  process.exit(2);
}

const urls = args.filter((a) => /^https:\/\//.test(a));
const list = urls.length
  ? urls
  : [...fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).filter((u) => !/\.(png|jpe?g|webp)$/.test(u));

const bad = list.filter((u) => !u.startsWith(`${SITE.origin}/`));
if (bad.length) {
  console.error(`Refusing to ping URLs outside ${SITE.origin}:\n  ${bad.join('\n  ')}`);
  process.exit(2);
}

const keyLocation = `${SITE.origin}/${SITE.indexNowKey}.txt`;
const keyRes = await fetch(keyLocation, { redirect: 'manual' }).catch((e) => ({ ok: false, statusText: e.message }));
const served = keyRes.ok ? (await keyRes.text()).trim() : null;
if (served !== SITE.indexNowKey) {
  console.error(`Refusing to ping: ${keyLocation} does not serve the IndexNow key (${keyRes.status || ''} ${keyRes.statusText || ''}).`);
  process.exit(1);
}

const body = { host: new URL(SITE.origin).host, key: SITE.indexNowKey, keyLocation, urlList: list };
if (dryRun) {
  console.log(JSON.stringify(body, null, 2));
  process.exit(0);
}

const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify(body)
});
console.log(`IndexNow: HTTP ${res.status} for ${list.length} URL(s).`);
process.exit(res.status === 200 || res.status === 202 ? 0 : 1);
