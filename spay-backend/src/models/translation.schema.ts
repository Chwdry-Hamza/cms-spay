import { Schema } from 'mongoose';

/**
 * The translation sub-schemas, shared by every translatable document.
 *
 * Posts and categories store translations identically, so the shape lives here
 * rather than being written twice and drifting. See
 * services/translation/segments.ts for why a translation is a set of segments
 * keyed by a hash of the ENGLISH source rather than a second copy.
 */

/** One translated string, stored against a hash of its English source. */
export const TranslationSegmentSchema = new Schema(
  {
    /** 16-hex SHA-256 prefix of the English source. */
    h: { type: String, required: true },
    /** The translation. */
    t: { type: String, default: '' },
    /**
     * Set when a person edited this string in the CMS. Automatic
     * re-translation never overwrites it — only a change to the English source
     * retires it, because at that point it translates a sentence that is gone.
     */
    human: { type: Boolean, default: false },
  },
  { _id: false }
);

/** Outcome of one automated quality gate, summarised across the document. */
export const TranslationCheckSchema = new Schema(
  {
    id: { type: String, required: true },
    ok: { type: Boolean, required: true },
    detail: { type: String, default: '' },
  },
  { _id: false }
);

/** Everything known about one language's version of a document. */
export const TranslationSchema = new Schema(
  {
    locale: { type: String, required: true },
    segments: { type: [TranslationSegmentSchema], default: [] },

    status: {
      type: String,
      enum: ['pending', 'ready', 'partial', 'failed'],
      default: 'pending',
    },

    /** Per-check summary, so the admin can show what was verified. */
    checks: { type: [TranslationCheckSchema], default: [] },

    /** Last failure, for the admin. Empty once a run succeeds. */
    error: { type: String, default: '' },

    /** Which model produced this, so a model change can be traced. */
    model: { type: String, default: '' },

    translatedAt: { type: Date },
  },
  { _id: false }
);
