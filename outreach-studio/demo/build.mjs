// Builds the Demo Data site into demo/dist: the real Studio UI bundled with demo-shim.ts and the recording,
// relative asset paths (it is hosted under a sub-path), and the recorded room pages.
//   node --experimental-strip-types --no-warnings demo/snapshot.ts && node demo/build.mjs
import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const out = new URL('./dist/', import.meta.url);
rmSync(out, { recursive: true, force: true });
mkdirSync(new URL('rooms/', out), { recursive: true });

await build({
  entryPoints: [new URL('ui/demo.ts', root).pathname],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  minify: true,
  outfile: new URL('app.js', out).pathname,
  logLevel: 'warning',
});

const demoCss = `
.demo-pill{position:fixed;z-index:60;top:12px;left:50%;transform:translateX(-50%);padding:4px 10px;border-radius:999px;background:#d9ac52;color:#17140d;font:700 12px/1.2 'Satoshi',system-ui,sans-serif;letter-spacing:.02em;pointer-events:auto;box-shadow:0 4px 14px rgba(0,0,0,.4)}
.demo-room{padding:0;border:0;width:100vw;height:100dvh;max-width:100vw;max-height:100dvh;margin:0;background:#141713;display:none;flex-direction:column}
.demo-room[open]{display:flex}
.demo-room-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 14px;border-bottom:1px solid #2f352c;color:#c9c3b3;font:500 14px 'Satoshi',system-ui,sans-serif}
.demo-room iframe{flex:1;width:100%;border:0;background:#fff}
@media (max-width:760px){.demo-pill{top:14px;font-size:11px}}
`;
const css = readFileSync(new URL('public/app.css', root), 'utf8').replaceAll("url('/fonts/", "url('fonts/") + demoCss;
writeFileSync(new URL('app.css', out), css);
cpSync(new URL('public/fonts/', root), new URL('fonts/', out), { recursive: true });
cpSync(new URL('public/icon.svg', root), new URL('icon.svg', out));
cpSync(new URL('./rooms/', import.meta.url), new URL('rooms/', out), { recursive: true });
// Rooms load their fonts from _f/ next to them, as the worker serves them under the room base.
cpSync(new URL('public/fonts/', root), new URL('rooms/_f/', out), { recursive: true });

writeFileSync(
  new URL('index.html', out),
  `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="dark" />
    <title>Outreach Studio demo</title>
    <meta name="claude:search" content="A clickable preview of Outreach Studio, the Pimento Works outbound workspace that researches local businesses, builds private evidence rooms and queues human-approved follow-up emails. Tap through the daily queue, prospects, composer with live email previews, rooms with reading timelines, insights and settings. Dark instrument-panel look with a bottom tab bar on phones; the prospect rooms use the warm paper Pimento Works site style. All companies and readings are sample Demo Data." />
    <link rel="icon" href="icon.svg" type="image/svg+xml" />
    <link rel="preload" href="fonts/satoshi-400.woff2" as="font" type="font/woff2" crossorigin />
    <link rel="stylesheet" href="app.css" />
    <script type="module" src="app.js"></script>
  </head>
  <body>
    <noscript>Outreach Studio needs JavaScript.</noscript>
  </body>
</html>
`,
);
console.log('Demo built in demo/dist');
