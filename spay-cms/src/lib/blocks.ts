/**
 * Rich content blocks an editor can insert into a post body.
 *
 * Two mechanisms, chosen by the shape of the content rather than by preference:
 *
 *   `callout`    — a Tiptap node with real editable content. It is prose in a
 *                  box, so it is typed into directly with the normal toolbar
 *                  (bold, links, lists all work inside it).
 *
 *   `spayBlock`  — one atom node covering every *record-shaped* block (assets,
 *                  links, steps, flow). These are repeaters of fixed fields,
 *                  not prose, so they are filled in through a form dialog and
 *                  stored as plain JSON in the node's `data` attribute.
 *
 * A sixth block later means adding one entry to BLOCK_KINDS plus a render case
 * on the website — not a new extension, dialog and validator each time.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * THIS SHAPE IS MIRRORED IN TWO OTHER APPS. Change all three together:
 *   spay-backend/src/schemas/content.schema.ts   (validation on save)
 *   spay-website/src/components/cms/TiptapRenderer.tsx  (public rendering)
 * ─────────────────────────────────────────────────────────────────────────────
 */

export type BlockKind = 'assets' | 'links' | 'steps' | 'flow' | 'faq';

/** One editable field on a block, or on one row of its repeater. */
export type FieldSpec = {
  name: string;
  label: string;
  placeholder?: string;
  /**
   * `text` is a single line, `area` a textarea, `url` a single line validated
   * as a path/URL, `select` a fixed choice (first option is the default).
   */
  input: 'text' | 'area' | 'url' | 'select';
  /** Required for `select`; ignored otherwise. */
  options?: { value: string; label: string; hint?: string }[];
  required?: boolean;
  maxLength: number;
};

export type BlockSpec = {
  kind: BlockKind;
  label: string;
  /** Shown under the label in the insert menu. */
  hint: string;
  /** Fields on the block itself (above the repeater). */
  fields: FieldSpec[];
  /** Fields repeated per row. */
  itemFields: FieldSpec[];
  itemLabel: string;
  minItems: number;
  maxItems: number;
  /** Rows created when the block is first inserted. */
  starterRows: number;
};

const URL_FIELD = (name: string, label: string, placeholder: string): FieldSpec => ({
  name, label, placeholder, input: 'url', maxLength: 500,
});

export const BLOCK_SPECS: Record<BlockKind, BlockSpec> = {
  assets: {
    kind: 'assets',
    label: 'Asset chips',
    hint: 'Grid of supported coins — symbol, network, note',
    fields: [],
    itemFields: [
      { name: 'symbol',  label: 'Symbol',  placeholder: 'USDT',            input: 'text', required: true, maxLength: 24 },
      { name: 'network', label: 'Network', placeholder: 'TRC-20 / ERC-20', input: 'text', maxLength: 60 },
      { name: 'note',    label: 'Note',    placeholder: 'Everyday balance', input: 'text', maxLength: 160 },
    ],
    itemLabel: 'Asset',
    minItems: 1,
    maxItems: 12,
    starterRows: 2,
  },

  links: {
    kind: 'links',
    label: 'Link showcase',
    hint: 'Boxed cards pointing at your other posts',
    fields: [
      { name: 'title',    label: 'Box heading', placeholder: 'Read next', input: 'text', maxLength: 120 },
      { name: 'allLabel', label: '"See all" label', placeholder: 'All guides', input: 'text', maxLength: 60 },
      URL_FIELD('allHref', '"See all" link', '/blog'),
    ],
    itemFields: [
      { name: 'tag',         label: 'Tag',         placeholder: 'Guide', input: 'text', maxLength: 40 },
      { name: 'name',        label: 'Title',       placeholder: 'Crypto Visa Card in the UAE', input: 'text', required: true, maxLength: 140 },
      { name: 'description', label: 'Description', placeholder: 'How card settlement works.', input: 'area', maxLength: 200 },
      URL_FIELD('href', 'Link', '/blog/crypto-visa-card'),
    ],
    itemLabel: 'Card',
    minItems: 1,
    maxItems: 8,
    starterRows: 2,
  },

  steps: {
    kind: 'steps',
    label: 'Steps timeline',
    hint: 'Numbered vertical timeline for a how-to',
    fields: [],
    itemFields: [
      { name: 'title',       label: 'Step title', placeholder: 'Download the app', input: 'text', required: true, maxLength: 140 },
      { name: 'description', label: 'Detail',     placeholder: 'Available on iOS and Android.', input: 'area', maxLength: 400 },
    ],
    itemLabel: 'Step',
    minItems: 1,
    maxItems: 15,
    starterRows: 3,
  },

  flow: {
    kind: 'flow',
    label: 'Flow rail',
    hint: 'Short sequence of pills — HOLD → SEND → SPEND',
    fields: [
      {
        name: 'placement',
        label: 'Show it',
        input: 'select',
        maxLength: 20,
        options: [
          { value: 'header', label: 'Under the intro', hint: 'Below the excerpt, above the author line' },
          { value: 'body',   label: 'Here in the article', hint: 'Exactly where this block sits' },
        ],
      },
    ],
    itemFields: [
      { name: 'label', label: 'Label', placeholder: 'Hold', input: 'text', required: true, maxLength: 40 },
      URL_FIELD('href', 'Jump to (optional)', '#what-a-wallet-is'),
    ],
    itemLabel: 'Stage',
    minItems: 2,
    maxItems: 6,
    starterRows: 3,
  },

  faq: {
    kind: 'faq',
    label: 'FAQ',
    hint: 'Expandable Q&A — also emitted as FAQPage structured data',
    fields: [
      { name: 'title', label: 'Heading', placeholder: 'Frequently asked questions', input: 'text', maxLength: 120 },
    ],
    itemFields: [
      { name: 'question', label: 'Question', placeholder: 'Is a crypto wallet with a card self-custody?', input: 'text', required: true, maxLength: 300 },
      { name: 'answer',   label: 'Answer',   placeholder: 'Answer in full sentences — this text is what Google reads.', input: 'area', required: true, maxLength: 1200 },
    ],
    itemLabel: 'Question',
    minItems: 1,
    maxItems: 20,
    starterRows: 3,
  },
};

