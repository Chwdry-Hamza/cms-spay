'use client';

import { useQuery, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { api } from './api';

/**
 * Warm the React-Query cache for whichever section the user is about to open.
 * Wired to onMouseEnter / onFocus on the sidebar links so that by the time the
 * click lands, the listing data is already in-flight (or even resolved). The
 * defaults set in Providers.tsx (5 min staleTime) mean repeat hovers don't
 * re-fetch.
 */
export function prefetchForRoute(qc: QueryClient, href: string): void {
  const fetchOnce = <T,>(key: unknown[], url: string, params?: Record<string, unknown>) =>
    qc.prefetchQuery({
      queryKey: key,
      queryFn: () => api.get<T>(url, params ? { params } : undefined).then((r) => r.data),
    });

  switch (href) {
    case '/':
      fetchOnce(['stats'], '/api/stats');
      break;
    case '/pages':
      fetchOnce(['pages', { page: 1, limit: 10 }], '/api/pages', { page: 1, limit: 10 });
      break;
    case '/posts':
      fetchOnce(['posts', { page: 1, limit: 10 }], '/api/posts', { page: 1, limit: 10 });
      break;
    case '/categories':
      qc.prefetchQuery({
        queryKey: ['categories'],
        queryFn: () => api.get<{ items: unknown[] }>('/api/categories').then((r) => r.data.items),
      });
      break;
    case '/media':
      qc.prefetchQuery({
        queryKey: ['media', { q: undefined }],
        queryFn: () => api.get<{ items: unknown[] }>('/api/media').then((r) => r.data.items),
      });
      break;
    case '/redirects':
      qc.prefetchQuery({
        queryKey: ['redirects', undefined],
        queryFn: () => api.get<{ items: unknown[] }>('/api/redirects').then((r) => r.data.items),
      });
      break;
    case '/logs-404':
      fetchOnce(['logs-404', false], '/api/logs-404', { hideResolved: '0' });
      break;
    default:
      // /seo, /sitemap, /analytics use settings — cheap to load, skip prefetch.
      break;
  }
}

// ─── Types (mirror the backend shape) ──────────────────────────────
export type ContentStatus = 'draft' | 'published' | 'scheduled';

export type SEO = {
  title: string;
  description: string;
  canonical: string;
  /** The editor's own "keep this page out of search" switch. */
  noindex: boolean;
  nofollow: boolean;
  og: { title: string; description: string; image: string };
  twitter: { card: string; title: string; description: string; image?: string };
};

export type StructuredData = {
  // 'none' is retained for backward-compat with already-saved docs, but it is
  // no longer offered in the picker — new content defaults to 'article'.
  type: 'none' | 'article' | 'faq' | 'service' | 'custom';
  faq: { q: string; a: string }[];
  service: {
    name: string;
    description: string;
    serviceType: string;
    areaServed: string;
    priceRange: string;
  };
  customJsonLd: string;
};

export const emptyStructuredData: StructuredData = {
  type: 'article',
  faq: [],
  service: { name: '', description: '', serviceType: '', areaServed: '', priceRange: '' },
  customJsonLd: '',
};

export type Performance = {
  skipAnalytics: boolean;
};

export const emptyPerformance: Performance = {
  skipAnalytics: false,
};

/** Per-page/post raw HTML/JS snippets (header / body / footer). */
export type CodeInjection = {
  header: string;
  body: string;
  footer: string;
};

export const emptyCodeInjection: CodeInjection = {
  header: '',
  body: '',
  footer: '',
};

export type Page = {
  _id: string;
  title: string;
  slug: string;
  status: ContentStatus;
  template: string;
  content: any;
  /** Structured section overrides for code-driven pages (homepage). */
  sections?: Record<string, any>;
  excerpt: string;
  seo: SEO;
  /**
   * JSON-LD. Renamed from `schema` in the backend — a Mongoose document already
   * owns that property name, and the collision broke saving any existing post.
   * `schema` stays declared so a response from a backend that has not been
   * redeployed still type-checks.
   */
  structuredData?: StructuredData;
  /** @deprecated Retired name — read `structuredData` first. */
  schema?: StructuredData;
  performance?: Performance;
  codeInjection?: CodeInjection;
  featuredImage?: string | { _id: string; url: string; alt: string; variants?: Record<string, string>; width?: number; height?: number } | null;
  authorName?: string;
  publishedAt?: string | null;
  scheduledAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Post = {
  _id: string;
  title: string;
  slug: string;
  status: ContentStatus;
  excerpt: string;
  content: any;
  cover: string;
  coverMedia?: string | { _id: string; url: string; alt: string; variants?: Record<string, string>; width?: number; height?: number } | null;
  category?: { _id: string; name: string; slug: string; color: string } | string;
  categoryName: string;
  tags: string[];
  seo: SEO;
  /**
   * JSON-LD. Renamed from `schema` in the backend — a Mongoose document already
   * owns that property name, and the collision broke saving any existing post.
   * `schema` stays declared so a response from a backend that has not been
   * redeployed still type-checks.
   */
  structuredData?: StructuredData;
  /** @deprecated Retired name — read `structuredData` first. */
  schema?: StructuredData;
  performance?: Performance;
  codeInjection?: CodeInjection;
  readTime: number;
  authorName?: string;
  publishedAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CategorySEO = {
  title?: string;
  description?: string;
};

export type Category = {
  _id: string;
  name: string;
  slug: string;
  description: string;
  color: string;
  postCount: number;
  content?: string;
  seo?: CategorySEO;
  pageSize?: number;
};

export type MediaItem = {
  _id: string;
  name: string;
  filename: string;
  url: string;
  type: 'image' | 'video' | 'document';
  mime: string;
  size: number;
  width?: number;
  height?: number;
  alt: string;
  isWebP: boolean;
  variants: Record<string, string>;
  createdAt: string;
};

export type Redirect = {
  _id: string;
  from: string;
  to: string;
  createdAt: string;
};

export type Log404 = {
  _id: string;
  url: string;
  hits: number;
  lastSeen: string;
  resolved: boolean;
};

export type Paged<T> = { items: T[]; total: number; page: number; limit: number; totalPages: number };

// ─── Auth ──────────────────────────────────────────────────────────
export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: () => api.get('/api/auth/me').then((r) => r.data.user),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
}

// ─── Stats (dashboard) ─────────────────────────────────────────────
export function useStats() {
  return useQuery({
    queryKey: ['stats'],
    queryFn: () => api.get('/api/stats').then((r) => r.data),
    placeholderData: (prev) => prev,
  });
}

// ─── Pages ─────────────────────────────────────────────────────────
export type PageListParams = {
  q?: string; status?: string; sort?: string; page?: number; limit?: number;
};

export function usePages(params: PageListParams = {}) {
  return useQuery({
    queryKey: ['pages', params],
    queryFn: () => api.get<Paged<Page>>('/api/pages', { params }).then((r) => r.data),
    placeholderData: (prev) => prev,
  });
}

export function usePage(id: string | undefined) {
  return useQuery({
    queryKey: ['page', id],
    queryFn: () => api.get<Page>(`/api/pages/${id}`).then((r) => r.data),
    enabled: !!id && id !== 'new',
  });
}

/**
 * Invalidate every cache a page change can touch, so each section shows the
 * change the moment you return to it: the pages list, the dashboard stats
 * (which count pages + missing-SEO), and the sitemap. (Revision history is
 * invalidated by the caller since it needs the page id.)
 */
function invalidatePageRelated(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: ['pages'] });
  qc.invalidateQueries({ queryKey: ['stats'] });
  qc.invalidateQueries({ queryKey: ['sitemap'] });
  // A page save can auto-create a 301 (slug change) or auto-remove a shadowing
  // redirect (new page at a redirected URL), so the Redirects list may be stale.
  qc.invalidateQueries({ queryKey: ['redirects'] });
}

