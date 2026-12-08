#!/usr/bin/env node
// One-command setup for the Pimento Works edge Worker. Run it on your own computer:
//   node services/studio-edge/scripts/setup.mjs
// It is safe to run again: every step checks what is already done and skips it.
//
// What it does:
//   1. Makes sure you are logged in to Cloudflare (opens the browser once if not).
//   2. Creates services/studio-edge/wrangler.toml from the example if it is missing, and fills in
//      the database id by looking up "pimento-edge" in your account.
//   3. Asks for the email address that should get alerts (or skip it for now).
//   4. Makes the push-alert key pair: the public half goes in wrangler.toml, the private half is
//      stored as a Cloudflare secret and never printed.
//   5. Deploys the Worker and prints its address.
//   6. Stores the secrets: signing key and owner key (made on this computer), the push key, and
//      your Anthropic API key (typed into a hidden prompt, or skipped).
//   7. Checks the live Worker answers.
// Secrets are generated and stored on this computer and in Cloudflare only. Nothing is sent anywhere else.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { randomBytes, webcrypto } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline/promises';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TOML = path.join(DIR, 'wrangler.toml');
const EXAMPLE = path.join(DIR, 'wrangler.toml.example');
const WIN = process.platform === 'win32';
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

const say = (s = '') => console.log(s);
const step = (n, s) => say(`\n\x1b[1m${n}. ${s}\x1b[0m`);
const ok = (s) => say(`   \x1b[32mok\x1b[0m  ${s}`);
const note = (s) => say(`   ${s}`);
const fail = (s) => { say(`\n\x1b[31mStopped:\x1b[0m ${s}`); rl.close(); process.exit(1); };

/** Runs wrangler in the Worker folder. Pass input to feed it on stdin (used for secrets, never printed). */
function wrangler(args, { input, interactive = false } = {}) {
  const res = spawnSync('npx', ['--yes', 'wrangler@4', ...args], {
    cwd: DIR,
    shell: WIN,
    encoding: 'utf8',
    input,
    stdio: interactive ? 'inherit' : [input === undefined ? 'inherit' : 'pipe', 'pipe', 'pipe']
  });
  return { code: res.status ?? 1, out: `${res.stdout || ''}${res.stderr || ''}` };
}

const readToml = () => readFileSync(TOML, 'utf8');
const writeToml = (s) => writeFileSync(TOML, s);