export const BLOCK_KINDS = Object.keys(BLOCK_SPECS) as BlockKind[];

export type BlockItem = Record<string, string>;

/**
 * Block-level fields and repeater rows are kept in separate buckets rather than
 * flattened together — a single map would need an index signature covering both
 * `string` and `BlockItem[]`, which makes every field read ambiguous.
 */
export type BlockData = {
  fields: Record<string, string>;
  items: BlockItem[];
};

export function isBlockKind(v: unknown): v is BlockKind {
  return typeof v === 'string' && v in BLOCK_SPECS;
}

/** A field's value when nothing is stored yet — first option for a select. */
function defaultValue(f: FieldSpec): string {
  return f.input === 'select' ? (f.options?.[0]?.value ?? '') : '';
}

/**
 * Coerce one stored value to something the field can actually hold. A select
 * only ever yields one of its declared options, so a value from an older build
 * (or a hand-edited document) falls back to the default instead of leaking
 * through to the renderer.
 */
function coerceValue(f: FieldSpec, raw: unknown): string {
  const v = typeof raw === 'string' ? raw : '';
  if (f.input === 'select') {
    return f.options?.some((o) => o.value === v) ? v : defaultValue(f);
  }
  return v.slice(0, f.maxLength);
}

function emptyRow(spec: BlockSpec): BlockItem {
  return Object.fromEntries(spec.itemFields.map((f) => [f.name, defaultValue(f)]));
}

/** A fresh block, pre-filled with empty rows so the dialog opens ready to type. */
export function emptyBlockData(kind: BlockKind): BlockData {
  const spec = BLOCK_SPECS[kind];
  return {
    fields: Object.fromEntries(spec.fields.map((f) => [f.name, defaultValue(f)])),
    items: Array.from({ length: spec.starterRows }, () => emptyRow(spec)),
  };
}

/**
 * Force arbitrary stored data back into the shape the dialog and renderer
 * expect. Runs on every read, so a block saved before a field was added — or
 * hand-edited into a bad shape — still opens without throwing.
 */
export function normalizeBlockData(kind: BlockKind, raw: unknown): BlockData {
  const spec = BLOCK_SPECS[kind];
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const srcFields = (src.fields && typeof src.fields === 'object' ? src.fields : {}) as Record<string, unknown>;

  const rows = Array.isArray(src.items) ? src.items : [];
  const items = rows.slice(0, spec.maxItems).map((row) => {
    const r = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>;
    return Object.fromEntries(
      spec.itemFields.map((f) => [f.name, coerceValue(f, r[f.name])]),
    );
  });

  return {
    fields: Object.fromEntries(
      spec.fields.map((f) => [f.name, coerceValue(f, srcFields[f.name])]),
    ),
    items: items.length ? items : [emptyRow(spec)],
  };
}

/** Rows whose required fields are all filled — what actually gets rendered. */
export function usableItems(kind: BlockKind, data: BlockData): BlockItem[] {
  const required = BLOCK_SPECS[kind].itemFields.filter((f) => f.required);
  return data.items.filter((row) => required.every((f) => (row[f.name] ?? '').trim()));
}
