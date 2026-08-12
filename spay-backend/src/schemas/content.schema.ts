import { z } from 'zod';

/**
 * Validation for a post/page body (a Tiptap ProseMirror document).
 *
 * `content` used to be `z.any()`. The rich content blocks changed the risk
 * profile: their `data` attribute is free-form JSON written straight into the
 * document and rendered on the public site, so it needs a known shape and a
 * size ceiling rather than a blanket pass.
 *
 * The approach is deliberately narrow. Prose nodes stay loosely typed — the
 * editor owns their shape and Tiptap will not emit anything strange — while
 * every `spayBlock` is checked field by field and trimmed to its limits. An
 * unknown node type is stripped rather than rejected, so a document authored
 * by a newer editor build never blocks a save on an older server.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * BLOCK AND IMAGE SHAPES ARE MIRRORED IN TWO OTHER APPS. Change all three:
 *   spay-cms/src/lib/blocks.ts                            (block forms)
 *   spay-cms/src/components/editor/extensions/PostImage.tsx  (image node)
 *   spay-website/src/components/cms/TiptapRenderer.tsx    (public rendering)
 * ─────────────────────────────────────────────────────────────────────────────
 */

/**
 * Per-kind field limits, mirroring spay-cms/src/lib/blocks.ts.
 * A number is a max length; an array is the closed set of allowed values, and
 * anything outside it falls back to the first entry.
 */
const BLOCK_LIMITS = {
  assets: {
    fields: {},
    items: { symbol: 24, network: 60, note: 160 },
    maxItems: 12,
  },
  links: {
    fields: { title: 120, allLabel: 60, allHref: 500 },
    items: { tag: 40, name: 140, description: 200, href: 500 },
    maxItems: 8,
  },
  steps: {
    fields: {},
    items: { title: 140, description: 400 },
    maxItems: 15,
  },
  flow: {
    fields: { placement: ['header', 'body'] },
    items: { label: 40, href: 500 },
    maxItems: 6,
  },
  faq: {
    fields: { title: 120 },
    items: { question: 300, answer: 1200 },
    maxItems: 20,
  },
} as const;

type BlockKind = keyof typeof BLOCK_LIMITS;

const BLOCK_KINDS = Object.keys(BLOCK_LIMITS) as BlockKind[];

/** Total nodes allowed in one document — a runaway-payload backstop. */
const MAX_NODES = 5000;

/** Field limits for the body-image node, mirroring extensions/PostImage.tsx. */
const IMAGE_LIMITS = { src: 1000, alt: 300, caption: 300 } as const;

/** Where the image renders. First entry is the default for anything unknown. */
const IMAGE_PLACEMENTS = ['body', 'full'] as const;

function clampString(v: unknown, max: number): string {
  return typeof v === 'string' ? v.slice(0, max) : '';
}

function positiveInt(v: unknown): number | null {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) && n > 0 && n <= 20000 ? Math.round(n) : null;
}

/**
 * An image `src` we are willing to store: absolute http(s), or root-relative.
 * Everything else — `javascript:`, `data:` payloads, protocol-relative URLs —
 * is rejected and the node is dropped. The website re-checks at render time,
 * but a bad value should never reach the database in the first place.
 */
function safeImageSrc(v: unknown): string | null {
  const s = clampString(v, IMAGE_LIMITS.src).trim();
  if (!s) return null;
  if (s.startsWith('//')) return null;
  if (s.startsWith('/')) return s;
  return /^https?:\/\//i.test(s) ? s : null;
}

/** Coerce an image node's attrs, or null when the src is unusable. */
function sanitizeImageAttrs(attrs: unknown): Record<string, unknown> | null {
  const a = (attrs && typeof attrs === 'object' ? attrs : {}) as Record<string, unknown>;
  const src = safeImageSrc(a.src);
  if (!src) return null;
  const place = typeof a.placement === 'string' ? a.placement : '';
  return {
    src,
    alt: clampString(a.alt, IMAGE_LIMITS.alt),
    caption: clampString(a.caption, IMAGE_LIMITS.caption),
    placement: (IMAGE_PLACEMENTS as readonly string[]).includes(place)
      ? place
      : IMAGE_PLACEMENTS[0],
    width: positiveInt(a.width),
    height: positiveInt(a.height),
  };
}

