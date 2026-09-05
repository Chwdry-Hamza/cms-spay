/**
 * The languages the public website publishes in.
 *
 * This MUST stay in step with `spay-website/src/i18n/locales.ts` — the website
 * decides which URL prefix serves which language, and this file decides which
 * languages content gets translated into. If the two drift, the CMS produces
 * translations nobody serves, or the website asks for one that was never made.
 *
 * English is the source language: authors write in it and it is never a
 * translation target, so it is deliberately absent from TARGET_LOCALES.
 */

/** Every locale the site knows about, English included. */
export const SOURCE_LOCALE = 'en' as const;

export type TargetLocale = 'tr' | 'de' | 'es' | 'pl' | 'pt' | 'fr' | 'ar' | 'ur';
export type Locale = typeof SOURCE_LOCALE | TargetLocale;

export type LocaleDef = {
  code: TargetLocale;
  /** Written in the language itself — what the admin UI shows. */
  label: string;
  /** The language name in English — what the translation prompt names. */
  englishName: string;
  /** Right-to-left scripts need an explicit note in the prompt. */
  dir: 'ltr' | 'rtl';
  /**
   * Unicode script range the translated text is expected to be written in.
   * The quality checks use this to catch a "translation" that came back in
   * English — the single most common silent failure.
   */
  scriptRange?: RegExp;
};

export const TARGET_LOCALES: readonly LocaleDef[] = [
  { code: 'tr', label: 'Türkçe',    englishName: 'Turkish',    dir: 'ltr' },
  { code: 'de', label: 'Deutsch',   englishName: 'German',     dir: 'ltr' },
  { code: 'es', label: 'Español',   englishName: 'Spanish',    dir: 'ltr' },
  { code: 'pl', label: 'Polski',    englishName: 'Polish',     dir: 'ltr' },
  { code: 'pt', label: 'Português', englishName: 'Portuguese (European)', dir: 'ltr' },
  { code: 'fr', label: 'Français',  englishName: 'French',     dir: 'ltr' },
  // Arabic script. ؀-ۿ covers both Arabic and Urdu letterforms.
  { code: 'ar', label: 'العربية',   englishName: 'Arabic (Modern Standard)', dir: 'rtl', scriptRange: /[؀-ۿ]/ },
  { code: 'ur', label: 'اردو',      englishName: 'Urdu',       dir: 'rtl', scriptRange: /[؀-ۿ]/ },
] as const;

export const TARGET_LOCALE_CODES: readonly TargetLocale[] = TARGET_LOCALES.map((l) => l.code);

const BY_CODE = new Map<string, LocaleDef>(TARGET_LOCALES.map((l) => [l.code, l]));

export function localeDef(code: string): LocaleDef | undefined {
  return BY_CODE.get(code);
}

export function isTargetLocale(code: unknown): code is TargetLocale {
  return typeof code === 'string' && BY_CODE.has(code);
}

/**
 * Narrows an arbitrary `?locale=` query value.
 * Anything unknown — including "en" — resolves to null, meaning "serve the
 * English source", which is exactly what an unrecognised locale should do.
 */
export function parseLocaleParam(raw: unknown): TargetLocale | null {
  const code = String(raw ?? '').trim().toLowerCase();
  return isTargetLocale(code) ? code : null;
}
