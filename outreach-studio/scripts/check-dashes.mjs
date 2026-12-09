// Fails if any source, copy or doc file contains an en dash, em dash, horizontal bar or their HTML entities.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const roots = ['src', 'ui', 'tests', 'scripts', 'demo', 'public', 'README.md', 'wrangler.jsonc', '.dev.vars.example'];
const skip = new Set(['node_modules', '.wrangler', 'fonts', 'app.js', 'app.js.map', 'dist', 'rooms', 'data.json']);
const bad = /[\u2013\u2014\u2015]|&(?:[mn]dash|#821[12]|#x201[34]);/;
const hits = [];

function walk(p) {
  let st;
  try {
    st = statSync(p);
  } catch {
    return;
  }
  if (st.isDirectory()) {
    for (const f of readdirSync(p)) if (!skip.has(f)) walk(join(p, f));
    return;
  }
  readFileSync(p, 'utf8')
    .split('\n')
    .forEach((line, i) => bad.test(line) && hits.push(`${p}:${i + 1}: ${line.trim().slice(0, 120)}`));
}

roots.forEach(walk);
if (hits.length) {
  console.error(`Dash check failed (${hits.length}):\n${hits.join('\n')}`);
  process.exit(1);
}
console.log('Dash check passed: no en or em dashes.');
