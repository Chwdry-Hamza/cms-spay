/**
 * `image` — a picture in the post body, chosen from the media library.
 *
 * An atom node rather than an editable figure: the caption is a single plain
 * string, so a dialog is simpler and safer than a nested content node with the
 * cursor traps that come with it.
 *
 * `width` and `height` are copied from the Media record at insert time and
 * rendered as real attributes on the public page, so the browser reserves the
 * right space before the file loads and the article doesn't shift.
 *
 * Uploading is not reimplemented here — the toolbar opens the same
 * MediaPickerModal the featured-image field uses, which already handles
 * drag-and-drop upload, search and alt text.
 *
 * Mirrored in spay-backend/src/schemas/content.schema.ts and rendered by
 * spay-website/src/components/cms/TiptapRenderer.tsx.
 */
import React from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import { Pencil, Trash2, AlertTriangle, GripVertical, ArrowUpToLine } from 'lucide-react';
import {
  Dialog, DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogDescription,
} from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import {
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui/Select';

export const IMAGE_LIMITS = { alt: 300, caption: 300, src: 1000 } as const;

/**
 * Where the image is drawn. `full` lifts it out of the article column into the
 * hero slot — full container width, with the table of contents starting below
 * it — which is the layout the blog design uses for a lead image. Everything
 * else renders in place. First option is the default for a new image.
 */
export const IMAGE_PLACEMENTS = [
  { value: 'body', label: 'Here in the article' },
  { value: 'full', label: 'Full width at the top' },
] as const;

type Placement = (typeof IMAGE_PLACEMENTS)[number]['value'];

function placement(v: unknown): Placement {
  return IMAGE_PLACEMENTS.some((p) => p.value === v) ? (v as Placement) : 'body';
}

function str(v: unknown, max: number): string {
  return typeof v === 'string' ? v.slice(0, max) : '';
}

function num(v: unknown): number | null {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

/** Alt + caption editor. Two fields, so it lives here rather than in its own file. */
function ImageMetaDialog({
  open,
  onOpenChange,
  alt,
  caption,
  place,
  onSave,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  alt: string;
  caption: string;
  place: Placement;
  onSave: (next: { alt: string; caption: string; placement: Placement }) => void;
}) {
  const [draftAlt, setDraftAlt] = React.useState(alt);
  const [draftCaption, setDraftCaption] = React.useState(caption);
  const [draftPlace, setDraftPlace] = React.useState<Placement>(place);

  React.useEffect(() => {
    if (open) {
      setDraftAlt(alt);
      setDraftCaption(caption);
      setDraftPlace(place);
    }
    // Re-seed only when the dialog opens, so a cancel doesn't leak forward.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Image details</DialogTitle>
          <DialogDescription>
            Alt text describes the image for screen readers and search engines.
            Caption is shown under the image on the page.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="img-alt">Alt text</Label>
            <Input
              id="img-alt"
              value={draftAlt}
              maxLength={IMAGE_LIMITS.alt}
              placeholder="A crypto wallet app and payment card side by side"
              onChange={(e) => setDraftAlt(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="img-caption">Caption (optional)</Label>
            <Input
              id="img-caption"
              value={draftCaption}
              maxLength={IMAGE_LIMITS.caption}
              placeholder="Leave empty for no caption"
              onChange={(e) => setDraftCaption(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="img-placement">Show it</Label>
            <Select
              value={draftPlace}
              onValueChange={(v) => setDraftPlace(placement(v))}
            >
              <SelectTrigger id="img-placement">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {IMAGE_PLACEMENTS.map((p) => (
                  <SelectItem key={p.value} value={p.value}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {draftPlace === 'full' && (
              <p className="text-[11px] text-fg-4">
                Spans the full page width above the table of contents, like a
                lead image. Only used when the post has no featured image.
              </p>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              onSave({
                alt: draftAlt.trim(),
                caption: draftCaption.trim(),
                placement: draftPlace,
              });
              onOpenChange(false);
            }}
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ImageNodeView({ node, updateAttributes, deleteNode, selected }: NodeViewProps) {
  const [editing, setEditing] = React.useState(false);
  const attrs = node.attrs as Record<string, unknown>;
  const src = str(attrs.src, IMAGE_LIMITS.src);
  const alt = str(attrs.alt, IMAGE_LIMITS.alt);
  const caption = str(attrs.caption, IMAGE_LIMITS.caption);
  const place = placement(attrs.placement);

  return (
    <NodeViewWrapper
      className={[
        'spay-image-nv my-3 rounded-spay-md border transition-colors',
        selected ? 'border-cyan-300/60' : 'border-line',
      ].join(' ')}
      data-drag-handle
    >
      <div className="flex items-center gap-2 border-b border-line bg-white/[0.02] px-3 py-1.5">
        <GripVertical className="size-3.5 shrink-0 cursor-grab text-fg-4" />
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-cyan-300">
          Image
        </span>
        {place === 'full' && (
          <span className="inline-flex items-center gap-1 rounded-spay-sm bg-cyan-300/10 px-1.5 py-0.5 text-[10px] font-medium text-cyan-300">
            <ArrowUpToLine className="size-3" />
            Full width at the top
          </span>
        )}
        {!alt && (
          <span className="inline-flex items-center gap-1 text-[11px] text-warning">
            <AlertTriangle className="size-3" />
            No alt text
          </span>
        )}
        <div className="ml-auto flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setEditing(true)}
            aria-label="Edit image details"
            className="inline-flex size-7 items-center justify-center rounded-spay-sm text-fg-3 transition-colors hover:bg-white/[0.06] hover:text-fg-1"
          >
            <Pencil className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => deleteNode()}
            aria-label="Delete image"
            className="inline-flex size-7 items-center justify-center rounded-spay-sm text-fg-3 transition-colors hover:bg-danger/15 hover:text-danger"
          >
            <Trash2 className="size-3.5" />
          </button>
        </div>
      </div>

      <div className="p-3" contentEditable={false}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          className="mx-auto block max-h-80 w-auto max-w-full rounded-spay-sm"
        />
        {caption && (
          <p className="mt-2 text-center text-xs text-fg-4">{caption}</p>
        )}
      </div>

      <ImageMetaDialog
        open={editing}
        onOpenChange={setEditing}
        alt={alt}
        caption={caption}
        place={place}
        onSave={(next) => updateAttributes(next)}
      />
    </NodeViewWrapper>
  );
}

export const PostImage = Node.create({
  name: 'image',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      src: {
        default: '',
        parseHTML: (el) => el.getAttribute('src'),
        renderHTML: (a) => ({ src: str(a.src, IMAGE_LIMITS.src) }),
      },
      alt: {
        default: '',
        parseHTML: (el) => el.getAttribute('alt'),
        renderHTML: (a) => ({ alt: str(a.alt, IMAGE_LIMITS.alt) }),
      },
      caption: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-caption'),
        renderHTML: (a) => {
          const c = str(a.caption, IMAGE_LIMITS.caption);
          return c ? { 'data-caption': c } : {};
        },
      },
      placement: {
        default: 'body',
        parseHTML: (el) => placement(el.getAttribute('data-placement')),
        renderHTML: (a) => ({ 'data-placement': placement(a.placement) }),
      },
      width: {
        default: null,
        parseHTML: (el) => num(el.getAttribute('width')),
        renderHTML: (a) => (num(a.width) ? { width: String(num(a.width)) } : {}),
      },
      height: {
        default: null,
        parseHTML: (el) => num(el.getAttribute('height')),
        renderHTML: (a) => (num(a.height) ? { height: String(num(a.height)) } : {}),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'img[src]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['img', mergeAttributes(HTMLAttributes)];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ImageNodeView);
  },
});
