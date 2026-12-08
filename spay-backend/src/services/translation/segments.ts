import { createHash } from 'node:crypto';

import { glossaryTermsIn } from '../../config/glossary';

/**
 * Turning a post into translatable pieces, and putting the pieces back.
 *
 * The design decision that everything else rests on: a translation is stored as
 * a set of SEGMENTS keyed by a hash of their ENGLISH source, never as a second
 * copy of the document. Reading a translated post means walking the English
 * document and substituting each string.
 *
 * That buys four things which a stored-copy design does not get:
 *
 *   1. The translated document's structure is identical to English by
 *      construction. Headings, links, bold runs, lists and images cannot drift,
 *      because they are never copied — only the leaf strings are.
 *   2. Reordering or inserting a paragraph costs nothing. Positional paths
 *      would renumber every following node and look like a hundred edits; a
 *      content hash does not move.
 *   3. Editing one English sentence re-translates one segment, not the post.
 *   4. A human correction is stored against the same hash, so it survives every
 *      later re-translation until that English sentence itself changes.
 *
 * Identical English strings share a segment. Where a post's `title` and
 * `seo.title` are the same sentence — which is the common case — that is one
 * translation, not two.
 */

/** A translatable string found in a post, with the hash it is stored under. */
export type Segment = {
  /** Stable id: hash of the source text. */
  h: string;
  /** The English source. Not persisted — derived by re-walking on read. */
  text: string;
};

/** What a translated post carries back to the caller. */
export type SegmentMap = ReadonlyMap<string, string>;

/**
 * Short, collision-safe id for a source string.
 *
 * 16 hex chars of SHA-256 (64 bits). A post holds a few hundred segments, so
 * the birthday bound is astronomically far away, and halving the key length
 * meaningfully shrinks the stored document.
 */
export function segmentHash(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 16);
}

/**
 * A leaf that is NOTHING BUT an address is not prose, however many letters it
 * has: an email, a phone number, a bare URL. Sending one invites the model to
 * "localise" it, and the reply would have to be rejected anyway.
 *
 * Deliberately anchored — an email INSIDE a sentence still travels with the
 * sentence, because the sentence around it has to be translated.
 */
const ADDRESS_ONLY =
  /^\s*(?:https?:\/\/\S+|mailto:\S+|tel:\S+|[^\s@]+@[^\s@]+\.[^\s@]+)\s*$/i;

/**
 * A string is worth translating only if it contains a letter. Pure punctuation,
 * lone numbers, whitespace and separators like "·" are passed through — sending
 * them to a model costs money and invites it to "helpfully" alter them.
 */
export function isTranslatable(text: unknown): text is string {
  if (typeof text !== 'string') return false;
  if (!/\p{L}/u.test(text)) return false;
  if (ADDRESS_ONLY.test(text)) return false;
  return !isPureGlossary(text);
}

/**
 * A string that is NOTHING BUT a term the glossary forbids translating —
 * "Platinum", "USDC", "App Store", "Deutsch".
 *
 * Such a string has no translation to make: the correct output is the input.
 * Sending it costs a call, and storing the reply costs a row, to record that
 * "App Store" is "App Store" in Urdu. Worse, it makes coverage lie — a page
 * would sit at 18 of 20 for ever and never read as finished.
 *
 * Note this is exact-match only: a term INSIDE a sentence still travels with
 * the sentence, because the sentence has to be translated around it. The
 * `glossary-survived` check then makes sure the term itself comes back intact.
 */
function isPureGlossary(text: string): boolean {
  const trimmed = text.trim();
  return glossaryTermsIn(trimmed).some((term) => term === trimmed);
}

/**
 * The fields that carry prose, per document kind, in the order a translator
 * should meet them.
 *
 * A post's `categoryName` is deliberately ABSENT. It is a denormalised copy of
 * the category's name, and translating it per post produced a different name
 * for the same category in different articles. The category owns its name and
 * is translated once, on its own record.
 */
