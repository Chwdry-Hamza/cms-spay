import { containsTerm, glossaryTermsIn } from '../../config/glossary';
import type { LocaleDef } from '../../config/locales';

/**
 * Automated quality gates for a translated segment.
 *
 * These exist so nobody has to read Urdu to know a translation is broken. Every
 * check here catches a failure mode that is invisible to a reviewer who does
 * not speak the language, but obvious to a machine:
 *
 *   - the model returned the English unchanged (a silent no-op)
 *   - it answered instead of translating ("Sure, here is the translation:")
 *   - it localised a brand or ticker that must stay in Latin script
 *   - it rewrote or reformatted a number, price or percentage
 *   - it dropped or altered a URL
 *   - it wandered far enough from the source length to have added or lost content
 *
 * A failed check does not silently discard the translation: the segment is
 * rejected, the reason is recorded, and the post falls back to English for that
 * string. Loud and partial beats quiet and wrong.
 */

export type CheckResult = {
  /** Stable identifier — the admin UI groups by this. */
  id: string;
  ok: boolean;
  /** Human-readable reason, present only when `ok` is false. */
  detail?: string;
};

/**
 * A run of digits, with whatever separators sit inside it.
 *
 * Currency symbols and % are deliberately NOT part of the match: languages
 * place them differently — "$9.99" is "9,99 $" in German — and that is correct
 * localisation, not a defect. They are verified separately, by count, just
 * below, so a symbol that vanishes entirely is still caught.
 */
const NUMERIC = /[\d٠-٩][\d٠-٩.,٫٬]*/g;

/** Currency and percent marks, checked for survival rather than for position. */
const SYMBOLS = /[$€£%]/g;

