/**
 * Homepage (v2) content model.
 *
 * Layout, icons, colours and animation live in the website's components/home-v2;
 * every piece
 * of TEXT and every IMAGE lives here and is CMS-editable. The CMS stores only
 * the overrides under the home Page's `sections` field; these defaults are the
 * canonical copy and the render-time fallback, so the page never breaks when
 * the CMS is empty or unreachable.
 *
 * Section keys are `v2*` so they cannot collide with the v1 homepage keys
 * (hero, features, payment, …) still sitting in the same `sections` blob for
 * the commented-out v1 page. The CMS labels are what an editor actually sees.
 *
 * IMPORTANT: this file is the CMS-side twin of
 * spay-website/src/lib/homeV2Content.ts — the types, defaults and resolver
 * below are a verbatim copy and must stay in sync. The editor SCHEMA at the
 * bottom lives only here.
 *
 * Headings are modelled as three plain fields rather than a rich-text blob:
 *   titleBefore + titleHighlight (painted brand mint) + titleAfter
 * which covers every heading in the design and keeps the editor trivial.
 */

export type Heading = {
  titleBefore: string;
  titleHighlight: string;
  titleAfter: string;
};

/** A bullet: a bold lead-in followed by the rest of the sentence. */
export type Feature = { bold: string; text: string };

/** A callout under a table. */
export type Note = { bold: string; text: string };

export type Shot = { src: string; alt: string };

export type HomeV2Content = {
  v2Hero: Heading & {
    eyebrow: string;
    lede: string;
    ctaLabel: string;
    secondaryLabel: string;
    shotA: Shot;
    shotB: Shot;
  };

  v2Strip: {
    items: { value: string; label: string }[];
  };

  v2Steps: Heading & {
    eyebrow: string;
    intro: string;
    steps: { n: string; title: string; body: string }[];
  };

  v2Wallet: Heading & {
    eyebrow: string;
    intro: string;
    features: Feature[];
    shot: Shot;
    tableCaption: string;
    columns: { token: string; network: string; hold: string; withdraw: string };
    rows: { token: string; network: string; hold: string; withdraw: string }[];
    note: Note;
  };

  v2Card: Heading & {
    eyebrow: string;
    intro: string;
    /** `badge` is optional; `badgeTone` picks the live (mint) or soon (amber) pill. */
    features: (Feature & { badge?: string; badgeTone?: 'live' | 'soon' })[];
    ctaLabel: string;
    secondaryLabel: string;
    shot: Shot;
  };

  v2Pricing: Heading & {
    eyebrow: string;
    intro: string;
    cashbackNote: string;
    tiers: {
      design: string;
      name: string;
      cashback: string;
      cashbackUnit: string;
      flag: string;
      ctaLabel: string;
      fees: { label: string; value: string }[];
      perks: string[];
    }[];
    limitsCaption: string;
    limitsColumns: string[];
    limitsRows: { label: string; platinum: string; signature: string; infinite: string }[];
    note: Note;
  };

  v2Transfers: {
    send: Heading & { eyebrow: string; intro: string; features: Feature[]; shot: Shot };
    rewards: Heading & { eyebrow: string; intro: string; features: Feature[]; shot: Shot };
  };

  v2Security: Heading & {
    eyebrow: string;
    intro: string;
    /** Order matches the six icons in SecuritySection.tsx. */
    cards: { title: string; body: string }[];
    note: Note;
  };

  v2Experience: Heading & {
    eyebrow: string;
    intro: string;
    languages: { label: string; tag: string }[];
    features: Feature[];
    shot: Shot;
  };

  v2Faq: Heading & {
    eyebrow: string;
    items: { q: string; a: string }[];
  };

  v2Finale: Heading & {
    eyebrow: string;
    titleLineTwo: string;
    lede: string;
  };

  v2Risk: {
    /**
     * Each paragraph is: bold lead-in, body text, then an OPTIONAL link and a
     * short tail after it. Modelled as separate fields rather than parsing a
     * marker out of `text`, so an editor rewriting the sentence can never break
     * the link (the pre-CMS version hard-coded it in JSX and it was lost when
     * the copy moved into the CMS).
     */
    paragraphs: {
      bold: string;
      text: string;
      linkLabel: string;
      linkHref: string;
      textAfter: string;
    }[];
  };

  v2Footer: {
    tag: string;
    blurb: string;
    columns: { heading: string; links: { label: string; href: string }[] }[];
    copyright: string;
    disclaimer: string;
  };
};

