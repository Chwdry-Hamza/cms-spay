/**
 * Translates every category. One-off backfill for categories that existed
 * before categories were translatable.
 *
 *   npm run translate:categories
 */
import mongoose from 'mongoose';
import { resolveTarget } from './target';
import { Category } from '../models/Category';
import { translateCategory } from '../services/translation';

async function main() {
  const { uri, label } = resolveTarget(process.argv);
  console.log(`\n  database : ${label}\n`);
  await mongoose.connect(uri);
  const cats = await Category.find().lean();
  console.log(`\n  ${cats.length} categor${cats.length === 1 ? 'y' : 'ies'}\n`);

  for (const c of cats) {
    const results = await translateCategory(String(c._id), { force: true });
    const summary = results.map((r) => `${r.locale}:${r.status}`).join(' ');
    console.log(`  ${String(c.name).padEnd(20)} ${summary || 'nothing to do'}`);
  }

  console.log();
  const fresh = await Category.find().lean();
  for (const c of fresh) {
    const names = (c.translations ?? []).map((t: any) => {
      const seg = (t.segments ?? []).find((s: any) => s.t);
      return `${t.locale}=${seg?.t ?? '—'}`;
    });
    console.log(`  ${String(c.name).padEnd(14)} ${names.join('  ')}`);
  }
  console.log();
  await mongoose.disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
