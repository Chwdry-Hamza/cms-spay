import { Router } from 'express';
import { z } from 'zod';

import { Post } from '../models/Post';
import { env } from '../config/env';
import { TARGET_LOCALES, isTargetLocale, localeDef, type TargetLocale } from '../config/locales';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';
import { authRequired } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { triggerContentRevalidate } from '../services/revalidate.service';
import {
  isConfigured,
  translatePost,
  type LocaleRunResult,
} from '../services/translation';
import { collectSegments, segmentHash, type TranslatablePost } from '../services/translation/segments';
import { checkSegment, failures } from '../services/translation/checks';
import { logger } from '../utils/logger';

/**
 * Admin endpoints for translations.
 *
 * Deliberately separate from posts.routes.ts: translation is a different
 * concern with a different failure mode (slow, external, best-effort), and
 * keeping it here means the post CRUD routes stay readable.
 *
 * Everything is authenticated — these can spend money.
 */
export const translationRoutes = Router();
translationRoutes.use(authRequired);

/** Config the admin needs to render the panel honestly. */
translationRoutes.get(
  '/config',
  asyncHandler(async (_req, res) => {
    res.json({
      configured: isConfigured(),
      model: env.TRANSLATION_MODEL,
      auto: env.TRANSLATION_AUTO,
      locales: TARGET_LOCALES.map((l) => ({
        code: l.code,
        label: l.label,
        englishName: l.englishName,
        dir: l.dir,
      })),
    });
  })
);

/**
 * Per-language status for one post: how complete each language is, when it ran,
 * which checks failed, and whether a human has touched it.
 */
translationRoutes.get(
  '/posts/:id',
  asyncHandler(async (req, res) => {
    const post = await Post.findById(req.params.id).lean();
    if (!post) throw ApiError.notFound('Post not found');

    const segments = collectSegments(post as TranslatablePost);
    const total = segments.length;

    const byLocale = new Map(
      (post.translations ?? []).map((t: any) => [String(t.locale), t]),
    );

    const locales = TARGET_LOCALES.map((def) => {
      const entry = byLocale.get(def.code);
      const stored = new Map<string, { t: string; human: boolean }>(
        (entry?.segments ?? []).map((s: any) => [s.h, { t: s.t ?? '', human: !!s.human }]),
      );

      let done = 0;
      let human = 0;
      for (const seg of segments) {
        const hit = stored.get(seg.h);
        if (hit?.t) done++;
        if (hit?.human) human++;
      }

      return {
        code: def.code,
        label: def.label,
        dir: def.dir,
        status: entry?.status ?? 'pending',
        translated: done,
        total,
        // Whole percent — the UI shows a bar, not a decimal.
        coverage: total === 0 ? 100 : Math.round((done / total) * 100),
        humanEdited: human,
        error: entry?.error ?? '',
        model: entry?.model ?? '',
        translatedAt: entry?.translatedAt ?? null,
        checks: entry?.checks ?? [],
      };
    });

    res.json({ postId: String(post._id), title: post.title, total, locales });
  })
);

/**
 * The English source paired with its translation, segment by segment.
 *
 * This is what makes a translation reviewable by someone who does not read the
 * language: every string sits next to the sentence it came from, carrying the
 * verdict of the same gates that ran at translation time. Re-running the checks
 * here rather than trusting the stored summary means a human edit is judged the
 * moment it is saved, not only when the model wrote it.
 */
translationRoutes.get(
  '/posts/:id/segments',
  asyncHandler(async (req, res) => {
    const locale = String(req.query.locale ?? '');
    if (!isTargetLocale(locale)) throw ApiError.badRequest('Unknown locale');
    const def = localeDef(locale)!;

    const post = await Post.findById(req.params.id).lean();
    if (!post) throw ApiError.notFound('Post not found');

    const entry = (post.translations ?? []).find((t: any) => t.locale === locale) as any;
    const stored = new Map<string, { t: string; human: boolean }>(
      (entry?.segments ?? []).map((s: any) => [s.h, { t: s.t ?? '', human: !!s.human }]),
    );

    const segments = collectSegments(post as TranslatablePost).map((seg) => {
      const hit = stored.get(seg.h);
      const text = hit?.t ?? '';
      const problems = text ? failures(checkSegment(seg.text, text, def)) : [];
      return {
        h: seg.h,
        source: seg.text,
        text,
        human: hit?.human ?? false,
        // Empty means "not translated" — the page serves English for it.
        issues: problems.map((p) => ({ id: p.id, detail: p.detail ?? '' })),
      };
    });

    res.json({
      locale,
      label: def.label,
      dir: def.dir,
      status: entry?.status ?? 'pending',
      segments,
    });
  })
);

