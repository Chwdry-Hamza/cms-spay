/**
 * `callout` — a highlighted box that holds real editable content.
 *
 * Unlike the record-shaped blocks (see lib/blocks.ts), a callout is just prose
 * in a box, so it is a content node rather than a dialog-driven atom: the
 * editor types into it directly and the normal toolbar (bold, italic, links,
 * lists) works inside. `content: 'block+'` rather than `paragraph+` so a short
 * list inside a callout is allowed.
 *
 * Mirrored in spay-backend/src/schemas/content.schema.ts and rendered by
 * spay-website/src/components/cms/TiptapRenderer.tsx.
 */
import { Node, mergeAttributes } from '@tiptap/core';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    callout: {
      setCallout: () => ReturnType;
      unsetCallout: () => ReturnType;
      toggleCallout: () => ReturnType;
    };
  }
}

export const Callout = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,

  parseHTML() {
    return [{ tag: 'div[data-callout]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-callout': '' }), 0];
  },

  addCommands() {
    return {
      setCallout:
        () =>
        ({ commands }) =>
          commands.wrapIn(this.name),
      unsetCallout:
        () =>
        ({ commands }) =>
          commands.lift(this.name),
      toggleCallout:
        () =>
        ({ commands }) =>
          commands.toggleWrap(this.name),
    };
  },

  addKeyboardShortcuts() {
    return {
      // Escape hatch: an empty trailing paragraph inside a callout would
      // otherwise trap the cursor with no way back out to the document.
      'Mod-Shift-c': () => this.editor.commands.toggleCallout(),
    };
  },
});