export const HOME_V2_DEFAULTS: HomeV2Content = {
  v2Hero: {
    eyebrow: 'The Money App',
    titleBefore: 'Crypto Wallet And A ',
    titleHighlight: 'USD Visa Card',
    titleAfter: '',
    lede:
      'Hold USDT, USDC, ETH and TRX across Tron and Ethereum. Your crypto funds a virtual USD Visa card you can create in-app and spend the same day — anywhere Visa is accepted.',
    ctaLabel: 'Get the SPay app',
    secondaryLabel: 'Compare card plans',
    shotA: {
      src: '/home/shot-1.webp',
      alt: 'SPay app My Card screen showing a teal SPay Visa card ending 7363, with Freeze Card, Card Details, Settings and Apple Pay controls',
    },
    shotB: {
      src: '/home/shot-2.webp',
      alt: 'SPay app home screen showing an available balance of $100.50 with Deposit, Rewards and More actions and a Card Funded transaction',
    },
  },

  v2Strip: {
    items: [
      { value: '130M+', label: 'Visa-accepting merchants' },
      { value: 'Apple Pay', label: 'Live in the app today' },
      { value: '9 Languages', label: 'Arabic & Urdu with full RTL' },
      { value: '131', label: 'Display currencies' },
    ],
  },

  v2Steps: {
    eyebrow: 'From download to first payment',
    titleBefore: 'How ',
    titleHighlight: 'SPay',
    titleAfter: ' Works',
    intro:
      'No waiting for plastic and no manual conversion. Deposit crypto, fund your card, spend in USD.',
    steps: [
      {
        n: '01',
        title: 'Create your wallet',
        body: 'Download the app, unlock with Face ID or a 6-digit passcode, and complete verification.',
      },
      {
        n: '02',
        title: 'Deposit crypto',
        body: 'Pick a token and network, then scan or copy your address. USDT, USDC, ETH and TRX are supported.',
      },
      {
        n: '03',
        title: 'Create and fund your card',
        body: 'Issue a virtual Visa card in-app and add funds from your USDC balance. Credit updates in minutes.',
      },
      {
        n: '04',
        title: 'Spend in USD',
        body: 'Pay online, in stores, or through Apple Pay. Merchants are settled in dollars like any other card.',
      },
    ],
  },

  v2Wallet: {
    eyebrow: 'Crypto wallet',
    titleBefore: 'A Multi-Currency ',
    titleHighlight: 'Wallet',
    titleAfter: ', Ready On Day One',
    intro:
      'Every account gets a wallet for the most widely used stablecoins and coins across two networks — each with its own address, balance and live USD value.',
    features: [
      {
        bold: 'Scannable QR plus copyable address.',
        text: 'Pick the token and network, then share your address in a tap.',
      },
      {
        bold: 'Clipboard that clears itself.',
        text: 'A copied address auto-clears, so it cannot be picked up later.',
      },
      {
        bold: 'On-screen network guidance.',
        text: 'Warnings before you receive, so funds land on the right chain.',
      },
      {
        bold: 'Withdraw to any self-custody wallet.',
        text: 'Send USDC out with $10–$500 presets, MAX, and an optional one-time code.',
      },
    ],
    shot: {
      src: '/home/shot-3.webp',
      alt: 'SPay deposit screen with a Select Wallet sheet listing USDT ERC-20, ETH, USDC ERC-20, TRX and USDT TRC-20',
    },
    tableCaption: 'Tokens and networks supported by the SPay wallet',
    columns: {
      token: 'Token',
      network: 'Network',
      hold: 'Hold & receive',
      withdraw: 'Withdraw to external wallet',
    },
    rows: [
      { token: 'USDT', network: 'Tron (TRC-20)', hold: 'Yes', withdraw: 'USDC only' },
      { token: 'USDT', network: 'Ethereum (ERC-20)', hold: 'Yes', withdraw: 'USDC only' },
      { token: 'USDC', network: 'Ethereum (ERC-20)', hold: 'Yes', withdraw: 'Yes, on Base' },
      { token: 'ETH', network: 'Ethereum', hold: 'Yes', withdraw: 'USDC only' },
      { token: 'TRX', network: 'Tron', hold: 'Yes', withdraw: 'USDC only' },
    ],
    note: {
      bold: 'Withdrawals leave on the Base network as USDC.',
      text: 'Check that the receiving wallet supports Base — funds sent to the wrong network cannot be recovered. The app shows this warning on the withdraw screen too.',
    },
  },

  v2Card: {
    eyebrow: 'USD Visa card',
    titleBefore: 'An Instant Virtual ',
    titleHighlight: 'Visa Card',
    titleAfter: '',
    intro:
      'Create a virtual Visa card inside the app and start spending right away. Top it up from your USDC balance and pay in dollars anywhere Visa is accepted — online, in stores, and in your mobile wallet.',
    features: [
      {
        bold: 'Full card controls.',
        text: 'Freeze and unfreeze instantly, toggle online and contactless payments, set a primary card, replace or cancel.',
      },
      {
        bold: 'Secure reveal.',
        text: 'Unlock the number, expiry and CVV with Face ID or Touch ID; details auto-hide after 30 seconds.',
      },
      {
        bold: 'Apple Pay',
        badge: 'Live',
        badgeTone: 'live',
        text: 'Add the card to Apple Wallet and tap to pay.',
      },
      {
        bold: 'Google Pay',
        badge: 'Coming soon',
        badgeTone: 'soon',
        text: 'Support is on the way.',
      },
      {
        bold: 'Physical card',
        badge: 'Coming soon',
        badgeTone: 'soon',
        text: 'A teal plastic Visa card for in-store taps and ATM withdrawals, ordered and activated in-app.',
      },
    ],
    ctaLabel: 'Get the app',
    secondaryLabel: 'Read the Card Terms',
    shot: {
      src: '/home/shot-4.webp',
      alt: 'SPay Virtual Card Settings screen with Freeze Card, Online Payments and Contactless Payments toggles, plus Spending Limits, Add to Apple Pay and Visa Benefits',
    },
  },

  v2Pricing: {
    eyebrow: 'Plans & pricing',
    titleBefore: 'Choose The ',
    titleHighlight: 'Card',
    titleAfter: ' That Fits You',
    intro:
      'Three tiers, each with its own card design, cashback rate, spending limits and Visa benefits.',
    cashbackNote: 'Points on every card purchase, redeemable for USDC cashback.',
    tiers: [
      {
        design: 'Aqua',
        name: 'Platinum',
        cashback: '0.5',
        cashbackUnit: '% back',
        flag: '',
        ctaLabel: 'Get started',
        fees: [
          { label: 'One-time issue', value: '$9.99' },
          { label: 'Monthly, after intro', value: '$4.99' },
          { label: 'Monthly limit', value: '$20,000' },
        ],
        perks: [
          'Free issue on a first deposit of $50 or more',
          'Virtual Visa card with Apple Pay',
          'Purchase Protection up to $10,000',
          'Extended Warranty up to $10,000',
          'Price Protection up to $2,000',
          'Worldwide auto rental insurance',
          '24/7 support and the Visa Benefits Portal',
        ],
      },
      {
        design: 'Sunset',
        name: 'Signature',
        cashback: '1.0',
        cashbackUnit: '% back',
        flag: 'Popular',
        ctaLabel: 'Get started',
        fees: [
          { label: 'One-time issue', value: '$19.99' },
          { label: 'Monthly, after intro', value: '$7.99' },
          { label: 'Monthly limit', value: '$50,000' },
        ],
        perks: [
          'Everything in Platinum',
          'Visa Concierge service',
          'Visa Luxury Hotel Collection',
          'Airport lounge access via Visa Airport Companion',
          'Higher daily and single-transaction limits',
        ],
      },
      {
        design: 'Emerald',
        name: 'Infinite',
        cashback: '1.5',
        cashbackUnit: '% back',
        flag: '',
        ctaLabel: 'Get started',
        fees: [
          { label: 'One-time issue', value: '$49.99' },
          { label: 'Monthly, after intro', value: '$24.99' },
          { label: 'Monthly limit', value: '$100,000' },
        ],
        perks: [
          'Everything in Signature',
          'Travel accident insurance up to $1,500,000',
          'Baggage delay and lost luggage cover',
          'Priority 24/7 concierge',
          'Purchase Protection up to $20,000, Extended Warranty up to $25,000',
        ],
      },
    ],
    limitsCaption: 'Spending limits and monthly fees by SPay card tier',
    limitsColumns: ['Limit or fee', 'Platinum', 'Signature', 'Infinite'],
    limitsRows: [
      { label: 'Monthly spend', platinum: '$20,000', signature: '$50,000', infinite: '$100,000' },
      { label: 'Daily spend', platinum: '$2,000', signature: '$10,000', infinite: '$20,000' },
      { label: 'Single transaction', platinum: '$1,000', signature: '$5,000', infinite: '$10,000' },
      { label: 'ATM daily (physical card)', platinum: '$500', signature: '$1,000', infinite: '$2,500' },
      { label: 'Monthly fee, first 6 months', platinum: 'Free', signature: '$4.99', infinite: '$14.99' },
      { label: 'Monthly fee thereafter', platinum: '$4.99', signature: '$7.99', infinite: '$24.99' },
    ],
    note: {
      bold: 'You set your own limits within your tier.',
      text: 'Slide each limit anywhere from $0 up to the tier cap; limits reset automatically. The monthly fee is charged on your billing date and deducted from your card balance, with a 7-day grace period to pay manually first.',
    },
  },

  v2Transfers: {
    send: {
      eyebrow: 'Instant transfers',
      titleBefore: 'Send Money To Any ',
      titleHighlight: 'SPay User',
      titleAfter: '',
      intro:
        'Move funds to friends and family on SPay in seconds. The money lands straight on their card, ready to spend.',
      features: [
        { bold: 'Find people by UID or email.', text: 'A verified match is shown before you confirm.' },
        { bold: 'Recent recipients.', text: 'Repeat a previous transfer in one tap.' },
        {
          bold: 'Quick amounts and MAX.',
          text: '$10, $25, $50 and $100 presets with an available-balance guard.',
        },
        { bold: 'Optional one-time code.', text: 'Add a second confirmation step to any transfer.' },
      ],
      shot: {
        src: '/home/shot-5.webp',
        alt: 'SPay withdraw screen sending USDC from SPay card collateral to an external wallet on the Base network, with quick amount presets',
      },
    },
    rewards: {
      eyebrow: 'Rewards & referral',
      titleBefore: 'Earn As You Spend, ',
      titleHighlight: 'Redeem',
      titleAfter: ' For Cashback',
      intro:
        'Points build up automatically as you use the app, then convert into real USDC credited to your card balance.',
      features: [
        {
          bold: 'Every card purchase earns points',
          text: '— up to 1.5% back depending on your tier.',
        },
        {
          bold: 'One-off bonuses',
          text: 'for joining with a referral code, completing verification and getting your first card.',
        },
        {
          bold: '200 points converts to $1 USDC',
          text: ', redeemable from 1,000 points in flexible steps.',
        },
        {
          bold: 'Refer a friend',
          text: 'and earn at each milestone they reach, with progress you can track.',
        },
      ],
      shot: {
        src: '/home/shot-6.webp',
        alt: 'SPay More screen with Referral, Apply and Deposit shortcuts, plus Deposit, Withdraw and Reward Points actions',
      },
    },
  },

  v2Security: {
    eyebrow: 'Security & privacy',
    titleBefore: 'Layered ',
    titleHighlight: 'Security',
    titleAfter: ', In Your Control',
    intro:
      'Protection runs from the moment you unlock the app to the alert you get when a new device signs in.',
    cards: [
      {
        title: 'Face ID / Touch ID',
        body: 'One-touch unlock with your device biometrics, including fingerprint on Android.',
      },
      {
        title: '6-digit passcode',
        body: 'A private passcode with a secure change-passcode flow, separate from your device lock.',
      },
      {
        title: 'Two-factor authentication',
        body: 'A second step on new sign-ins via authenticator app, SMS or phone call.',
      },
      {
        title: 'Auto-lock',
        body: 'The app locks itself after inactivity, on a timer you choose from one minute to one hour.',
      },
      {
        title: 'Device & session management',
        body: 'See every logged-in device and remotely sign any of them out.',
      },
      {
        title: 'Login history & alerts',
        body: 'Review recent sign-ins and get notified of new logins and every transaction.',
      },
    ],
    note: {
      bold: 'Privacy.',
      text: 'Statements are only ever emailed to your registered address, and you can delete your account yourself from Settings at any time.',
    },
  },

  v2Experience: {
    eyebrow: 'App experience',
    titleBefore: 'Personal, ',
    titleHighlight: 'Localised',
    titleAfter: ', Easy To Use',
    intro: 'SPay adapts to your language, your look and your currency — with help a tap away.',
    languages: [
      { label: 'English', tag: '' },
      { label: 'العربية', tag: 'RTL' },
      { label: 'اردو', tag: 'RTL' },
      { label: 'Türkçe', tag: '' },
      { label: 'Deutsch', tag: '' },
      { label: 'Español', tag: '' },
      { label: 'Polski', tag: '' },
      { label: 'Português', tag: '' },
      { label: 'Français', tag: '' },
    ],
    features: [
      {
        bold: '131 display currencies.',
        text: 'See balances in AED, USD, EUR, GBP, PKR, TRY and more at live rates.',
      },
      {
        bold: 'Themes and accent colours.',
        text: 'Light, dark or system, plus five accents that recolour the app live.',
      },
      {
        bold: 'In-app support.',
        text: 'An AI assistant answers instantly and hands off to a human agent, with screenshots attached in-chat.',
      },
      {
        bold: 'E-statements.',
        text: 'Generate a PDF for any period with money in, out and net, then download or email it.',
      },
      {
        bold: 'Transaction history.',
        text: 'Filter by spending, deposits or refunds and open any transaction for merchant, category, amount and date.',
      },
    ],
    shot: {
      src: '/home/shot-7.webp',
      alt: 'SPay settings screen with Account Info, E-Statement, About Us, Support, Language, Notification Preferences, Theme and Currency options',
    },
  },

  v2Faq: {
    eyebrow: 'Before you sign up',
    titleBefore: 'Common ',
    titleHighlight: 'Questions',
    titleAfter: '',
    items: [
      {
        q: 'How does the SPay card get funded?',
        a: 'You deposit crypto into your SPay wallet, then add funds to your card from your USDC balance using quick amounts between $10 and $500. The credit updates in minutes, and the card spends in US dollars.',
      },
      {
        q: 'Which crypto can I hold in SPay?',
        a: 'USDT on Tron (TRC-20) and Ethereum (ERC-20), USDC on Ethereum (ERC-20), native ETH and native TRX. Each token and network combination gets its own deposit address, balance and live USD value.',
      },
      {
        q: 'Is there a physical SPay card?',
        a: 'A teal plastic Visa card is on the way, with in-store taps and ATM withdrawals. Today the card is virtual: created in-app, spendable immediately online and in stores, and addable to Apple Wallet.',
      },
      {
        q: 'Does SPay work with Apple Pay and Google Pay?',
        a: 'Apple Pay is live — add your card to Apple Wallet from the card screen and tap to pay. Google Pay support is in development.',
      },
      {
        q: 'How does cashback work?',
        a: 'You earn points on every card purchase, at a rate that depends on your tier. Points convert to USDC cashback at 200 points per dollar and can be redeemed from 1,000 points, credited straight to your card balance.',
      },
      {
        q: 'What are the spending limits?',
        a: 'Each tier has a cap for monthly, daily and single-transaction spending, and you set your own limit anywhere from $0 up to that cap. Limits reset automatically. Platinum caps at $20,000 a month, Signature at $50,000 and Infinite at $100,000.',
      },
      {
        q: 'How do I withdraw crypto to my own wallet?',
        a: 'Withdrawals are sent as USDC on the Base network to any self-custody wallet. Confirm your receiving wallet supports Base before sending, because funds sent to the wrong network cannot be recovered.',
      },
      {
        q: 'Can I use SPay in the UAE?',
        a: 'The card settles merchants in US dollars over the Visa network, so merchants are never paid in crypto. Balances can be displayed in dirhams, and the app is fully localised in Arabic with right-to-left support. Eligibility depends on verification — see Support for current country coverage.',
      },
    ],
  },

  v2Finale: {
    eyebrow: 'Get started',
    titleBefore: 'One App. Your Crypto,',
    titleLineTwo: 'And A ',
    titleHighlight: 'USD Visa Card',
    titleAfter: '.',
    lede: 'Deposit crypto, create your card, and spend in dollars anywhere Visa is accepted.',
  },

  v2Risk: {
    paragraphs: [
      {
        bold: 'Risk warning.',
        text: 'Virtual assets are volatile and their value can fall as well as rise. You may lose some or all of the assets you hold or pledge. Nothing on this site is investment, tax or legal advice, and no return is promised or implied. Rewards points are an app feature that may change, not a fixed guarantee.',
        linkLabel: '',
        linkHref: '',
        textAfter: '',
      },
      {
        bold: 'Card collateral.',
        text: 'Funding your card places assets under a security interest. If the value of those assets falls below your outstanding balance, or a payment obligation is unpaid, they may be sold to cover it and any shortfall remains payable by you. See the ',
        linkLabel: 'Card Terms',
        linkHref: '/card-terms',
        textAfter: '.',
      },
      {
        bold: 'Fees and limits',
        text: 'shown on this page reflect in-app pricing at the last review date and can change. The Card Terms and the pricing shown in the app at the time you apply take precedence.',
        linkLabel: '',
        linkHref: '',
        textAfter: '',
      },
    ],
  },

  v2Footer: {
    tag: 'The Money App',
    blurb: 'A crypto wallet and USD Visa card in one app. Operated by NOVARA TECH L.L.C S.O.C.',
    columns: [
      {
        heading: 'Product',
        links: [
          { label: 'USD Visa card', href: '/#card' },
          { label: 'Crypto wallet', href: '/#wallet' },
          { label: 'Plans & pricing', href: '/#pricing' },
          { label: 'Instant transfers', href: '/#transfers' },
          { label: 'Rewards & referral', href: '/#rewards' },
        ],
      },
      {
        heading: 'Learn',
        links: [
          { label: 'Blog', href: '/blog' },
          { label: 'Crypto card guides', href: '/blog/category/crypto-visa-card' },
          { label: 'Crypto wallet guides', href: '/blog/category/crypto-wallet' },
          { label: 'Crypto wallet with a card', href: '/blog/crypto-wallet-with-card' },
          { label: 'Spending crypto in the UAE', href: '/blog/spend-crypto-uae-beginners-guide' },
        ],
      },
      {
        heading: 'Company',
        links: [
          { label: 'About SPay', href: '/about' },
          { label: 'Security', href: '/#security' },
          { label: 'Support', href: '/support' },
        ],
      },
      {
        heading: 'Legal',
        links: [
          { label: 'Card Terms', href: '/card-terms' },
          { label: 'Privacy Policy', href: '/privacy-policy' },
          // Hosted by the card issuer, not on spay.finance — SiteFooter opens
          // any http(s) link in a new tab.
          {
            label: 'E-Sign Consent',
            href: 'https://legal.raincards.xyz/legal/electronic-communications-notice',
          },
        ],
      },
    ],
    copyright: 'SPay. All rights reserved.',
    disclaimer:
      'Card issued by Third National under licence from Visa. Visa is a registered trademark of Visa International Service Association.',
  },
};

