import mongoose from 'mongoose';
import { env } from '../config/env';
import { Page } from '../models/Page';

async function main() {
  const slug = process.argv[2] ?? '/contact';
  await mongoose.connect(env.MONGODB_URI);
  const page = await Page.findOne({ slug }).lean();
  if (!page) { console.log(`no page "${slug}"`); return; }

  console.log(`\n  db          : ${env.MONGODB_URI.replace(/\/\/[^@]*@/, '//••••@').replace(/\?.*/, '')}`);
  console.log(`  collection  : pages`);
  console.log(`  _id         : ${page._id}`);
  console.log(`  slug        : ${page.slug}`);
  console.log(`  field       : sections\n`);

  const sections = page.sections as Record<string, unknown> | null;
  if (!sections || !Object.keys(sections).length) {
    console.log('  sections is EMPTY — the page renders entirely from code defaults.\n');
  } else {
    console.log(JSON.stringify(sections, null, 2).split('\n').map(l => '  ' + l).join('\n'));
    console.log();
  }
  await mongoose.disconnect();
}
main().catch(e => { console.error(e); process.exit(1); });
