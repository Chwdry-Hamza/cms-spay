'use client';

import React from 'react';
import {
  Languages, Loader2, RefreshCw, AlertTriangle, Check, Pencil, X,
} from 'lucide-react';

import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/Dialog';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { Textarea } from '@/components/ui/Textarea';
import { EmptyState } from '@/components/ui/EmptyState';
import { useToast } from '@/components/ui/Toaster';
import { apiErrorMessage } from '@/lib/api';
import { cn, relativeTime } from '@/lib/utils';
import {
  useTranslationConfig,
  useTranslationStatus,
  useTranslationSegments,
  useRunTranslation,
  useSaveTranslationSegment,
  type TranslationLocaleStatus,
  type TranslationSegment,
} from '@/lib/queries';

/**
 * Translation review for one post.
 *
 * Posts are written in English; the backend translates them. This is where an
 * editor sees what came back and does something about it.
 *
 * The design goal is that someone who reads no Urdu can still tell whether the
 * Urdu is safe to publish. Two things carry that:
 *
 *   - Coverage. Every string either has a translation or falls back to English,
 *     so "98%" means two sentences on the page are still in English — a fact
 *     that needs no knowledge of the language to act on.
 *   - Issues. The same automated gates that ran at translation time re-run on
 *     read, so a segment that lost a brand name or mangled a price is flagged
 *     next to the sentence it came from.
 */