/**
 * Merge CMS overrides onto the defaults.
 *
 * Differs from the v1 `mergeValue` in one important way: ARRAYS FOLLOW THE
 * SAVED VALUE'S LENGTH. v1 mapped over the default array, so an editor could
 * never add a FAQ entry or delete a tier — the extra item was silently dropped
 * and a deleted one reappeared. Here the saved array drives the length, and
 * each item is filled in from the matching default (or, past the end of the
 * defaults, from the first default as a template) so a newly added item still
 * gets every field.
 */
function mergeV2<T>(def: T, raw: unknown): T {
  if (raw === undefined || raw === null) return def;

  if (Array.isArray(def)) {
    if (!Array.isArray(raw)) return def;
    const template = def[0];
    return raw.map((item, i) => mergeV2(i < def.length ? def[i] : template, item)) as unknown as T;
  }

  if (def && typeof def === 'object') {
    if (typeof raw !== 'object' || Array.isArray(raw)) return def;
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(def as Record<string, unknown>)) {
      out[k] = mergeV2((def as Record<string, unknown>)[k], (raw as Record<string, unknown>)[k]);
    }
    return out as T;
  }

  return raw as T;
}

export function resolveHomeV2Content(raw: unknown): HomeV2Content {
  return mergeV2(HOME_V2_DEFAULTS, raw);
}