const TEXT_FIELDS = {
  post: [
    'title',
    'excerpt',
    'seo.title',
    'seo.description',
    'seo.og.title',
    'seo.og.description',
    'seo.twitter.title',
    'seo.twitter.description',
  ],
  category: [
    'name',
    'description',
    'content',
    'seo.title',
    'seo.description',
  ],
  /*
   * A page's copy is in `sections`, walked separately — this is only the
   * metadata around it. It is here for the same reason a post's is: a reader
   * who switches to Urdu should get an Urdu tab title and an Urdu search
   * result, and an editor who rewrites the English description should see that
   * rewrite reach all nine languages without touching a route.
   *
   * `title` is the CMS's own label for the page ("Card"), which the website
   * falls back to when `seo.title` is blank — so it is translated too.
   */
  page: [
    'title',
    'excerpt',
    'seo.title',
    'seo.description',
    'seo.og.title',
    'seo.og.description',
    'seo.twitter.title',
    'seo.twitter.description',
  ],
  /*
   * A design page's SEO only (Dec 2026) — what the page translation actually
   * runs on now. The pages' visible copy is hand-written in the website's code
   * in every language, so `sections`/`translationSource` are no longer
   * translated; but the SEO an editor writes in English for /, /about, /card
   * and /contact is, so the eight other languages follow it.
   */
  pageMeta: [
    'seo.title',
    'seo.description',
    'seo.og.title',
    'seo.og.description',
    'seo.twitter.title',
    'seo.twitter.description',
  ],
} as const;

export type TranslatableKind = keyof typeof TEXT_FIELDS | 'setting';

/**
 * The prose in a site-wide setting, per setting key.
 *
 * Settings are free-form `{ key, value }` documents, so there is no shape to
 * walk — and walking would be wrong here in a way it is not for a page. A
 * setting is mostly look-alikes: `contactPoint.contactType` reads like English
 * but is a schema.org enumeration that must stay "customer service"; `address`
 * reads like prose but is postal data, where a helpful translation is a
 * misdelivered letter; `siteName`, `organizationName` and `legalName` are the
 * company's name. So each field earns its place by being written down.
 *
 * `titleTemplate` is here because it is the site-wide `<title>` pattern; it
 * carries a `{title}` placeholder, which the substitution leaves alone because
 * the placeholder travels inside the string the model is asked to translate and
 * the checks reject a reply that loses it.
 */
const SETTING_TEXT_FIELDS: Record<string, readonly string[]> = {
  seo: ['value.defaultDescription', 'value.titleTemplate'],
  organization: ['value.description'],
};

/** Whether this setting has anything to translate at all. */
export function isTranslatableSetting(key: unknown): key is string {
  return typeof key === 'string' && key in SETTING_TEXT_FIELDS;
}

/** The fields to translate for a setting document. */
function settingFields(post: TranslatablePost): readonly string[] {
  return SETTING_TEXT_FIELDS[String(post.key ?? '')] ?? [];
}

/**
 * Keys whose value is never prose, wherever they appear in a page's `sections`.
 *
 * A page has no fixed field list — `sections` is free-form nested JSON shaped by
 * whatever the design needs — so the walker visits everything and this is what
 * holds it back. Each entry earns its place:
 *
 *   href, *Href, src  a destination or an asset path
 *   id                an anchor the header and footer link to ("platinum")
 *   from              a chat message's role, "customer" / "assistant"
 *   slug, type        structural, read by code rather than shown
 *   color             a design token
 *
 * Numbers need no entry: "01" and "$9.99" carry no letter, so `isTranslatable`
 * already passes them through.
 */
const PAGE_SKIP_KEYS = new Set([
  'href', 'src', 'id', 'from', 'slug', 'type', 'color',
  /*
   * …and these belong to `structuredData`, walked by the same function:
   *
   *   customJsonLd  raw JSON the editor pasted. Translating it blind would
   *                 rewrite schema.org keys and URLs, or break the JSON.
   *   priceRange    "$$" or "12000" — a price, formatted rather than translated
   *   contactType   a schema.org enumeration; must stay "customer service"
   *   streetAddress
   *   addressLocality
   *   addressRegion
   *   addressCountry  postal data. A helpful translation is a lost letter.
   */
  'customJsonLd', 'priceRange', 'contactType',
  'streetAddress', 'addressLocality', 'addressRegion', 'addressCountry',
]);

function isSkippedKey(key: string): boolean {
  return PAGE_SKIP_KEYS.has(key) || key.endsWith('Href');
}

/**
 * Walks a page's `sections`, visiting every prose leaf.
 *
 * `visit` returns a replacement to write one, or undefined to leave it alone —
 * so collect and apply share one traversal and cannot drift apart about which
 * leaves count.
 */
