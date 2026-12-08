import type { Model } from 'mongoose';

import { Post } from '../../models/Post';
import { Category } from '../../models/Category';
import { Page } from '../../models/Page';
import { Setting } from '../../models/Setting';
import { env } from '../../config/env';
import {
  TARGET_LOCALES,
  TARGET_LOCALE_CODES,
  isTargetLocale,
  localeDef,
  type LocaleDef,
  type TargetLocale,
} from '../../config/locales';
import { logger } from '../../utils/logger';
import {
  triggerContentRevalidate,
  triggerCategoryRevalidate,
  triggerRevalidate,
} from '../revalidate.service';
import { checkSegment, passed, summarise, type CheckResult } from './checks';
import { isConfigured, translateSegments } from './provider';
import {
  applySegments,
  collectSegments,
  type Segment,
  type TranslatableKind,
  type TranslatablePost,
} from './segments';

export { isConfigured } from './provider';

/**
 * The CMS pages that exist in every language on the website, so their SEO is
 * translated (`pageMeta`). Other pages — legal, `[slug]` content pages — are
 * English only.
 */
export const TRANSLATED_PAGE_SLUGS: ReadonlySet<string> = new Set(['/', '/about', '/card', '/contact']);

/**
 * Translating a post, and reading one back.
 *
 * The service does exactly three things, in this order:
 *
 *   1. Work out what actually needs translating. A segment already translated
 *      is reused; a segment a human corrected is untouchable; a segment whose
 *      English no longer exists is dropped. In the common case — one heading
 *      edited — this reduces a post to a single string.
 *   2. Send only that to the model, per language.
 *   3. Gate every reply through checks.ts before it is allowed to persist.
 *
 * Nothing here throws at the caller. A publish must never fail because a
 * translation did; the post saves, the job records what went wrong, and the
 * website serves English for anything missing.
 */

/**
 * The two things that differ between a post and a category: which collection
 * holds it, and which fields carry prose. Everything else about translating —
 * hashing, reuse, the checks, how it is stored — is identical, so it is written
 * once and parameterised here.
 */
type Target = { model: Model<any>; kind: TranslatableKind };

const POST: Target = { model: Post as unknown as Model<any>, kind: 'post' };
const CATEGORY: Target = { model: Category as unknown as Model<any>, kind: 'category' };
// Pages translate their SEO fields only — see `pageMeta` in segments.ts.
const PAGE: Target = { model: Page as unknown as Model<any>, kind: 'pageMeta' };
const SETTING: Target = { model: Setting as unknown as Model<any>, kind: 'setting' };

/** What a run did, per language. Returned to the admin, and logged. */
export type LocaleRunResult = {
  locale: TargetLocale;
  status: 'ready' | 'partial' | 'failed';
  /** Segments sent to the model this run. */
  translated: number;
  /** Segments served from what was already stored. */
  reused: number;
  /** Segments a check rejected — these fall back to English. */
  rejected: number;
  /** Stored segments dropped because their English source is gone. */
  pruned: number;
  error?: string;
};

export type TranslateOptions = {
  /** Restrict the run. Defaults to every target language. */
  locales?: readonly TargetLocale[];
  /**
   * Re-translate even segments that already have a translation.
   * Human-edited segments are still preserved unless `overwriteHuman` is set.
   */
  force?: boolean;
  /** Discard human corrections too. Only ever set from an explicit admin action. */
  overwriteHuman?: boolean;
};

/**
 * Purges the website's cache for a document that has just been translated.
 *
 * This is the half of the loop that was missing. A save purges the cache
 * immediately, but the translation is queued and lands some twenty seconds
 * later — long after that purge — so the translated pages went on serving the
 * version from before it, and an editor who checked straight away saw their new
 * sentence still in English and concluded nothing had happened.
 *
 * Only fires when something actually changed. A run that reused every segment
 * has nothing to show, and purging on it would throw away a warm cache for no
 * reason.
 */