export function useCreatePage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<Page>) => api.post<Page>('/api/pages', body).then((r) => r.data),
    onSuccess: () => invalidatePageRelated(qc),
  });
}

export function useUpdatePage(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<Page>) => api.put<Page>(`/api/pages/${id}`, body).then((r) => r.data),
    onSuccess: (data) => {
      invalidatePageRelated(qc);
      qc.invalidateQueries({ queryKey: ['revisions', 'page', id] });
      qc.setQueryData(['page', id], data);
    },
  });
}

export function useDeletePage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/pages/${id}`).then((r) => r.data),
    onSuccess: () => invalidatePageRelated(qc),
  });
}

export function useDuplicatePage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post(`/api/pages/${id}/duplicate`).then((r) => r.data),
    onSuccess: () => invalidatePageRelated(qc),
  });
}

// ─── Posts ─────────────────────────────────────────────────────────
export type PostListParams = PageListParams & { category?: string };

export function usePosts(params: PostListParams = {}) {
  return useQuery({
    queryKey: ['posts', params],
    queryFn: () => api.get<Paged<Post>>('/api/posts', { params }).then((r) => r.data),
    placeholderData: (prev) => prev,
  });
}

export function usePost(id: string | undefined) {
  return useQuery({
    queryKey: ['post', id],
    queryFn: () => api.get<Post>(`/api/posts/${id}`).then((r) => r.data),
    enabled: !!id && id !== 'new',
  });
}

/**
 * Invalidate every cache a post change can touch, so each section shows the
 * change the moment you return to it: the posts list, category post-counts
 * (the backend bumps them on create/move/delete), the dashboard stats, and the
 * sitemap. (Revision history is invalidated by the caller since it needs the
 * post id.)
 */
function invalidatePostRelated(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: ['posts'] });
  qc.invalidateQueries({ queryKey: ['categories'] });
  qc.invalidateQueries({ queryKey: ['stats'] });
  qc.invalidateQueries({ queryKey: ['sitemap'] });
  // A post save can auto-create a 301 (slug change) or auto-remove a shadowing
  // redirect (new post at a redirected URL), so the Redirects list may be stale.
  qc.invalidateQueries({ queryKey: ['redirects'] });
}

export function useCreatePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<Post>) => api.post<Post>('/api/posts', body).then((r) => r.data),
    onSuccess: () => invalidatePostRelated(qc),
  });
}

export function useUpdatePost(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<Post>) => api.put<Post>(`/api/posts/${id}`, body).then((r) => r.data),
    onSuccess: (data) => {
      invalidatePostRelated(qc);
      qc.invalidateQueries({ queryKey: ['revisions', 'post', id] });
      qc.setQueryData(['post', id], data);
    },
  });
}

export function useDeletePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/posts/${id}`).then((r) => r.data),
    onSuccess: () => invalidatePostRelated(qc),
  });
}

