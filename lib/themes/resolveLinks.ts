import type { SupabaseClient } from "@supabase/supabase-js";
import { planHasBlog } from "@/lib/blog/plan";
import {
  isSafeLinkUrl,
  isStructuredLinkValue,
  resolveLinkUrl,
  type StructuredLinkValue,
} from "./linkValue";

export interface CollectedLinkRefs {
  page: Set<string>;
  category: Set<string>;
  product: Set<string>;
  post: Set<string>;
}

export interface LiveLinkTargets {
  /** page id -> current `/<slug>` */
  pages: Map<string, string>;
  /** category id -> current `/collections/<slug>` */
  categories: Map<string, string>;
  /** product id -> current `/product/<handle|id>` */
  products: Map<string, string>;
  /** post id -> current `/blog/<slug>` */
  posts: Map<string, string>;
}

/** Collects all non-custom StructuredLinkValue target ids from a section config tree. */
export function collectStructuredLinkRefs(root: unknown): CollectedLinkRefs {
  const refs: CollectedLinkRefs = {
    page: new Set(),
    category: new Set(),
    product: new Set(),
    post: new Set(),
  };

  function walk(node: unknown) {
    if (isStructuredLinkValue(node)) {
      const id = typeof node.id === "string" ? node.id.trim() : "";
      if (id) {
        if (node.type === "page") refs.page.add(id);
        else if (node.type === "category") refs.category.add(id);
        else if (node.type === "product") refs.product.add(id);
        else if (node.type === "post") refs.post.add(id);
      }
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    if (node && typeof node === "object") {
      for (const val of Object.values(node as Record<string, unknown>)) {
        walk(val);
      }
    }
  }

  walk(root);
  return refs;
}

/** Resolves a single StructuredLinkValue against live target maps. Returns "" if target is missing/hidden/unpublished. */
export function resolveStructuredLinkAgainstLive(
  link: StructuredLinkValue,
  live: LiveLinkTargets,
  options?: { isStall?: boolean }
): string {
  const id = typeof link.id === "string" ? link.id.trim() : "";

  // Fixed/built-in links (id is null/empty) or custom links keep their validated URL.
  if (link.type === "custom" || !id) {
    return resolveLinkUrl(link);
  }

  if (link.type === "page") {
    return live.pages.get(id) ?? "";
  }
  if (link.type === "category") {
    return live.categories.get(id) ?? (options?.isStall ? "/shop" : "");
  }
  if (link.type === "product") {
    return live.products.get(id) ?? (options?.isStall ? "/shop" : "");
  }
  if (link.type === "post") {
    return live.posts.get(id) ?? "";
  }
  return "";
}

/** Pure recursive replacement of StructuredLinkValue objects using preloaded live target maps. */
export function applyLiveLinkTargets<T>(
  root: T,
  live: LiveLinkTargets,
  options?: { isStall?: boolean }
): T {
  if (isStructuredLinkValue(root)) {
    const resolved = resolveStructuredLinkAgainstLive(root, live, options);
    return (isSafeLinkUrl(resolved) ? resolved : "") as unknown as T;
  }
  if (Array.isArray(root)) {
    let changed = false;
    const next = root.map((item) => {
      const out = applyLiveLinkTargets(item, live, options);
      if (out !== item) changed = true;
      return out;
    });
    return (changed ? next : root) as unknown as T;
  }
  if (root && typeof root === "object") {
    const rec = root as Record<string, unknown>;
    let changed = false;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rec)) {
      const next = applyLiveLinkTargets(v, live, options);
      if (next !== v) changed = true;
      out[k] = next;
    }
    return (changed ? out : root) as unknown as T;
  }
  return root;
}

/**
 * Resolves all StructuredLinkValue references in a store's theme sections to current
 * live URLs (following renamed slugs/handles) and drops links to deleted, hidden,
 * unpublished, or draft targets (resolving them to "", or "/shop" for stalls).
 *
 * Fast-paths with zero DB queries when no structured link references are present.
 */
