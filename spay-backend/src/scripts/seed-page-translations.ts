/**
 * Loads the design pages' existing translations into the CMS.
 *
 * These five pages were translated by hand into eight languages, as TypeScript
 * modules in the website. Those translations are better than anything a model
 * would produce for them — they carry deliberate decisions, like leaving
 * "Visa Luxury Hotel Collection" in Latin script — so they are moved across
 * rather than redone. Nothing is sent to a model and nothing is translated: the
 * pairs come from `npm run i18n:extract` in the website, and this only writes
 * them where the CMS can find them.
 *
 *   npm run seed:page-translations -- <pairs.json>           # report only
 *   npm run seed:page-translations -- <pairs.json> --apply
 *
 * Every seeded segment is marked `human`, so a later automatic run treats it as
 * a person's work and never overwrites it. Re-running is safe: a segment is
 * matched by the hash of its English, so the same input produces the same rows.
 */
import { readFileSync } from 'node:fs';
import mongoose from 'mongoose';

import { env } from '../config/env';
import { resolveTarget } from './target';
import { isTargetLocale } from '../config/locales';
import { Page } from '../models/Page';
import { segmentHash } from '../services/translation/segments';

const APPLY = process.argv.includes('--apply');

/**
 * Which page document holds each section.
 *
 * `siteChrome` is not a page: the header and footer are read off the homepage
 * document (`getSiteChrome()` → `getHomePage()`), so its segments belong there.
 */
const SECTION_PAGE: Record<string, string> = {
  home: '/',
  siteChrome: '/',
  about: '/about',
  card: '/card',
  contact: '/contact',
  howItWorks: '/how-it-works',
};

type Pairs = Record<string, string>;
type Extract = Record<string, Record<string, Pairs>>;

/** `{ slug: { locale: { hash: text } } }` — what will be written. */
function plan(data: Extract): Map<string, Map<string, Map<string, string>>> {
  const bySlug = new Map<string, Map<string, Map<string, string>>>();

  for (const [locale, sections] of Object.entries(data)) {
    if (!isTargetLocale(locale)) {
      throw new Error(`Unknown locale in the extract: ${locale}`);
    }
    for (const [section, pairs] of Object.entries(sections)) {
      const slug = SECTION_PAGE[section];
      if (!slug) throw new Error(`No page known for section "${section}"`);

      const byLocale = bySlug.get(slug) ?? new Map();
      bySlug.set(slug, byLocale);
      const segments = byLocale.get(locale) ?? new Map();
      byLocale.set(locale, segments);

      for (const [english, translated] of Object.entries(pairs)) {
        segments.set(segmentHash(english), translated);
      }
    }
  }
  return bySlug;
}

async function main(): Promise<void> {
  const file = process.argv[2];
  if (!file || file.startsWith('--')) {
    console.log('usage: npm run seed:page-translations -- <pairs.json> [--apply]');
    process.exit(1);
  }

  const data = JSON.parse(readFileSync(file, 'utf8')) as Extract;
  const bySlug = plan(data);

  const { uri, label: target } = resolveTarget(process.argv);
  console.log(`\n  database : ${target}`);
  console.log(`  source   : ${file}`);
  console.log(`  mode     : ${APPLY ? '\x1b[33mAPPLY — writes\x1b[0m' : 'dry run (use --apply to write)'}\n`);

  await mongoose.connect(uri);

  let wrote = 0;
  let kept = 0;

  for (const [slug, byLocale] of bySlug) {
    const page = await Page.findOne({ slug }).lean();
    if (!page) {
      console.log(`  \x1b[31m${slug} — no such page, skipped\x1b[0m`);
      continue;
    }

    const counts: string[] = [];
    for (const [locale, segments] of byLocale) {
      const existing = ((page.translations ?? []) as any[]).find((t) => t.locale === locale);
      const already = new Map<string, { t: string; human: boolean }>(
        (existing?.segments ?? []).map((s: any) => [s.h, { t: s.t ?? '', human: !!s.human }]),
      );

      // A person's correction already in the CMS always wins over the file.
      let added = 0;
      for (const [h, text] of segments) {
        const prev = already.get(h);
        if (prev?.human && prev.t) { kept++; continue; }
        already.set(h, { t: text, human: true });
        added++;
      }
      wrote += added;
      counts.push(`${locale}:${added}`);

      if (!APPLY) continue;

      const entry = {
        locale,
        segments: [...already].map(([h, s]) => ({ h, t: s.t, human: s.human })),
        status: 'ready' as const,
        checks: [],
        error: '',
        // Not a model's output — say so, so a later audit can tell them apart.
        model: 'seed:src/i18n',
        translatedAt: new Date(),
      };

      const updated = await Page.updateOne(
        { _id: page._id, 'translations.locale': locale },
        {
          $set: {
            'translations.$.segments': entry.segments,
            'translations.$.status': entry.status,
            'translations.$.model': entry.model,
            'translations.$.error': entry.error,
            'translations.$.translatedAt': entry.translatedAt,
          },
        },
      );
      if (updated.matchedCount === 0) {
        await Page.updateOne(
          { _id: page._id },
          { $push: { translations: entry } },
        );
      }
    }
    console.log(`  ${slug.padEnd(16)} ${counts.join('  ')}`);
  }

  console.log(
    APPLY
      ? `\n  \x1b[32mdone — ${wrote} segment(s) seeded${kept ? `, ${kept} human edit(s) left alone` : ''}\x1b[0m\n`
      : `\n  ${wrote} segment(s) would be seeded${kept ? `, ${kept} human edit(s) left alone` : ''}. Re-run with --apply.\n`,
  );

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err.message ?? err);
  process.exit(1);
});
