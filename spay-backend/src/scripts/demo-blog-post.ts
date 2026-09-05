/**
 * Creates a showcase blog post that exercises every part of the website's blog
 * template — hero + caption, byline, table of contents, headings, lists,
 * table, links, FAQ accordion, tags and related posts.
 *
 * Everything it writes is slug-prefixed `demo-` (plus the `demo-showcase`
 * category), so the whole set can be removed again in one command.
 *
 *   npx tsx src/scripts/demo-blog-post.ts            # create / update
 *   npx tsx src/scripts/demo-blog-post.ts --remove   # delete it all again
 *
 * Re-running is safe: every write is an upsert keyed on slug.
 */
import mongoose from 'mongoose';
import { connectDB } from '../db/connection';
import { Post } from '../models/Post';
import { Category } from '../models/Category';
import { Media } from '../models/Media';
import { logger } from '../utils/logger';

// ─── Tiptap helpers (mirrors what the CMS editor produces) ─────────

const text = (t: string) => ({ type: 'text', text: t });
const bold = (t: string) => ({ type: 'text', marks: [{ type: 'bold' }], text: t });
const link = (t: string, href: string) => ({
  type: 'text',
  marks: [{ type: 'link', attrs: { href, target: href.startsWith('http') ? '_blank' : null } }],
  text: t,
});
const para = (...kids: unknown[]) => ({ type: 'paragraph', content: kids });
const p = (t: string) => para(text(t));
const h = (level: number, t: string) => ({ type: 'heading', attrs: { level }, content: [text(t)] });
const item = (...kids: unknown[]) => ({ type: 'listItem', content: [para(...kids)] });
const bullets = (...items: unknown[]) => ({ type: 'bulletList', content: items });
const numbered = (...items: unknown[]) => ({ type: 'orderedList', attrs: { start: 1 }, content: items });
const th = (t: string) => ({ type: 'tableHeader', content: [p(t)] });
const td = (t: string) => ({ type: 'tableCell', content: [p(t)] });
const row = (...cells: unknown[]) => ({ type: 'tableRow', content: cells });
const table = (...rows: unknown[]) => ({ type: 'table', content: rows });

// ─── Content blocks (see schemas/content.schema.ts) ────────────────

const callout = (...kids: unknown[]) => ({ type: 'callout', content: [para(...kids)] });
const image = (src: string, alt: string, caption: string, width: number, height: number) => ({
  type: 'image',
  attrs: { src, alt, caption, width, height },
});
const block = (kind: string, fields: Record<string, string>, items: Record<string, string>[]) => ({
  type: 'spayBlock',
  attrs: { kind, data: { fields, items } },
});

// ─── The showcase post ─────────────────────────────────────────────

const CATEGORY = {
  slug: 'demo-showcase',
  name: 'Demo Showcase',
  color: '#46F1C5',
  description: 'Temporary category holding the blog-template demo posts.',
};

const COVER = {
  name: 'Crypto card hero',
  filename: 'demo-crypto-hero.jpeg',
  // Served from spay-website/public — no external request, so the hero renders
  // even with no internet.
  url: '/crypto.jpeg',
  type: 'image' as const,
  mime: 'image/jpeg',
  size: 88077,
  alt: 'A crypto wallet app and payment card side by side',
};

