import { build } from 'esbuild';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const dest = process.argv[2] && resolve(process.argv[2]);
if (!dest || dest.startsWith(fileURLToPath(new URL('../../', import.meta.url))))
  throw Error('Use an output path outside the repository.');
await build({
  entryPoints: [fileURLToPath(new URL('./service.mjs', import.meta.url))],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  outfile: dest,
  minify: true
});
