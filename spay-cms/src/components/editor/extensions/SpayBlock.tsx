/**
 * `spayBlock` — the single atom node behind every record-shaped content block
 * (asset chips, link showcase, steps timeline, flow rail).
 *
 * The node stores only `kind` + `data` (plain JSON). All four blocks share this
 * one extension, one node view and one dialog, so adding a fifth is an entry in
 * lib/blocks.ts rather than a new extension — see the rationale there.
 *
 * The node view renders an approximation of the published block and owns its
 * own edit dialog, so editing happens in place with no position plumbing back
 * up to the toolbar.
 *
 * Mirrored in spay-backend/src/schemas/content.schema.ts and rendered for real
 * by spay-website/src/components/cms/TiptapRenderer.tsx.
 */
import React from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import { Pencil, Trash2, GripVertical, ArrowUpToLine } from 'lucide-react';
import {
  BLOCK_SPECS,
  isBlockKind,
  normalizeBlockData,
  usableItems,
  type BlockData,
  type BlockKind,
} from '@/lib/blocks';
import { BlockDialog } from '../BlockDialog';

/** Read the node's attrs back as a valid kind + normalized data, always. */
function readNode(attrs: Record<string, unknown>): { kind: BlockKind; data: BlockData } {
  const kind: BlockKind = isBlockKind(attrs.kind) ? attrs.kind : 'assets';
  return { kind, data: normalizeBlockData(kind, attrs.data) };
}

function BlockNodeView({ node, updateAttributes, deleteNode, selected }: NodeViewProps) {
  const [editing, setEditing] = React.useState(false);
  const { kind, data } = readNode(node.attrs as Record<string, unknown>);
  const spec = BLOCK_SPECS[kind];
  const rows = usableItems(kind, data);

  return (
    <NodeViewWrapper
      className={[
        'spay-block-nv my-3 rounded-spay-md border bg-surface/40 transition-colors',
        selected ? 'border-cyan-300/60' : 'border-line',
      ].join(' ')}
      data-drag-handle
    >
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-line bg-white/[0.02]">
        <GripVertical className="size-3.5 text-fg-4 shrink-0 cursor-grab" />
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-cyan-300">
          {spec.label}
        </span>
        <span className="text-[11px] text-fg-4">
          {rows.length} {rows.length === 1 ? spec.itemLabel.toLowerCase() : `${spec.itemLabel.toLowerCase()}s`}
        </span>
        {/* A header-placed block renders far from where it sits in the doc —
            say so, or the editor will think it's in the wrong place. */}
        {data.fields.placement === 'header' && (
          <span className="inline-flex items-center gap-1 rounded-spay-sm bg-cyan-300/10 px-1.5 py-0.5 text-[10px] font-medium text-cyan-300">
            <ArrowUpToLine className="size-3" />
            Shown under the intro
          </span>
        )}
        <div className="ml-auto flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setEditing(true)}
            aria-label={`Edit ${spec.label}`}
            className="inline-flex items-center justify-center size-7 rounded-spay-sm text-fg-3 hover:bg-white/[0.06] hover:text-fg-1 transition-colors"
          >
            <Pencil className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => deleteNode()}
            aria-label={`Delete ${spec.label}`}
            className="inline-flex items-center justify-center size-7 rounded-spay-sm text-fg-3 hover:bg-danger/15 hover:text-danger transition-colors"
          >
            <Trash2 className="size-3.5" />
          </button>
        </div>
      </div>

      <div className="p-3" contentEditable={false}>
        {rows.length === 0 ? (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="w-full rounded-spay-sm border border-dashed border-line px-3 py-4 text-xs text-fg-4 transition-colors hover:border-cyan-300/40 hover:text-fg-2"
          >
            Empty — click to add {spec.itemLabel.toLowerCase()}s
          </button>
        ) : (
          <BlockPreview kind={kind} data={data} rows={rows} />
        )}
      </div>

      <BlockDialog
        open={editing}
        onOpenChange={setEditing}
        kind={kind}
        initialData={data}
        onSave={(next) => updateAttributes({ data: next })}
      />
    </NodeViewWrapper>
  );
}

