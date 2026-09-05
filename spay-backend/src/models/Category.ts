import { Schema, model, type InferSchemaType } from 'mongoose';

import { TranslationSchema } from './translation.schema';

const CategorySEOSchema = new Schema(
  {
    title:       { type: String, default: '' },
    description: { type: String, default: '' },
  },
  { _id: false }
);

const CategorySchema = new Schema(
  {
    name:        { type: String, required: true, trim: true },
    slug:        { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    description: { type: String, default: '' },          // short tagline (cards, dropdowns)
    color:       { type: String, default: '#46F1C5' },
    postCount:   { type: Number, default: 0 },

    // SEO content shown on the category landing page itself.
    // Paragraphs split by blank lines. Kept as plain text for simplicity;
    // upgrade to TipTap JSON later if rich formatting is needed.
    content:     { type: String, default: '' },
    seo:         { type: CategorySEOSchema, default: () => ({}) },

    // 0 = inherit site default (12). Per-category override for posts-per-page.
    pageSize:    { type: Number, default: 0, min: 0, max: 100 },

    /**
     * One entry per non-English language.
     *
     * A category is translated ONCE, here, rather than inside each post that
     * belongs to it. Posts also carry a denormalised `categoryName`, and when
     * that was translated per post the same category came back as "Crypto" in
     * one article and "العملات المشفرة" in another. The name a reader sees has
     * to come from a single place, and this is it.
     */
    translations: { type: [TranslationSchema], default: [] },
  },
  { timestamps: true }
);

export type ICategory = InferSchemaType<typeof CategorySchema> & { _id: Schema.Types.ObjectId };
export const Category = model('Category', CategorySchema);
