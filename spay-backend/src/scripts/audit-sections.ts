/**
 * Lists every page whose saved `sections` hold a SHORT or SPARSE array.
 *
 * The inline editor records one leaf by path, so editing item 1 of three saves
 * `[null, {…}]`. Before mergeContent kept the defaults' length, that silently
 * dropped the untouched items. This shows where it happened.
 */
import mongoose from 'mongoose';
import { env } from '../config/env';
import { Page } from '../models/Page';

function scan(node: unknown, path: string, out: string[]): void {
  if (Array.isArray(node)) {
    const holes = node.filter((v) => v === null || v === undefined).length;
    out.push(`${path}  length=${node.length}${holes ? `  holes=${holes}` : ''}`);
    node.forEach((v, i) => scan(v, `${path}[${i}]`, out));
    return;
  }
  if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) scan(v, path ? `${path}.${k}` : k, out);
  }
}

async function main() {
  await mongoose.connect(env.MONGODB_URI);
  const pages = await Page.find().lean();
  console.log(`\n  ${pages.length} pages\n`);
  for (const p of pages) {
    const sections = p.sections as Record<string, unknown> | null;
    const keys = sections ? Object.keys(sections) : [];
    if (!keys.length) { console.log(`  ${String(p.slug).padEnd(18)} (no saved sections)`); continue; }
    const arrays: string[] = [];
    scan(sections, '', arrays);
    console.log(`  ${String(p.slug).padEnd(18)} keys: ${keys.join(', ')}`);
    for (const a of arrays) console.log(`      ${a}`);
  }
  console.log();
  await mongoose.disconnect();
}
main().catch(e => { console.error(e); process.exit(1); });
