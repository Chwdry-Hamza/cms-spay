'use client';

/**
 * Form dialog behind every record-shaped content block.
 *
 * It builds itself from the block's spec in lib/blocks.ts — block-level fields
 * on top, then a repeater of rows — so a new block kind needs no changes here.
 *
 * Edits are held in local state and only handed back on Save, so cancelling
 * leaves the document untouched. The state is re-seeded whenever the dialog
 * opens, which also covers reopening the same block after a cancel.
 */
import React from 'react';
import { Plus, Trash2, ArrowUp, ArrowDown } from 'lucide-react';
import {
  Dialog, DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogDescription,
} from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Label } from '@/components/ui/Label';
import {
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui/Select';
import {
  BLOCK_SPECS,
  normalizeBlockData,
  type BlockData,
  type BlockItem,
  type BlockKind,
  type FieldSpec,
} from '@/lib/blocks';

function Field({
  spec,
  value,
  onChange,
  id,
}: {
  spec: FieldSpec;
  value: string;
  onChange: (v: string) => void;
  id: string;
}) {
  const common = {
    id,
    value,
    maxLength: spec.maxLength,
    placeholder: spec.placeholder,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange(e.target.value),
  };

  const options = spec.options ?? [];
  const active = options.find((o) => o.value === value) ?? options[0];

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {spec.label}
        {spec.required && <span className="ml-1 text-danger">*</span>}
      </Label>

      {spec.input === 'select' ? (
        <>
          <Select value={active?.value ?? ''} onValueChange={onChange}>
            <SelectTrigger id={id}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {active?.hint && <p className="text-[11px] text-fg-4">{active.hint}</p>}
        </>
      ) : spec.input === 'area' ? (
        <Textarea {...common} className="min-h-[64px]" />
      ) : (
        <Input {...common} className={spec.input === 'url' ? 'font-mono text-xs' : undefined} />
      )}
    </div>
  );
}

export function BlockDialog({
  open,
  onOpenChange,
  kind,
  initialData,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: BlockKind;
  initialData: BlockData;
  onSave: (data: BlockData) => void;
}) {
  const spec = BLOCK_SPECS[kind];
  const [draft, setDraft] = React.useState<BlockData>(initialData);

  // Re-seed on open so a cancelled edit doesn't leak into the next one.
  React.useEffect(() => {
    if (open) setDraft(normalizeBlockData(kind, initialData));
    // `initialData` is a fresh object every render; keying on `open` + `kind`
    // is what we actually mean — re-seed when the dialog is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, kind]);

  const setField = (name: string, v: string) =>
    setDraft((d) => ({ ...d, fields: { ...d.fields, [name]: v } }));

  const setItemField = (index: number, name: string, v: string) =>
    setDraft((d) => ({
      ...d,
      items: d.items.map((row, i) => (i === index ? { ...row, [name]: v } : row)),
    }));

  const addRow = () =>
    setDraft((d) => ({
      ...d,
      items: [
        ...d.items,
        Object.fromEntries(spec.itemFields.map((f) => [f.name, ''])) as BlockItem,
      ],
    }));

  const removeRow = (index: number) =>
    setDraft((d) => ({ ...d, items: d.items.filter((_, i) => i !== index) }));

  const moveRow = (index: number, delta: number) =>
    setDraft((d) => {
      const target = index + delta;
      if (target < 0 || target >= d.items.length) return d;
      const items = [...d.items];
      [items[index], items[target]] = [items[target], items[index]];
      return { ...d, items };
    });

  const requiredFields = spec.itemFields.filter((f) => f.required);
  const filledRows = draft.items.filter((row) =>
    requiredFields.every((f) => (row[f.name] ?? '').trim()),
  ).length;
  const canSave = filledRows >= spec.minItems;

  const save = () => {
    onSave(normalizeBlockData(kind, draft));
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{spec.label}</DialogTitle>
          <DialogDescription>{spec.hint}</DialogDescription>
        </DialogHeader>

        <div className="max-h-[60vh] space-y-4 overflow-y-auto pr-1">
          {spec.fields.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {spec.fields.map((f) => (
                <Field
                  key={f.name}
                  id={`blk-${kind}-${f.name}`}
                  spec={f}
                  value={draft.fields[f.name] ?? ''}
                  onChange={(v) => setField(f.name, v)}
                />
              ))}
            </div>
          )}

          <div className="space-y-2.5">
            {draft.items.map((row, i) => (
              <div key={i} className="rounded-spay-md border border-line bg-surface-raised/40 p-3">
                <div className="mb-2.5 flex items-center gap-1">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-fg-4">
                    {spec.itemLabel} {i + 1}
                  </span>
                  <div className="ml-auto flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => moveRow(i, -1)}
                      disabled={i === 0}
                      aria-label={`Move ${spec.itemLabel.toLowerCase()} up`}
                      className="inline-flex size-6 items-center justify-center rounded-spay-sm text-fg-4 transition-colors hover:bg-white/[0.06] hover:text-fg-1 disabled:pointer-events-none disabled:opacity-30"
                    >
                      <ArrowUp className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveRow(i, 1)}
                      disabled={i === draft.items.length - 1}
                      aria-label={`Move ${spec.itemLabel.toLowerCase()} down`}
                      className="inline-flex size-6 items-center justify-center rounded-spay-sm text-fg-4 transition-colors hover:bg-white/[0.06] hover:text-fg-1 disabled:pointer-events-none disabled:opacity-30"
                    >
                      <ArrowDown className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeRow(i)}
                      disabled={draft.items.length <= 1}
                      aria-label={`Remove ${spec.itemLabel.toLowerCase()}`}
                      className="inline-flex size-6 items-center justify-center rounded-spay-sm text-fg-4 transition-colors hover:bg-danger/15 hover:text-danger disabled:pointer-events-none disabled:opacity-30"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {spec.itemFields.map((f) => (
                    <Field
                      key={f.name}
                      id={`blk-${kind}-${i}-${f.name}`}
                      spec={f}
                      value={row[f.name] ?? ''}
                      onChange={(v) => setItemField(i, f.name, v)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>

          {draft.items.length < spec.maxItems && (
            <Button variant="ghost" size="sm" onClick={addRow}>
              <Plus />
              Add {spec.itemLabel.toLowerCase()}
            </Button>
          )}
        </div>

        <DialogFooter>
          <span className="mr-auto text-xs text-fg-4">
            {canSave
              ? `${filledRows} ${filledRows === 1 ? spec.itemLabel.toLowerCase() : `${spec.itemLabel.toLowerCase()}s`} will show`
              : `Fill at least ${spec.minItems} ${spec.minItems === 1 ? spec.itemLabel.toLowerCase() : `${spec.itemLabel.toLowerCase()}s`} to save`}
          </span>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={save} disabled={!canSave}>
            Save block
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
