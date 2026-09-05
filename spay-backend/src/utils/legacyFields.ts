/**
 * Normalising request bodies that still use retired field names.
 *
 * `schema` was renamed to `structuredData` because a Mongoose document already
 * has a `schema` property — its own definition — and a path with that name
 * compiles a getter that shadows it. See the note in models/Post.ts for the
 * failure it caused.
 *
 * The validation schemas still ACCEPT the old key so an admin build that has
 * not been redeployed does not silently lose a page's JSON-LD. This is where it
 * is folded into the new one, before the body ever reaches a document.
 */

type WithLegacySchema = {
  schema?: unknown;
  structuredData?: unknown;
  [key: string]: unknown;
};

/**
 * Returns `body` with any legacy `schema` key folded into `structuredData` and
 * removed.
 *
 * The new name wins when both are present: a client that sends both is a new
 * client round-tripping a document it read, and the old key is then just an
 * echo of what it was given.
 *
 * Always returns a new object — the caller assigns it onto a Mongoose document,
 * and mutating `req.body` in place would leave the retired key visible to any
 * later middleware.
 */
export function normaliseLegacyFields<T extends WithLegacySchema>(body: T): T {
  if (!('schema' in body)) return body;

  const { schema, ...rest } = body;
  const next = rest as T;

  if (next.structuredData === undefined && schema !== undefined) {
    next.structuredData = schema;
  }
  return next;
}
