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

// Per-post raw HTML/JS injected into the public post. See codeInjectionSchema
// in schemas/common.schema.ts for the rationale (admin-authored, unsanitized).
const CodeInjectionSchema = new Schema(
  {
    header: { type: String, default: '' },
    body:   { type: String, default: '' },
    footer: { type: String, default: '' },
  },
  { _id: false }
);

const PostSchema = new Schema(
  {
    title:   { type: String, required: true, trim: true },
    slug:    { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    excerpt: { type: String, default: '' },
    status:  { type: String, enum: ['draft', 'published', 'scheduled'], default: 'draft', index: true },

    content: { type: Schema.Types.Mixed, default: { type: 'doc', content: [] } },

    cover:   { type: String, default: '' },
    coverMedia: { type: Schema.Types.ObjectId, ref: 'Media' },
    readTime: { type: Number, default: 0 },

    category:     { type: Schema.Types.ObjectId, ref: 'Category', index: true },
    categoryName: { type: String, default: '' },
    tags:         { type: [String], default: [], index: true },

    seo:         { type: SEOSchema, default: () => ({}) },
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
    performance: { type: PerformanceSchema, default: () => ({}) },
    codeInjection: { type: CodeInjectionSchema, default: () => ({}) },

    author:     { type: Schema.Types.ObjectId, ref: 'User' },
    authorName: { type: String, default: '' },

    publishedAt: { type: Date, index: true },
    scheduledAt: { type: Date },

    /**
     * One entry per non-English language, added by the translation service.
     *
     * An array rather than a Map keyed by locale: Mongo forbids "." and a
     * leading "$" in document keys, and an array sidesteps that class of bug
     * entirely for a list this short.
     *
     * Everything here is derived — it can be rebuilt from the English source at
     * any time — which is why revisions deliberately exclude it.
     */
    translations: { type: [TranslationSchema], default: [] },
  },
  { timestamps: true }
);

PostSchema.index({ title: 'text', slug: 'text', excerpt: 'text', tags: 'text' });

export type IPost = InferSchemaType<typeof PostSchema> & { _id: Schema.Types.ObjectId };
export const Post = model('Post', PostSchema);
