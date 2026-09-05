/**
 * Read-only snapshot of the JSON-LD field on every post and page.
 *
 * Taken before `rename-schema-field` touches a live database. The rename is a
 * `$rename`, which is reversible, but "reversible in principle" is not the same
 * as "we still have the data" — so this writes the before state to a local file
 * that can be replayed field by field if anything looks wrong afterwards.
 *
 *   npm run backup:structured-data -- <out.json>
 *
 * Writes nothing to the database. Safe to run against production.
 */
import { writeFileSync } from 'node:fs';
import mongoose from 'mongoose';

import { env } from '../config/env';

type Row = {
  collection: 'posts' | 'pages';
  _id: string;
  slug: string;
  /** Whichever key the document currently carries. */
  schema?: unknown;
  structuredData?: unknown;
};

async function main(): Promise<void> {
  const out = process.argv[2];
  if (!out) {
    console.log('usage: npm run backup:structured-data -- <out.json>');
    process.exit(1);
  }

  const target = env.MONGODB_URI.replace(/\/\/[^@]*@/, '//••••@').replace(/\?.*$/, '');
  console.log(`\n  reading  : ${target}`);
  console.log(`  writing  : ${out}\n`);

  await mongoose.connect(env.MONGODB_URI);
  const db = mongoose.connection.db;
  if (!db) throw new Error('No database handle');

  const rows: Row[] = [];
  for (const name of ['posts', 'pages'] as const) {
    const docs = await db
      .collection(name)
      .find({}, { projection: { slug: 1, schema: 1, structuredData: 1 } })
      .toArray();

    let withData = 0;
    for (const d of docs) {
      const row: Row = { collection: name, _id: String(d._id), slug: String(d.slug ?? '') };
      if (d.schema !== undefined) row.schema = d.schema;
      if (d.structuredData !== undefined) row.structuredData = d.structuredData;
      if (row.schema !== undefined || row.structuredData !== undefined) withData++;
      rows.push(row);
    }
    console.log(`  ${name.padEnd(6)} ${docs.length} document(s), ${withData} carrying JSON-LD`);
  }

  writeFileSync(
    out,
    JSON.stringify(
      { takenAt: new Date().toISOString(), database: target, rows },
      null,
      2,
    ),
  );

  console.log(`\n  \x1b[32msaved ${rows.length} row(s)\x1b[0m\n`);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