export async function resolveThemeConfigLinks<T>(
  admin: SupabaseClient,
  storeId: string,
  planName: string | null | undefined,
  sections: T,
  options?: { isStall?: boolean }
): Promise<T> {
  const isStall = Boolean(options?.isStall);
  const refs = collectStructuredLinkRefs(sections);
  const totalRefs = refs.page.size + refs.category.size + refs.product.size + refs.post.size;

  // Fast path: still flatten any custom/fixed StructuredLinkValue objects (no DB query needed).
  if (totalRefs === 0) {
    return applyLiveLinkTargets(
      sections,
      {
        pages: new Map(),
        categories: new Map(),
        products: new Map(),
        posts: new Map(),
      },
      { isStall }
    );
  }

  const hasBlog = planHasBlog(planName);
  const nowIso = new Date().toISOString();

  const [pagesRes, catsRes, prodsRes, postsRes] = await Promise.all([
    refs.page.size > 0
      ? admin
          .from("store_pages")
          .select("id, slug, is_published")
          .eq("store_id", storeId)
          .in("id", [...refs.page])
      : Promise.resolve({ data: [] }),
    refs.category.size > 0
      ? admin
          .from("categories")
          .select("id, slug, active")
          .eq("store_id", storeId)
          .in("id", [...refs.category])
      : Promise.resolve({ data: [] }),
    refs.product.size > 0
      ? admin
          .from("products")
          .select("id, handle, active, status, visibility")
          .eq("store_id", storeId)
          .in("id", [...refs.product])
      : Promise.resolve({ data: [] }),
    refs.post.size > 0 && hasBlog
      ? admin
          .from("blog_posts")
          .select("id, slug, status, published_at")
          .eq("store_id", storeId)
          .in("id", [...refs.post])
      : Promise.resolve({ data: [] }),
  ]);

  const live: LiveLinkTargets = {
    pages: new Map(),
    categories: new Map(),
    products: new Map(),
    posts: new Map(),
  };

  for (const row of (pagesRes.data ?? []) as Array<{
    id: string;
    slug?: string | null;
    is_published?: boolean | null;
  }>) {
    const slug = row.slug?.trim();
    if (row.is_published === true && slug) {
      live.pages.set(row.id, `/${slug.replace(/^\/+/, "")}`);
    }
  }

  for (const row of (catsRes.data ?? []) as Array<{
    id: string;
    slug?: string | null;
    active?: boolean | null;
  }>) {
    const slug = row.slug?.trim();
    if (row.active !== false && slug) {
      live.categories.set(row.id, isStall ? `/shop?cat=${encodeURIComponent(row.id)}` : `/collections/${slug}`);
    }
  }

  for (const row of (prodsRes.data ?? []) as Array<{
    id: string;
    handle?: string | null;
    active?: boolean | null;
    status?: string | null;
    visibility?: string | null;
  }>) {
    const isLive =
      row.active !== false &&
      row.status !== "draft" &&
      row.status !== "archived" &&
      row.visibility !== "hidden";
    if (isLive) {
      live.products.set(row.id, `/product/${row.handle?.trim() || row.id}`);
    }
  }

  if (hasBlog) {
    const nowMs = Date.parse(nowIso);
    for (const row of (postsRes.data ?? []) as Array<{
      id: string;
      slug?: string | null;
      status?: string | null;
      published_at?: string | null;
    }>) {
      const slug = row.slug?.trim();
      const publishedMs = row.published_at ? Date.parse(row.published_at) : NaN;
      const isLive =
        Boolean(slug) &&
        (row.status === "published" || row.status === "scheduled") &&
        Number.isFinite(publishedMs) &&
        publishedMs <= nowMs;
      if (isLive && slug) {
        live.posts.set(row.id, `/blog/${slug}`);
      }
    }
  }

  return applyLiveLinkTargets(sections, live, { isStall });
}
