/**
 * Read-only look at what PRODUCTION pages hold in `sections`.
 *
 * Reads `PRODUCTION_MONGODB_URI` straight from .env — the commented line — so
 * the active MONGODB_URI never has to be repointed. Opens the connection and
 * only ever calls find(). Writes nothing.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { MongoClient } from 'mongodb';

function envValue(key: string): string | undefined {
  const raw = readFileSync(path.resolve(process.cwd(), '.env'), 'utf8');
  return raw.match(new RegExp(`^#?\\s*${key}=(.+)$`, 'm'))?.[1].trim();
}

function leaves(node: unknown, out: string[] = []): string[] {
  if (typeof node === 'string') { if (/\p{L}/u.test(node)) out.push(node); return out; }
  if (Array.isArray(node)) { node.forEach(v => leaves(v, out)); return out; }
  if (node && typeof node === 'object') Object.values(node).forEach(v => leaves(v, out));
  return out;
}

async function main() {
  const uri = envValue('PRODUCTION_MONGODB_URI');
  if (!uri) throw new Error('PRODUCTION_MONGODB_URI not in .env');
  console.log(`\n  reading (read-only): ${uri.replace(/\/\/[^@]*@/, '//••••@').replace(/\?.*/, '')}\n`);

  const c = new MongoClient(uri, { serverSelectionTimeoutMS: 20000 });
  await c.connect();
  const pages = await c.db().collection('pages').find({}, { projection: { slug: 1, sections: 1 } }).toArray();

  let total = 0;
  for (const p of pages) {
    const sec = p.sections as Record<string, unknown> | null;
    const keys = sec ? Object.keys(sec) : [];
    const strings = leaves(sec);
    total += strings.length;
    console.log(`  ${String(p.slug).padEnd(18)} ${keys.length ? keys.join(', ') : '(no saved sections)'}`);
    if (strings.length) console.log(`  ${''.padEnd(18)} → ${strings.length} English string(s) overridden in the CMS`);
  }
  console.log(`\n  total overridden English strings across all pages: ${total}\n`);
  await c.close();
}
main().catch(e => { console.error(e.message ?? e); process.exit(1); });