function walkSections(
  node: unknown,
  visit: (text: string) => string | undefined,
  key = '',
): void {
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) {
      const value = node[i];
      if (typeof value === 'string') {
        // An array of strings inherits its parent's key — `features: [...]`
        // is prose, `sameAs: [...]` would not be.
        if (!isSkippedKey(key)) {
          const next = visit(value);
          if (next !== undefined) node[i] = next;
        }
      } else {
        walkSections(value, visit, key);
      }
    }
    return;
  }

  if (!node || typeof node !== 'object') return;

  const obj = node as Record<string, unknown>;
  for (const k of Object.keys(obj)) {
    const value = obj[k];
    if (typeof value === 'string') {
      if (isSkippedKey(k)) continue;
      const next = visit(value);
      if (next !== undefined) obj[k] = next;
    } else {
      walkSections(value, visit, k);
    }
  }
}

/**
 * The prose an editor saved in a page's `sections`.
 *
 * A page's translation source normally comes from the website, which alone
 * knows the whole page. But an editor who has just rewritten a heading should
 * not have to wait for someone to load the page before that heading is
 * translated — so a save folds its own new strings in and the run starts
 * straight away. The website's next render posts the authoritative list and
 * supersedes this.
 */
export function sectionStrings(sections: unknown): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  walkSections(sections, (text) => {
    if (isTranslatable(text) && !seen.has(text)) {
      seen.add(text);
      out.push(text);
    }
    return undefined;
  });
  return out;
}

/** Reads a dotted path, returning undefined rather than throwing on a gap. */
function readPath(obj: unknown, path: string): unknown {
  let cur: any = obj;
  for (const key of path.split('.')) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = cur[key];
  }
  return cur;
}

/** Writes a dotted path, creating intermediate plain objects as needed. */
function writePath(obj: any, path: string, value: unknown): void {
  const keys = path.split('.');
  let cur = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    const key = keys[i];
    if (cur[key] == null || typeof cur[key] !== 'object') cur[key] = {};
    cur = cur[key];
  }
  cur[keys[keys.length - 1]] = value;
}

/**
 * Walks a Tiptap/ProseMirror document, calling `visit` for every text node.
 *
 * `code` and `codeBlock` nodes are skipped: a code sample is not prose, and
 * translating an identifier inside one would break it. Everything else — marks
 * like bold and links, nested lists, table cells — is reached, because the walk
 * follows `content` arrays rather than a whitelist of node types.
 */
function walkTiptap(node: any, visit: (n: any) => void): void {
  if (node == null || typeof node !== 'object') return;

  if (Array.isArray(node)) {
    for (const child of node) walkTiptap(child, visit);
    return;
  }

  if (node.type === 'codeBlock' || node.type === 'code') return;

  if (node.type === 'text' && typeof node.text === 'string') {
    visit(node);
    return;
  }

  if (Array.isArray(node.content)) walkTiptap(node.content, visit);
}

/** The shape `collect` and `apply` need. Anything post-like satisfies it. */
export type TranslatablePost = {
  title?: unknown;
  excerpt?: unknown;
  categoryName?: unknown;
  seo?: unknown;
  content?: unknown;
  /** A page's copy. Free-form nested JSON — see walkSections. */
  sections?: unknown;
  /** A page's JSON-LD: the FAQ and Service nodes Google shows in results. */
  structuredData?: unknown;
  /** A page's full rendered English, posted by the website. See Page.ts. */
  translationSource?: unknown;
  /** A setting's key — decides which of its fields are prose. */
  key?: unknown;
  /** A setting's payload. */
  value?: unknown;
  [key: string]: unknown;
};

/**
 * Every distinct translatable string in a post, de-duplicated by hash and in
 * document order — fields first, then the body top to bottom.
 *
 * Document order matters: it is the order segments are sent to the model, and a
 * translator reads better with the title before the third paragraph.
 */