async function revalidateAfter(
  target: Target,
  docId: string,
  results: readonly LocaleRunResult[],
): Promise<void> {
  if (!results.some((r) => r.translated > 0)) return;

  if (target.kind === 'setting') {
    // A setting has no page of its own: it renders through the root layout on
    // every route, so nothing less than a layout purge is correct.
    triggerRevalidate(['layout:/']);
    return;
  }

  const doc = await target.model.findById(docId).select('slug').lean();
  const slug = (doc as { slug?: string } | null)?.slug;
  if (!slug) return;

  if (target.kind === 'page' || target.kind === 'pageMeta') {
    // The homepage document holds the header and footer, so a change there
    // reaches every page — hence the layout purge rather than a path.
    triggerContentRevalidate(slug === '/' ? ['/', 'layout:/'] : ['/', slug], 'page');
  } else if (target.kind === 'post') {
    triggerContentRevalidate(['/blog', `/blog/${slug}`], 'post');
  } else {
    // A category's name appears on every card that belongs to it, so what goes
    // stale is the listings, not one page. `triggerCategoryRevalidate` already
    // knows which those are; it wants the slug, not the id.
    triggerCategoryRevalidate(slug);
  }
}

/** Serialises runs so a backfill cannot fan out into a rate-limit wall. */
let queue: Promise<unknown> = Promise.resolve();

/**
 * Queues a translation run and returns immediately.
 *
 * Used on publish, where the HTTP response must not wait on a model call.
 * Failures are logged, never surfaced to the editor mid-save.
 */
export function queueTranslation(postId: string, options: TranslateOptions = {}): void {
  queue = queue
    .then(() => translatePost(postId, options))
    .then((results) => {
      const summary = results
        .map((r) => `${r.locale}:${r.status}(+${r.translated}/~${r.reused})`)
        .join(' ');
      logger.info(`[translate] post ${postId} — ${summary || 'nothing to do'}`);
      return revalidateAfter(POST, postId, results);
    })
    .catch((err) => logger.error(`[translate] post ${postId} failed`, err));
}

/** Queues a category translation and returns immediately. */
export function queueCategoryTranslation(categoryId: string, options: TranslateOptions = {}): void {
  queue = queue
    .then(() => translateCategory(categoryId, options))
    .then((results) => {
      const summary = results.map((r) => `${r.locale}:${r.status}`).join(' ');
      logger.info(`[translate] category ${categoryId} — ${summary || 'nothing to do'}`);
      return revalidateAfter(CATEGORY, categoryId, results);
    })
    .catch((err) => logger.error(`[translate] category ${categoryId} failed`, err));
}

/**
 * Translates one post, awaiting the result.
 *
 * Returns an empty array — not an error — when translation is switched off or
 * the post has nothing translatable, so callers can treat "no key configured"
 * as an ordinary state rather than a failure path.
 */
export async function translatePost(
  postId: string,
  options: TranslateOptions = {},
): Promise<LocaleRunResult[]> {
  return translateDoc(POST, postId, options);
}

/**
 * Translates one category.
 *
 * A category's name is translated HERE, once, rather than inside every post
 * that belongs to it — otherwise the same category reads differently from one
 * article to the next, which is exactly what happened before this existed.
 */
export async function translateCategory(
  categoryId: string,
  options: TranslateOptions = {},
): Promise<LocaleRunResult[]> {
  return translateDoc(CATEGORY, categoryId, options);
}

/**
 * Translates one page's SEO: title, description and the Open Graph / Twitter
 * text (`pageMeta`). The page's visible copy is not translated here: the
 * website carries it, hand-written, in every language. The website reads these
 * segments back for /ur/about/ etc. (components/web/i18n/meta.ts).
 */
export async function translatePage(
  pageId: string,
  options: TranslateOptions = {},
): Promise<LocaleRunResult[]> {
  return translateDoc(PAGE, pageId, options);
}

/**
 * Translates one site-wide setting.
 *
 * Only two settings have anything to translate — see SETTING_TEXT_FIELDS — and
 * between them only three strings. They matter out of proportion to their size:
 * they are the fallback every page without its own SEO description falls back
 * to, and the description in the Organization JSON-LD that appears on all nine
 * languages at once.
 */
export async function translateSetting(
  settingId: string,
  options: TranslateOptions = {},
): Promise<LocaleRunResult[]> {
  return translateDoc(SETTING, settingId, options);
}

/** Queues a setting translation and returns immediately. */
export function queueSettingTranslation(settingId: string, options: TranslateOptions = {}): void {
  queue = queue
    .then(() => translateSetting(settingId, options))
    .then((results) => {
      const summary = results
        .map((r) => `${r.locale}:${r.status}(+${r.translated}/~${r.reused})`)
        .join(' ');
      logger.info(`[translate] setting ${settingId} — ${summary || 'nothing to do'}`);
      return revalidateAfter(SETTING, settingId, results);
    })
    .catch((err) => logger.error(`[translate] setting ${settingId} failed`, err));
}

