/**
 * Translates the design pages into every language.
 *
 * Normally nothing has to run this: the website posts a page's rendered English
 * on every render, and the CMS translates whatever changed the moment that list
 * moves. This is for the two times that is not enough — filling a fresh
 * database, and checking what a database actually holds.
 *
 *   npm run translate:pages                    # report what is missing
 *   npm run translate:pages -- --apply         # translate it
 *   npm run translate:pages -- --apply --only /card --locales ur,ar
 *
 * Existing segments are reused, and a human correction is never overwritten, so
 * running this twice costs one model call the first time and none the second.
 */
import mongoose from 'mongoose';

import { env } from '../config/env';
import { resolveTarget } from './target';
import { isTargetLocale, TARGET_LOCALE_CODES } from '../config/locales';
import { Page } from '../models/Page';
import { translatePage } from '../services/translation';
import { collectSegments } from '../services/translation/segments';

const DESIGN_PAGES = ['/', '/about', '/card', '/contact', '/how-it-works'];

function flag(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i === -1 ? undefined : process.argv[i + 1];
}

async function main(): Promise<void> {
  const apply = process.argv.includes('--apply');
  const only = flag('--only');
  const locales = (flag('--locales')?.split(',') ?? TARGET_LOCALE_CODES).filter(isTargetLocale);
  const slugs = only ? [only] : DESIGN_PAGES;

  const { uri, label: target } = resolveTarget(process.argv);
  console.log(`\n  database : ${target}`);
  console.log(`  pages    : ${slugs.join(' ')}`);
  console.log(`  languages: ${locales.join(' ')}`);
  console.log(`  mode     : ${apply ? '\x1b[33mAPPLY — calls the model\x1b[0m' : 'report only (use --apply)'}\n`);

  await mongoose.connect(uri);

  for (const slug of slugs) {
    const page = await Page.findOne({ slug }).lean();
    if (!page) {
      console.log(`  \x1b[31m${slug} — no such page\x1b[0m`);
      continue;
    }

    const total = collectSegments(page as any, 'page').length;
    const source = ((page as any).translationSource ?? []).length;
    if (!source) {
      console.log(`  \x1b[33m${slug} — no translationSource; visit the page on the website first\x1b[0m`);
    }

    if (!apply) {
      // What each language is missing, without spending anything to find out.
      const gaps = locales.map((code) => {
        const entry = ((page as any).translations ?? []).find((t: any) => t.locale === code);
        const done = new Set(
          (entry?.segments ?? []).filter((s: any) => s.t).map((s: any) => s.h),
        );
        const missing = collectSegments(page as any, 'page').filter((s) => !done.has(s.h)).length;
        return `${code}:${missing === 0 ? '\x1b[32m✓\x1b[0m' : `\x1b[33m${missing}\x1b[0m`}`;
      });
      console.log(`  ${slug.padEnd(15)} ${String(total).padStart(3)} segments   ${gaps.join(' ')}`);
      continue;
    }

    const results = await translatePage(String((page as any)._id), { locales });
    const summary = results
      .map((r) => {
        const colour = r.status === 'ready' ? '32' : r.status === 'partial' ? '33' : '31';
        return `${r.locale}:\x1b[${colour}m${r.status}\x1b[0m(+${r.translated}/~${r.reused}` +
          `${r.rejected ? `/✗${r.rejected}` : ''}${r.pruned ? `/-${r.pruned}` : ''})`;
      })
      .join(' ');
    console.log(`  ${slug.padEnd(15)} ${String(total).padStart(3)} segments   ${summary}`);
    for (const r of results) {
      if (r.error) console.log(`      \x1b[31m${r.locale}: ${r.error}\x1b[0m`);
    }
  }

  console.log();
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err.message ?? err);
  process.exit(1);
});
