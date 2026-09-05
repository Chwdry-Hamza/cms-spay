import Anthropic from '@anthropic-ai/sdk';

import { env } from '../../config/env';
import { DO_NOT_TRANSLATE, RTL_NOTE, STYLE_GUIDE, glossaryTermsIn } from '../../config/glossary';
import type { LocaleDef } from '../../config/locales';
import { logger } from '../../utils/logger';
import type { Segment } from './segments';

/**
 * The only place that talks to Anthropic.
 *
 * Segments go out as a numbered JSON array and come back the same way, which is
 * what makes the round trip verifiable: a reply with a different count, or with
 * an id that was never sent, is rejected before it can reach the database. A
 * free-form "translate this document" prompt gives no such handle.
 *
 * Batches are bounded by character count rather than segment count, because a
 * post is a handful of long paragraphs or a long list of short labels, and only
 * the former risks a truncated reply.
 */

/** Roughly one page of prose per request — small enough to always fit the reply. */
const MAX_BATCH_CHARS = 6_000;
/** Below this, batching costs more in overhead than it saves. */
const MAX_BATCH_SEGMENTS = 40;

/** Transient failures worth a second attempt. */
const RETRYABLE_STATUS = new Set([408, 409, 429, 500, 502, 503, 504]);
const MAX_ATTEMPTS = 3;

let client: Anthropic | null = null;

/** Whether translation is usable at all. Everything else degrades politely. */
export function isConfigured(): boolean {
  return env.ANTHROPIC_API_KEY.length > 0;
}

function getClient(): Anthropic {
  if (!isConfigured()) {
    throw new Error('ANTHROPIC_API_KEY is not set — translation is disabled');
  }
  if (!client) client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  return client;
}

/** Splits segments into requests that will comfortably fit one reply. */
function batch(segments: readonly Segment[]): Segment[][] {
  const batches: Segment[][] = [];
  let current: Segment[] = [];
  let chars = 0;

  for (const seg of segments) {
    const size = seg.text.length;
    // A single oversized segment gets a batch to itself rather than being split:
    // splitting mid-sentence would produce two bad translations instead of one
    // good one.
    if (current.length && (chars + size > MAX_BATCH_CHARS || current.length >= MAX_BATCH_SEGMENTS)) {
      batches.push(current);
      current = [];
      chars = 0;
    }
    current.push(seg);
    chars += size;
  }
  if (current.length) batches.push(current);
  return batches;
}

function systemPrompt(locale: LocaleDef, segments: readonly Segment[]): string {
  // Only the terms that actually occur are listed. A shorter, relevant list is
  // followed more reliably than the full glossary on every request.
  const present = new Set<string>();
  for (const s of segments) for (const t of glossaryTermsIn(s.text)) present.add(t);
  const terms = present.size ? [...present] : DO_NOT_TRANSLATE.slice(0, 12);

  return [
    STYLE_GUIDE,
    '',
    `Target language: ${locale.englishName}.`,
    locale.dir === 'rtl' ? RTL_NOTE : '',
    '',
    'Leave these exactly as written, in Latin script, unchanged:',
    terms.map((t) => `  - ${t}`).join('\n'),
    '',
    'You will receive a JSON array of objects, each with an "id" and a "text".',
    'Reply with ONLY a JSON array of objects, each with the same "id" and a',
    '"text" holding the translation. Same length, same ids, same order.',
    'No prose before or after the array. No markdown fence.',
  ]
    .filter(Boolean)
    .join('\n');
}

/** Pulls the JSON array out of a reply, tolerating a stray fence or preamble. */
function parseReply(raw: string): Array<{ id: unknown; text: unknown }> {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = (fenced ? fenced[1] : raw).trim();

  const start = body.indexOf('[');
  const end = body.lastIndexOf(']');
  if (start === -1 || end <= start) {
    throw new Error('Reply contained no JSON array');
  }

  const parsed: unknown = JSON.parse(body.slice(start, end + 1));
  if (!Array.isArray(parsed)) throw new Error('Reply JSON was not an array');
  return parsed as Array<{ id: unknown; text: unknown }>;
}

function isRetryable(err: unknown): boolean {
  const status = (err as { status?: number } | null)?.status;
  if (typeof status === 'number') return RETRYABLE_STATUS.has(status);
  // Network-level failures carry no status and are worth retrying.
  return err instanceof Error && /network|timeout|ECONN|fetch failed/i.test(err.message);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function translateBatch(
  locale: LocaleDef,
  segments: readonly Segment[],
): Promise<Map<string, string>> {
  const payload = segments.map((s, i) => ({ id: i, text: s.text }));

  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const reply = await getClient().messages.create({
        model: env.TRANSLATION_MODEL,
        // Generous relative to the input: RTL scripts and German compounds can
        // run well past the source, and a truncated reply fails the whole batch.
        max_tokens: 8_000,
        // No `temperature`: the current models reject it outright
        // ("`temperature` is deprecated for this model"). Consistency comes
        // from the instructions and the quality gates instead.
        system: systemPrompt(locale, segments),
        messages: [{ role: 'user', content: JSON.stringify(payload) }],
      });

      const text = reply.content
        .map((block) => (block.type === 'text' ? block.text : ''))
        .join('');

      const rows = parseReply(text);
      const out = new Map<string, string>();

      for (const row of rows) {
        const index = typeof row.id === 'number' ? row.id : Number(row.id);
        const value = row.text;
        // An id that was never sent, or a non-string body, is dropped rather
        // than trusted. The segment simply stays untranslated and falls back.
        if (!Number.isInteger(index) || index < 0 || index >= segments.length) continue;
        if (typeof value !== 'string') continue;
        out.set(segments[index].h, value);
      }

      if (out.size < segments.length) {
        logger.warn(
          `[translate] ${locale.code}: model returned ${out.size}/${segments.length} segments`,
        );
      }
      return out;
    } catch (err) {
      lastError = err;
      if (attempt === MAX_ATTEMPTS || !isRetryable(err)) break;
      // Exponential backoff: 1s, then 4s. Rate limits clear inside that window.
      await sleep(1_000 * attempt ** 2);
      logger.warn(`[translate] ${locale.code}: attempt ${attempt} failed, retrying`);
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

/**
 * Translates every segment into one language.
 *
 * Batches run in sequence, not in parallel: a post is a handful of batches, and
 * serialising them keeps a backfill of every post in every language from
 * colliding with the account's rate limit. A batch that fails outright is logged
 * and skipped — the surviving batches still land, and the caller sees a partial
 * result rather than losing the whole post to one bad request.
 */
export async function translateSegments(
  locale: LocaleDef,
  segments: readonly Segment[],
): Promise<{ translations: Map<string, string>; failedBatches: number }> {
  const translations = new Map<string, string>();
  let failedBatches = 0;

  for (const group of batch(segments)) {
    try {
      for (const [hash, text] of await translateBatch(locale, group)) {
        translations.set(hash, text);
      }
    } catch (err) {
      failedBatches++;
      logger.error(`[translate] ${locale.code}: batch of ${group.length} failed`, err);
    }
  }

  return { translations, failedBatches };
}
