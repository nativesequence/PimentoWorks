import { deleteMeta, getMeta, setMeta, type Db } from './db.ts';
import type { AppEnv } from './types.ts';
import { HttpError, seal, unseal } from './util.ts';

export const AI_KEYS = ['ANTHROPIC_API_KEY', 'META_API_KEY', 'OPENAI_API_KEY', 'PERPLEXITY_API_KEY', 'GEMINI_API_KEY', 'GOOGLE_PLACES_API_KEY'] as const;
export const GMAIL_KEYS = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'] as const;
const NAMES = [...AI_KEYS, ...GMAIL_KEYS] as const;
type Credential = typeof NAMES[number];

export function credentialStatus(db: Db, env: AppEnv, name: Credential) {
  const stored = !!getMeta<string>(db, 'credential:' + name);
  return { stored, configured: stored || !!env[name] };
}

// Return a request-local snapshot. Worker bindings remain the fallback when an override is removed.
export async function credentialEnv(db: Db, env: AppEnv, names: readonly Credential[]): Promise<AppEnv> {
  const resolved = { ...env };
  await Promise.all(names.map(async (name) => {
    const ciphertext = getMeta<string>(db, 'credential:' + name);
    if (!ciphertext) return;
    const value = env.SIGNING_KEY && await unseal(env.SIGNING_KEY, ciphertext);
    if (!value) throw new HttpError(412, 'A saved credential could not be decrypted. Replace it in Settings.');
    resolved[name] = value;
  }));
  return resolved;
}

export async function writeCredential(db: Db, env: AppEnv, name: string, value: unknown) {
  if (!NAMES.some((allowed) => allowed === name)) throw new HttpError(400, 'Unknown credential');
  const key = 'credential:' + name;
  if (value === null) {
    deleteMeta(db, key);
    return;
  }
  if (typeof value !== 'string' || !value.trim() || value.length > 8192 || /[\s\x00-\x1f\x7f]/u.test(value.trim())) {
    throw new HttpError(400, 'Enter a valid credential');
  }
  if (!env.SIGNING_KEY) throw new HttpError(412, 'Configure the Worker SIGNING_KEY to enable encrypted credential storage.');
  setMeta(db, key, await seal(env.SIGNING_KEY, value.trim()));
}
