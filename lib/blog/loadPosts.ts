/**
 * Storefront loader for the blog. Pass the storefront request client. Visibility is always
 * filtered here (published, or scheduled and due) because a password-unlocked storefront reads
 * with the service role, which bypasses row level security.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { sanitizeProductHtml } from "../products/sanitizeProductHtml";
import { BLOG_LIMITS, readTags, readingMinutes, type CategoryRow } from "./model";

export interface BlogCategory {
  id: string;
  name: string;
  slug: string;
}

export interface PostSummary {
  id: string;
  title: string;
  slug: string;
  summary: string;
  coverUrl: string;
  coverAlt: string;
  category: BlogCategory | null;
  authorName: string;
  /** ISO date; the day the post went (or goes) public. */
  publishedAt: string;
  readingMinutes: number;
}

export interface Post extends PostSummary {
  /** Sanitised rich text. */
  bodyHtml: string;
  tags: string[];
  seoTitle: string;
  seoDescription: string;
  shareImageUrl: string;
  updatedAt: string;
}

const SUMMARY_COLUMNS =
  "id, title, slug, summary, cover_url, cover_alt, category_id, author_name, published_at, body_html";
const FULL_COLUMNS = `${SUMMARY_COLUMNS}, tags, seo_title, seo_description, share_image_url, updated_at`;

function visible(query: any, now: Date) {
  return query.in("status", ["published", "scheduled"]).not("published_at", "is", null).lte("published_at", now.toISOString());
}

function toSummary(row: any, categories: Map<string, BlogCategory>): PostSummary {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    summary: row.summary || "",
    coverUrl: row.cover_url || "",
    coverAlt: row.cover_alt || "",
    category: row.category_id ? categories.get(row.category_id) ?? null : null,
    authorName: row.author_name || "",
    publishedAt: row.published_at,
    readingMinutes: readingMinutes(row.body_html || ""),
  };
}

/** The store's categories, in the owner's order. Empty on any error. */
export async function loadBlogCategories(client: SupabaseClient, storeId: string): Promise<BlogCategory[]> {
  const { data, error } = await client
    .from("blog_categories")
    .select("id, name, slug, position")
    .eq("store_id", storeId)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });
  if (error || !data) return [];
  return (data as CategoryRow[]).map(({ id, name, slug }) => ({ id, name, slug }));
}

export interface PostsPage {
  posts: PostSummary[];
  total: number;
  page: number;
  totalPages: number;
}

/** One page of visible posts, newest first. Empty on any error, so a storefront never breaks. */
export async function loadPostsPage(
  client: SupabaseClient,
  storeId: string,
  opts: { page?: number; categoryId?: string; now?: Date } = {}
): Promise<PostsPage> {
  const now = opts.now ?? new Date();
  const page = Math.max(1, Math.floor(opts.page || 1));
  const from = (page - 1) * BLOG_LIMITS.pageSize;
  let query = client
    .from("blog_posts")
    .select(SUMMARY_COLUMNS, { count: "exact" })
    .eq("store_id", storeId)
    .order("published_at", { ascending: false })
    .range(from, from + BLOG_LIMITS.pageSize - 1);
  if (opts.categoryId) query = query.eq("category_id", opts.categoryId);
  const { data, error, count } = await visible(query, now);
  if (error || !data) return { posts: [], total: 0, page, totalPages: 1 };
  const categories = new Map((await loadBlogCategories(client, storeId)).map((c) => [c.id, c]));
  const total = count ?? data.length;
  return {
    posts: data.map((row: any) => toSummary(row, categories)),
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / BLOG_LIMITS.pageSize)),
  };
}

/** The newest visible posts for the "Latest posts" section. */
export async function loadLatestPosts(client: SupabaseClient, storeId: string, count = 3, now = new Date()): Promise<PostSummary[]> {
  const limit = Math.min(12, Math.max(1, Math.floor(count) || 3));
  const { data, error } = await visible(
    client
      .from("blog_posts")
      .select(SUMMARY_COLUMNS)
      .eq("store_id", storeId)
      .order("published_at", { ascending: false })
      .limit(limit),
    now
  );
  if (error || !data) return [];
  const categories = new Map((await loadBlogCategories(client, storeId)).map((c) => [c.id, c]));
  return data.map((row: any) => toSummary(row, categories));
}