// ─── Categories ────────────────────────────────────────────────────
export function useCategories() {
  return useQuery({
    queryKey: ['categories'],
    queryFn: () => api.get<{ items: Category[] }>('/api/categories').then((r) => r.data.items),
    placeholderData: (prev) => prev,
  });
}

function invalidateCategoryRelated(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: ['categories'] });
  // A category rename/delete changes how posts display, and the dashboard
  // summarises content — refresh both so they're never stale on return.
  qc.invalidateQueries({ queryKey: ['posts'] });
  qc.invalidateQueries({ queryKey: ['stats'] });
  qc.invalidateQueries({ queryKey: ['sitemap'] });
}

export function useCreateCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<Category>) => api.post<Category>('/api/categories', body).then((r) => r.data),
    onSuccess: () => invalidateCategoryRelated(qc),
  });
}

export function useUpdateCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: Partial<Category> & { id: string }) =>
      api.put<Category>(`/api/categories/${id}`, body).then((r) => r.data),
    onSuccess: () => invalidateCategoryRelated(qc),
  });
}

export function useDeleteCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/categories/${id}`).then((r) => r.data),
    onSuccess: () => invalidateCategoryRelated(qc),
  });
}

// ─── Media ─────────────────────────────────────────────────────────
export function useMedia(filter: { q?: string; type?: string } = {}) {
  return useQuery({
    queryKey: ['media', filter],
    queryFn: () => api.get<{ items: MediaItem[] }>('/api/media', { params: filter }).then((r) => r.data.items),
    placeholderData: (prev) => prev,
  });
}

export function useUploadMedia() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (files: File[]) => {
      const fd = new FormData();
      files.forEach((f) => fd.append('files', f));
      const res = await api.post<{ items: MediaItem[] }>('/api/media/upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return res.data.items;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['media'] });
      qc.invalidateQueries({ queryKey: ['stats'] });
    },
  });
}

export function useUpdateMedia() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: Partial<MediaItem> & { id: string }) =>
      api.patch<MediaItem>(`/api/media/${id}`, body).then((r) => r.data),
    onSuccess: () => {
      // alt-text edits move the dashboard's "images missing alt" count.
      qc.invalidateQueries({ queryKey: ['media'] });
      qc.invalidateQueries({ queryKey: ['stats'] });
    },
  });
}

export function useDeleteMedia() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/media/${id}`).then((r) => r.data),
    // Deleting media cascades on the backend (clears the image from post covers,
    // page featured images, OG images, and homepage sections), so refresh
    // everything that could have rendered it — the lists AND open editor views —
    // so the cleared image disappears instantly with no manual reload.
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['media'] });
      qc.invalidateQueries({ queryKey: ['media-usage'] });
      qc.invalidateQueries({ queryKey: ['posts'] });
      qc.invalidateQueries({ queryKey: ['post'] });
      qc.invalidateQueries({ queryKey: ['pages'] });
      qc.invalidateQueries({ queryKey: ['page'] });
      qc.invalidateQueries({ queryKey: ['stats'] });
    },
  });
}

