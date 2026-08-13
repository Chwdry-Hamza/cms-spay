/**
 * Retires the legal pages that now live on the issuer's site. Run once per
 * environment — dev and production have separate databases.
 *
 * The code changes (routes, footer defaults, sitemaps, legal copy) ship with a
 * deploy, but three things live in the database and a deploy will not touch
 * them:
 *
 *   1. the CMS Page record — left behind it reappears in the footer as an
 *      auto-listed page, since the slug is no longer in STATIC_ROUTES
 *   2. the homepage's saved `sections.footer.links`, which OVERRIDE the code
 *      defaults (the website also rewrites these at render time via
 *      lib/retired-legal-links.ts, but the stored value should be correct too)
 *   3. a 301 to the new external home, so the URLs Google already indexed do
 *      not start returning 404
 *
 *   npx tsx src/scripts/retire-legal-pages.ts --dry-run   # show, change nothing
 *   npx tsx src/scripts/retire-legal-pages.ts             # apply
 *   MONGODB_URI="<prod-uri>" npx tsx src/scripts/retire-legal-pages.ts
 *
 * Safe to re-run. Run it with --dry-run first against production.
 */
import mongoose from 'mongoose';
import { connectDB } from '../db/connection';
import { Page } from '../models/Page';
import { Redirect } from '../models/Redirect';
import { logger } from '../utils/logger';

/** Retired path → where it lives now. Mirrors spay-website/src/lib/retired-legal-links.ts. */
const RETIRED: Record<string, string> = {
  '/prohibited-activities': 'https://legal.raincards.xyz/legal/prohibitions',
  '/e-sign-consent': 'https://legal.raincards.xyz/legal/electronic-communications-notice',
};

const DRY = process.argv.includes('--dry-run');

async function main() {
  await connectDB();
  if (DRY) logger.warn('[retire] DRY RUN — reporting only, nothing will be written');

  for (const [slug, target] of Object.entries(RETIRED)) {
    // 1. the page itself
    const page = await Page.findOne({ slug }).lean();
    if (!page) {
      logger.info(`[retire] ${slug}: no page record (already gone)`);
    } else if (DRY) {
      logger.info(`[retire] ${slug}: WOULD DELETE page "${(page as any).title}"`);
    } else {
      await Page.deleteOne({ slug });
      logger.info(`[retire] ${slug}: page deleted ("${(page as any).title}")`);
    }

    // 3. the redirect
    const existing = await Redirect.findOne({ from: slug }).lean();
    if ((existing as any)?.to === target) {
      logger.info(`[retire] ${slug}: redirect already correct`);
    } else if (DRY) {
      logger.info(`[retire] ${slug}: WOULD ${existing ? 'UPDATE' : 'ADD'} redirect -> ${target}`);
    } else {
      await Redirect.findOneAndUpdate(
        { from: slug },
        { $set: { from: slug, to: target } },
        { upsert: true },
      );
      logger.info(`[retire] ${slug}: redirect ${existing ? 'updated' : 'added'} -> ${target}`);
    }
  }

  // 2. the saved footer links — point any retired path at its new home
  const home: any = await Page.findOne({ slug: '/' }).lean();
  const links = home?.sections?.footer?.links;
  if (Array.isArray(links)) {
    let changed = false;
    const next = links.map((l: any) => {
      const to = RETIRED[String(l?.href ?? '').replace(/\/+$/, '') || '/'];
      if (!to || l.href === to) return l;
      changed = true;
      logger.info(`[retire] footer "${l.label}": ${DRY ? 'WOULD REWRITE ' : ''}${l.href} -> ${to}`);
      return { ...l, href: to };
    });
    if (changed && !DRY) {
      await Page.updateOne({ slug: '/' }, { $set: { 'sections.footer.links': next } });
      logger.info('[retire] footer links updated');
    } else if (changed) {
      logger.info('[retire] footer links: would update (dry run)');
    } else {
      logger.info('[retire] footer links: already clean');
    }
  } else {
    logger.info('[retire] footer links: none saved (code defaults in use)');
  }

  await mongoose.connection.close();
}

main().catch((err) => {
  logger.error(err, '[retire] failed');
  process.exit(1);
});
