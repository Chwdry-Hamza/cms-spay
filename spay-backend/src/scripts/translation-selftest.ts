/**
 * Self-test for the translation primitives.
 *
 * Everything here runs offline: no API key, no network, no database writes.
 * It exercises the two pieces that decide whether a translation is correct —
 * segment extraction/reassembly, and the quality gates — against a real post
 * pulled from the CMS plus hand-built cases for each failure mode.
 *
 *   npm run translation:selftest
 */
import mongoose from 'mongoose';

import { env } from '../config/env';
import { localeDef } from '../config/locales';
import { Post } from '../models/Post';
import { checkSegment, failures, passed } from '../services/translation/checks';
import {
  applySegments,
  collectSegments,
  isTranslatable,
  segmentHash,
  type TranslatablePost,
} from '../services/translation/segments';

let failed = 0;

function check(name: string, ok: boolean, detail = ''): void {
  if (ok) {
    console.log(`  \x1b[32m✓\x1b[0m ${name}`);
  } else {
    failed++;
    console.log(`  \x1b[31m✗ ${name}\x1b[0m${detail ? ` — ${detail}` : ''}`);
  }
}

function section(title: string): void {
  console.log(`\n\x1b[1m${title}\x1b[0m`);
}

/** A post shaped like the real thing, with every trap the walker must handle. */
const FIXTURE: TranslatablePost = {
  title: 'Spend USDC anywhere Visa is accepted',
  excerpt: 'Top up from your balance and pay in dollars.',
  categoryName: 'Guides',
  seo: {
    // Deliberately identical to `title` — must collapse to ONE segment.
    title: 'Spend USDC anywhere Visa is accepted',
    description: 'A $9.99 one-time fee covers the Platinum card.',
    og: { title: 'Open Graph heading', description: '' },
    twitter: { title: '', description: '' },
  },
  content: {
    type: 'doc',
    content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'Your card settles in US dollars.' }] },
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Read the ' },
          { type: 'text', marks: [{ type: 'link', attrs: { href: '/card/' } }], text: 'card terms' },
          { type: 'text', text: ' before you apply.' },
        ],
      },
      // Must be skipped — translating an identifier would break the sample.
      { type: 'codeBlock', content: [{ type: 'text', text: 'const rate = 1.5;' }] },
      // Not prose: no letters, so not worth an API call.
      { type: 'paragraph', content: [{ type: 'text', text: '·' }] },
      {
        type: 'bulletList',
        content: [{
          type: 'listItem',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Nested list text' }] }],
        }],
      },
      { type: 'image', attrs: { src: '/x.png', alt: 'not translated by design' } },
    ],
  },
};