/** Queues a page translation and returns immediately. */
export function queuePageTranslation(pageId: string, options: TranslateOptions = {}): void {
  queue = queue
    .then(() => translatePage(pageId, options))
    .then((results) => {
      const summary = results
        .map((r) => `${r.locale}:${r.status}(+${r.translated}/~${r.reused})`)
        .join(' ');
      logger.info(`[translate] page ${pageId} — ${summary || 'nothing to do'}`);
      return revalidateAfter(PAGE, pageId, results);
    })
    .catch((err) => logger.error(`[translate] page ${pageId} failed`, err));
}

async function translateDoc(
  target: Target,
  docId: string,
  options: TranslateOptions = {},
): Promise<LocaleRunResult[]> {
  if (!isConfigured()) {
    logger.debug('[translate] skipped — ANTHROPIC_API_KEY not set');
    return [];
  }

  const post = await target.model.findById(docId).lean();
  if (!post) {
    logger.warn(`[translate] ${target.kind} ${docId} not found`);
    return [];
  }

  const segments = collectSegments(post as TranslatablePost, target.kind);
  if (!segments.length) return [];

  const wanted = (options.locales ?? TARGET_LOCALE_CODES)
    .filter(isTargetLocale)
    .slice(0, env.TRANSLATION_MAX_LOCALES);

  const results: LocaleRunResult[] = [];

  for (const code of wanted) {
    const def = localeDef(code);
    if (!def) continue;
    results.push(await runLocale(target, docId, segments, def, options));
  }

  return results;
}

/** One language, start to finish. Persists its own result before returning. */
async function runLocale(
  target: Target,
  postId: string,
  segments: readonly Segment[],
  locale: LocaleDef,
  options: TranslateOptions,
): Promise<LocaleRunResult> {
  const base: LocaleRunResult = {
    locale: locale.code,
    status: 'ready',
    translated: 0,
    reused: 0,
    rejected: 0,
    pruned: 0,
  };

  // Read the stored segments fresh: a long queue means the post may have been
  // saved again since this job was enqueued.
  const stored = await loadSegments(target, postId, locale.code);
  const live = new Set(segments.map((s) => s.h));

  /*
   * Anything whose English is gone is dropped — but only if a machine wrote it.
   *
   * A human correction is kept even when its sentence has left the page. The
   * two are not equally replaceable: a machine segment costs one API call to
   * make again, a human one is somebody's work and cannot be recovered at all.
   * And the source is not always trustworthy — for a page it is a list posted
   * by the website, so a bad deploy, a half-rendered page or a stray request
   * can shrink it for a moment. One such request during testing wiped 37
   * hand-written segments in each of eight languages; they came back only
   * because a seed file happened to still exist.
   *
   * The cost of keeping them is a few short strings per language. If the
   * sentence returns — an editor undoing a change, a section restored from a
   * revision — its correction is waiting under the same hash.
   */
  const keep = new Map<string, { t: string; human: boolean }>();
  for (const [h, seg] of stored) {
    if (live.has(h) || seg.human) keep.set(h, seg);
    else base.pruned++;
  }

  const todo = segments.filter((s) => {
    const existing = keep.get(s.h);
    if (!existing || !existing.t) return true;
    if (existing.human && !options.overwriteHuman) return false;
    return Boolean(options.force);
  });

  base.reused = segments.length - todo.length;

  if (!todo.length) {
    await persist(target, postId, locale, keep, [], base);
    return base;
  }

  let translations: Map<string, string>;
  let failedBatches = 0;
  try {
    const out = await translateSegments(locale, todo);
    translations = out.translations;
    failedBatches = out.failedBatches;
  } catch (err) {
    base.status = 'failed';
    base.error = err instanceof Error ? err.message : String(err);
    await persist(target, postId, locale, keep, [], base);
    return base;
  }

  /*
   * Gate every reply, then give whatever failed exactly one more go.
   *
   * A rejected segment is not stored, so the page falls back to English for
   * that string rather than showing a bad one — that part is deliberate. What
   * was missing is the second attempt.
   *
   * A model does not fail a segment because the segment is hard; it fails a
   * BATCH, and everything in that batch comes back short, or shifted, or with
   * the brand name dropped. Backfilling a real article showed it plainly: 18 of
   * 85 Turkish segments were rejected in one run, and every one of them passed
   * when asked again, unchanged. Without a retry that article sits at 79% for
   * ever, waiting for somebody to notice.
   *
   * One retry, not a loop: a segment the model genuinely cannot translate would
   * otherwise be asked over and over at a cost, and the English fallback is a
   * perfectly readable answer for it.
   */
  const perSegmentChecks: CheckResult[][] = [];

  const gate = (batch: readonly Segment[], replies: Map<string, string>): Segment[] => {
    const failed: Segment[] = [];
    for (const seg of batch) {
      const candidate = replies.get(seg.h);
      if (candidate == null) {
        failed.push(seg);
        continue;
      }

      const results = checkSegment(seg.text, candidate, locale);
      perSegmentChecks.push(results);

      if (passed(results)) {
        keep.set(seg.h, { t: candidate, human: false });
        base.translated++;
      } else {
        failed.push(seg);
        logger.warn(
          `[translate] ${locale.code}: rejected segment ${seg.h} — ` +
            results.filter((r) => !r.ok).map((r) => r.detail).join('; '),
        );
      }
    }
    return failed;
  };

  const rejected = gate(todo, translations);

  if (rejected.length) {
    logger.info(
      `[translate] ${locale.code}: retrying ${rejected.length} rejected segment(s)`,
    );
    try {
      const second = await translateSegments(locale, rejected);
      failedBatches += second.failedBatches;
      // Only what still fails after the second pass is counted as rejected —
      // the number is meant to say what the run could not do, not how many
      // times it tried.
      base.rejected = gate(rejected, second.translations).length;
    } catch (err) {
      base.rejected = rejected.length;
      logger.warn(
        `[translate] ${locale.code}: retry failed — ` +
          (err instanceof Error ? err.message : String(err)),
      );
    }
  }

  const complete = segments.every((s) => Boolean(keep.get(s.h)?.t));
  base.status = complete ? 'ready' : 'partial';
  if (failedBatches) {
    // Worth recording either way — a batch that failed to parse is a fact about
    // the run. But it only downgrades the STATUS when something is actually
    // missing: a retry whose reply was unreadable, on segments the first pass
    // had already translated, leaves nothing undone and must not read as a
    // half-finished article that somebody has to come back to.
    base.error = `${failedBatches} batch(es) failed`;
    if (!complete) base.status = 'partial';
  }

  await persist(target, postId, locale, keep, perSegmentChecks, base);
  return base;
}

