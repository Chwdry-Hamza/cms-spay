import mongoose from 'mongoose';
import { env } from '../config/env';
import { TARGET_LOCALES } from '../config/locales';
import { Post } from '../models/Post';
import { collectSegments, type TranslatablePost } from '../services/translation/segments';

async function main() {
  await mongoose.connect(env.MONGODB_URI);
  const posts = await Post.find({}).sort({ publishedAt: -1 }).lean();

  console.log(`\n  DB: ${env.MONGODB_URI.replace(/\/\/[^@]*@/, '//••••@').replace(/\?.*/, '')}\n`);
  console.log(`  ${'slug'.padEnd(34)} ${'status'.padEnd(10)} ${'segs'.padStart(5)}  languages done`);
  console.log('  ' + '-'.repeat(76));

  let totalChars = 0, needing = 0;
  for (const p of posts) {
    const segs = collectSegments(p as TranslatablePost);
    const chars = segs.reduce((n, s) => n + s.text.length, 0);
    const done: string[] = [];
    for (const def of TARGET_LOCALES) {
      const e = (p.translations ?? []).find((t: any) => t.locale === def.code) as any;
      const stored = new Map((e?.segments ?? []).map((s: any) => [s.h, s.t]));
      const n = segs.filter((s) => stored.get(s.h)).length;
      if (segs.length && n === segs.length) done.push(def.code);
    }
    const missing = TARGET_LOCALES.length - done.length;
    if (p.status === 'published' && missing > 0) { needing++; totalChars += chars * missing; }
    console.log(`  ${String(p.slug).padEnd(34)} ${String(p.status).padEnd(10)} ${String(segs.length).padStart(5)}  ${done.length}/8${done.length ? ' (' + done.join(',') + ')' : ''}`);
  }

  console.log(`\n  ${needing} published post(s) still need work`);
  console.log(`  ~${Math.round(totalChars / 5).toLocaleString()} words of translation remaining\n`);
  await mongoose.disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
