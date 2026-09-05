import mongoose from 'mongoose';
import { env } from '../config/env';
import { localeDef } from '../config/locales';
import { Post } from '../models/Post';
import { checkSegment, failures } from '../services/translation/checks';
import { collectSegments, type TranslatablePost } from '../services/translation/segments';

async function main() {
  const [slug, code] = process.argv.slice(2);
  const def = localeDef(code)!;
  await mongoose.connect(env.MONGODB_URI);
  const post = await Post.findOne({ slug }).lean();
  const segs = collectSegments(post as TranslatablePost);
  const entry = (post!.translations ?? []).find((t: any) => t.locale === code) as any;
  const stored = new Map<string, string>((entry?.segments ?? []).map((s: any) => [s.h, s.t]));

  console.log(`\n  ${def.label} — ${segs.length} segments, ${stored.size} stored\n`);
  let missing = 0;
  for (const s of segs) {
    const t = stored.get(s.h);
    if (t) {
      const f = failures(checkSegment(s.text, t, def));
      if (f.length) console.log(`  \x1b[33mSTORED BUT NOW FAILING\x1b[0m ${f.map(x => x.id).join(',')}\n    EN ${s.text.slice(0,90)}`);
      continue;
    }
    missing++;
    console.log(`  \x1b[31mMISSING\x1b[0m  EN: ${s.text.slice(0, 110)}`);
  }
  console.log(`\n  ${missing} segment(s) untranslated → served in English\n`);
  await mongoose.disconnect();
}
main().catch(e => { console.error(e); process.exit(1); });