/** The stored segments for one language, as a lookup. */
async function loadSegments(
  target: Target,
  postId: string,
  locale: TargetLocale,
): Promise<Map<string, { t: string; human: boolean }>> {
  const doc = await target.model.findById(postId)
    .select({ translations: { $elemMatch: { locale } } })
    .lean();

  const entry = (((doc as any)?.translations ?? []) as any[])[0];
  const map = new Map<string, { t: string; human: boolean }>();
  for (const seg of entry?.segments ?? []) {
    if (seg?.h) map.set(seg.h, { t: seg.t ?? '', human: Boolean(seg.human) });
  }
  return map;
}

/**
 * Writes one language's result.
 *
 * Two updates rather than one upsert-with-arrayFilters: the positional write is
 * attempted first, and only if no element matched is the entry pushed. That is
 * race-free under Mongo's document-level atomicity and far easier to read than
 * the equivalent single-statement pipeline.
 */
async function persist(
  target: Target,
  postId: string,
  locale: LocaleDef,
  segments: Map<string, { t: string; human: boolean }>,
  checks: CheckResult[][],
  result: LocaleRunResult,
): Promise<void> {
  const entry = {
    locale: locale.code,
    segments: [...segments].map(([h, s]) => ({ h, t: s.t, human: s.human })),
    status: result.status,
    checks: summarise(checks),
    error: result.error ?? '',
    model: env.TRANSLATION_MODEL,
    translatedAt: new Date(),
  };

  const updated = await target.model.updateOne(
    { _id: postId, 'translations.locale': locale.code },
    {
      $set: {
        'translations.$.segments': entry.segments,
        'translations.$.status': entry.status,
        'translations.$.checks': entry.checks,
        'translations.$.error': entry.error,
        'translations.$.model': entry.model,
        'translations.$.translatedAt': entry.translatedAt,
      },
    },
  );

  if (updated.matchedCount === 0) {
    await target.model.updateOne({ _id: postId }, { $push: { translations: entry } });
  }
}