/** Coerce one block's attrs into the exact shape the website renders. */
function sanitizeBlockAttrs(attrs: unknown): { kind: BlockKind; data: unknown } | null {
  const a = (attrs && typeof attrs === 'object' ? attrs : {}) as Record<string, unknown>;
  const kind = a.kind;
  if (typeof kind !== 'string' || !BLOCK_KINDS.includes(kind as BlockKind)) return null;

  const limits = BLOCK_LIMITS[kind as BlockKind];
  const raw = (a.data && typeof a.data === 'object' ? a.data : {}) as Record<string, unknown>;
  const rawFields = (raw.fields && typeof raw.fields === 'object' ? raw.fields : {}) as Record<string, unknown>;
  const rawItems = Array.isArray(raw.items) ? raw.items : [];

  const fields: Record<string, string> = {};
  for (const [name, rule] of Object.entries(limits.fields as Record<string, number | readonly string[]>)) {
    if (Array.isArray(rule)) {
      const v = typeof rawFields[name] === 'string' ? (rawFields[name] as string) : '';
      fields[name] = rule.includes(v) ? v : rule[0];
    } else {
      fields[name] = clampString(rawFields[name], rule as number);
    }
  }

  const items = rawItems.slice(0, limits.maxItems).map((row) => {
    const r = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [name, max] of Object.entries(limits.items)) {
      out[name] = clampString(r[name], max as number);
    }
    return out;
  });

  return { kind: kind as BlockKind, data: { fields, items } };
}

type TiptapNode = {
  type?: unknown;
  attrs?: unknown;
  content?: unknown;
  marks?: unknown;
  text?: unknown;
};

/**
 * Walk the document, rewriting every `spayBlock` to its sanitized form and
 * dropping blocks whose kind we don't know. Returns the cleaned node, or null
 * when the node should be removed from its parent.
 */
function sanitizeNode(node: unknown, budget: { left: number }): TiptapNode | null {
  if (!node || typeof node !== 'object') return null;
  if (budget.left-- <= 0) return null;

  const n = node as TiptapNode;

  if (n.type === 'spayBlock') {
    const attrs = sanitizeBlockAttrs(n.attrs);
    // Unknown kind → drop the node rather than ship an unrenderable one.
    return attrs ? { type: 'spayBlock', attrs } : null;
  }

  if (n.type === 'image') {
    const attrs = sanitizeImageAttrs(n.attrs);
    // Unusable src (empty, javascript:, data:) → drop rather than store it.
    return attrs ? { type: 'image', attrs } : null;
  }

  const out: TiptapNode = {};
  if (typeof n.type === 'string') out.type = n.type;
  if (typeof n.text === 'string') out.text = n.text;
  if (n.attrs && typeof n.attrs === 'object') out.attrs = n.attrs;
  if (Array.isArray(n.marks)) out.marks = n.marks;

  if (Array.isArray(n.content)) {
    const kids = n.content
      .map((child) => sanitizeNode(child, budget))
      .filter((child): child is TiptapNode => child !== null);
    out.content = kids;
  }

  return out;
}

/**
 * A Tiptap document. Parsing rewrites the value, so route handlers receive the
 * sanitized document rather than whatever the client posted.
 */
export const tiptapDocSchema = z
  .unknown()
  .transform((doc) => {
    if (!doc || typeof doc !== 'object') return { type: 'doc', content: [] };
    const cleaned = sanitizeNode(doc, { left: MAX_NODES });
    if (!cleaned || cleaned.type !== 'doc') return { type: 'doc', content: [] };
    return cleaned;
  });