// ─── CMS editor schema ──────────────────────────────────────────────────────
// Drives HomeContentEditor. Only TEXT and IMAGES are exposed — icons, colours,
// section order and the three card colourways are design decisions that live in
// code. `growable` lists get add/remove buttons in the editor.

import type { Field, SectionDef } from './homeContent';

/** The three fields every section heading is built from. */
const HEADING: Field[] = [
  { type: 'text', key: 'titleBefore', label: 'Heading — start' },
  { type: 'text', key: 'titleHighlight', label: 'Heading — highlighted words' },
  { type: 'text', key: 'titleAfter', label: 'Heading — end', optional: true },
];

/** The diamond-bulleted list used in every split section. */
const bullets = (key = 'features', label = 'Bullets'): Field => ({
  type: 'objectList', key, label, itemLabel: 'Bullet', growable: true,
  itemFields: [
    { type: 'text', key: 'bold', label: 'Bold lead-in' },
    { type: 'textarea', key: 'text', label: 'Rest of the sentence' },
  ],
});

/** A phone screenshot plus its alt text. */
const shot = (key: string, label: string): Field => ({
  type: 'group', key, label,
  fields: [
    { type: 'image', key: 'src', label: 'Image' },
    { type: 'textarea', key: 'alt', label: 'Alt text (screen readers + SEO)' },
  ],
});