// ─── Reading ────────────────────────────────────────────────────────────

export type LocalisedPost = {
  post: TranslatablePost;
  /** How complete this language is, 0–1. */
  coverage: number;
  status: string;
};

/**
 * A post rendered in one language.
 *
 * Returns null when the language has no usable translation, which is the signal
 * for the caller to serve English and — importantly — to not claim in hreflang
 * that a translation exists. Anything below `minCoverage` counts as unusable:
 * a page that is nine-tenths English is worse than an honest English page.
 */
export function localisePost(
  post: TranslatablePost,
  locale: TargetLocale,
  minCoverage = 0.6,
): LocalisedPost | null {
  return localiseDoc(post, locale, 'post', minCoverage);
}

/**
 * A category rendered in one language.
 *
 * The coverage floor is deliberately lower than a post's. A category is a name
 * and maybe a sentence; if the name came back translated that is the whole
 * point of the exercise, even when an optional description did not.
 */
export function localiseCategory(
  category: TranslatablePost,
  locale: TargetLocale,
  minCoverage = 0.3,
): LocalisedPost | null {
  return localiseDoc(category, locale, 'category', minCoverage);
}

/**
 * A page rendered in one language.
 *
 * The floor is 0 rather than a post's 0.6: a design page is not an article, and
 * a single untranslated label is no reason to throw away the other hundred
 * translated strings and serve the whole page in English. Anything missing
 * falls back string by string, which is what the merge does anyway.
 */
export function localisePage(
  page: TranslatablePost,
  locale: TargetLocale,
  minCoverage = 0,
): LocalisedPost | null {
  return localiseDoc(page, locale, 'page', minCoverage);
}

/**
 * A site-wide setting rendered in one language.
 *
 * Floor of 0, like a page: only two or three strings are involved, and one of
 * them missing is no reason to serve the others in English.
 */
export function localiseSetting(
  setting: TranslatablePost,
  locale: TargetLocale,
  minCoverage = 0,
): LocalisedPost | null {
  return localiseDoc(setting, locale, 'setting', minCoverage);
}

function localiseDoc(
  post: TranslatablePost,
  locale: TargetLocale,
  kind: TranslatableKind,
  minCoverage: number,
): LocalisedPost | null {
  const entry = (post.translations as any[] | undefined)?.find((t) => t?.locale === locale);
  if (!entry || entry.status === 'failed') return null;

  const map = new Map<string, string>();
  for (const seg of entry.segments ?? []) {
    if (seg?.h && seg?.t) map.set(seg.h, seg.t);
  }
  if (!map.size) return null;

  const { post: translated, translatedStrings, totalStrings } = applySegments(post, map, kind);
  const coverage = totalStrings === 0 ? 1 : translatedStrings / totalStrings;
  if (coverage < minCoverage) return null;

  // The stored translations are bookkeeping, not content — never ship them.
  delete (translated as Record<string, unknown>).translations;

  return {
    post: translated,
    coverage,
    status: String(entry.status ?? 'ready'),
  };
}

/**
 * Which languages a post is genuinely published in.
 *
 * This is what hreflang must be built from: declaring an alternate that is
 * really the English page is an SEO error, not a nicety.
 */
export function availableLocales(post: TranslatablePost, minCoverage = 0.6): TargetLocale[] {
  return TARGET_LOCALES
    .map((l) => l.code)
    .filter((code) => localisePost(post, code, minCoverage) !== null);
}

/**
 * Replaces a post's populated `category` with its translated version.
 *
 * The name a reader sees comes from the category record, never from the post's
 * denormalised `categoryName` — that copy is per post, so translating it gave
 * one category two different names in two articles.
 */
export function localiseCategoryRef(row: Record<string, unknown>, locale: TargetLocale): void {
  const cat = row.category;
  if (!cat || typeof cat !== 'object') return;

  const localised = localiseCategory(cat as TranslatablePost, locale);
  if (localised) {
    row.category = localised.post;
  } else {
    // No usable translation: keep English, but never ship the bookkeeping.
    const { translations, ...rest } = cat as Record<string, unknown>;
    row.category = rest;
  }
  // Keep `categoryName` in step so anything still reading it agrees with the
  // breadcrumb rather than contradicting it.
  const name = (row.category as Record<string, unknown> | undefined)?.name;
  if (typeof name === 'string' && name) row.categoryName = name;
}
