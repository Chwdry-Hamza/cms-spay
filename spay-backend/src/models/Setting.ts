import { Schema, model, type InferSchemaType } from 'mongoose';

import { TranslationSchema } from './translation.schema';

/**
 * Generic key/value store for site-wide settings.
 * Keys used by the app:
 *  - 'seo'        → site-wide SEO defaults
 *  - 'analytics'  → GA4, GTM, Meta Pixel ids + consent copy
 *  - 'robots'     → robots.txt contents
 *  - 'sitemap'    → indexing + excluded paths
 */
const SettingSchema = new Schema(
  {
    key:   { type: String, required: true, unique: true, index: true },
    value: { type: Schema.Types.Mixed, default: {} },
    /**
     * One entry per non-English language.
     *
     * Only a couple of strings in here are prose — the fallback meta
     * description and the organisation's description — but they are the
     * fallback for EVERY page that has no SEO of its own, so leaving them
     * English put an English sentence on eight translated sites at once. Which
     * strings those are is decided by an explicit list, not a walk: a setting
     * is full of look-alikes that must not be touched, like the schema.org
     * enumeration "customer service" and a postal address.
     */
    translations: { type: [TranslationSchema], default: [] },
  },
  { timestamps: true }
);

export type ISetting = InferSchemaType<typeof SettingSchema> & { _id: Schema.Types.ObjectId };
export const Setting = model('Setting', SettingSchema);