const CONTENT = {
  type: 'doc',
  content: [
    p('A crypto wallet with a card lets you hold, send and spend stablecoins from a single app. This post exists to show every part of the blog template at once — so if you can see a table of contents on the left, a caption under the image, and an FAQ near the bottom, everything is wired up correctly.'),

    // Placement 'header' — renders above the byline, not here. The second rail
    // further down uses 'body' so both paths are exercised on one page.
    block('flow', { placement: 'header' }, [
      { label: 'Hold', href: '#what-a-wallet-with-a-card-actually-is' },
      { label: 'Send', href: '' },
      { label: 'Spend', href: '#how-conversion-works-at-checkout' },
    ]),

    h(2, 'What a wallet with a card actually is'),
    p('Two products in one. A self-custody wallet, where the keys stay on your device, and a payment card that converts your balance at the moment you pay. The merchant is settled in local currency, so acceptance is identical to any other card.'),
    bullets(
      item(bold('Hold'), text(' — USDT on TRC-20 and ERC-20, USDC, ETH and TRX.')),
      item(bold('Send'), text(' — transfers settle in seconds, not business days.')),
      item(bold('Spend'), text(' — anywhere cards are accepted, online or in store.')),
    ),

    callout(
      bold('Self-custody means you hold the keys. '),
      text('The provider cannot move, freeze or lend your balance — and cannot restore it either if you lose your recovery phrase.'),
    ),

    h(2, 'Which assets you can hold'),
    p('The stablecoins suit everyday balances; ETH and TRX serve users already active on those networks.'),
    block('assets', {}, [
      { symbol: 'USDT', network: 'TRC-20 / ERC-20', note: 'Everyday balance and card top-ups' },
      { symbol: 'USDC', network: 'ERC-20', note: 'Savings and larger transfers' },
      { symbol: 'ETH', network: 'ERC-20', note: 'On-chain activity and gas' },
      { symbol: 'TRX', network: 'TRON', note: 'Low-cost network fees' },
    ]),

    h(2, 'How conversion works at checkout'),
    p('Nothing is pre-converted. Your balance stays in crypto until the terminal requests authorisation, and only the amount of that single purchase is converted.'),

    image(
      '/crypto.jpeg',
      'A payment terminal completing a card transaction',
      'Conversion happens at authorisation — the merchant only ever sees a card payment.',
      1200,
      675,
    ),

    h(3, 'Networks and fees'),
    p('TRC-20 transfers cost a fraction of ERC-20 ones, which is why most everyday balances sit there. The table below is here to prove tables render correctly inside the article body.'),
    table(
      row(th('Asset'), th('Network'), th('Typical use')),
      row(td('USDT'), td('TRC-20 / ERC-20'), td('Everyday balance')),
      row(td('USDC'), td('ERC-20'), td('Savings, larger transfers')),
      row(td('ETH'), td('ERC-20'), td('On-chain activity')),
    ),

    h(3, 'Setting it up'),
    p('Four steps from download to first payment. This is the steps block — a timeline, not the plain numbered list further down.'),
    block('steps', {}, [
      { title: 'Download the app', description: 'Available on iOS and Android.' },
      { title: 'Create your wallet', description: 'Write the recovery phrase down and store it offline — it is the only way back in.' },
      { title: 'Fund it', description: 'Send USDT or USDC from an exchange or another wallet.' },
      { title: 'Order the card', description: 'Add it to Apple Pay or Google Pay and start paying.' },
    ]),

    p('And this is an ordinary numbered list for comparison — each item carries a teal 01 / 02 badge rather than a timeline node.'),
    numbered(
      item(text('Download the app and create your wallet.')),
      item(text('Write down your recovery phrase and store it offline.')),
      item(text('Fund the wallet with USDT or USDC.')),
      item(text('Order your card and add it to Apple Pay or Google Pay.')),
    ),

    block(
      'links',
      { title: 'Read next', allLabel: 'All guides', allHref: '/blog' },
      [
        { tag: 'Guide', name: 'Crypto Visa Card in the UAE', description: 'How card settlement works when the merchant is paid in dirhams.', href: '/blog/demo-card-acceptance' },
        { tag: 'Compare', name: 'USDT vs USDC', description: 'Which stablecoin to keep for everyday spending.', href: '/blog/demo-usdt-vs-usdc' },
        { tag: 'Basics', name: 'Self-Custody Explained', description: 'What holding your own keys actually commits you to.', href: '/blog/demo-self-custody-explained' },
      ],
    ),

    h(2, 'Links, bold and inline formatting'),
    para(
      text('This paragraph contains an '),
      link('internal link to the blog index', '/blog'),
      text(', an '),
      link('external link that opens in a new tab', 'https://www.visa.com'),
      text(', and a run of '),
      bold('bold text'),
      text(' — all three should be styled distinctly.'),
    ),

    h(2, 'Is my money safe?'),
    p('Self-custody means the provider cannot move your funds, freeze your balance, or lend it out. It also means recovery is entirely on you: lose the phrase and no support desk can restore access.'),

    // Placement 'body' — this one renders exactly where it sits.
    block('flow', { placement: 'body' }, [
      { label: 'Back up', href: '' },
      { label: 'Verify', href: '' },
      { label: 'Store offline', href: '' },
    ]),

    // Inline FAQ block. The first question is deliberately a duplicate of one
    // in the post's `schema.faq` below, to prove the FAQPage markup dedupes.
    block('faq', { title: 'Questions about fees' }, [
      {
        question: 'Is a crypto wallet with a card self-custody?',
        answer: 'Duplicate of the section FAQ — this copy should be dropped from the FAQPage markup.',
      },
      {
        question: 'Are there fees for converting at checkout?',
        answer: 'A conversion spread applies at the moment of payment. There is no monthly account fee and no charge for holding a balance.',
      },
      {
        question: 'Do network fees apply when I top up?',
        answer: 'Yes — the sending network charges them, not the wallet. TRC-20 transfers cost a fraction of ERC-20 ones, which is why most top-ups use TRON.',
      },
    ]),
  ],
};

const FAQ = [
  {
    q: 'Is a crypto wallet with a card self-custody?',
    a: 'It depends on the provider. Exchange-issued cards usually draw on a custodial balance the platform controls. A self-custody wallet keeps the assets under your own keys, and the card converts them only at the moment you pay.',
  },
  {
    q: 'Can I legally spend crypto in the UAE?',
    a: 'Crypto is not legal tender in the UAE, so merchants are never paid in crypto directly. The card converts your balance to AED at checkout and settles the merchant in dirhams, exactly like a standard card payment.',
  },
  {
    q: 'Which cryptocurrencies can I hold?',
    a: 'USDT on both TRC-20 and ERC-20, USDC on ERC-20, plus ETH and TRX. Stablecoins suit everyday balances, while ETH and TRX serve users active on those networks.',
  },
  {
    q: 'What happens if I lose my phone?',
    a: 'Your funds live on-chain, not on the device. Reinstall the app on a new phone and restore from your recovery phrase, then freeze and reissue the card from inside the app.',
  },
];

