/**
 * Renames the `schema` field to `structuredData` on posts and pages.
 *
 * WHY THIS EXISTS
 * A Mongoose document already has a `schema` property — its own definition —
 * so a path with that name compiles a getter on the document prototype that
 * shadows it. Mongoose's SchemaArray.cast then reads the JSON-LD value where it
 * expects a Schema and throws while applying an array default, which surfaced
 * as "tags: Cannot read properties of undefined (reading 'indexedPaths')" on
 * every attempt to save an existing post. See models/Post.ts.
 *
 * The code no longer knows the old name, so until this has run, saved JSON-LD
 * is invisible to the app (it is not lost — just unread).
 *
 *   npm run rename-schema-field           # report only, changes nothing
 *   npm run rename-schema-field -- --apply
 *
 * Safe to run more than once: documents that already have `structuredData` are
 * skipped, and a document holding both keeps the new value and drops the old.
 */
import mongoose from 'mongoose';

import { env } from '../config/env';

const APPLY = process.argv.includes('--apply');

/** Collections carrying the retired field, in the order they are reported. */
const COLLECTIONS = ['posts', 'pages'] as const;

async function main(): Promise<void> {
  const uri = env.MONGODB_URI;
  // Never let a production run happen by accident: print the host and database
  // being touched before anything is written.
  const target = uri.replace(/\/\/[^@]*@/, '//••••@').replace(/\?.*$/, '');
  console.log(`\n  database : ${target}`);
  console.log(`  mode     : ${APPLY ? '\x1b[33mAPPLY — writes\x1b[0m' : 'dry run (use --apply to write)'}\n`);

  await mongoose.connect(uri);
  const db = mongoose.connection.db;
  if (!db) throw new Error('No database handle');

  let totalRenamed = 0;

  for (const name of COLLECTIONS) {
    const col = db.collection(name);

    const total = await col.countDocuments();
    const withOld = await col.countDocuments({ schema: { $exists: true } });
    const withNew = await col.countDocuments({ structuredData: { $exists: true } });
    const withBoth = await col.countDocuments({
      schema: { $exists: true },
      structuredData: { $exists: true },
    });

    console.log(`  ${name}`);
    console.log(`    ${total} documents — ${withOld} with \`schema\`, ${withNew} with \`structuredData\`` +
      (withBoth ? `, ${withBoth} with BOTH` : ''));

    if (withOld === 0) {
      console.log('    nothing to do\n');
      continue;
    }

    if (!APPLY) {
      console.log(`    would rename ${withOld - withBoth} and drop ${withBoth} duplicate(s)\n`);
      totalRenamed += withOld;
      continue;
    }

    // A document holding both is one that was written by new code after being
    // read by old code. The new field is authoritative; the stale one goes.
    if (withBoth) {
      const dropped = await col.updateMany(
        { schema: { $exists: true }, structuredData: { $exists: true } },
        { $unset: { schema: '' } },
      );
      console.log(`    dropped ${dropped.modifiedCount} stale \`schema\` field(s)`);
    }

    const renamed = await col.updateMany(
      { schema: { $exists: true } },
      { $rename: { schema: 'structuredData' } },
    );
    console.log(`    renamed ${renamed.modifiedCount}\n`);
    totalRenamed += renamed.modifiedCount;
  }

  // Revisions hold whole-document snapshots taken before the rename. They are
  // read only when someone restores an old version, and a restore writes
  // through the route, which folds the legacy key forward — so they are left
  // alone deliberately rather than rewritten.
  const revisions = await db.collection('revisions').countDocuments({ 'snapshot.schema': { $exists: true } });
  if (revisions) {
    console.log(`  revisions: ${revisions} snapshot(s) still hold the old key — left as-is on purpose;`);
    console.log(`             restoring one goes through the route, which maps it forward.\n`);
  }

  console.log(APPLY
    ? `  \x1b[32mdone — ${totalRenamed} document(s) migrated\x1b[0m\n`
    : `  ${totalRenamed} document(s) would be migrated. Re-run with --apply.\n`);

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
