/**
 * Blog posts and categories: types, limits and strict validation.
 * No server imports, so the dashboard, API, storefront and tests share one set of rules.
 */
import { sanitizeProductHtml, isBlankHtml, htmlToPlainText, MAX_PRODUCT_HTML_BYTES } from "../products/sanitizeProductHtml";
import { slugify as baseSlugify } from "../portfolio/model";

export const BLOG_LIMITS = {
  title: 160,
  slug: 80,
  summary: 400,
  alt: 160,
  author: 80,
  seoTitle: 120,
  seoDescription: 320,
  tags: 10,
  tag: 39,
  category: 60,
  categories: 30,
  perStore: 500,
  pageSize: 12,
  morePosts: 3,
} as const;

/** Sample posts use the demo photos the themes already ship (public/themes/<theme>/<file>). Every other picture must be the site's own upload. */
const THEME_PHOTO = /^\/themes\/[a-z0-9-]+(?:\/[a-z0-9._-]+)+\.(?:jpe?g|webp|png)$/i;

export type PostStatus = "draft" | "scheduled" | "published";

/** Row shape of public.blog_posts. */
export interface PostRow {
  id: string;
  store_id: string;
  title: string;
  slug: string;
  summary: string;
  body_html: string;
  cover_url: string;
  cover_alt: string;
  category_id: string | null;
  tags: string[];
  author_name: string;
  seo_title: string;
  seo_description: string;
  share_image_url: string;
  status: PostStatus;
  published_at: string | null;
  old_slugs: string[];
  created_at: string;
  updated_at: string;
}

export interface CategoryRow {
  id: string;
  store_id: string;
  name: string;
  slug: string;
  position: number;
}

/** What the dashboard sends: the row fields it edits plus how to publish. */
export interface PostInput {
  title: string;
  slug: string;
  summary: string;
  body_html: string;
  cover_url: string;
  cover_alt: string;
  category_id: string | null;
  tags: string[];
  author_name: string;
  seo_title: string;
  seo_description: string;
  share_image_url: string;
  status: PostStatus;
  published_at: string | null;
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };
const fail = (error: string) => ({ ok: false as const, error });

export const slugify = baseSlugify;

/** Photos must be files uploaded for this store, or one of the themes' demo photos. */
export function isBlogPhoto(url: string, photoPrefix: string): boolean {
  if (url.length > 1000) return false;
  if (THEME_PHOTO.test(url) && !url.includes("..")) return true;
  const prefix = url.startsWith(photoPrefix) ? photoPrefix : null;
  if (!prefix) return false;
  const file = url.slice(prefix.length);
  return /^[a-z0-9._-]+$/i.test(file) && !file.includes("..");
}

function text(raw: unknown, max: number, name: string): Result<string> {
  if (raw === undefined || raw === null) return { ok: true, value: "" };
  if (typeof raw !== "string") return fail(`${name} must be text.`);
  const value = raw.trim();
  if (value.length > max) return fail(`${name} can be at most ${max} characters.`);
  return { ok: true, value };
}

function photo(raw: unknown, name: string, photoPrefix: string): Result<string> {
  const value = text(raw, 1000, name);
  if (!value.ok) return value;
  if (value.value && !isBlogPhoto(value.value, photoPrefix)) return fail(`Upload the ${name.toLowerCase()} again.`);
  return value;
}

export interface ValidateContext {
  photoPrefix: string;
  now: Date;
  /** Ids of this store's categories. */
  categoryIds: ReadonlySet<string>;
  /** The saved post, when editing. */
  current?: Pick<PostRow, "status" | "published_at"> | null;
}

/**
 * Validates a complete post (a new one, or a saved row merged with an edit).
 * `body.scheduled_at` is the date and time to publish at when `status` is "scheduled".
 */