const MAIN = {
  slug: 'demo-crypto-wallet-with-a-card',
  title: 'Crypto Wallet With a Card: Hold and Spend in One App',
  excerpt:
    'A crypto wallet with a card lets you hold, send and spend USDT, USDC, ETH and TRX from one app. Here is how self-custody, instant transfers and conversion at checkout fit together.',
  content: CONTENT,
  authorName: 'SPay Editorial',
  tags: ['crypto', 'visa card', 'stablecoins'],
  seo: {
    title: 'Crypto Wallet With a Card: Hold & Spend in One App',
    description:
      'How a self-custody crypto wallet with a payment card works — supported assets, checkout conversion, fees and setup.',
  },
  schema: { type: 'article' as const, faq: FAQ },
};

/** Short siblings so the "Keep reading" section has something to show. */
const SIBLINGS = [
  {
    slug: 'demo-usdt-vs-usdc',
    title: 'USDT vs USDC: Which Stablecoin to Hold',
    excerpt: 'Both track the dollar. They differ on networks, fees and where they are accepted.',
    content: { type: 'doc', content: [p('A short companion post, here so the related-posts row has something to link to.')] },
    authorName: 'SPay Editorial',
    tags: ['stablecoins'],
  },
  {
    slug: 'demo-self-custody-explained',
    title: 'Self-Custody Explained in Plain Language',
    excerpt: 'What it means to hold your own keys, and what you take on when you do.',
    content: { type: 'doc', content: [p('A short companion post, here so the related-posts row has something to link to.')] },
    authorName: 'SPay Editorial',
    tags: ['crypto'],
  },
  {
    slug: 'demo-card-acceptance',
    title: 'Where a Crypto Card Actually Works',
    excerpt: 'Acceptance follows the card network, not the crypto.',
    content: { type: 'doc', content: [p('A short companion post, here so the related-posts row has something to link to.')] },
    authorName: 'SPay Editorial',
    tags: ['visa card'],
  },
];

const ALL_SLUGS = [MAIN.slug, ...SIBLINGS.map((s) => s.slug)];

/** Words / 225, matching the API's own computeReadTime. */
function readTimeOf(content: unknown, excerpt: string): number {
  const walk = (n: any): string =>
    !n ? '' : typeof n.text === 'string' ? n.text : Array.isArray(n.content) ? n.content.map(walk).join(' ') : '';
  const words = `${walk(content)} ${excerpt}`.trim().split(/\s+/).filter(Boolean).length;
  return words ? Math.max(1, Math.round(words / 225)) : 0;
}

async function remove() {
  const posts = await Post.deleteMany({ slug: { $in: ALL_SLUGS } });
  const cat = await Category.deleteOne({ slug: CATEGORY.slug });
  const media = await Media.deleteOne({ filename: COVER.filename });
  logger.info(
    `[demo-blog-post] removed ${posts.deletedCount} post(s), ${cat.deletedCount} category, ${media.deletedCount} media`,
  );
}

async function create() {
  const category = await Category.findOneAndUpdate(
    { slug: CATEGORY.slug },
    { $set: CATEGORY },
    { upsert: true, new: true },
  );

  const cover = await Media.findOneAndUpdate(
    { filename: COVER.filename },
    { $set: COVER },
    { upsert: true, new: true },
  );

  // Stagger the publish dates so "Keep reading" shows a sensible ordering.
  const now = Date.now();
  const day = 86_400_000;

  await Post.findOneAndUpdate(
    { slug: MAIN.slug },
    {
      $set: {
        ...MAIN,
        status: 'published',
        publishedAt: new Date(now - day),
        cover: cover!.url,
        coverMedia: cover!._id,
        category: category!._id,
        categoryName: category!.name,
        readTime: readTimeOf(MAIN.content, MAIN.excerpt),
      },
    },
    { upsert: true, new: true },
  );

  for (const [i, s] of SIBLINGS.entries()) {
    await Post.findOneAndUpdate(
      { slug: s.slug },
      {
        $set: {
          ...s,
          status: 'published',
          publishedAt: new Date(now - day * (i + 8)),
          category: category!._id,
          categoryName: category!.name,
          readTime: readTimeOf(s.content, s.excerpt),
        },
      },
      { upsert: true, new: true },
    );
  }

  logger.info(`[demo-blog-post] created 1 showcase post + ${SIBLINGS.length} siblings`);
  logger.info(`[demo-blog-post] view it at /blog/${MAIN.slug}`);
}

async function main() {
  await connectDB();
  if (process.argv.includes('--remove')) {
    await remove();
  } else {
    await create();
  }
  await mongoose.connection.close();
}

main().catch((err) => {
  logger.error(err, '[demo-blog-post] failed');
  process.exit(1);
});
