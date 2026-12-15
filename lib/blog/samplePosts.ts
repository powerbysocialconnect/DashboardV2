/**
 * Sample blog posts: every new website and store starts with 3 published posts the owner can
 * edit or delete (founder rule: every section starts with sample content).
 *
 * Rules:
 * - only when the site has NO posts at all (the automatic run also needs no blog categories, so
 *   owners who deleted the samples are not given them again on a theme switch), and nobody ever
 *   gets duplicates (the slugs are also unique per site);
 * - the words make no claims: no sales, no products, no prices, no delivery, no numbers.
 *   A website's posts talk about "the website" and "visitors"; a store's about "the store";
 * - the pictures are the bundled ones under /blog-samples/, never an upload.
 * Self-contained (relative imports only) so scripts and tests can load it directly.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { SAMPLE_PHOTO_PREFIX } from "./model";

export type SampleKind = "website" | "store";

interface SamplePost {
  title: string;
  slug: string;
  summary: string;
  paragraphs: string[];
  list: string[];
  category: "news" | "stories";
  picture: 1 | 2 | 3;
  alt: string;
  /** Days before now the post is dated, so the list has a believable order. */
  daysAgo: number;
}

const CATEGORIES = [
  { slug: "news", name: "News", position: 0 },
  { slug: "stories", name: "Stories", position: 1 },
] as const;

function copy(kind: SampleKind): SamplePost[] {
  const place = kind === "website" ? "website" : "store";
  const visitors = kind === "website" ? "visitors" : "customers";
  return [
    {
      title: `Welcome to our ${place}`,
      slug: `welcome-to-our-${place}`,
      summary: `A first post to say hello. Edit it or delete it from Blog in your dashboard.`,
      paragraphs: [
        `This is a sample post. It is here so your blog is not empty when ${visitors} first look.`,
        `Open Blog in your dashboard to rewrite it in your own words, or delete it and start fresh.`,
      ],
      list: [],
      category: "news",
      picture: 1,
      alt: "Sample illustration",
      daysAgo: 2,
    },
    {
      title: "What you can write about",
      slug: "what-you-can-write-about",
      summary: `Ideas for posts that ${visitors} may like to read.`,
      paragraphs: [`A blog works best when it sounds like you. A few ideas to start with:`, `Short and honest beats long and polished.`],
      list: ["What you are working on right now", "A question you hear often, and your answer", "News or changes you want people to know about"],
      category: "stories",
      picture: 2,
      alt: "Sample illustration",
      daysAgo: 9,
    },
    {
      title: "How to edit or delete these sample posts",
      slug: "how-to-edit-or-delete-these-sample-posts",
      summary: "These three posts are samples. Here is how to make them yours.",
      paragraphs: [
        `Go to Blog in your dashboard and pick a post to change its title, text, picture and category.`,
        `You can also delete any sample post, or save a new one as a draft until you are ready to publish it.`,
      ],
      list: [],
      category: "stories",
      picture: 3,
      alt: "Sample illustration",
      daysAgo: 16,
    },
  ];
}

function bodyHtml(p: SamplePost): string {
  const paragraphs = p.paragraphs.map((t) => `<p>${t}</p>`);
  const list = p.list.length ? `<ul>${p.list.map((t) => `<li>${t}</li>`).join("")}</ul>` : "";
  return paragraphs.length > 1 && list ? `${paragraphs[0]}${list}${paragraphs.slice(1).join("")}` : paragraphs.join("") + list;
}

export interface SampleResult {
  created: number;
  skipped?: "has-posts" | "error";
}

export async function ensureSamplePosts(
  admin: SupabaseClient,
  storeId: string,
  opts: { kind: SampleKind; authorName?: string | null; now?: Date; skipIfCategories?: boolean }
): Promise<SampleResult> {
  const existing = await admin.from("blog_posts").select("id", { head: true, count: "exact" }).eq("store_id", storeId);
  if (existing.error) {
    console.error("[blog samples]", storeId, existing.error.message);
    return { created: 0, skipped: "error" };
  }
  if ((existing.count ?? 0) > 0) return { created: 0, skipped: "has-posts" };
  if (opts.skipIfCategories) {
    // The automatic run on a theme switch: an owner who deleted the samples keeps their categories,
    // so a later theme switch does not bring the samples back.
    const had = await admin.from("blog_categories").select("id", { head: true, count: "exact" }).eq("store_id", storeId);
    if (had.error) return { created: 0, skipped: "error" };
    if ((had.count ?? 0) > 0) return { created: 0, skipped: "has-posts" };
  }

  const cats = await admin
    .from("blog_categories")
    .upsert(CATEGORIES.map((c) => ({ store_id: storeId, ...c })), { onConflict: "store_id,slug", ignoreDuplicates: true })
    .select("id, slug");
  if (cats.error) {
    console.error("[blog samples]", storeId, cats.error.message);
    return { created: 0, skipped: "error" };
  }
  let ids = new Map((cats.data ?? []).map((c: { id: string; slug: string }) => [c.slug, c.id]));
  if (ids.size < CATEGORIES.length) {
    const all = await admin.from("blog_categories").select("id, slug").eq("store_id", storeId);
    ids = new Map((all.data ?? []).map((c: { id: string; slug: string }) => [c.slug, c.id]));
  }

  const now = opts.now ?? new Date();
  const author = (opts.authorName ?? "").slice(0, 80);
  const rows = copy(opts.kind).map((p) => ({
    store_id: storeId,
    title: p.title,
    slug: p.slug,
    summary: p.summary,
    body_html: bodyHtml(p),
    cover_url: `${SAMPLE_PHOTO_PREFIX}sample-${p.picture}.svg`,
    cover_alt: p.alt,
    category_id: ids.get(p.category) ?? null,
    tags: ["sample"],
    author_name: author,
    status: "published",
    published_at: new Date(now.getTime() - p.daysAgo * 864e5).toISOString(),
  }));
  const inserted = await admin.from("blog_posts").upsert(rows, { onConflict: "store_id,slug", ignoreDuplicates: true }).select("id");
  if (inserted.error) {
    console.error("[blog samples]", storeId, inserted.error.message);
    return { created: 0, skipped: "error" };
  }
  return { created: inserted.data?.length ?? 0 };
}

export const SAMPLE_POST_SLUGS = (kind: SampleKind) => copy(kind).map((p) => p.slug);
