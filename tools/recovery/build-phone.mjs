// Assemble the private gateway and phone app without modifying the public Callback Desk.
import { readFile, writeFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const output = process.argv[2] && resolve(process.argv[2]);
const repo = fileURLToPath(new URL('../../', import.meta.url));
if (!output || output.startsWith(repo)) throw Error('Pass a new output path outside the repository.');
const read = (file) => readFile(new URL(file, import.meta.url));
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml'
};
const shared = [
  'app.js',
  'desk.css',
  'desk.js',
  'files.js',
  'importer.js',
  'line.js',
  'owner.css',
  'owner.js',
  'recovery-core.js',
  'recovery-audit.js',
  'recovery-tools.js',
  'insights.js',
  'sample.js',
  'vault.js',
  'view.js'
];
const phone = [
  'index.html',
  'start.js',
  'recovery.js',
  'assist.js',
  'audit-view.js',
  'recovery.css',
  'recovery.webmanifest',
  'recovery-sw.js'
];
const brand = [
  'brand/mark.svg',
  'fonts/cabinet-grotesk-800.woff2',
  'fonts/satoshi-400.woff2',
  'fonts/satoshi-500.woff2',
  'fonts/satoshi-700.woff2'
];
const assets = {};
for (const file of [...shared, ...phone, ...brand].sort()) {
  const folder = shared.includes(file) ? '../../callback-desk/' : phone.includes(file) ? 'phone/' : '../../';
  let bytes = await read(folder + file);
  if (file === 'app.js') {
    const menu = '<div class="menu">' + '$' + '{locations.map(';
    if (!bytes.includes(menu)) throw Error('Check the local workspace menu before embedding.');
    bytes = Buffer.from(
      bytes
        .toString()
        .replace(
          menu,
          menu.replace('>', '><a class="choice" href="./?mode=recovery">Pimento Works Recovery</a>')
        )
    );
  }
  assets['/' + file] = { mime: mime[extname(file)], data: bytes.toString('base64') };
}
const gateway = await read('gateway.mjs'),
  line = await read('../edge/callback-line.mjs'),
  entry = await read('phone/entry.js');
await writeFile(
  output,
  gateway.toString() + line + '\nconst assets = ' + JSON.stringify(assets) + ';\n' + entry,
  { flag: 'wx' }
);
