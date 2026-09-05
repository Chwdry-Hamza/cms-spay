import { Schema, model, type InferSchemaType } from 'mongoose';

import { TranslationSchema } from './translation.schema';

const SEOSchema = new Schema(
  {
    title:       { type: String, default: '' },
    description: { type: String, default: '' },
    canonical:   { type: String, default: '' },
    noindex:     { type: Boolean, default: false },
    nofollow:    { type: Boolean, default: false },
    og: {
      title:       { type: String, default: '' },
      description: { type: String, default: '' },
      image:       { type: String, default: '' },
    },
    twitter: {
      card:        { type: String, default: 'summary_large_image' },
      title:       { type: String, default: '' },
      description: { type: String, default: '' },
      image:       { type: String, default: '' },
    },
  },
  { _id: false }
);

const StructuredDataSchema = new Schema(
  {
    type:    { type: String, enum: ['none', 'article', 'faq', 'service', 'custom'], default: 'none' },
    faq:     { type: [{ _id: false, q: String, a: String }], default: [] },
    service: {
      name:        { type: String, default: '' },
      description: { type: String, default: '' },
      serviceType: { type: String, default: '' },
      areaServed:  { type: String, default: '' },
      priceRange:  { type: String, default: '' },
    },
    customJsonLd: { type: String, default: '' },
  },
  { _id: false }
);

const PerformanceSchema = new Schema(
  {
    skipAnalytics:     { type: Boolean, default: false },
    disableCache:      { type: Boolean, default: false },
    lazyLoadImages:    { type: Boolean, default: true },
  },
  { _id: false }
);

// Per-page raw HTML/JS injected into the public page. See codeInjectionSchema
// in schemas/common.schema.ts for the rationale (admin-authored, unsanitized).
const CodeInjectionSchema = new Schema(
  {
    header: { type: String, default: '' },
    body:   { type: String, default: '' },
    footer: { type: String, default: '' },
  },
  { _id: false }
);

const PageSchema = new Schema(
  {
    title:    { type: String, required: true, trim: true },
    slug:     { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    status:   { type: String, enum: ['draft', 'published', 'scheduled'], default: 'draft', index: true },
    template: { type: String, default: 'Content' },

    // TipTap JSON document
    content:  { type: Schema.Types.Mixed, default: { type: 'doc', content: [] } },
    excerpt:  { type: String, default: '' },

    // Structured content overrides for code-driven pages (e.g. the homepage).
    // Free-form object keyed by section; the website merges these over its
    // built-in defaults. Only meaningful for reserved/landing pages.
    sections: { type: Schema.Types.Mixed, default: {} },

    seo:           { type: SEOSchema, default: () => ({}) },
    /**
     * JSON-LD structured data.
     *
     * NOT named `schema`. Mongoose gives every document its own `schema`
     * property — that is how it finds the document's own definition — and a
     * path with that name compiles a getter on the document prototype which
     * shadows it. Mongoose then reads THIS value where it expects its own
     * Schema, and `SchemaArray.cast` dies on `doc.schema.indexedPaths()` while
     * applying an array default. The symptom is remote from the cause: saving
     * any hydrated post failed with "tags: Cannot read properties of undefined
     * (reading 'indexedPaths')".
     */
    structuredData: { type: StructuredDataSchema, default: () => ({}) },

    /**
     * One entry per non-English language.
     *
     * A page's copy lives in `sections`, so this is where its translation lives
     * too — one segment per English string, keyed by a hash of that string. The
     * five design pages were translated in files under spay-website/src/i18n
     * before this existed; those translations are seeded in here, marked
     * `human`, so nothing is re-translated and nothing is lost.
     */
    /*
     * Every English string the website actually renders on this page, in
     * document order — what the translator works from.
     *
     * It is NOT derivable from `sections`. `sections` holds only the leaves an
     * editor overrode; the rest of the page comes from defaults that live in
     * the website's code and are deliberately not copied here, so that
     * improving them reaches every page without a migration. Collecting
     * segments from `sections` alone would translate the handful of overridden
     * strings and prune everything else — which is exactly what happened to
     * /contact: a re-translation cut 29 stored segments down to 2.
     *
     * So the website posts this list on `/pages/register`, and it is the only
     * thing here that knows the whole page. It also means a new string added
     * to the design is translated on its own, with no seed and no migration.
     */
    translationSource: { type: [String], default: [] },
    translations: { type: [TranslationSchema], default: [] },
    performance:   { type: PerformanceSchema, default: () => ({}) },
    codeInjection: { type: CodeInjectionSchema, default: () => ({}) },
    featuredImage: { type: Schema.Types.ObjectId, ref: 'Media' },

    author:      { type: Schema.Types.ObjectId, ref: 'User' },
    authorName:  { type: String, default: '' },

    publishedAt: { type: Date, index: true },
    scheduledAt: { type: Date },
  },
  { timestamps: true }
);

PageSchema.index({ title: 'text', slug: 'text', excerpt: 'text' });

export type IPage = InferSchemaType<typeof PageSchema> & { _id: Schema.Types.ObjectId };
export const Page = model('Page', PageSchema);