/** Compact in-editor approximation of the published block. */
function BlockPreview({
  kind,
  data,
  rows,
}: {
  kind: BlockKind;
  data: BlockData;
  rows: Record<string, string>[];
}) {
  if (kind === 'assets') {
    return (
      <div className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(9rem,1fr))]">
        {rows.map((r, i) => (
          <div key={i} className="rounded-spay-sm border border-line bg-surface-deeper/50 p-2.5">
            <div className="font-display text-sm font-bold text-fg-1">{r.symbol}</div>
            {r.network && <div className="font-mono text-[10px] text-cyan-300">{r.network}</div>}
            {r.note && <div className="mt-1 text-[11px] leading-snug text-fg-4">{r.note}</div>}
          </div>
        ))}
      </div>
    );
  }

  if (kind === 'links') {
    return (
      <div className="space-y-2">
        {(data.fields.title || data.fields.allLabel) && (
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-display text-sm font-semibold text-fg-1">{data.fields.title}</span>
            {data.fields.allLabel && (
              <span className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
                {data.fields.allLabel}
              </span>
            )}
          </div>
        )}
        <div className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(11rem,1fr))]">
          {rows.map((r, i) => (
            <div key={i} className="rounded-spay-sm border border-line bg-surface-deeper/50 p-2.5">
              {r.tag && (
                <div className="font-mono text-[9px] uppercase tracking-[0.14em] text-cyan-300">{r.tag}</div>
              )}
              <div className="mt-1 font-display text-[13px] font-semibold leading-snug text-fg-1">{r.name}</div>
              {r.description && <div className="mt-1 text-[11px] leading-snug text-fg-4">{r.description}</div>}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (kind === 'faq') {
    return (
      <div className="space-y-2">
        {data.fields.title && (
          <div className="font-display text-sm font-semibold text-fg-1">{data.fields.title}</div>
        )}
        <div className="border-t border-line">
          {rows.map((r, i) => (
            <div key={i} className="border-b border-line py-2">
              <div className="text-[13px] font-semibold text-fg-1">{r.question}</div>
              {r.answer && (
                <div className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-fg-4">{r.answer}</div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (kind === 'steps') {
    return (
      <ol className="space-y-2">
        {rows.map((r, i) => (
          <li key={i} className="flex gap-2.5">
            <span className="mt-px inline-flex size-5 shrink-0 items-center justify-center rounded-full border border-cyan-300/40 font-mono text-[10px] font-bold text-cyan-300">
              {i + 1}
            </span>
            <span>
              <span className="block text-[13px] font-semibold text-fg-1">{r.title}</span>
              {r.description && (
                <span className="block text-[11px] leading-snug text-fg-4">{r.description}</span>
              )}
            </span>
          </li>
        ))}
      </ol>
    );
  }

  // flow
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {rows.map((r, i) => (
        <React.Fragment key={i}>
          {i > 0 && <span className="font-mono text-xs text-fg-4">→</span>}
          <span className="inline-flex items-baseline gap-1.5 rounded-spay-sm border border-line bg-surface-deeper/50 px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-fg-1">
            <b className="text-cyan-300">{String(i + 1).padStart(2, '0')}</b>
            {r.label}
          </span>
        </React.Fragment>
      ))}
    </div>
  );
}

export const SpayBlock = Node.create({
  name: 'spayBlock',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      kind: {
        default: 'assets',
        parseHTML: (el) => el.getAttribute('data-kind'),
        renderHTML: (attrs) => ({ 'data-kind': String(attrs.kind ?? 'assets') }),
      },
      data: {
        default: {},
        // Serialized as JSON so copy/paste between documents survives the trip
        // through the clipboard's HTML representation.
        parseHTML: (el) => {
          try {
            return JSON.parse(el.getAttribute('data-block') ?? '{}');
          } catch {
            return {};
          }
        },
        renderHTML: (attrs) => ({ 'data-block': JSON.stringify(attrs.data ?? {}) }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-spay-block]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-spay-block': '' })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(BlockNodeView);
  },
});
