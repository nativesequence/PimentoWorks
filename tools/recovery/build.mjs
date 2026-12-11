import { readFile, writeFile } from 'node:fs/promises';
const src = await Promise.all(
  ['../../callback-desk/recovery-core.js', 'provider.mjs', 'service.mjs'].map((name) =>
    readFile(new URL(name, import.meta.url), 'utf8')
  )
);
const code = src.map((part) => part.replace(/^import [\s\S]*?;$/gm, '')).join('\n');
if (!process.argv[2]) throw Error('Pass a path outside public site assets.');
await writeFile(process.argv[2], code);