const runSchema = z.object({
  /** Omit for every language. */
  locales: z.array(z.string()).optional(),
  /** Re-translate segments that already have a translation. */
  force: z.boolean().optional(),
  /** Also discard human corrections. Requires `force`. */
  overwriteHuman: z.boolean().optional(),
});

/**
 * Runs a translation now and waits for it.
 *
 * Unlike the publish hook this is synchronous: the admin clicked a button and
 * is watching a spinner, so it should see the real result — including which
 * segments a check rejected — rather than a fire-and-forget acknowledgement.
 */
translationRoutes.post(
  '/posts/:id/run',
  validate(runSchema),
  asyncHandler(async (req, res) => {
    if (!isConfigured()) {
      throw ApiError.badRequest(
        'Translation is not configured — set ANTHROPIC_API_KEY in the backend .env'
      );
    }

    const body = req.body as z.infer<typeof runSchema>;

    const requested = body.locales?.filter(isTargetLocale) as TargetLocale[] | undefined;
    if (body.locales?.length && !requested?.length) {
      throw ApiError.badRequest('No recognised locale in `locales`');
    }

    const post = await Post.findById(req.params.id).select('_id slug').lean();
    if (!post) throw ApiError.notFound('Post not found');

    const results = await translatePost(String(post._id), {
      locales: requested,
      force: body.force,
      // Guard rail: wiping human corrections is only ever deliberate.
      overwriteHuman: body.force ? body.overwriteHuman : false,
    });

    // Translated pages are separate URLs; they need their own revalidation.
    revalidateLocales(post.slug, results);

    res.json({ results });
  })
);

const segmentSchema = z.object({
  locale: z.string(),
  /** The ENGLISH text this translation is for — hashed server-side. */
  source: z.string().min(1),
  /** The corrected translation. */
  text: z.string(),
});

/**
 * Saves a human correction for one segment.
 *
 * The client sends the English source rather than a hash so it cannot write to
 * a segment that does not exist in this post: the hash is derived here and
 * checked against the post's live segments. A stale editor tab therefore fails
 * loudly instead of writing an orphan nobody will ever read.
 */
translationRoutes.put(
  '/posts/:id/segment',
  validate(segmentSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof segmentSchema>;
    if (!isTargetLocale(body.locale)) throw ApiError.badRequest('Unknown locale');

    const post = await Post.findById(req.params.id).lean();
    if (!post) throw ApiError.notFound('Post not found');

    const hash = segmentHash(body.source);
    const live = collectSegments(post as TranslatablePost).some((s) => s.h === hash);
    if (!live) {
      throw ApiError.badRequest(
        'That English text is no longer in this post — reload the editor'
      );
    }

    const entry = { h: hash, t: body.text, human: true };

    // Update in place if the segment exists, push it if not, and create the
    // whole language entry if this is its first correction.
    const updatedSegment = await Post.updateOne(
      { _id: post._id },
      { $set: { 'translations.$[loc].segments.$[seg].t': entry.t,
                'translations.$[loc].segments.$[seg].human': true } },
      { arrayFilters: [{ 'loc.locale': body.locale }, { 'seg.h': hash }] },
    );

    if (updatedSegment.modifiedCount === 0) {
      const pushed = await Post.updateOne(
        { _id: post._id, 'translations.locale': body.locale },
        { $push: { 'translations.$.segments': entry } },
      );
      if (pushed.matchedCount === 0) {
        await Post.updateOne(
          { _id: post._id },
          { $push: { translations: {
              locale: body.locale,
              segments: [entry],
              status: 'partial',
              checks: [],
              error: '',
              model: '',
              translatedAt: new Date(),
          } } },
        );
      }
    }

    triggerContentRevalidate([`/${body.locale}/blog/${post.slug}`], 'post');
    logger.info(`[translate] human edit saved — post ${post._id} ${body.locale} ${hash}`);
    res.json({ ok: true, hash });
  })
);


/** Asks the website to rebuild the locale URLs a run actually changed. */
function revalidateLocales(slug: string, results: readonly LocaleRunResult[]): void {
  const paths = results
    .filter((r) => r.status !== 'failed')
    .flatMap((r) => [`/${r.locale}/blog`, `/${r.locale}/blog/${slug}`]);
  if (paths.length) triggerContentRevalidate(paths, 'post');
}
