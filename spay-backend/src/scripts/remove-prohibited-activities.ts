/**
 * Retires the /prohibited-activities page. Run once per environment.
 *
 * The code changes (route, footer defaults, sitemaps, legal copy) ship with a
 * deploy, but three things live in the database and a deploy will not touch
 * them:
 *
 *   1. the CMS Page record — left behind it would reappear in the footer as an
 *      auto-listed page, since the slug is no longer in STATIC_ROUTES
 *   2. the homepage's saved `sections.footer.links` — this OVERRIDES the code
 *      defaults, so the link survives a deploy unless it is removed here
 *   3. a 301 to the new external home, so the URL Google already indexed does
 *      not start returning 404
 *
 *   npx tsx src/scripts/remove-prohibited-activities.ts
 *
 * Safe to re-run.
 */
import mongoose from 'mongoose';
import { connectDB } from '../db/connection';
import { Page } from '../models/Page';
import { Redirect } from '../models/Redirect';
import { logger } from '../utils/logger';

const SLUG = '/prohibited-activities';
const TARGET = 'https://legal.raincards.xyz/legal/prohibitions';

async function main() {
  await connectDB();

  // 1. the page itself
  const removed = await Page.deleteOne({ slug: SLUG });
  logger.info(`[retire] page records deleted: ${removed.deletedCount}`);

  // 2. the saved footer link
  const home: any = await Page.findOne({ slug: '/' }).lean();
  const links = home?.sections?.footer?.links;
  if (Array.isArray(links)) {
    const kept = links.filter((l: any) => l?.href !== SLUG);
    if (kept.length !== links.length) {
      await Page.updateOne({ slug: '/' }, { $set: { 'sections.footer.links': kept } });
      logger.info(`[retire] footer links: ${links.length} -> ${kept.length}`);
    } else {
      logger.info('[retire] footer links: already clean');
    }
  } else {
    logger.info('[retire] footer links: none saved (code defaults in use)');
  }

  // 3. the redirect
  await Redirect.findOneAndUpdate(
    { from: SLUG },
    { $set: { from: SLUG, to: TARGET } },
    { upsert: true },
  );
  logger.info(`[retire] redirect: ${SLUG} -> ${TARGET}`);

  await mongoose.connection.close();
}

main().catch((err) => {
  logger.error(err, '[retire] failed');
  process.exit(1);
});