/** The railed callout under a table. */
const note = (label = 'Callout'): Field => ({
  type: 'group', key: 'note', label,
  fields: [
    { type: 'text', key: 'bold', label: 'Bold lead-in' },
    { type: 'textarea', key: 'text', label: 'Text' },
  ],
});

export const HOME_V2_SCHEMA: SectionDef[] = [
  {
    key: 'v2Hero', label: 'Hero',
    fields: [
      { type: 'text', key: 'eyebrow', label: 'Eyebrow' },
      ...HEADING,
      { type: 'textarea', key: 'lede', label: 'Intro paragraph' },
      { type: 'text', key: 'ctaLabel', label: 'Primary button (goes to the app store)' },
      { type: 'text', key: 'secondaryLabel', label: 'Secondary button (scrolls to pricing)' },
      shot('shotA', 'Phone screenshot — front'),
      shot('shotB', 'Phone screenshot — behind'),
    ],
  },
  {
    key: 'v2Strip', label: 'Trust strip',
    fields: [
      {
        type: 'objectList', key: 'items', label: 'Stats', itemLabel: 'Stat', growable: true,
        itemFields: [
          { type: 'text', key: 'value', label: 'Big text' },
          { type: 'text', key: 'label', label: 'Caption' },
        ],
      },
    ],
  },
  {
    key: 'v2Steps', label: 'How it works',
    fields: [
      { type: 'text', key: 'eyebrow', label: 'Eyebrow' },
      ...HEADING,
      { type: 'textarea', key: 'intro', label: 'Intro paragraph' },
      {
        type: 'objectList', key: 'steps', label: 'Steps', itemLabel: 'Step', growable: true,
        itemFields: [
          { type: 'text', key: 'n', label: 'Number' },
          { type: 'text', key: 'title', label: 'Title' },
          { type: 'textarea', key: 'body', label: 'Text' },
        ],
      },
    ],
  },
  {
    key: 'v2Wallet', label: 'Crypto wallet',
    fields: [
      { type: 'text', key: 'eyebrow', label: 'Eyebrow' },
      ...HEADING,
      { type: 'textarea', key: 'intro', label: 'Intro paragraph' },
      bullets(),
      shot('shot', 'Phone screenshot'),
      { type: 'text', key: 'tableCaption', label: 'Table caption (screen readers only)' },
      {
        type: 'group', key: 'columns', label: 'Table headings',
        fields: [
          { type: 'text', key: 'token', label: 'Column 1' },
          { type: 'text', key: 'network', label: 'Column 2' },
          { type: 'text', key: 'hold', label: 'Column 3' },
          { type: 'text', key: 'withdraw', label: 'Column 4' },
        ],
      },
      {
        type: 'objectList', key: 'rows', label: 'Table rows', itemLabel: 'Row', growable: true,
        itemFields: [
          { type: 'text', key: 'token', label: 'Token' },
          { type: 'text', key: 'network', label: 'Network' },
          { type: 'text', key: 'hold', label: 'Hold & receive' },
          { type: 'text', key: 'withdraw', label: 'Withdraw (anything not starting with "Yes" shows amber)' },
        ],
      },
      note(),
    ],
  },
  {
    key: 'v2Card', label: 'USD Visa card',
    fields: [
      { type: 'text', key: 'eyebrow', label: 'Eyebrow' },
      ...HEADING,
      { type: 'textarea', key: 'intro', label: 'Intro paragraph' },
      {
        type: 'objectList', key: 'features', label: 'Bullets', itemLabel: 'Bullet', growable: true,
        itemFields: [
          { type: 'text', key: 'bold', label: 'Bold lead-in' },
          { type: 'text', key: 'badge', label: 'Badge text (optional)', optional: true },
          { type: 'text', key: 'badgeTone', label: 'Badge style — type live or soon', optional: true },
          { type: 'textarea', key: 'text', label: 'Rest of the sentence' },
        ],
      },
      { type: 'text', key: 'ctaLabel', label: 'Primary button (goes to the app store)' },
      { type: 'text', key: 'secondaryLabel', label: 'Secondary button (goes to Card Terms)' },
      shot('shot', 'Phone screenshot'),
    ],
  },
  {
    key: 'v2Pricing', label: 'Plans & pricing',
    fields: [
      { type: 'text', key: 'eyebrow', label: 'Eyebrow' },
      ...HEADING,
      { type: 'textarea', key: 'intro', label: 'Intro paragraph' },
      { type: 'textarea', key: 'cashbackNote', label: 'Cashback line (shown on every tier)' },
      {
        type: 'objectList', key: 'tiers', label: 'Tiers', itemLabel: 'Tier', growable: true,
        itemFields: [
          { type: 'text', key: 'design', label: 'Colourway name' },
          { type: 'text', key: 'name', label: 'Tier name' },
          { type: 'text', key: 'cashback', label: 'Cashback number' },
          { type: 'text', key: 'cashbackUnit', label: 'Cashback unit' },
          { type: 'text', key: 'flag', label: 'Flag — fill in to highlight this tier', optional: true },
          { type: 'text', key: 'ctaLabel', label: 'Button label' },
          {
            type: 'objectList', key: 'fees', label: 'Fee rows', itemLabel: 'Row', growable: true,
            itemFields: [
              { type: 'text', key: 'label', label: 'Label' },
              { type: 'text', key: 'value', label: 'Value' },
            ],
          },
          { type: 'stringList', key: 'perks', label: 'Perks', itemLabel: 'Perk', growable: true },
        ],
      },
      { type: 'text', key: 'limitsCaption', label: 'Limits table caption (screen readers only)' },
      { type: 'stringList', key: 'limitsColumns', label: 'Limits table headings', itemLabel: 'Column', growable: true },
      {
        type: 'objectList', key: 'limitsRows', label: 'Limits table rows', itemLabel: 'Row', growable: true,
        itemFields: [
          { type: 'text', key: 'label', label: 'Limit or fee' },
          { type: 'text', key: 'platinum', label: 'Column 2' },
          { type: 'text', key: 'signature', label: 'Column 3' },
          { type: 'text', key: 'infinite', label: 'Column 4' },
        ],
      },
      note(),
    ],
  },
  {
    key: 'v2Transfers', label: 'Transfers & rewards',
    fields: [
      {
        type: 'group', key: 'send', label: 'Instant transfers',
        fields: [
          { type: 'text', key: 'eyebrow', label: 'Eyebrow' },
          ...HEADING,
          { type: 'textarea', key: 'intro', label: 'Intro paragraph' },
          bullets(),
          shot('shot', 'Phone screenshot'),
        ],
      },
      {
        type: 'group', key: 'rewards', label: 'Rewards & referral',
        fields: [
          { type: 'text', key: 'eyebrow', label: 'Eyebrow' },
          ...HEADING,
          { type: 'textarea', key: 'intro', label: 'Intro paragraph' },
          bullets(),
          shot('shot', 'Phone screenshot'),
        ],
      },
    ],
  },
  {
    key: 'v2Security', label: 'Security',
    fields: [
      { type: 'text', key: 'eyebrow', label: 'Eyebrow' },
      ...HEADING,
      { type: 'textarea', key: 'intro', label: 'Intro paragraph' },
      {
        type: 'objectList', key: 'cards', label: 'Cards (icons are fixed in code)', itemLabel: 'Card', growable: true,
        itemFields: [
          { type: 'text', key: 'title', label: 'Title' },
          { type: 'textarea', key: 'body', label: 'Text' },
        ],
      },
      note(),
    ],
  },
  {
    key: 'v2Experience', label: 'App experience',
    fields: [
      { type: 'text', key: 'eyebrow', label: 'Eyebrow' },
      ...HEADING,
      { type: 'textarea', key: 'intro', label: 'Intro paragraph' },
      {
        type: 'objectList', key: 'languages', label: 'Languages', itemLabel: 'Language', growable: true,
        itemFields: [
          { type: 'text', key: 'label', label: 'Name' },
          { type: 'text', key: 'tag', label: 'Tag (e.g. RTL)', optional: true },
        ],
      },
      bullets(),
      shot('shot', 'Phone screenshot'),
    ],
  },
  {
    key: 'v2Faq', label: 'FAQ',
    fields: [
      { type: 'text', key: 'eyebrow', label: 'Eyebrow' },
      ...HEADING,
      {
        type: 'objectList', key: 'items', label: 'Questions', itemLabel: 'Question', growable: true,
        itemFields: [
          { type: 'text', key: 'q', label: 'Question' },
          { type: 'textarea', key: 'a', label: 'Answer (also used for Google rich results)' },
        ],
      },
    ],
  },
  {
    key: 'v2Finale', label: 'Closing CTA',
    fields: [
      { type: 'text', key: 'eyebrow', label: 'Eyebrow' },
      { type: 'text', key: 'titleBefore', label: 'Heading — line 1' },
      { type: 'text', key: 'titleLineTwo', label: 'Heading — line 2 start' },
      { type: 'text', key: 'titleHighlight', label: 'Heading — highlighted words' },
      { type: 'text', key: 'titleAfter', label: 'Heading — end', optional: true },
      { type: 'textarea', key: 'lede', label: 'Intro paragraph' },
    ],
  },
  {
    key: 'v2Risk', label: 'Risk disclaimer',
    fields: [
      {
        type: 'objectList', key: 'paragraphs', label: 'Paragraphs', itemLabel: 'Paragraph', growable: true,
        itemFields: [
          { type: 'text', key: 'bold', label: 'Bold lead-in' },
          { type: 'textarea', key: 'text', label: 'Text (end it with a space if a link follows)' },
          { type: 'text', key: 'linkLabel', label: 'Link text (optional)', optional: true },
          { type: 'text', key: 'linkHref', label: 'Link URL', optional: true },
          { type: 'text', key: 'textAfter', label: 'Text after the link (e.g. a full stop)', optional: true },
        ],
      },
    ],
  },
  {
    key: 'v2Footer', label: 'Footer',
    fields: [
      { type: 'text', key: 'tag', label: 'Tagline under the logo' },
      { type: 'textarea', key: 'blurb', label: 'Blurb' },
      {
        type: 'objectList', key: 'columns', label: 'Link columns', itemLabel: 'Column', growable: true,
        itemFields: [
          { type: 'text', key: 'heading', label: 'Heading' },
          {
            type: 'objectList', key: 'links', label: 'Links', itemLabel: 'Link', growable: true,
            itemFields: [
              { type: 'text', key: 'label', label: 'Label' },
              { type: 'text', key: 'href', label: 'URL (/#card scrolls to a homepage section)' },
            ],
          },
        ],
      },
      { type: 'text', key: 'copyright', label: 'Copyright (the year is added automatically)' },
      { type: 'textarea', key: 'disclaimer', label: 'Issuer disclaimer' },
    ],
  },
];