async function main(): Promise<void> {
  // ── Extraction ──────────────────────────────────────────────────────
  section('Segment extraction');

  const segs = collectSegments(FIXTURE);
  const texts = segs.map((s) => s.text);

  check('finds the title', texts.includes('Spend USDC anywhere Visa is accepted'));
  check('finds the excerpt', texts.includes('Top up from your balance and pay in dollars.'));
  // Deliberately NOT collected: `categoryName` is a denormalised copy of the
  // category's name, and translating it per post gave the same category two
  // different names in two articles. The category owns its name.
  check('does NOT collect a post\'s categoryName', !texts.includes('Guides'));
  check('finds nested SEO fields', texts.includes('Open Graph heading'));
  check('finds body paragraphs', texts.includes('Your card settles in US dollars.'));
  check('finds text inside a link mark', texts.includes('card terms'));
  check('finds text nested two levels into a list', texts.includes('Nested list text'));
  check('skips code blocks', !texts.includes('const rate = 1.5;'));
  check('skips punctuation-only strings', !texts.includes('·'));
  check('skips empty strings', !texts.includes(''));
  check(
    'de-duplicates title and seo.title into one segment',
    texts.filter((t) => t === 'Spend USDC anywhere Visa is accepted').length === 1,
  );
  check('hashes are unique', new Set(segs.map((s) => s.h)).size === segs.length);
  check('hash is stable across calls', segs[0].h === segmentHash(segs[0].text));

  // ── Reassembly ──────────────────────────────────────────────────────
  section('Reassembly');

  const upper = new Map(segs.map((s) => [s.h, s.text.toUpperCase()]));
  const { post: out, translatedStrings, totalStrings } = applySegments(FIXTURE, upper);

  // Occurrences, not distinct segments: `title` and `seo.title` hold the same
  // sentence, so the fixture's 10 segments render as 11 strings.
  check('every string occurrence applied', translatedStrings === totalStrings,
    `${translatedStrings}/${totalStrings}`);
  check('occurrences exceed distinct segments where text repeats',
    totalStrings === segs.length + 1, `${totalStrings} vs ${segs.length} segments`);
  check('title replaced', out.title === 'SPEND USDC ANYWHERE VISA IS ACCEPTED');
  check('seo.title replaced from the shared segment',
    (out.seo as any).title === 'SPEND USDC ANYWHERE VISA IS ACCEPTED');
  check('link text replaced',
    (out.content as any).content[1].content[1].text === 'CARD TERMS');
  check('link href untouched',
    (out.content as any).content[1].content[1].marks[0].attrs.href === '/card/');
  check('code block untouched',
    (out.content as any).content[2].content[0].text === 'const rate = 1.5;');
  check('image attrs untouched',
    (out.content as any).content[5].attrs.src === '/x.png');
  check('source object not mutated',
    FIXTURE.title === 'Spend USDC anywhere Visa is accepted');
  check('structure identical to source',
    JSON.stringify(shape(FIXTURE.content)) === JSON.stringify(shape(out.content)));

  // Partial translation must degrade, not corrupt.
  const partial = new Map([[segs[0].h, 'ONLY ONE']]);
  const { translatedStrings: n, post: half } = applySegments(FIXTURE, partial);
  // The one translated segment is the shared title, rendered in two places.
  check('partial translation reports its coverage', n === 2, `got ${n}`);
  check('untranslated strings keep their English',
    (half.content as any).content[0].content[0].text === 'Your card settles in US dollars.');
  check('untranslated occurrences still counted in the total',
    totalStrings > 0 && n < totalStrings);

  // Class instances must survive. A lean Mongo document carries ObjectIds for
  // `_id`, `category` and `coverMedia`; deep-cloning the whole post turned each
  // into a plain `{buffer: …}` object, which stringifies to "[object Object]"
  // and broke React keys on the translated blog index.
  class FakeObjectId {
    constructor(private readonly hex: string) {}
    toString() { return this.hex; }
    toJSON() { return this.hex; }
  }
  const oid = new FakeObjectId('6a984ab8075ade6cca708dc1');
  const withRefs: TranslatablePost = {
    ...FIXTURE,
    _id: oid,
    publishedAt: new Date('2026-01-02T03:04:05Z'),
    category: { _id: oid, name: 'Guides' },
  };
  const { post: kept } = applySegments(withRefs, upper);
  check('_id survives as the same instance', kept._id === oid);
  check('_id still stringifies to its hex', String(kept._id) === '6a984ab8075ade6cca708dc1');
  check('populated refs survive', (kept.category as any)._id === oid);
  check('dates survive as Date', kept.publishedAt instanceof Date);

  // Reordering must not invalidate anything — the whole point of hashing.
  const reordered = structuredClone(FIXTURE);
  const body = (reordered.content as any).content;
  body.unshift(body.splice(4, 1)[0]);
  const reorderedHashes = new Set(collectSegments(reordered).map((s) => s.h));
  check('reordering a paragraph changes no hash',
    segs.every((s) => reorderedHashes.has(s.h)));

  // ── Categories ──────────────────────────────────────────────────────
  section('Categories');

  const CATEGORY: TranslatablePost = {
    name: 'Guides',
    description: 'How-to articles about the card.',
    content: 'Longer blurb shown on the landing page.',
    seo: { title: 'Guides — SPay', description: 'Every guide in one place.' },
    // A category has no Tiptap body; this must be ignored rather than walked.
    posts: [{ title: 'not part of the category' }],
  };

  const catSegs = collectSegments(CATEGORY, 'category');
  const catTexts = catSegs.map((s) => s.text);
  check('collects the category name', catTexts.includes('Guides'));
  check('collects the description', catTexts.includes('How-to articles about the card.'));
  check('collects the landing copy', catTexts.includes('Longer blurb shown on the landing page.'));
  check('collects category SEO', catTexts.includes('Guides — SPay'));
  check('ignores unrelated nested data', !catTexts.includes('not part of the category'));

  const catMap = new Map(catSegs.map((s) => [s.h, s.text.toUpperCase()]));
  const { post: catOut } = applySegments(CATEGORY, catMap, 'category');
  check('applies the category name', catOut.name === 'GUIDES');
  check('applies category SEO', (catOut.seo as any).title === 'GUIDES — SPAY');
  check('leaves unrelated data alone',
    (catOut.posts as any)[0].title === 'not part of the category');

  // A post and a category that share a string share its hash, so the same
  // English word cannot end up with two different translations.
  check('the same English text hashes the same in both kinds',
    catSegs.find((s) => s.text === 'Guides')?.h === segmentHash('Guides'));

  // ── Pages ───────────────────────────────────────────────────────────
  section('Pages');

  // Shaped like the real `sections`: every trap the walker has to respect.
  const PAGE: TranslatablePost = {
    sections: {
      home: {
        hero: {
          title: 'Crypto wallet and a USD Visa card',
          primary: { label: 'Get the SPay app', href: 'https://apps.apple.com/x' },
          secondary: { label: 'Compare card plans', href: '#plans' },
          image: { src: '/site/spay-hero-card.png', alt: 'SPay Visa card' },
          chat: { messages: [{ from: 'customer', text: 'My card was declined.' }] },
        },
        wallet: { tokens: ['USDT', 'USDC', 'Ethereum · Tron'] },
        plans: {
          tiers: [{
            id: 'platinum',
            n: '01',
            name: 'Platinum',
            price: '$9.99',
            priceNote: 'One-time fee',
            badge: '',
            features: ['Purchase Protection up to $10,000'],
            ctaLabel: 'Get Started',
            ctaHref: 'https://apps.apple.com/x',
          }],
        },
        details: { cards: [{ value: 'support@spay.finance', body: 'Replies within 24 hours.' }] },
        blogs: { allHref: '/blog/', allLabel: 'All articles' },
        theme: { color: '#118EA3' },
      },
    },
  };

  const pageSegs = collectSegments(PAGE, 'page');
  const pt = pageSegs.map((s) => s.text);

  check('collects a heading', pt.includes('Crypto wallet and a USD Visa card'));
  check('collects a button label', pt.includes('Get the SPay app'));
  check('collects image alt text', pt.includes('SPay Visa card'));
  check('collects a chat message', pt.includes('My card was declined.'));
  check('collects an array of features',
    pt.includes('Purchase Protection up to $10,000'));

  check('skips href', !pt.some((t) => t.includes('apps.apple.com')));
  check('skips a hash link', !pt.includes('#plans'));
  check('skips ctaHref', !pt.some((t) => t.startsWith('https://')));
  check('skips an image path', !pt.includes('/site/spay-hero-card.png'));
  check('skips an anchor id', !pt.includes('platinum'));
  check('skips a chat role', !pt.includes('customer'));
  check('skips a colour token', !pt.includes('#118EA3'));
  check('skips a bare email', !pt.includes('support@spay.finance'));
  check('skips a number-only value', !pt.includes('01') && !pt.includes('$9.99'));
  check('skips an empty string', !pt.includes(''));

  const pageMap = new Map(pageSegs.map((s) => [s.h, s.text.toUpperCase()]));
  const { post: pageOut } = applySegments(PAGE, pageMap, 'page');
  const home = (pageOut.sections as any).home;

  check('applies to a heading', home.hero.title === 'CRYPTO WALLET AND A USD VISA CARD');
  check('applies inside an array', home.plans.tiers[0].features[0] === 'PURCHASE PROTECTION UP TO $10,000');
  check('applies to a chat message', home.hero.chat.messages[0].text === 'MY CARD WAS DECLINED.');
  check('leaves href untouched', home.hero.primary.href === 'https://apps.apple.com/x');
  check('leaves the image path untouched', home.hero.image.src === '/site/spay-hero-card.png');
  check('leaves the anchor id untouched', home.plans.tiers[0].id === 'platinum');
  check('leaves the chat role untouched', home.hero.chat.messages[0].from === 'customer');
  check('leaves the colour untouched', home.theme.color === '#118EA3');
  check('leaves the email untouched', home.details.cards[0].value === 'support@spay.finance');
  check('leaves the price untouched', home.plans.tiers[0].price === '$9.99');
  check('source sections not mutated',
    (PAGE.sections as any).home.hero.title === 'Crypto wallet and a USD Visa card');

  // ── Quality gates ───────────────────────────────────────────────────
  section('Quality gates');

  const ur = localeDef('ur')!;
  const de = localeDef('de')!;

  const good = checkSegment(
    'Spend USDC anywhere Visa is accepted.',
    'جہاں بھی Visa قبول کی جاتی ہے وہاں USDC خرچ کریں۔',
    ur,
  );
  check('accepts a good Urdu translation', passed(good),
    failures(good).map((f) => f.detail).join('; '));

  const untouched = checkSegment(
    'Spend USDC anywhere Visa is accepted.',
    'Spend USDC anywhere Visa is accepted.',
    ur,
  );
  check('rejects English returned unchanged',
    failures(untouched).some((f) => f.id === 'changed'));
  check('flags the missing Urdu script',
    failures(untouched).some((f) => f.id === 'script'));

  const lostBrand = checkSegment(
    'Spend USDC anywhere Visa is accepted.',
    'جہاں بھی ویزا قبول کی جاتی ہے وہاں یو ایس ڈی سی خرچ کریں۔',
    ur,
  );
  check('rejects a transliterated brand name',
    failures(lostBrand).some((f) => f.id === 'glossary'),
    JSON.stringify(failures(lostBrand)));

  const badNumber = checkSegment(
    'The Platinum card costs $9.99 with a 1.5% return.',
    'Die Platinum Karte kostet 12,99 $ mit 1,5 % Rückvergütung.',
    de,
  );
  check('rejects a changed price',
    failures(badNumber).some((f) => f.id === 'numbers'),
    JSON.stringify(failures(badNumber)));

  const okNumberFormat = checkSegment(
    'The Platinum card costs $9.99 today.',
    'Die Platinum Karte kostet heute 9,99 $.',
    de,
  );
  check('accepts a localised decimal separator', passed(okNumberFormat),
    failures(okNumberFormat).map((f) => f.detail).join('; '));

  const badUrl = checkSegment(
    'Read more at https://spay.finance/card/ today.',
    'Lesen Sie mehr unter https://spay.finance/karte/ heute.',
    de,
  );
  check('rejects an altered URL', failures(badUrl).some((f) => f.id === 'urls'));

  const chatty = checkSegment(
    'Spend USDC anywhere Visa is accepted.',
    'Sure, here is the translation: جہاں بھی Visa قبول کی جاتی ہے وہاں USDC خرچ کریں۔',
    ur,
  );
  check('rejects a conversational preamble',
    failures(chatty).some((f) => f.id === 'no-preamble'));

  const truncated = checkSegment(
    'Your SPay balance is held in USDT and USDC, stablecoins pegged to the US dollar, '
      + 'so one token always aims to stay worth one dollar in every market.',
    'رصيدك بعملة USDT.',
    ur,
  );
  check('rejects a translation that lost most of the content',
    failures(truncated).some((f) => f.id === 'length'));

  // Arabic and Urdu attach the conjunction "و" straight onto the next word, so
  // a correct list has no space before the Latin ticker. This used to be
  // rejected as a lost glossary term — four good Arabic segments fell back to
  // English because of it.
  const ar = localeDef('ar')!;
  const wawAttached = checkSegment(
    'USDT on TRC-20 and ERC-20, USDC, ETH and TRX.',
    'USDT على TRC-20 وERC-20، وUSDC، وETH وTRX.',
    ar,
  );
  check('accepts a Latin term the Arabic conjunction attaches to', passed(wawAttached),
    failures(wawAttached).map((f) => f.detail).join('; '));

  const transliterated = checkSegment(
    'Spend USDC anywhere Visa is accepted.',
    'أنفق يو إس دي سي في أي مكان تُقبل فيه فيزا.',
    ar,
  );
  check('still rejects a genuinely transliterated term',
    failures(transliterated).some((f) => f.id === 'glossary'));

  // The script-change rule must not turn into "anything goes".
  const glued = checkSegment('Hold USDC in the app.', 'Halte USDCX in der App.', de);
  check('still rejects a term glued to same-script letters',
    failures(glued).some((f) => f.id === 'glossary'));

  const wrongNumber = checkSegment('Use ERC-20 for this.', 'Nutze ERC-205 dafür.', de);
  check('still rejects a term glued to extra digits',
    failures(wrongNumber).some((f) => f.id === 'glossary'));

  const glossaryOnly = checkSegment('Platinum', 'Platinum', de);
  check('accepts a glossary-only segment returned unchanged', passed(glossaryOnly),
    failures(glossaryOnly).map((f) => f.detail).join('; '));

  const empty = checkSegment('Some English prose here.', '   ', de);
  check('rejects an empty translation', failures(empty).some((f) => f.id === 'non-empty'));

  // ── A string that is only a glossary term is not translatable ───────
  section('Glossary terms are not sent');

  check('a bare glossary term is not collected',
    !isTranslatable('Platinum') && !isTranslatable('USDC') && !isTranslatable('App Store'));
  check('a glossary term inside a sentence still travels with it',
    isTranslatable('Hold USDC and spend it anywhere Visa is accepted'));
  check('a lower-case look-alike is still prose', isTranslatable('platinum'));
  check('the language switcher labels are held back',
    !isTranslatable('Deutsch') && !isTranslatable('Türkçe') && !isTranslatable('اردو'));

  // ── A page is collected from what the website posted ────────────────
  section('A page translates the website\'s rendered English');

  const page: TranslatablePost = {
    title: 'Card',
    sections: { hero: { title: 'An override an editor saved' } },
    translationSource: [
      'Three virtual Visa cards, issued in minutes',
      'An override an editor saved',
      'Platinum',
      'https://apps.apple.com/x',
    ],
  };
  const pageTexts = collectSegments(page, 'page').map((seg) => seg.text);

  check('collects the list the website posted',
    pageTexts.includes('Three virtual Visa cards, issued in minutes'));
  check('the editor override arrives through that list',
    pageTexts.includes('An override an editor saved'));
  check('drops a bare glossary term', !pageTexts.includes('Platinum'));
  check('drops a bare URL', !pageTexts.includes('https://apps.apple.com/x'));
  check('still collects the page title', pageTexts.includes('Card'));

  const noSource: TranslatablePost = { ...page, translationSource: [] };
  check('falls back to walking sections when no source was posted',
    collectSegments(noSource, 'page').map((seg) => seg.text)
      .includes('An override an editor saved'));

  // ── A page's JSON-LD is translated with it ──────────────────────────
  section('Structured data');

  const withSchema: TranslatablePost = {
    title: 'Card',
    translationSource: ['Three virtual Visa cards'],
    structuredData: {
      type: 'faq',
      faq: [{ q: 'How is the card funded?', a: 'From your USDC balance.' }],
      service: {
        name: 'SPay Card', description: 'A dollar card for stablecoins',
        serviceType: 'Financial service', areaServed: 'United Arab Emirates',
        priceRange: '$9.99',
      },
      customJsonLd: '{"@type":"WebSite","name":"SPay"}',
    },
  };
  const schemaTexts = collectSegments(withSchema, 'page').map((seg) => seg.text);

  check('an FAQ question is collected', schemaTexts.includes('How is the card funded?'));
  check('and its answer', schemaTexts.includes('From your USDC balance.'));
  check('a Service description is collected',
    schemaTexts.includes('A dollar card for stablecoins'));
  check('so is what it serves', schemaTexts.includes('United Arab Emirates'));
  check('the price range is left alone', !schemaTexts.includes('$9.99'));
  check('raw JSON-LD is never touched',
    !schemaTexts.some((t) => t.includes('@type')));
  check('the node type is not prose', !schemaTexts.includes('faq'));

  const applied = applySegments(
    withSchema,
    new Map([[segmentHash('How is the card funded?'), 'کارڈ میں رقم کیسے آتی ہے؟']]),
    'page',
  ).post;
  check('the translation is written back into the JSON-LD',
    (applied.structuredData as any).faq[0].q === 'کارڈ میں رقم کیسے آتی ہے؟');
  check('applying does not mutate the original',
    (withSchema.structuredData as any).faq[0].q === 'How is the card funded?');

  // ── A number may be spelled out; it may not change ──────────────────
  section('Numbers');

  const numOk = (src: string, out: string, loc = ar) =>
    !failures(checkSegment(src, out, loc)).some((f) => f.id === 'numbers');

  // What actually happened: the model wrote the number as an Arabic word, the
  // check called it a dropped number, and a 36-segment article shipped at 35.
  check('a number written out as a word is accepted',
    numOk('collective nouns Year 6', 'أسماء الجمع - الصف السادس'));
  check('so is a spelled-out count',
    numOk('up to 5 cards', 'ما يصل إلى خمس بطاقات'));
  check('and in a left-to-right language too',
    numOk('3 minutes', 'trois minutes', localeDef('fr')!));

  check('a number that CHANGES is still rejected',
    !numOk('up to 5 cards', 'ما يصل إلى 3 بطاقات'));
  check('a price losing its digits is rejected',
    !numOk('It costs $9.99', 'إنها تكلف تسعة دولارات'));
  check('a price changing is rejected',
    !numOk('It costs $9.99', 'إنها تكلف 99 دولارًا'));
  check('a percentage losing its digits is rejected',
    !numOk('Earn 3% back', 'اربح نسبة مئوية'));

  check('a price kept, reordered, is accepted',
    numOk('It costs $9.99 today', 'تكلفة 9.99 $ اليوم'));
  check('Arabic-Indic digits still count as the same number',
    numOk('up to 5 cards', 'ما يصل إلى ٥ بطاقات'));
  check('German decimal punctuation is accepted',
    numOk('It costs $9.99', 'Es kostet 9,99 $', localeDef('de')!));
  check('a year is allowed to be spelled out',
    numOk('since 2019 we have', 'منذ عام ٢٠١٩ لدينا'));

  // ── Against real CMS content ────────────────────────────────────────
  section('Against real CMS content');

  await mongoose.connect(env.MONGODB_URI);
  const real = await Post.findOne({ status: 'published' }).lean();

  if (!real) {
    check('a published post exists to test against', false, 'none found');
  } else {
    const realSegs = collectSegments(real as TranslatablePost);
    const chars = realSegs.reduce((n, s) => n + s.text.length, 0);
    console.log(`  post "${real.slug}" → ${realSegs.length} segments, ${chars} chars`);

    check('extracts segments from a real post', realSegs.length > 0);
    check('no segment is blank', realSegs.every((s) => s.text.trim().length > 0));

    const identity = new Map(realSegs.map((s) => [s.h, s.text]));
    const { post: rebuilt } = applySegments(real as TranslatablePost, identity);
    check('identity round-trip is lossless',
      JSON.stringify(rebuilt.content) === JSON.stringify(real.content));
    check('identity round-trip preserves the title', rebuilt.title === real.title);
  }

  await mongoose.disconnect();

  console.log(
    failed === 0
      ? '\n\x1b[32mAll checks passed.\x1b[0m\n'
      : `\n\x1b[31m${failed} check(s) failed.\x1b[0m\n`,
  );
  process.exit(failed === 0 ? 0 : 1);
}

/** Node types and nesting only — what must be identical after translation. */
function shape(node: any): unknown {
  if (Array.isArray(node)) return node.map(shape);
  if (node && typeof node === 'object') {
    return { type: node.type, content: node.content ? shape(node.content) : undefined };
  }
  return null;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
