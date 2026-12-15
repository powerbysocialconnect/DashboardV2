/**
 * Dashboard reads and writes for blog posts and categories. The caller must already have checked
 * store access (lib/portfolio/apiAccess storeApiAccess); every query here is still scoped by store_id.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { storePhotoPrefix } from "../portfolio/model";
import { BLOG_LIMITS, effectiveStatus, slugify, validateCategoryName, validatePost, type CategoryRow, type PostRow } from "./model";

const POST_COLUMNS =
  "id, store_id, title, slug, summary, body_html, cover_url, cover_alt, category_id, tags, author_name, seo_title, seo_description, share_image_url, status, published_at, old_slugs, created_at, updated_at";
const CATEGORY_COLUMNS = "id, store_id, name, slug, position";

export type ServiceResult<T> = { ok: true; value: T } | { ok: false; status: number; error: string };
const fail = (status: number, error: string) => ({ ok: false as const, status, error });
const SLUG_TAKEN = "Another post already uses this web address.";

function dbFail(error: { code?: string; message?: string }) {
  if (error.code === "23505") return fail(409, SLUG_TAKEN);
  if (error.code === "23514") {
    return fail(400, /category/i.test(error.message ?? "") ? "Pick one of your categories." : "Check the post details and try again.");
  }
  if (error.code === "42P01" || error.code === "PGRST205") {
    return fail(503, "The blog is not switched on yet. Please try again later.");
  }
  console.error("[blog]", error.message);
  return fail(500, "Something went wrong with your blog. Please try again.");
}

export async function listCategories(admin: SupabaseClient, storeId: string): Promise<ServiceResult<CategoryRow[]>> {
  const { data, error } = await admin
    .from("blog_categories")
    .select(CATEGORY_COLUMNS)
    .eq("store_id", storeId)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) return dbFail(error);
  return { ok: true, value: (data || []) as CategoryRow[] };
}

export async function listPosts(admin: SupabaseClient, storeId: string): Promise<ServiceResult<PostRow[]>> {
  const { data, error } = await admin
    .from("blog_posts")
    .select(POST_COLUMNS)
    .eq("store_id", storeId)
    .order("created_at", { ascending: false });
  if (error) return dbFail(error);
  return { ok: true, value: (data || []) as PostRow[] };
}

export async function getPost(admin: SupabaseClient, storeId: string, postId: string): Promise<ServiceResult<PostRow>> {
  const { data, error } = await admin
    .from("blog_posts")
    .select(POST_COLUMNS)
    .eq("id", postId)
    .eq("store_id", storeId)
    .maybeSingle();
  if (error) return dbFail(error);
  if (!data) return fail(404, "Post not found.");
  return { ok: true, value: data as PostRow };
}

/** A web address nobody else uses: numbered when the owner did not type it. */
function freeSlug(wanted: string, typed: boolean, taken: Set<string>): string | null {
  if (!taken.has(wanted)) return wanted;
  if (typed) return null;
  const base = slugify(wanted.slice(0, BLOG_LIMITS.slug - 4));
  let n = 2;
  while (taken.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

export async function createPost(
  admin: SupabaseClient,
  storeId: string,
  body: unknown,
  opts: { supabaseUrl?: string; now?: Date; defaultAuthor?: string } = {}
): Promise<ServiceResult<PostRow>> {
  const supabaseUrl = opts.supabaseUrl ?? process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const [posts, categories] = await Promise.all([listPosts(admin, storeId), listCategories(admin, storeId)]);
  if (!posts.ok) return posts;
  if (!categories.ok) return categories;
  if (posts.value.length >= BLOG_LIMITS.perStore) return fail(400, `You can add up to ${BLOG_LIMITS.perStore} posts.`);

  const parsed = validatePost(body, {
    photoPrefix: storePhotoPrefix(supabaseUrl, storeId),
    now: opts.now ?? new Date(),
    categoryIds: new Set(categories.value.map((c) => c.id)),
  });
  if (!parsed.ok) return fail(400, parsed.error);

  const input = parsed.value;
  const typed = typeof (body as { slug?: unknown }).slug === "string" && Boolean((body as { slug: string }).slug.trim());
  const slug = freeSlug(input.slug, typed, new Set(posts.value.flatMap((p) => [p.slug, ...p.old_slugs])));
  if (!slug) return fail(409, SLUG_TAKEN);
  input.slug = slug;
  if (!input.author_name) input.author_name = (opts.defaultAuthor ?? "").slice(0, BLOG_LIMITS.author);

  const { data, error } = await admin
    .from("blog_posts")
    .insert({ ...input, store_id: storeId })
    .select(POST_COLUMNS)
    .single();
  if (error) return dbFail(error);
  return { ok: true, value: data as PostRow };
}

/** Partial edit: the sent fields are merged over the saved row, then the whole post is checked. */
export async function updatePost(
  admin: SupabaseClient,
  storeId: string,
  postId: string,
  body: unknown,
  opts: { supabaseUrl?: string; now?: Date } = {}
): Promise<ServiceResult<PostRow>> {
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail(400, "Send the post details.");
  const supabaseUrl = opts.supabaseUrl ?? process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const current = await getPost(admin, storeId, postId);
  if (!current.ok) return current;
  const row = current.value;
  const [posts, categories] = await Promise.all([listPosts(admin, storeId), listCategories(admin, storeId)]);
  if (!posts.ok) return posts;
  if (!categories.ok) return categories;

  const sent = body as Record<string, unknown>;
  const now = opts.now ?? new Date();
  // A scheduled post whose time has passed is live already: saving it again must not ask for a new date.
  const live = effectiveStatus(row, now);
  const savedRow = live === row.status ? row : { ...row, status: live };
  const merged: Record<string, unknown> = { ...savedRow, ...sent };
  // Saving a scheduled post again keeps its time unless a new one was sent.
  if (merged.status === "scheduled" && sent.scheduled_at === undefined) merged.scheduled_at = row.published_at;
  // An emptied web address keeps the old one, so shared links don't change by accident.
  if (!String(merged.slug ?? "").trim()) merged.slug = row.slug;

  const parsed = validatePost(merged, {
    photoPrefix: storePhotoPrefix(supabaseUrl, storeId),
    now,
    categoryIds: new Set(categories.value.map((c) => c.id)),
    current: savedRow,
  });
  if (!parsed.ok) return fail(400, parsed.error);

  const input = parsed.value;
  const others = posts.value.filter((p) => p.id !== row.id);
  const taken = new Set(others.flatMap((p) => [p.slug, ...p.old_slugs]));
  if (taken.has(input.slug)) return fail(409, SLUG_TAKEN);

  // A live post that gets a new web address keeps the old one as a redirect.
  const wasLive = savedRow.status !== "draft";
  const oldSlugs = new Set(row.old_slugs);
  if (wasLive && input.slug !== row.slug) oldSlugs.add(row.slug);
  oldSlugs.delete(input.slug);

  const { data, error } = await admin
    .from("blog_posts")
    .update({ ...input, old_slugs: [...oldSlugs].slice(-20) })
    .eq("id", postId)
    .eq("store_id", storeId)
    .select(POST_COLUMNS)
    .single();
  if (error) return dbFail(error);
  return { ok: true, value: data as PostRow };
}

export async function deletePost(admin: SupabaseClient, storeId: string, postId: string): Promise<ServiceResult<true>> {
  const { data, error } = await admin.from("blog_posts").delete().eq("id", postId).eq("store_id", storeId).select("id");
  if (error) return dbFail(error);
  if (!data?.length) return fail(404, "Post not found.");
  return { ok: true, value: true };
}

export async function createCategory(admin: SupabaseClient, storeId: string, body: unknown): Promise<ServiceResult<CategoryRow>> {
  const parsed = validateCategoryName(body);
  if (!parsed.ok) return fail(400, parsed.error);
  const existing = await listCategories(admin, storeId);
  if (!existing.ok) return existing;
  if (existing.value.length >= BLOG_LIMITS.categories) return fail(400, `You can add up to ${BLOG_LIMITS.categories} categories.`);
  if (existing.value.some((c) => c.slug === parsed.value.slug)) return fail(409, "You already have a category with this name.");
  const position = existing.value.reduce((max, c) => Math.max(max, c.position), -1) + 1;
  const { data, error } = await admin
    .from("blog_categories")
    .insert({ ...parsed.value, store_id: storeId, position })
    .select(CATEGORY_COLUMNS)
    .single();
  if (error) return dbFail(error);
  return { ok: true, value: data as CategoryRow };
}

export async function renameCategory(admin: SupabaseClient, storeId: string, categoryId: string, body: unknown): Promise<ServiceResult<CategoryRow>> {
  const parsed = validateCategoryName(body);
  if (!parsed.ok) return fail(400, parsed.error);
  const existing = await listCategories(admin, storeId);
  if (!existing.ok) return existing;
  if (!existing.value.some((c) => c.id === categoryId)) return fail(404, "Category not found.");
  if (existing.value.some((c) => c.id !== categoryId && c.slug === parsed.value.slug)) {
    return fail(409, "You already have a category with this name.");
  }
  const { data, error } = await admin
    .from("blog_categories")
    .update(parsed.value)
    .eq("id", categoryId)
    .eq("store_id", storeId)
    .select(CATEGORY_COLUMNS)
    .single();
  if (error) return dbFail(error);
  return { ok: true, value: data as CategoryRow };
}

/** Posts of a deleted category stay and show as "Uncategorised" (the database sets the link to null). */
export async function deleteCategory(admin: SupabaseClient, storeId: string, categoryId: string): Promise<ServiceResult<true>> {
  const { data, error } = await admin.from("blog_categories").delete().eq("id", categoryId).eq("store_id", storeId).select("id");
  if (error) return dbFail(error);
  if (!data?.length) return fail(404, "Category not found.");
  return { ok: true, value: true };
}