async function main() {
  say('Pimento Works edge setup. Press Ctrl+C any time to stop; running it again picks up where it left off.');

  if (!existsSync(path.join(DIR, '..', '..', 'node_modules', '@cloudflare', 'puppeteer')) && !existsSync(path.join(DIR, 'node_modules', '@cloudflare', 'puppeteer'))) {
    fail('Run "npm install" in the PimentoWorks folder first, then run this again.');
  }

  step(1, 'Cloudflare login');
  let who = wrangler(['whoami']);
  if (/not authenticated|wrangler login/i.test(who.out) || who.code !== 0) {
    note('Opening your browser to log in to Cloudflare...');
    if (wrangler(['login'], { interactive: true }).code !== 0) fail('Cloudflare login did not finish.');
    who = wrangler(['whoami']);
  }
  ok('Logged in');

  step(2, 'Worker settings file');
  if (!existsSync(TOML)) { copyFileSync(EXAMPLE, TOML); ok('Created wrangler.toml from the example'); }
  if (readToml().includes('<paste-database-id>')) {
    const list = wrangler(['d1', 'list', '--json']);
    let id = '';
    try { id = (JSON.parse(list.out.slice(list.out.indexOf('['))).find((d) => d.name === 'pimento-edge') || {}).uuid || ''; } catch { /* handled below */ }
    if (!id) fail('Could not find the "pimento-edge" database in your Cloudflare account. Create it with: npx wrangler d1 create pimento-edge');
    writeToml(readToml().replace('<paste-database-id>', id));
    ok('Filled in the database id');
  } else ok('Database id already set');

  step(3, 'Email alerts');
  if (readToml().includes('<your-verified-address>')) {
    note('Alerts are emailed through Cloudflare Email Routing, which needs your domain on Cloudflare and the');
    note('address verified under Email > Email Routing > Destination addresses. Leads are saved either way.');
    const email = (await rl.question('   Alert address (verified in Cloudflare), or press Enter to skip for now: ')).trim();
    if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      writeToml(readToml().replaceAll('<your-verified-address>', email));
      ok(`Alerts go to ${email}`);
    } else {
      writeToml(readToml()
        .replace(/^\[\[send_email\]\]\nname = "NOTIFY"\ndestination_address = "<your-verified-address>"\n/m, '# Email alerts are off. To turn them on, run this setup again after verifying an address.\n# [[send_email]]\n# name = "NOTIFY"\n# destination_address = "<your-verified-address>"\n')
        .replace(/^NOTIFY_TO = "<your-verified-address>"$/m, '# NOTIFY_TO = "<your-verified-address>"'));
      ok('Skipped for now. Leads are still saved, and you can see them at /pipeline/.');
    }
  } else if (/^# \[\[send_email\]\]/m.test(readToml())) {
    const email = (await rl.question('   Email alerts are off. Address to turn them on (verified in Cloudflare), or press Enter to keep them off: ')).trim();
    if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      writeToml(readToml()
        .replace(/^# Email alerts are off\..*\n# \[\[send_email\]\]\n# name = "NOTIFY"\n# destination_address = "<your-verified-address>"\n/m, `[[send_email]]\nname = "NOTIFY"\ndestination_address = "${email}"\n`)
        .replace(/^# NOTIFY_TO = "<your-verified-address>"$/m, `NOTIFY_TO = "${email}"`));
      ok(`Alerts go to ${email}`);
    } else ok('Email alerts stay off');
  } else ok('Alert address already set');

  step(4, 'Phone alert keys');
  let vapidPrivate = '';
  if (readToml().includes('<from vapid-keys.mjs>')) {
    const { publicKey, privateKey } = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const raw = Buffer.from(await webcrypto.subtle.exportKey('raw', publicKey)).toString('base64url');
    const jwk = await webcrypto.subtle.exportKey('jwk', privateKey);
    vapidPrivate = JSON.stringify({ kty: jwk.kty, crv: jwk.crv, d: jwk.d, x: jwk.x, y: jwk.y });
    writeToml(readToml().replace('<from vapid-keys.mjs>', raw));
    ok('Made a new key pair (the private half is stored as a secret in step 6)');
  } else ok('Already set');

  step(5, 'Deploy the Worker');
  const dep = wrangler(['deploy']);
  if (dep.code !== 0) {
    say(dep.out.split('\n').slice(-25).join('\n'));
    if (/email|send_email|destination/i.test(dep.out)) fail('Cloudflare refused the email settings. Run this again and press Enter at step 3 to skip email for now.');
    if (/browser/i.test(dep.out)) fail('Cloudflare refused the phone-test browser. Remove the two [browser] lines from wrangler.toml and run this again.');
    fail('The deploy did not finish. The message above says why.');
  }
  const url = (dep.out.match(/https:\/\/[a-z0-9.-]+\.workers\.dev/i) || [''])[0];
  ok(`Deployed${url ? ` at ${url}` : ''}`);

  step(6, 'Secrets');
  const listed = wrangler(['secret', 'list']);
  const have = new Set((listed.out.match(/"name":\s*"([A-Z_]+)"/g) || []).map((m) => m.split('"')[3]));
  const put = (name, value) => {
    if (wrangler(['secret', 'put', name], { input: value }).code !== 0) fail(`Could not store ${name}.`);
    ok(`${name} stored`);
  };
  if (!have.has('STUDIO_SIGNING_SECRET')) put('STUDIO_SIGNING_SECRET', randomBytes(32).toString('base64url'));
  else ok('STUDIO_SIGNING_SECRET already stored');
  if (!have.has('ADMIN_KEY')) {
    const admin = randomBytes(24).toString('base64url');
    put('ADMIN_KEY', admin);
    say('\n   \x1b[33mYour owner key (shown once, save it in your password manager now):\x1b[0m');
    say(`   ${admin}`);
    say('   You use it to open /pipeline/ and to send phone alerts. It is not stored anywhere else.\n');
    await rl.question('   Press Enter once it is saved... ');
  } else ok('ADMIN_KEY already stored');
  if (vapidPrivate) put('VAPID_PRIVATE_JWK', vapidPrivate);
  else if (!have.has('VAPID_PRIVATE_JWK')) note('VAPID_PRIVATE_JWK is missing but the public key is already set. Put the matching private key in with: npx wrangler secret put VAPID_PRIVATE_JWK');
  else ok('VAPID_PRIVATE_JWK already stored');
  if (!have.has('ANTHROPIC_API_KEY')) {
    const yes = (await rl.question('   Add your Anthropic API key now for AI answers? (y/N): ')).trim().toLowerCase() === 'y';
    if (yes) {
      note('Paste the key when asked. It is hidden while you type and goes straight to Cloudflare.');
      if (wrangler(['secret', 'put', 'ANTHROPIC_API_KEY'], { interactive: true }).code !== 0) fail('Could not store ANTHROPIC_API_KEY.');
      ok('ANTHROPIC_API_KEY stored');
    } else note('Skipped. The built-in answers work without it; run this again to add it.');
  } else ok('ANTHROPIC_API_KEY already stored');

  step(7, 'Check the live Worker');
  if (url) {
    try {
      const key = await fetch(`${url}/api/push/key`).then((r) => r.json());
      key.publicKey ? ok('Phone alerts key is live') : note('Phone alerts key not answering yet. It can take a minute.');
      const bad = await fetch(`${url}/api/live-checkup?url=${encodeURIComponent('http://169.254.169.254')}`);
      bad.status === 400 ? ok('Private-address protection is on') : note(`Unexpected answer ${bad.status} from the safety check.`);
    } catch { note('Could not reach the Worker from here yet. It can take a minute after the first deploy.'); }
  }

  say('\n\x1b[1mDone.\x1b[0m');
  if (url) say(`Send this address to Claude so the pages get connected:\n   ${url}`);
  rl.close();
}

main().catch((err) => fail(err?.message || String(err)));
