/**
 * Copies production content into a scratch database for a dry run.
 *
 * WHY
 * Rehearsing a migration on demo posts proves very little — the real content
 * has real JSON-LD, real categories and real lengths. This makes an exact copy
 * of production somewhere disposable, so the migration, the translation
 * backfill and the whole site can be exercised against the actual articles with
 * no possibility of touching live data.
 *
 * Production is opened READ-ONLY: the script only ever calls find() on it.
 * Everything written goes to the target database, which is dropped and rebuilt
 * on every run so a rehearsal always starts from a known state.
 *
 *   npm run clone:rehearsal
 *
 * Reads the source from `PRODUCTION_MONGODB_URI` — the commented line in .env —
 * so the active MONGODB_URI never has to be repointed at production to do this.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { MongoClient } from 'mongodb';

/** Content collections. Revisions and 404 logs are noise for a rehearsal. */
const COLLECTIONS = [
  'posts',
  'pages',
  'categories',
  'settings',
  'media',
  'redirects',
  'users',
] as const;

/** Where the copy lands, on the NON-production cluster. */
const TARGET_DB = 'spay_rehearsal';

/** Reads a key from .env whether it is active or commented out. */
function envValue(key: string): string | undefined {
  const raw = readFileSync(path.resolve(process.cwd(), '.env'), 'utf8');
  const m = raw.match(new RegExp(`^#?\\s*${key}=(.+)$`, 'm'));
  return m?.[1].trim();
}

function mask(uri: string): string {
  return uri.replace(/\/\/[^@]*@/, '//••••@').replace(/\?.*$/, '');
}

async function main(): Promise<void> {
  const source = envValue('PRODUCTION_MONGODB_URI');
  const active = envValue('MONGODB_URI');
  if (!source) throw new Error('PRODUCTION_MONGODB_URI not found in .env');
  if (!active) throw new Error('MONGODB_URI not found in .env');

  // Refuse to write anywhere near the source cluster. A rehearsal that lands on
  // production is worse than no rehearsal at all.
  const sourceHost = new URL(source.replace('mongodb+srv://', 'https://')).host;
  const targetHost = new URL(active.replace('mongodb+srv://', 'https://')).host;
  if (sourceHost === targetHost) {
    throw new Error(
      `Refusing to run: MONGODB_URI points at the same cluster as production (${sourceHost}). ` +
        'Point it at the non-production cluster first.',
    );
  }

  console.log(`\n  source : ${mask(source)}   (read-only)`);
  console.log(`  target : ${mask(active)} → database "${TARGET_DB}"\n`);

  const src = new MongoClient(source, { serverSelectionTimeoutMS: 20000 });
  const dst = new MongoClient(active, { serverSelectionTimeoutMS: 20000 });
  await Promise.all([src.connect(), dst.connect()]);

  const srcDb = src.db();
  const dstDb = dst.db(TARGET_DB);

  // Start clean so a rehearsal never inherits a previous run's half-state.
  await dstDb.dropDatabase();

  let total = 0;
  for (const name of COLLECTIONS) {
    const docs = await srcDb.collection(name).find({}).toArray();
    if (docs.length) {
      await dstDb.collection(name).insertMany(docs);
      total += docs.length;
    }
    console.log(`  ${name.padEnd(12)} ${String(docs.length).padStart(4)} copied`);
  }

  await Promise.all([src.close(), dst.close()]);

  console.log(`\n  \x1b[32m${total} document(s) copied\x1b[0m`);
  console.log(`  Point MONGODB_URI at .../${TARGET_DB} to rehearse against it.\n`);
}

main().catch((err) => {
  console.error(err.message ?? err);
  process.exit(1);
});
