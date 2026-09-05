/**
 * The do-not-translate list and the house style for translated content.
 *
 * This is the single biggest lever on translation quality. A translator — human
 * or model — that is not told "SPay is a product name, not the English word
 * 'pay'" will happily localise it, and the same goes for the Visa programme
 * names, the token tickers and the card tiers. Every one of these appears in
 * Latin script on the card itself and inside the app, so translating them would
 * be actively wrong, not merely inelegant.
 *
 * The quality checks in checks.ts assert these survived the round trip, so this
 * list is enforced rather than merely requested.
 */

/**
 * Terms that must appear verbatim in the translation whenever they appear in
 * the source. Order matters only for readability.
 */
export const DO_NOT_TRANSLATE: readonly string[] = [
  // Product and company
  'SPay',
  'NOVARA TECH L.L.C S.O.C',
  'Third National',

  // Card networks and their programme names
  'Visa',
  'Mastercard',
  'Visa Concierge',
  'Visa Luxury Hotel Collection',
  'Visa Airport Companion',
  'Visa Benefits Portal',
  'Visa Infinite',
  'Visa Signature',
  'Visa Platinum',

  // Card tiers as printed on the card
  'Platinum',
  'Signature',
  'Infinite',

  // Tokens and networks
  'USDT',
  'USDC',
  'ETH',
  'TRX',
  'Tron',
  'Ethereum',
  'Base',
  'TRC-20',
  'ERC-20',

  // Wallets and stores
  'Apple Pay',
  'Google Pay',
  'Apple Wallet',
  'App Store',
  'Google Play',
  'Face ID',

  // Social networks, as they brand themselves everywhere
  'Instagram',
  'Facebook',
  'TikTok',

  /*
   * The language switcher's own labels. Each is the name of a language IN that
   * language, so it is already correct on every page and translating it would
   * make the switcher unusable: a reader looking for their language scans for
   * the word they know, not for its Urdu rendering.
   *
   * 'RTL' is the note beside the two right-to-left entries.
   */
  'English',
  'Türkçe',
  'Deutsch',
  'Español',
  'Polski',
  'Português',
  'Français',
  'العربية',
  'اردو',
  'RTL',

  /*
   * Regulators, by their legal names.
   *
   * A supervisory body has one name and it is not translated — a German reader
   * looking up "Virtual Assets Regulatory Authority" finds Dubai's regulator,
   * while a translated version of it names nothing that exists. The model knew
   * this and returned the name unchanged; the `changed` check read that as a
   * segment it had failed to translate and threw it away, which is how one
   * article sat at 81 of 82 German segments.
   */
  'Virtual Assets Regulatory Authority (VARA)',
  'Virtual Assets Regulatory Authority',
  'VARA',
  'Central Bank of the UAE',

  // Acronyms that are used in English across all these markets
  'KYC',
  'ATM',
  'PDF',
  'QR',
  'AI',
  'UID',
  'SEO',
] as const;

/**
 * Written once into the system prompt. Kept here rather than inline in the
 * provider so the wording can be reviewed and tuned without touching the
 * transport code.
 */
export const STYLE_GUIDE = `
You are translating website copy for SPay, a regulated fintech product: a crypto
wallet paired with a US-dollar Visa card.

Register and tone:
- Clear, plain, confident. Not marketing hype, not legalese.
- Address the reader directly, using the polite-but-natural form that a bank or
  fintech app would use in the target language.
- Sentences stay roughly as long as the source. Do not merge or split them.

Accuracy rules — these are not stylistic preferences:
- Never change a number, amount, percentage, date or currency symbol.
  "$9.99", "1.5%", "20,000", "200 points", "TRC-20" must survive exactly.
  You may localise the decimal separator only where the target language always
  writes it that way, and only inside the number itself.
- Never translate a URL, a slug, an email address or a phone number.
- Never add, remove, or reorder information. No explanations, no footnotes.
- If a segment is a single product name or a term on the do-not-translate list,
  return it unchanged.
- Preserve leading and trailing whitespace exactly as given.
`.trim();

/**
 * Extra guidance for right-to-left targets. Latin-script brand names stay in
 * Latin script even inside RTL text — the browser handles the bidi run, and
 * transliterating them would break recognition of the actual product name.
 */
export const RTL_NOTE = `
This language is written right-to-left. Write natural right-to-left prose, but
leave every Latin-script term from the do-not-translate list in Latin script and
leave every number in Western Arabic numerals (0-9). Do not insert any
directional control characters.
`.trim();

/**
 * Terms from DO_NOT_TRANSLATE that actually occur in `text`.
 * Used both to focus the prompt and to assert the same terms come back.
 *
 * Matching is case-sensitive and requires a non-letter boundary, so "Base"
 * matches the network name but not "based", and "ETH" does not match "whether".
 */
export function glossaryTermsIn(text: string): string[] {
  const hits: string[] = [];
  for (const term of DO_NOT_TRANSLATE) {
    if (containsTerm(text, term)) hits.push(term);
  }
  return hits;
}

/**
 * Whether `term` appears in `text` as a standalone token.
 *
 * Built with indexOf rather than a RegExp so glossary entries never need
 * escaping and a term containing "." or "(" can be added safely.
 */
export function containsTerm(text: string, term: string): boolean {
  if (!term) return false;
  let from = 0;
  for (;;) {
    const at = text.indexOf(term, from);
    if (at === -1) return false;
    const before = at === 0 ? '' : text[at - 1];
    const after = text[at + term.length] ?? '';
    if (isBoundary(before, term[0]) && isBoundary(after, term[term.length - 1])) {
      return true;
    }
    from = at + 1;
  }
}

/**
 * Whether `neighbour` ends the term rather than continuing it.
 *
 * Whitespace and punctuation are boundaries everywhere. So is a change of
 * script: a Latin brand name embedded in Arabic or Urdu text is delimited by
 * the script itself, and requiring a space there would be wrong.
 *
 * Arabic and Urdu attach the conjunction "و" ("and") directly to the following
 * word, so a correctly written list reads `USDT وUSDC وETH` with no space
 * before the Latin term. Treating that as "the term is missing" rejected four
 * perfectly good Arabic segments before this was fixed.
 *
 * A same-script neighbour is still a boundary failure, so "USDCX" does not
 * count as containing "USDC" and "ERC-205" does not count as "ERC-20".
 */
function isBoundary(neighbour: string, edge: string): boolean {
  if (!isWordChar(neighbour)) return true;
  return scriptClass(neighbour) !== scriptClass(edge);
}

/** A "word character" for boundary purposes: any letter or digit, any script. */
function isWordChar(ch: string): boolean {
  return ch !== '' && /[\p{L}\p{N}]/u.test(ch);
}

/**
 * Coarse script bucket. Only needs to be fine enough to tell "still the same
 * word" from "the surrounding language", so digits are their own bucket —
 * that keeps "ERC-20" from matching inside "ERC-205".
 */
function scriptClass(ch: string): string {
  if (/\p{N}/u.test(ch)) return 'digit';
  if (/\p{Script=Latin}/u.test(ch)) return 'latin';
  if (/\p{Script=Arabic}/u.test(ch)) return 'arabic';
  return 'other';
}