export function TranslationsDrawer({
  open,
  onOpenChange,
  postId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  postId?: string;
}) {
  const config = useTranslationConfig();
  const status = useTranslationStatus(postId, open);
  const run = useRunTranslation(postId);
  const { toast } = useToast();

  /** Which language's segments are expanded. Null = the overview list. */
  const [reviewing, setReviewing] = React.useState<string | null>(null);

  // Reopening should always land on the overview, never on whichever language
  // happened to be open last time.
  React.useEffect(() => {
    if (!open) setReviewing(null);
  }, [open]);

  const locales = status.data?.locales ?? [];
  const busy = run.isPending;

  const doRun = async (opts: { locales?: string[]; force?: boolean }) => {
    try {
      const { results } = await run.mutateAsync(opts);
      const failed = results.filter((r) => r.status === 'failed');
      const rejected = results.reduce((n, r) => n + r.rejected, 0);
      const fresh = results.reduce((n, r) => n + r.translated, 0);

      if (failed.length) {
        toast({
          title: `${failed.length} language(s) failed`,
          description: failed.map((f) => `${f.locale}: ${f.error ?? 'unknown'}`).join(' · '),
          variant: 'danger',
        });
      } else {
        toast({
          title: fresh ? `Translated ${fresh} segment(s)` : 'Everything already up to date',
          description: rejected ? `${rejected} rejected by checks — those stay English.` : undefined,
          variant: rejected ? 'warning' : 'success',
        });
      }
    } catch (err) {
      toast({ title: 'Translation failed', description: apiErrorMessage(err), variant: 'danger' });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl p-0 gap-0 overflow-hidden">
        <DialogHeader className="p-6 pb-4 border-b border-line">
          <DialogTitle className="flex items-center gap-2">
            <Languages className="size-4 text-cyan-300" />
            {reviewing
              ? `Review — ${locales.find((l) => l.code === reviewing)?.label ?? reviewing}`
              : 'Translations'}
          </DialogTitle>
        </DialogHeader>

        {!config.data?.configured ? (
          <div className="p-6">
            <EmptyState
              icon={<AlertTriangle />}
              title="Translation is not configured"
              description="Set ANTHROPIC_API_KEY in the backend .env and restart it."
            />
          </div>
        ) : reviewing ? (
          <SegmentReview
            postId={postId}
            locale={reviewing}
            onBack={() => setReviewing(null)}
          />
        ) : (
          <>
            <div className="max-h-[55vh] overflow-y-auto divide-y divide-line">
              {status.isLoading ? (
                <div className="p-6 space-y-3">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <Skeleton key={i} className="h-12 w-full rounded-spay-sm" />
                  ))}
                </div>
              ) : status.isError ? (
                <div className="p-6 text-sm text-danger">{apiErrorMessage(status.error)}</div>
              ) : (
                locales.map((l) => (
                  <LocaleRow
                    key={l.code}
                    locale={l}
                    busy={busy}
                    onReview={() => setReviewing(l.code)}
                    onRetranslate={() => doRun({ locales: [l.code], force: true })}
                  />
                ))
              )}
            </div>

            <div className="p-4 border-t border-line flex items-center justify-end gap-3">
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" disabled={busy} onClick={() => doRun({ force: true })}>
                  <RefreshCw className={cn('size-3.5', busy && 'animate-spin')} />
                  Re-translate all
                </Button>
                <Button size="sm" disabled={busy} onClick={() => doRun({})}>
                  {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Languages className="size-3.5" />}
                  Translate missing
                </Button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** One language in the overview list. */
function LocaleRow({
  locale, busy, onReview, onRetranslate,
}: {
  locale: TranslationLocaleStatus;
  busy: boolean;
  onReview: () => void;
  onRetranslate: () => void;
}) {
  const problems = locale.checks.filter((c) => !c.ok);
  const complete = locale.coverage === 100 && locale.status === 'ready';

  return (
    <div className="px-6 py-3 flex items-center gap-4">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium" dir={locale.dir}>{locale.label}</span>

          {locale.status === 'failed' ? (
            <Badge variant="danger">failed</Badge>
          ) : complete ? (
            <Badge variant="success">ready</Badge>
          ) : locale.status === 'pending' ? (
            <Badge variant="outline">not translated</Badge>
          ) : (
            <Badge variant="warning">{locale.coverage}%</Badge>
          )}

          {locale.humanEdited > 0 && (
            <Badge variant="outline" title="Edited by hand — re-translation will not overwrite these">
              <Pencil className="size-3" />
              {locale.humanEdited}
            </Badge>
          )}
        </div>

        <p className="text-[11px] text-fg-4 mt-0.5 truncate">
          {locale.status === 'pending'
            ? 'Never run'
            : `${locale.translated}/${locale.total} segments`}
          {locale.translatedAt && ` · ${relativeTime(locale.translatedAt)}`}
          {locale.error && ` · ${locale.error}`}
          {problems.length > 0 && ` · ${problems.map((p) => p.id).join(', ')}`}
        </p>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <Button variant="ghost" size="sm" disabled={busy} onClick={onRetranslate} title="Re-translate this language">
          <RefreshCw className="size-3.5" />
        </Button>
        <Button variant="ghost" size="sm" disabled={locale.status === 'pending'} onClick={onReview}>
          Review
        </Button>
      </div>
    </div>
  );
}

/** English beside its translation, every string editable. */
function SegmentReview({
  postId, locale, onBack,
}: {
  postId?: string;
  locale: string;
  onBack: () => void;
}) {
  const { data, isLoading, isError, error } = useTranslationSegments(postId, locale);
  const save = useSaveTranslationSegment(postId);
  const { toast } = useToast();

  const [editing, setEditing] = React.useState<string | null>(null);
  const [value, setValue] = React.useState('');
  /** Show only the strings that need attention — the common review path. */
  const [onlyIssues, setOnlyIssues] = React.useState(false);

  const segments = data?.segments ?? [];
  const needsAttention = (s: TranslationSegment) => !s.text || s.issues.length > 0;
  const shown = onlyIssues ? segments.filter(needsAttention) : segments;
  const problemCount = segments.filter(needsAttention).length;

  const commit = async (seg: TranslationSegment) => {
    try {
      await save.mutateAsync({ locale, source: seg.source, text: value });
      toast({ title: 'Saved', description: 'Re-translation will not overwrite this.', variant: 'success' });
      setEditing(null);
    } catch (err) {
      toast({ title: 'Could not save', description: apiErrorMessage(err), variant: 'danger' });
    }
  };

  return (
    <>
      <div className="px-6 py-2 border-b border-line flex items-center justify-between gap-3">
        <Button variant="ghost" size="sm" onClick={onBack}>← All languages</Button>
        <div className="flex items-center gap-2">
          {problemCount > 0 && (
            <Button
              variant={onlyIssues ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setOnlyIssues((v) => !v)}
            >
              <AlertTriangle className="size-3.5" />
              {problemCount} need attention
            </Button>
          )}
          <span className="text-[11px] text-fg-4">{segments.length} segments</span>
        </div>
      </div>

      <div className="max-h-[55vh] overflow-y-auto divide-y divide-line">
        {isLoading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-16 w-full rounded-spay-sm" />
            ))}
          </div>
        ) : isError ? (
          <div className="p-6 text-sm text-danger">{apiErrorMessage(error)}</div>
        ) : shown.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Check />}
              title={onlyIssues ? 'Nothing needs attention' : 'No segments'}
              description={onlyIssues ? 'Every string is translated and passed its checks.' : undefined}
            />
          </div>
        ) : (
          shown.map((seg) => {
            const isEditing = editing === seg.h;
            return (
              <div key={seg.h} className="px-6 py-3 space-y-1.5">
                <p className="text-[12px] text-fg-4 leading-snug whitespace-pre-wrap">{seg.source}</p>

                {isEditing ? (
                  <div className="space-y-2">
                    <Textarea
                      value={value}
                      onChange={(e) => setValue(e.target.value)}
                      dir={data?.dir}
                      rows={Math.min(6, Math.max(2, Math.ceil(value.length / 60)))}
                      autoFocus
                    />
                    <div className="flex items-center gap-2">
                      <Button size="sm" disabled={save.isPending} onClick={() => commit(seg)}>
                        {save.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                        Save
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setEditing(null)}>
                        <X className="size-3.5" />
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => { setEditing(seg.h); setValue(seg.text); }}
                    className={cn(
                      'w-full text-left text-sm leading-snug rounded-spay-xs px-2 py-1 -mx-2',
                      'hover:bg-white/[0.04] transition-colors whitespace-pre-wrap',
                      !seg.text && 'text-amber-300 italic',
                    )}
                    dir={seg.text ? data?.dir : 'ltr'}
                  >
                    {seg.text || 'Not translated — this sentence shows in English'}
                  </button>
                )}

                {(seg.human || seg.issues.length > 0) && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {seg.human && (
                      <Badge variant="outline"><Pencil className="size-3" />edited by hand</Badge>
                    )}
                    {seg.issues.map((i) => (
                      <Badge key={i.id} variant="warning" title={i.detail}>
                        <AlertTriangle className="size-3" />
                        {i.id}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </>
  );
}
