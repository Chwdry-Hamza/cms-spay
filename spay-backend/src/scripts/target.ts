/**
 * Which database a rollout script writes to.
 *
 * Production is named per COMMAND, never by editing `.env`. Swapping the active
 * `MONGODB_URI` works, but it leaves the machine pointed at live data until
 * somebody remembers to swap it back — and the next script anyone runs, for any
 * reason, lands there. An explicit `--production` on the one command that needs
 * it cannot be forgotten, and it is visible in the shell history afterwards.
 *
 * The URI is read from `PRODUCTION_MONGODB_URI` in `.env`, commented out or
 * not — the same mechanism `clone:rehearsal` uses, so there is one place where
 * that credential lives.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { env } from '../config/env';

/** Reads a key from .env whether it is active or commented out. */
function envValue(key: string): string | undefined {
  const raw = readFileSync(path.resolve(process.cwd(), '.env'), 'utf8');
  return raw.match(new RegExp(`^#?\\s*${key}=(.+)$`, 'm'))?.[1].trim();
}

export function maskUri(uri: string): string {
  return uri.replace(/\/\/[^@]*@/, '//••••@').replace(/\?.*$/, '');
}

/**
 * The URI to use, and a label for it.
 *
 * Prints a banner when it is production, so a run against live data can never
 * be mistaken for a rehearsal in a scrollback.
 */
export function resolveTarget(argv: readonly string[]): { uri: string; label: string } {
  if (!argv.includes('--production')) {
    return { uri: env.MONGODB_URI, label: maskUri(env.MONGODB_URI) };
  }

  const uri = envValue('PRODUCTION_MONGODB_URI');
  if (!uri) {
    throw new Error('--production was given but PRODUCTION_MONGODB_URI is not in .env');
  }

  console.log('\n  \x1b[41m\x1b[97m  PRODUCTION  \x1b[0m  writing to live data\n');
  return { uri, label: maskUri(uri) };
}
