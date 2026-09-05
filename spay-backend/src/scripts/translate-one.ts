/**
 * Translate one post into one language and print the result for review.
 *
 * Shows every segment side by side with its English source and the verdict of
 * the quality gates, so the output can be judged without reading the language.
 *
 *   npm run translate:one -- <slug> <locale>
 */
import mongoose from 'mongoose';

import { env } from '../config/env';
import { localeDef, type TargetLocale } from '../config/locales';
import { Post } from '../models/Post';
import { translatePost, localisePost } from '../services/translation';
import { collectSegments, type TranslatablePost } from '../services/translation/segments';

async function main() {
  const [slug, code] = process.argv.slice(2);
  if (!slug || !code) { console.log('usage: translate:one -- <slug> <locale>'); return; }

  const def = localeDef(code);
  if (!def) { console.log(`unknown locale ${code}`); return; }

  await mongoose.connect(env.MONGODB_URI);
  const post = await Post.findOne({ slug }).lean();
  if (!post) { console.log(`no post "${slug}"`); return; }

  const segs = collectSegments(post as TranslatablePost);
  const chars = segs.reduce((n, s) => n + s.text.length, 0);
  console.log(`\n  "${post.title}"`);
  console.log(`  ${segs.length} segments, ${chars} chars → ${def.label} (${def.englishName})\n`);

  const started = Date.now();
  const [result] = await translatePost(String(post._id), { locales: [code as TargetLocale] });
  const secs = ((Date.now() - started) / 1000).toFixed(1);

  console.log(`  status=${result.status}  translated=${result.translated}  reused=${result.reused}` +
    `  rejected=${result.rejected}  pruned=${result.pruned}  ${secs}s`);
  if (result.error) console.log(`  error: ${result.error}`);

  const fresh = await Post.findById(post._id).lean();
  const entry = (fresh!.translations ?? []).find((t: any) => t.locale === code) as any;
  console.log(`\n  checks:`);
  for (const c of entry?.checks ?? []) {
    console.log(`    ${c.ok ? '\x1b[32m✓\x1b[0m' : '\x1b[31m✗\x1b[0m'} ${c.id}${c.detail ? ' — ' + c.detail : ''}`);
  }

  const stored = new Map<string, string>((entry?.segments ?? []).map((s: any) => [s.h, s.t]));
  console.log(`\n  ── segments ──`);
  for (const s of segs.slice(0, 12)) {
    const t = stored.get(s.h);
    console.log(`\n  EN  ${s.text.slice(0, 150)}`);
    console.log(`  ${def.code.toUpperCase()}  ${t ? t.slice(0, 150) : '\x1b[31m(not translated — falls back to English)\x1b[0m'}`);
  }
  if (segs.length > 12) console.log(`\n  … and ${segs.length - 12} more`);

  const localised = localisePost(fresh as TranslatablePost, code as TargetLocale);
  console.log(`\n  coverage: ${localised ? Math.round(localised.coverage * 100) + '%' : 'below threshold — English served'}`);
  await mongoose.disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
