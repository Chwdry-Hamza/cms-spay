/**
 * Translates every published post into every language.
 *
 * Normally nothing has to run this: a post is translated the moment it is
 * saved. This is for the one case that rule cannot cover — posts that were
 * published BEFORE the pipeline existed, which have never been saved since and
 * so have never been offered to it. That is the production backfill.
 *
 *   npm run translate:posts                          # what is missing, costs nothing
 *   npm run translate:posts -- --apply
 *   npm run translate:posts -- --apply --only my-slug --locales ur,ar
 *
 * The report is free: it counts what each language is missing by comparing
 * stored segments against the post, without calling the model. Run it first.
 *
 * Existing segments are reused and human corrections are never overwritten, so
 * a second run costs nothing. Posts are done one at a time and languages one at
 * a time inside that — the queue exists so a backfill cannot fan out into a
 * rate-limit wall.
 */
import mongoose from 'mongoose';

import { env } from '../config/env';
import { resolveTarget } from './target';
import { isTargetLocale, TARGET_LOCALE_CODES } from '../config/locales';
import { Post } from '../models/Post';
import { translatePost } from '../services/translation';
import { collectSegments, type TranslatablePost } from '../services/translation/segments';

function flag(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i === -1 ? undefined : process.argv[i + 1];
}

/** Rough, and honest about it: enough to judge the size of a run. */
function wordsIn(segments: readonly { text: string }[]): number {
  return segments.reduce((n, s) => n + s.text.split(/\s+/).filter(Boolean).length, 0);
}

async function main(): Promise<void> {
  const apply = process.argv.includes('--apply');
  const only = flag('--only');
  const locales = (flag('--locales')?.split(',') ?? TARGET_LOCALE_CODES).filter(isTargetLocale);

  const { uri, label: target } = resolveTarget(process.argv);
  console.log(`\n  database : ${target}`);
  console.log(`  languages: ${locales.join(' ')}`);
  console.log(`  mode     : ${apply ? '\x1b[33mAPPLY — calls the model\x1b[0m' : 'report only (use --apply)'}\n`);

  await mongoose.connect(uri);

  const filter: Record<string, unknown> = { status: 'published' };
  if (only) filter.slug = only;
  const posts = await Post.find(filter).sort({ publishedAt: 1 }).lean();

  if (!posts.length) {
    console.log('  no published post matched\n');
    await mongoose.disconnect();
    return;
  }

  let outstandingWords = 0;
  let failures = 0;

  for (const post of posts) {
    const segments = collectSegments(post as TranslatablePost, 'post');
    const label = String((post as any).slug).slice(0, 38).padEnd(40);

    if (!apply) {
      const gaps = locales.map((code) => {
        const entry = ((post as any).translations ?? []).find((t: any) => t.locale === code);
        const done = new Set(
          (entry?.segments ?? []).filter((s: any) => s.t).map((s: any) => s.h),
        );
        const missing = segments.filter((s) => !done.has(s.h));
        outstandingWords += wordsIn(missing);
        return `${code}:${missing.length === 0 ? '\x1b[32m✓\x1b[0m' : `\x1b[33m${missing.length}\x1b[0m`}`;
      });
      console.log(`  ${label} ${String(segments.length).padStart(3)} segs   ${gaps.join(' ')}`);
      continue;
    }

    const results = await translatePost(String((post as any)._id), { locales });
    const summary = results
      .map((r) => {
        const colour = r.status === 'ready' ? '32' : r.status === 'partial' ? '33' : '31';
        if (r.status !== 'ready') failures++;
        return `${r.locale}:\x1b[${colour}m${r.status}\x1b[0m(+${r.translated}/~${r.reused}` +
          `${r.rejected ? `/✗${r.rejected}` : ''})`;
      })
      .join(' ');
    console.log(`  ${label} ${String(segments.length).padStart(3)} segs   ${summary}`);
    for (const r of results) {
      if (r.error) console.log(`      \x1b[31m${r.locale}: ${r.error}\x1b[0m`);
    }
  }

  if (!apply) {
    console.log(
      outstandingWords
        ? `\n  \x1b[33m~${outstandingWords.toLocaleString()} words to translate.\x1b[0m Re-run with --apply.\n`
        : '\n  \x1b[32mNothing missing — every published post is complete.\x1b[0m\n',
    );
  } else {
    console.log(
      failures
        ? `\n  \x1b[33m${failures} language run(s) did not come back ready — re-run to fill the gaps.\x1b[0m\n`
        : '\n  \x1b[32mAll languages ready.\x1b[0m\n',
    );
  }

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err.message ?? err);
  process.exit(1);
});