/** Visible posts by id (the owner's chosen posts), in no particular order. Empty on any error. */
export async function loadPostsByIds(client: SupabaseClient, storeId: string, ids: string[], now = new Date()): Promise<PostSummary[]> {
  const wanted = Array.from(new Set(ids.filter((id) => typeof id === "string" && id))).slice(0, 50);
  if (wanted.length === 0) return [];
  const { data, error } = await visible(
    client.from("blog_posts").select(SUMMARY_COLUMNS).eq("store_id", storeId).in("id", wanted),
    now
  );
  if (error || !data) return [];
  const categories = new Map((await loadBlogCategories(client, storeId)).map((c) => [c.id, c]));
  return data.map((row: any) => toSummary(row, categories));
}

/** Up to `max` visible posts, newest first: the pool the editor preview picks from. */
export async function loadPostPool(client: SupabaseClient, storeId: string, max = 60, now = new Date()): Promise<PostSummary[]> {
  const { data, error } = await visible(
    client.from("blog_posts").select(SUMMARY_COLUMNS).eq("store_id", storeId).order("published_at", { ascending: false }).limit(max),
    now
  );
  if (error || !data) return [];
  const categories = new Map((await loadBlogCategories(client, storeId)).map((c) => [c.id, c]));
  return data.map((row: any) => toSummary(row, categories));
}

export type PostLookup =
  | { kind: "post"; post: Post; more: PostSummary[] }
  | { kind: "moved"; slug: string }
  | null;

/**
 * One post by its web address, plus up to 3 other posts. An old address of a renamed post answers
 * `moved` so the page can send a 301 to the current one. With `preview` (owner or admin only,
 * decided by the caller) a draft or future post is returned too.
 */
export async function loadPost(
  client: SupabaseClient,
  storeId: string,
  slug: string,
  opts: { preview?: boolean; now?: Date } = {}
): Promise<PostLookup> {
  const now = opts.now ?? new Date();
  const base = () => client.from("blog_posts").select(FULL_COLUMNS).eq("store_id", storeId);
  const { data: row, error } = await (opts.preview ? base().eq("slug", slug) : visible(base().eq("slug", slug), now)).maybeSingle();
  if (error) return null;
  if (!row) {
    const { data: moved } = await visible(
      client.from("blog_posts").select("slug").eq("store_id", storeId).contains("old_slugs", [slug]).limit(1),
      now
    );
    const target = (moved as { slug: string }[] | null)?.[0]?.slug;
    return target ? { kind: "moved", slug: target } : null;
  }
  const categories = new Map((await loadBlogCategories(client, storeId)).map((c) => [c.id, c]));
  const found = row as any;
  const { data: others } = await visible(
    client
      .from("blog_posts")
      .select(SUMMARY_COLUMNS)
      .eq("store_id", storeId)
      .neq("id", found.id)
      .order("published_at", { ascending: false })
      .limit(BLOG_LIMITS.morePosts),
    now
  );
  return {
    kind: "post",
    post: {
      ...toSummary(found, categories),
      publishedAt: found.published_at || found.updated_at,
      bodyHtml: sanitizeProductHtml(found.body_html),
      tags: readTags(found.tags),
      seoTitle: found.seo_title || "",
      seoDescription: found.seo_description || "",
      shareImageUrl: found.share_image_url || "",
      updatedAt: found.updated_at,
    },
    more: (others || []).map((r: any) => toSummary(r, categories)),
  };
}

/** Categories that have at least one visible post, in the owner's order (for the filter chips). */
export async function loadUsedCategories(client: SupabaseClient, storeId: string, now = new Date()): Promise<BlogCategory[]> {
  const { data, error } = await visible(
    client.from("blog_posts").select("category_id").eq("store_id", storeId).not("category_id", "is", null),
    now
  );
  if (error || !data) return [];
  const used = new Set((data as { category_id: string }[]).map((r) => r.category_id));
  return (await loadBlogCategories(client, storeId)).filter((c) => used.has(c.id));
}