export function validatePost(raw: unknown, ctx: ValidateContext): Result<PostInput> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return fail("Send the post details.");
  const body = raw as Record<string, unknown>;

  const title = text(body.title, BLOG_LIMITS.title, "The title");
  if (!title.ok) return title;
  if (!title.value) return fail("Give the post a title.");

  if (body.slug !== undefined && body.slug !== null && typeof body.slug !== "string") {
    return fail("The web address must be text.");
  }
  const typedSlug = typeof body.slug === "string" ? body.slug.trim() : "";
  const slug = slugify(typedSlug || title.value);
  if (!slug) return fail("Add a web address using letters or numbers.");
  // /blog/category/<name> is the category page, so a post cannot take that address.
  if (slug === "category") return fail("Choose another web address. This one is used by the blog.");

  const summary = text(body.summary, BLOG_LIMITS.summary, "The summary");
  if (!summary.ok) return summary;
  const coverAlt = text(body.cover_alt, BLOG_LIMITS.alt, "The cover photo description");
  if (!coverAlt.ok) return coverAlt;
  const author = text(body.author_name, BLOG_LIMITS.author, "The author name");
  if (!author.ok) return author;
  const seoTitle = text(body.seo_title, BLOG_LIMITS.seoTitle, "The page title");
  if (!seoTitle.ok) return seoTitle;
  const seoDescription = text(body.seo_description, BLOG_LIMITS.seoDescription, "The page description");
  if (!seoDescription.ok) return seoDescription;

  const cover = photo(body.cover_url, "Cover photo", ctx.photoPrefix);
  if (!cover.ok) return cover;
  const share = photo(body.share_image_url, "Share image", ctx.photoPrefix);
  if (!share.ok) return share;

  let categoryId: string | null = null;
  if (body.category_id !== undefined && body.category_id !== null && body.category_id !== "") {
    if (typeof body.category_id !== "string" || !ctx.categoryIds.has(body.category_id)) {
      return fail("Pick one of your categories.");
    }
    categoryId = body.category_id;
  }

  const tags: string[] = [];
  if (body.tags !== undefined && body.tags !== null) {
    if (!Array.isArray(body.tags)) return fail("Tags must be a list.");
    for (const item of body.tags) {
      const tag = text(item, BLOG_LIMITS.tag, "A tag");
      if (!tag.ok) return tag;
      if (tag.value && !tags.some((t) => t.toLowerCase() === tag.value.toLowerCase())) tags.push(tag.value);
    }
    if (tags.length > BLOG_LIMITS.tags) return fail(`Add up to ${BLOG_LIMITS.tags} tags.`);
  }

  if (body.body_html !== undefined && body.body_html !== null && typeof body.body_html !== "string") {
    return fail("The post text must be text.");
  }
  const rawHtml = (body.body_html as string | null | undefined) ?? "";
  if (new TextEncoder().encode(rawHtml).length > MAX_PRODUCT_HTML_BYTES) return fail("The post text is too long.");
  const bodyHtml = sanitizeProductHtml(rawHtml);

  const status = body.status === undefined ? "draft" : body.status;
  if (status !== "draft" && status !== "scheduled" && status !== "published") {
    return fail("Choose draft, scheduled or published.");
  }

  let publishedAt: string | null = null;
  if (status !== "draft" && isBlankHtml(bodyHtml)) return fail("Write the post text before publishing or scheduling it.");
  if (status === "published") {
    // Keep the original date when an already published post is saved again.
    const keep = ctx.current?.status === "published" ? ctx.current.published_at : null;
    publishedAt = keep ?? ctx.now.toISOString();
  } else if (status === "scheduled") {
    const when = typeof body.scheduled_at === "string" ? new Date(body.scheduled_at) : null;
    if (!when || Number.isNaN(when.getTime())) return fail("Pick a date and time to publish.");
    if (when.getTime() <= ctx.now.getTime()) return fail("Pick a date and time in the future.");
    publishedAt = when.toISOString();
  }

  return {
    ok: true,
    value: {
      title: title.value,
      slug,
      summary: summary.value,
      body_html: bodyHtml,
      cover_url: cover.value,
      cover_alt: coverAlt.value,
      category_id: categoryId,
      tags,
      author_name: author.value,
      seo_title: seoTitle.value,
      seo_description: seoDescription.value,
      share_image_url: share.value,
      status,
      published_at: publishedAt,
    },
  };
}

export function validateCategoryName(raw: unknown): Result<{ name: string; slug: string }> {
  const name = text((raw as { name?: unknown } | null)?.name, BLOG_LIMITS.category, "The category name");
  if (!name.ok) return name;
  if (!name.value) return fail("Give the category a name.");
  const slug = slugify(name.value);
  if (!slug) return fail("Use letters or numbers in the category name.");
  return { ok: true, value: { name: name.value, slug } };
}

/** A scheduled post whose time has passed is live, so it counts as published everywhere. */
export function effectiveStatus(post: Pick<PostRow, "status" | "published_at">, now = new Date()): PostStatus {
  if (post.status === "scheduled" && post.published_at && new Date(post.published_at).getTime() <= now.getTime()) {
    return "published";
  }
  return post.status;
}

/** "4 min read": about 200 words a minute, never less than 1. */
export function readingMinutes(html: string): number {
  const words = htmlToPlainText(html).split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

/** Stored JSON and arrays are never trusted. */
export function readTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((t): t is string => typeof t === "string").slice(0, BLOG_LIMITS.tags);
}