/** URLs and bare domains, plus mailto/tel targets. */
const URLISH = /(?:https?:\/\/|www\.|mailto:|tel:)[^\s<>"')]+/gi;

/** Openers a chat model reaches for when it explains instead of translating. */
const PREAMBLE = /^\s*(?:sure|certainly|of course|here(?:'s| is)|translation|translated|note)\b[^\n]{0,40}[::]/i;

/**
 * Reduces a numeric token to its digits.
 *
 * Grouping and decimal separators are inverted between locales — German writes
 * "20.000,50" where English writes "20,000.50" — so comparing them would reject
 * every correct German translation. The digits are the fact that must survive;
 * how they are punctuated is the translator's business.
 *
 * Arabic-Indic digits are folded onto ASCII so a script swap does not read as a
 * changed number.
 */
function normaliseNumber(token: string): string {
  return token
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/\D/g, '');
}

/**
 * Whether a numeric token in `source` is one that must survive as digits.
 *
 * True when it carries a decimal part, or sits next to a currency symbol or a
 * percent sign — an amount, a rate, a price. Those are never written out in
 * words in web copy, so their digits disappearing is a fault however the rest
 * of the sentence reads.
 */
function isMoneyLike(source: string, token: string): boolean {
  if (/[.,٫][\d٠-٩]{1,2}$/.test(token)) return true;

  const at = source.indexOf(token);
  if (at === -1) return false;
  // One character either side, skipping a single space: "$ 9", "9 %".
  const before = source.slice(Math.max(0, at - 2), at);
  const after = source.slice(at + token.length, at + token.length + 2);
  return /[$€£%]/.test(before) || /[$€£%]/.test(after);
}

function multiset(tokens: string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const t of tokens) m.set(t, (m.get(t) ?? 0) + 1);
  return m;
}

/** Tokens present in `a` but missing (or less frequent) in `b`. */
function missingFrom(a: Map<string, number>, b: Map<string, number>): string[] {
  const gone: string[] = [];
  for (const [tok, count] of a) {
    if ((b.get(tok) ?? 0) < count) gone.push(tok);
  }
  return gone;
}

/**
 * Runs every gate against one segment.
 *
 * `source` is the English, `translated` is what came back, `locale` supplies the
 * expected script. Returns all results — passes included — so the admin can show
 * what was verified, not only what failed.
 */
export function checkSegment(
  source: string,
  translated: string,
  locale: LocaleDef,
): CheckResult[] {
  const results: CheckResult[] = [];
  const add = (id: string, ok: boolean, detail?: string) =>
    results.push(ok ? { id, ok } : { id, ok, detail });

  // ── Nothing came back ────────────────────────────────────────────────
  const trimmed = translated.trim();
  add('non-empty', trimmed.length > 0, 'Translation is empty');
  if (!trimmed) return results;

  // ── The model answered instead of translating ────────────────────────
  add('no-preamble', !PREAMBLE.test(translated),
    'Reply begins like an answer to a request, not a translation');

  // ── Untranslated passthrough ─────────────────────────────────────────
  // Only meaningful for prose. A segment that is nothing but a glossary term
  // ("Platinum", "USDC") is SUPPOSED to come back identical.
  const isPureGlossary = glossaryTermsIn(source).some((t) => t === source.trim());
  const looksLikeProse = /\p{L}[\p{L}\s]{14,}/u.test(source);
  if (looksLikeProse && !isPureGlossary) {
    add('changed', trimmed !== source.trim(),
      'Returned the English source unchanged');
  }

  // ── Expected script ──────────────────────────────────────────────────
  // For RTL targets, prose that contains no Arabic-script letter at all did not
  // get translated, whatever else it did.
  if (locale.scriptRange && looksLikeProse && !isPureGlossary) {
    add('script', locale.scriptRange.test(translated),
      `No ${locale.englishName} script found — the segment looks untranslated`);
  }

  // ── Glossary survived ────────────────────────────────────────────────
  const expectedTerms = glossaryTermsIn(source);
  const lostTerms = expectedTerms.filter((t) => !containsTerm(translated, t));
  add('glossary', lostTerms.length === 0,
    `Lost or altered: ${lostTerms.join(', ')}`);

  // ── Numbers survived ─────────────────────────────────────────────────
  /*
   * A number may leave the digits behind, but it may not become a DIFFERENT
   * number.
   *
   * The strict version of this check — "every digit in the source must appear
   * in the translation" — rejects correct work. Arabic and Urdu routinely spell
   * small numbers as words, and so do French and Spanish: "Year 6" came back
   * from the model as "الصف السادس", which is exactly right and contains no
   * digit at all. The check saw a missing 6, rejected the segment, and left a
   * 36-segment article at 35 with an English sentence in the middle of it.
   *
   * What the check is really for is a number that CHANGES: $9.99 arriving as
   * $99, "up to 5 cards" arriving as "up to 3". So a source number that simply
   * disappears is allowed, and one that disappears while an unfamiliar number
   * appears alongside is not — that is a substitution, not a spelling.
   *
   * Two things are never spelled out and so are still required verbatim:
   * anything carrying a currency symbol or a percent sign, and anything with a
   * decimal part. Nobody writes "nine point nine nine".
   */
  const srcTokens = source.match(NUMERIC) ?? [];
  const srcNums = multiset(srcTokens.map(normaliseNumber).filter(Boolean));
  const outNums = multiset((translated.match(NUMERIC) ?? []).map(normaliseNumber).filter(Boolean));

  const vanished = missingFrom(srcNums, outNums);
  const appeared = missingFrom(outNums, srcNums);

  const mustSurvive = new Set(
    srcTokens.filter((t) => isMoneyLike(source, t)).map(normaliseNumber).filter(Boolean),
  );

  const lostNums = vanished.filter(
    (n) => mustSurvive.has(n) || appeared.length > 0,
  );
  add('numbers', lostNums.length === 0,
    appeared.length
      ? `Numbers changed: ${lostNums.join(', ')} → ${appeared.join(', ')}`
      : `Numbers dropped: ${lostNums.join(', ')}`);

  // ── Currency and percent marks survived ──────────────────────────────
  // Position is free; presence is not. "$9.99" may become "9,99 $", but it may
  // not become "9,99".
  const lostSymbols = missingFrom(
    multiset(source.match(SYMBOLS) ?? []),
    multiset(translated.match(SYMBOLS) ?? []),
  );
  add('symbols', lostSymbols.length === 0,
    `Currency or percent marks dropped: ${lostSymbols.join(' ')}`);

  // ── URLs survived verbatim ───────────────────────────────────────────
  const srcUrls = multiset(source.match(URLISH) ?? []);
  const outUrls = multiset(translated.match(URLISH) ?? []);
  const lostUrls = missingFrom(srcUrls, outUrls);
  add('urls', lostUrls.length === 0,
    `URLs changed or dropped: ${lostUrls.join(', ')}`);

  // ── Length sanity ────────────────────────────────────────────────────
  // Languages expand and contract, so the band is wide on purpose: this is not
  // a style check, it is a "half the paragraph is missing" check. Short strings
  // are exempt — a three-word label can legitimately triple in length.
  if (source.trim().length >= 40) {
    const ratio = trimmed.length / source.trim().length;
    add('length', ratio >= 0.4 && ratio <= 2.6,
      `Length is ${ratio.toFixed(2)}x the source — content was probably added or lost`);
  }

  return results;
}

/** True when every gate passed. */
export function passed(results: readonly CheckResult[]): boolean {
  return results.every((r) => r.ok);
}

/** The failures only, ready to store or show. */
export function failures(results: readonly CheckResult[]): CheckResult[] {
  return results.filter((r) => !r.ok);
}

/**
 * Collapses many segments' results into the per-locale summary stored on the
 * post: one row per check id, with the number of segments that failed it.
 */
export function summarise(all: readonly CheckResult[][]): CheckResult[] {
  const failedBy = new Map<string, { count: number; sample: string }>();
  const seen = new Set<string>();

  for (const results of all) {
    for (const r of results) {
      seen.add(r.id);
      if (r.ok) continue;
      const entry = failedBy.get(r.id);
      if (entry) entry.count++;
      else failedBy.set(r.id, { count: 1, sample: r.detail ?? '' });
    }
  }

  return [...seen].map((id) => {
    const fail = failedBy.get(id);
    return fail
      ? { id, ok: false, detail: `${fail.count} segment(s): ${fail.sample}` }
      : { id, ok: true };
  });
}
