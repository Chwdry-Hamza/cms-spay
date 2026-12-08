/**
 * Removes the stored machine translations of the CMS Pages.
 *
 * WHY (Dec 2026)
 * The design pages (/, /about, /card, /contact) were redesigned, and the
 * website now carries their translations itself, hand-written in its code
 * (spay-website/src/components/web/i18n). The segments stored on the Page
 * documents translate the OLD design's copy and nothing reads them any more.
 * Posts and categories keep their translations: the CMS still translates
 * those.
 *
 * The pages' SEO (title, description, share text) IS still translated — run
 * `npm run translate:page-seo -- --apply` (same target flags) right after
 * clearing, so the eight languages get it back from the English SEO.
 *
 * Clears `translations` and `translationSource` on every Page. Report only
 * unless `--apply`. Writes to the database in MONGODB_URI; `--production`
 * targets the live database instead (see target.ts).
 *
 *   npm run clear:page-translations                         report
 *   npm run clear:page-translations -- --apply              clear (MONGODB_URI)
 *   npm run clear:page-translations -- --production --apply clear LIVE data
 */
import mongoose from 'mongoose';

import { resolveTarget } from './target';
import { Page } from '../models/Page';

async function main(): Promise<void> {
  const apply = process.argv.includes('--apply');
  const { uri, label } = resolveTarget(process.argv);
  console.log(`\n  database : ${label}`);
  console.log(`  mode     : ${apply ? '\x1b[33mAPPLY — clears page translations\x1b[0m' : 'report only (use --apply)'}\n`);

  await mongoose.connect(uri);
  const pages = await Page.find({}).select('slug translations translationSource').lean();

  let segments = 0;
  let touched = 0;
  for (const p of pages as any[]) {
    const langs = (p.translations ?? []) as { locale?: string; segments?: unknown[] }[];
    const count = langs.reduce((n, t) => n + (Array.isArray(t.segments) ? t.segments.length : 0), 0);
    const source = (p.translationSource ?? []).length;
    if (!langs.length && !source) continue;
    touched += 1;
    segments += count;
    console.log(
      `  ${String(p.slug).padEnd(18)} ${String(langs.length).padStart(2)} language(s), ${String(count).padStart(5)} segment(s), source ${source}`,
    );
  }

  if (!touched) {
    console.log('  nothing stored — no page has translations\n');
  } else if (apply) {
    const res = await Page.updateMany({}, { $set: { translations: [], translationSource: [] } });
    console.log(`\n  \x1b[32mcleared ${segments} segment(s) on ${res.modifiedCount} page(s)\x1b[0m\n`);
  } else {
    console.log(`\n  ${segments} segment(s) on ${touched} page(s) would be cleared (run with --apply)\n`);
  }

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err?.message ?? err);
  process.exit(1);
});