// ─── Media usage (who references this file) ───────────────────────
export type MediaUsageRef = {
  type: 'page' | 'post';
  id: string;
  title: string;
  slug: string;
  via: 'featured' | 'cover';
};

export function useMediaUsage(id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['media-usage', id],
    queryFn: () => api.get<{ total: number; items: MediaUsageRef[] }>(`/api/media/${id}/usage`).then((r) => r.data),
    enabled: enabled && !!id,
    staleTime: 30_000,
  });
}

// ─── Redirects ─────────────────────────────────────────────────────
export function useRedirects(q?: string) {
  return useQuery({
    queryKey: ['redirects', q],
    queryFn: () => api.get<{ items: Redirect[] }>('/api/redirects', { params: q ? { q } : {} }).then((r) => r.data.items),
    placeholderData: (prev) => prev,
  });
}

export function useCreateRedirect() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<Redirect>) => api.post<Redirect>('/api/redirects', body).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['redirects'] });
      qc.invalidateQueries({ queryKey: ['stats'] });
    },
  });
}

export function useDeleteRedirect() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/redirects/${id}`).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['redirects'] });
      qc.invalidateQueries({ queryKey: ['stats'] });
    },
  });
}

// ─── 404 Logs ──────────────────────────────────────────────────────
export function useLogs404(hideResolved = true) {
  return useQuery({
    queryKey: ['logs-404', hideResolved],
    queryFn: () => api.get<{ items: Log404[] }>(
      '/api/logs-404', { params: { hideResolved: hideResolved ? '1' : '0' } }
    ).then((r) => r.data),
    placeholderData: (prev) => prev,
    // 404s come from external website traffic (no CMS mutation creates them),
    // so poll + refetch on focus to surface new misses without a manual reload.
    refetchInterval: 5_000,
    refetchOnWindowFocus: true,
    staleTime: 0,
  });
}

export function useResolveLog404() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, resolved }: { id: string; resolved: boolean }) =>
      api.patch(`/api/logs-404/${id}`, { resolved }).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['logs-404'] });
      qc.invalidateQueries({ queryKey: ['stats'] });
    },
  });
}

export function useDeleteLog404() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/logs-404/${id}`).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['logs-404'] });
      qc.invalidateQueries({ queryKey: ['stats'] });
    },
  });
}

// ─── Settings (key/value) ──────────────────────────────────────────
export function useSetting<T = any>(key: string) {
  return useQuery({
    queryKey: ['setting', key],
    queryFn: () => api.get<T>(`/api/settings/${key}`).then((r) => r.data),
  });
}

