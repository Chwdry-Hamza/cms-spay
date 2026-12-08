/**
 * Translates the SEO of the design pages (/, /about, /card, /contact) into the
 * eight other languages: SEO title, description and the Open Graph / Twitter
 * text the editor wrote in English (`pageMeta` in services/translation).
 *
 * After this, saving one of those pages in the CMS translates it by itself;
 * this script is the one-off backfill for what was written before, and a way
 * to see what each language currently has.
 *
 *   npm run translate:page-seo                          report
 *   npm run translate:page-seo -- --apply               translate (MONGODB_URI)
 *   npm run translate:page-seo -- --production          report on LIVE data
 *   npm run translate:page-seo -- --production --apply  translate LIVE data
 *
 * Already-translated strings are reused; add `--force` to translate them again.
 */
import mongoose from 'mongoose';
import { resolveTarget } from './target';
import { Page } from '../models/Page';
import { TARGET_LOCALE_CODES } from '../config/locales';
import { isConfigured, translatePage, TRANSLATED_PAGE_SLUGS } from '../services/translation';
import { collectSegments, type TranslatablePost } from '../services/translation/segments';

async function main(): Promise<void> {
  const apply = process.argv.includes('--apply');
  const force = process.argv.includes('--force');
  const { uri, label } = resolveTarget(process.argv);
  console.log(`\n  database : ${label}`);
  console.log(`  mode     : ${apply ? '\x1b[33mAPPLY — translates page SEO\x1b[0m' : 'report only (use --apply)'}\n`);
  if (apply && !isConfigured()) {
    console.error('  ANTHROPIC_API_KEY is not set — nothing can be translated.\n');
    process.exit(1);
  }

  await mongoose.connect(uri);

  const pages = await Page.find({ slug: { $in: [...TRANSLATED_PAGE_SLUGS] } }).lean();
  for (const slug of TRANSLATED_PAGE_SLUGS) {
    const page = pages.find((p) => p.slug === slug) as (TranslatablePost & { _id: unknown; status?: string }) | undefined;
    if (!page) {
      console.log(`  ${slug.padEnd(10)} not in the CMS yet (the website registers it on its first visit)`);
      continue;
    }
    if (page.status !== 'published') {
      console.log(`  ${slug.padEnd(10)} not published — skipped`);
      continue;
    }

    const segments = collectSegments(page, 'pageMeta');
    if (!segments.length) {
      console.log(`  ${slug.padEnd(10)} no English SEO written — the website uses its own translations`);
      continue;
    }

    if (apply) {
      const results = await translatePage(String(page._id), { force });
      const summary = results.map((r) => `${r.locale}:${r.status}(+${r.translated})`).join(' ');
      console.log(`  ${slug.padEnd(10)} ${summary || 'nothing to do'}`);
      continue;
    }

    // Report: how many of this page's SEO strings each language already has.
    const wanted = new Set(segments.map((s) => s.h));
    const have = TARGET_LOCALE_CODES.map((code) => {
      const entry = ((page.translations ?? []) as any[]).find((t) => t?.locale === code);
      const n = (entry?.segments ?? []).filter((s: any) => wanted.has(s?.h) && s?.t).length;
      return `${code}:${n}/${wanted.size}`;
    });
    console.log(`  ${slug.padEnd(10)} ${have.join(' ')}`);
    for (const s of segments) console.log(`             · ${s.text.slice(0, 90)}`);
  }

  console.log();
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err?.message ?? err);
  process.exit(1);
});