export function collectSegments(
  post: TranslatablePost,
  kind: TranslatableKind = 'post',
): Segment[] {
  const seen = new Set<string>();
  const out: Segment[] = [];

  const add = (raw: unknown) => {
    if (!isTranslatable(raw)) return;
    const text = raw;
    const h = segmentHash(text);
    if (seen.has(h)) return;
    seen.add(h);
    out.push({ h, text });
  };

  if (kind === 'setting') {
    for (const path of settingFields(post)) add(readPath(post, path));
    return out;
  }

  for (const path of TEXT_FIELDS[kind]) add(readPath(post, path));

  if (kind === 'page') {
    /*
     * The body of a page comes from the website, which is the only place the
     * whole English text exists: the defaults in its code, with whatever the
     * editor overrode in `sections` already merged in. It arrives as a flat
     * list, already filtered to prose, so there is nothing to walk.
     *
     * `sections` is the fallback, for a page the website has not posted a
     * source for yet. It reaches only the overridden leaves — which is why it
     * is a fallback and not the rule: collecting from it alone once pruned 29
     * stored segments on /contact down to the 2 that happened to be overridden.
     */
    const source = post.translationSource;
    if (Array.isArray(source) && source.length > 0) {
      for (const text of source) add(text);
    } else {
      walkSections(post.sections, (text) => { add(text); return undefined; });
    }

    /*
     * The page's JSON-LD, whichever way its body arrived.
     *
     * It is NOT part of `translationSource`: the website never renders these
     * strings as text, so it has no reason to post them, but Google reads them
     * and shows them — an FAQ node is quoted verbatim in the results page. A
     * reader searching in Urdu who is shown an English answer under an Urdu
     * page has been told the page is something it is not.
     */
    walkSections(post.structuredData, (text) => { add(text); return undefined; });
    return out;
  }

  // A category's `content` is plain text and already covered by the field list
  // above; only a post's is a Tiptap document that has to be walked.
  if (kind === 'post') walkTiptap(post.content, (n) => add(n.text));

  return out;
}

/**
 * A translated copy of `post`.
 *
 * Returns a deep clone with every translatable string replaced by its segment,
 * leaving the original untouched. A string with no translation — a new sentence
 * whose job has not run yet, or one a check rejected — keeps its English, so a
 * partially translated post renders as readable mixed content rather than as
 * holes.
 *
 * The counts returned are of string OCCURRENCES, not distinct segments: where
 * `title` and `seo.title` hold the same sentence they count twice, because
 * coverage asks how much of the RENDERED page is translated, and that sentence
 * is rendered in both places.
 */
export function applySegments(
  post: TranslatablePost,
  segments: SegmentMap,
  kind: TranslatableKind = 'post',
): { post: TranslatablePost; translatedStrings: number; totalStrings: number } {
  // Shallow copy, then deep-copy ONLY the two branches this function writes
  // into. `structuredClone` on the whole document would be simpler and is
  // wrong: it cannot preserve class instances, so every ObjectId — `_id`, the
  // populated `category`, `coverMedia` — comes back as a plain `{buffer: …}`
  // object. That serialises to "[object Object]", which is how it first showed
  // up: React complaining about duplicate keys on the translated blog index.
  // Everything the walker does not touch is passed through by reference.
  const clone: TranslatablePost = { ...post };
  if (clone.content !== undefined) clone.content = structuredClone(clone.content);
  if (clone.seo !== undefined) clone.seo = structuredClone(clone.seo);
  // `sections` is plain JSON from the CMS — no class instances to lose — and
  // the walker writes into it, so it needs a copy of its own.
  if (kind === 'page' && clone.sections !== undefined) {
    clone.sections = structuredClone(clone.sections);
  }

  let translated = 0;
  let total = 0;

  const swap = (raw: unknown): string | undefined => {
    if (!isTranslatable(raw)) return undefined;
    total++;
    const hit = segments.get(segmentHash(raw));
    if (hit == null || hit === '') return undefined;
    translated++;
    return hit;
  };

  if (kind === 'setting') {
    // `value` is Mixed — plain JSON from the CMS — and the walker writes into
    // it, so it needs a copy of its own for the same reason `sections` does.
    if (clone.value !== undefined) clone.value = structuredClone(clone.value);
    for (const path of settingFields(clone)) {
      const next = swap(readPath(clone, path));
      if (next !== undefined) writePath(clone, path, next);
    }
    return { post: clone, translatedStrings: translated, totalStrings: total };
  }

  for (const path of TEXT_FIELDS[kind]) {
    const next = swap(readPath(clone, path));
    if (next !== undefined) writePath(clone, path, next);
  }

  if (kind === 'page') {
    walkSections(clone.sections, swap);
    if (clone.structuredData !== undefined) {
      clone.structuredData = structuredClone(clone.structuredData);
      walkSections(clone.structuredData, swap);
    }
  } else if (kind === 'post') {
    walkTiptap(clone.content, (n) => {
      const next = swap(n.text);
      if (next !== undefined) n.text = next;
    });
  }

  return { post: clone, translatedStrings: translated, totalStrings: total };
}

/**
 * Segment hashes a post currently needs. The translation service diffs this
 * against what is stored to find both what is missing (translate it) and what
 * is orphaned (English text that no longer exists — safe to drop).
 */
export function segmentHashes(
  post: TranslatablePost,
  kind: TranslatableKind = 'post',
): Set<string> {
  return new Set(collectSegments(post, kind).map((s) => s.h));
}