export function useUpdateSetting() {
  const qc = useQueryClient();
  return useMutation({
    // The backend stores the raw request body as the setting value. We send a
    // pre-serialized JSON body (with an identity transform so axios doesn't
    // re-encode it) so STRING settings like `robots` round-trip correctly —
    // axios's default string handling produces a body the JSON parser rejects.
    mutationFn: ({ key, value }: { key: string; value: any }) =>
      api
        .put(`/api/settings/${key}`, JSON.stringify(value), {
          headers: { 'Content-Type': 'application/json' },
          transformRequest: [(d) => d],
        })
        .then((r) => r.data),
    onSuccess: (_data, vars) => qc.invalidateQueries({ queryKey: ['setting', vars.key] }),
  });
}

// ─── Internal-linking suggestions ──────────────────────────────────
export type Suggestion = {
  kind: 'page' | 'post';
  _id: string;
  title: string;
  slug: string;
  url: string;
  excerpt?: string;
  categoryName?: string;
  tags?: string[];
  score: number;
  reasons: string[];
};

type SuggestionParams = {
  excludeId?: string;
  excludeType?: 'page' | 'post';
  category?: string;
  tags?: string[];
  limit?: number;
  enabled?: boolean;
};

export function useSuggestions(params: SuggestionParams = {}) {
  const { enabled = true, ...rest } = params;
  return useQuery({
    queryKey: ['suggestions', rest],
    queryFn: () =>
      api
        .get<{ items: Suggestion[] }>('/api/public/suggestions', {
          params: {
            excludeId: rest.excludeId,
            excludeType: rest.excludeType,
            category: rest.category,
            tags: rest.tags?.join(','),
            limit: rest.limit,
          },
        })
        .then((r) => r.data.items),
    enabled,
    staleTime: 60_000,
  });
}

// ─── Sitemap inspection (for the CMS Sitemap tab) ─────────────────
export type SitemapEntry = { slug: string; title: string; updatedAt: string; publishedAt?: string | null };
export type SitemapExcluded = { slug: string; title: string; reason: 'draft' | 'scheduled' | 'noindex'; updatedAt: string };
export type SitemapSection = { items: SitemapEntry[]; excluded: SitemapExcluded[] };

export function useSitemapPages() {
  return useQuery({
    queryKey: ['sitemap', 'pages'],
    queryFn: () => api.get<SitemapSection>('/api/public/sitemap/pages').then((r) => r.data),
    staleTime: 30_000,
  });
}

export function useSitemapPosts() {
  return useQuery({
    queryKey: ['sitemap', 'posts'],
    queryFn: () => api.get<SitemapSection>('/api/public/sitemap/posts').then((r) => r.data),
    staleTime: 30_000,
  });
}

// ─── Incoming links (who links TO a given page/post) ──────────────
export type IncomingLink = {
  sourceType: 'page' | 'post';
  sourceId: string;
  sourceTitle: string;
  sourceSlug: string;
  anchorTexts: string[];
};

export type IncomingLinksResponse = {
  target: { type: 'page' | 'post'; id: string; slug: string; title: string };
  total: number;
  items: IncomingLink[];
};

export function useIncomingLinks(type: 'page' | 'post', id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['incoming-links', type, id],
    queryFn: () => api.get<IncomingLinksResponse>(`/api/incoming-links/${type}/${id}`).then((r) => r.data),
    enabled: enabled && !!id,
    staleTime: 30_000,
  });
}

// ─── Revisions ─────────────────────────────────────────────────────
export type Revision = {
  _id: string;
  entityType: 'page' | 'post';
  entityId: string;
  label: string;
  authorEmail: string;
  authorName: string;
  createdAt: string;
};

export function useRevisions(entityType: 'page' | 'post', entityId: string | undefined) {
  return useQuery({
    queryKey: ['revisions', entityType, entityId],
    queryFn: () =>
      api.get<{ items: Revision[]; total: number }>(`/api/revisions/${entityType}/${entityId}`).then((r) => r.data),
    enabled: !!entityId && entityId !== 'new',
    // Prefetched on page load (the drawer mounts with the editor); keep it warm
    // so opening History shows instantly instead of refetching each time.
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}

export function useRestoreRevision() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (revisionId: string) =>
      api.post(`/api/revisions/${revisionId}/restore`).then((r) => r.data),
    onSuccess: (data: any) => {
      // Invalidate the parent page/post + its revision list
      const entity = data?.restored;
      if (entity?._id) {
        qc.invalidateQueries({ queryKey: ['page', entity._id] });
        qc.invalidateQueries({ queryKey: ['post', entity._id] });
        qc.invalidateQueries({ queryKey: ['pages'] });
        qc.invalidateQueries({ queryKey: ['posts'] });
        qc.invalidateQueries({ queryKey: ['revisions'] });
        qc.invalidateQueries({ queryKey: ['sitemap'] });
      }
    },
  });
}

