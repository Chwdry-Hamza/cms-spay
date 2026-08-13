/**
 * Points the homepage's app-store buttons at the current SPay apps.
 *
 * The hero / join-us / bottom-nav CTA URLs and the footer's two store links
 * are CMS-editable, so they live in the homepage's saved `sections` and
 * OVERRIDE the defaults in homeContent.ts. Shipping the code change alone
 * leaves the live buttons pointing at the old app — this rewrites the stored
 * values to match.
 *
 * Run once per environment (dev and production have separate databases):
 *
 *   npx tsx src/scripts/update-app-store-links.ts
 *   MONGODB_URI="<prod-uri>" npx tsx src/scripts/update-app-store-links.ts
 *
 * Safe to re-run — it prints what it changed and skips fields already correct.
 */
import mongoose from 'mongoose';
import { connectDB } from '../db/connection';
import { Page } from '../models/Page';
import { logger } from '../utils/logger';

const APP_STORE_URL = 'https://apps.apple.com/us/app/spay/id6762744741';
const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.spay.wallet&hl=en';

/**
 * Apple for every single-button CTA — those buttons pick the right store per
 * device at runtime, using this as the Apple side (see lib/appStore.ts on the
 * website). The footer shows both stores side by side, so it keeps both.
 */
const TARGETS: { path: string; url: string }[] = [
  { path: 'sections.hero.ctaUrl', url: APP_STORE_URL },
  { path: 'sections.joinUs.ctaUrl', url: APP_STORE_URL },
  { path: 'sections.bottomNav.ctaUrl', url: APP_STORE_URL },
  { path: 'sections.footer.appStoreUrl', url: APP_STORE_URL },
  { path: 'sections.footer.playStoreUrl', url: PLAY_STORE_URL },
];

function readPath(obj: unknown, path: string): unknown {
  return path.split('.').reduce<any>((acc, key) => (acc == null ? acc : acc[key]), obj);
}

async function main() {
  await connectDB();

  const home = await Page.findOne({ slug: '/' }).lean();
  if (!home) {
    logger.warn('[store-links] no homepage record — nothing to update');
    await mongoose.connection.close();
    return;
  }

  const set: Record<string, string> = {};
  for (const { path, url } of TARGETS) {
    const current = readPath(home, path);
    if (current === url) {
      logger.info(`[store-links] ${path}: already correct`);
      continue;
    }
    logger.info(`[store-links] ${path}: ${String(current ?? '(unset)')} -> ${url}`);
    set[path] = url;
  }

  if (!Object.keys(set).length) {
    logger.info('[store-links] nothing to change');
  } else {
    await Page.updateOne({ slug: '/' }, { $set: set });
    logger.info(`[store-links] updated ${Object.keys(set).length} field(s)`);
  }

  await mongoose.connection.close();
}

main().catch((err) => {
  logger.error(err, '[store-links] failed');
  process.exit(1);
});
