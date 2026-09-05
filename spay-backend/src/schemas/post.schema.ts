import { z } from 'zod';
import { seoSchema, statusEnum, structuredDataSchema, performanceSchema, codeInjectionSchema } from './common.schema';
import { tiptapDocSchema } from './content.schema';

export const postCreateSchema = z.object({
  title:   z.string().min(1).max(200),
  slug:    z.string().min(1).max(200).optional(),
  status:  statusEnum.default('draft'),
  excerpt: z.string().max(500).default(''),
  // Sanitized rather than passed through — see content.schema.ts. Stays
  // `.optional()` so a PATCH that omits it leaves the stored body alone.
  content: tiptapDocSchema.optional(),
  cover:      z.string().max(500).default(''),
  coverMedia: z.string().nullable().optional(), // Media ObjectId
  category:   z.string().optional(),            // Category ObjectId
  tags:    z.array(z.string()).max(40).default([]),
  readTime: z.number().int().min(0).max(120).default(0),
  seo:     seoSchema.optional(),
  // JSON-LD. Named `structuredData`, never `schema` — see the note in
  // models/Post.ts for why that name breaks Mongoose.
  structuredData: structuredDataSchema.optional(),
  /**
   * Accepted only so an admin build that still sends the old key does not
   * silently drop its JSON-LD. Normalised to `structuredData` in the route and
   * never stored under this name. Remove once no old client is in use.
   */
  schema: structuredDataSchema.optional(),
  performance: performanceSchema.optional(),
  codeInjection: codeInjectionSchema.optional(),
  scheduledAt: z.coerce.date().optional(),
});

export const postUpdateSchema = postCreateSchema.partial();