/* ─────────────────────────── Translations ────────────────────────────
 *
 * Posts are written in English and translated by the backend. These hooks read
 * that state and drive it; nothing here translates anything itself.
 */

export type TranslationLocaleStatus = {
  code: string;
  label: string;
  dir: 'ltr' | 'rtl';
  status: 'pending' | 'ready' | 'partial' | 'failed';
  translated: number;
  total: number;
  /** Whole percent of the post's segments that have a translation. */
  coverage: number;
  humanEdited: number;
  error: string;
  model: string;
  translatedAt: string | null;
  checks: { id: string; ok: boolean; detail?: string }[];
};

export type TranslationSegment = {
  h: string;
  /** The English this translation is for. */
  source: string;
  /** Empty means untranslated — the site serves English for this string. */
  text: string;
  human: boolean;
  issues: { id: string; detail: string }[];
};

export type TranslationRunResult = {
  locale: string;
  status: 'ready' | 'partial' | 'failed';
  translated: number;
  reused: number;
  rejected: number;
  pruned: number;
  error?: string;
};

/** Whether translation is switched on at all, and which languages exist. */
export function useTranslationConfig() {
  return useQuery({
    queryKey: ['translation-config'],
    queryFn: () =>
      api
        .get<{
          configured: boolean;
          model: string;
          auto: boolean;
          locales: { code: string; label: string; englishName: string; dir: 'ltr' | 'rtl' }[];
        }>('/api/translations/config')
        .then((r) => r.data),
    // Comes from the backend's environment, so it cannot change while the admin
    // is open — fetch it once.
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
}

/** Per-language coverage and check results for one post. */
export function useTranslationStatus(postId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['translation-status', postId],
    queryFn: () =>
      api
        .get<{ postId: string; title: string; total: number; locales: TranslationLocaleStatus[] }>(
          `/api/translations/posts/${postId}`,
        )
        .then((r) => r.data),
    enabled: enabled && !!postId && postId !== 'new',
    refetchOnWindowFocus: false,
  });
}

/** English and translation side by side, for review. */
export function useTranslationSegments(postId: string | undefined, locale: string | null) {
  return useQuery({
    queryKey: ['translation-segments', postId, locale],
    queryFn: () =>
      api
        .get<{
          locale: string;
          label: string;
          dir: 'ltr' | 'rtl';
          status: string;
          segments: TranslationSegment[];
        }>(`/api/translations/posts/${postId}/segments`, { params: { locale } })
        .then((r) => r.data),
    enabled: !!postId && postId !== 'new' && !!locale,
    refetchOnWindowFocus: false,
  });
}

/**
 * Runs a translation and waits for it.
 *
 * Deliberately not optimistic: the run can reject segments, and showing a
 * success the checks did not agree with would be worse than a spinner.
 */
export function useRunTranslation(postId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (opts: { locales?: string[]; force?: boolean; overwriteHuman?: boolean }) =>
      api
        .post<{ results: TranslationRunResult[] }>(`/api/translations/posts/${postId}/run`, opts)
        .then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['translation-status', postId] });
      qc.invalidateQueries({ queryKey: ['translation-segments', postId] });
    },
  });
}

/** Saves one corrected string. Marks it human-edited, so no run overwrites it. */
export function useSaveTranslationSegment(postId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { locale: string; source: string; text: string }) =>
      api.put(`/api/translations/posts/${postId}/segment`, v).then((r) => r.data),
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: ['translation-segments', postId, v.locale] });
      qc.invalidateQueries({ queryKey: ['translation-status', postId] });
    },
  });
}

/** Hides or shows one language to search engines. */
