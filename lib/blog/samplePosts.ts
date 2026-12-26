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
 * - the pictures are real demo photos the site's own theme already ships (public/themes/<theme>/),
 *   people and workspaces without products or brand marks; a theme with no suitable photos uses the
 *   neutral desk set. The owner replaces them like any cover photo.
 * Self-contained (relative imports only) so scripts and tests can load it directly.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PostSummary } from "./loadPosts";
import { SAMPLE_PACKS, type SampleBlogPost } from "../themes/sample-packs";

export type SampleKind = "website" | "store";

interface SamplePost {
  title: string;
  slug: string;
  summary: string;
  paragraphs: string[];
  list: string[];
  category: "news" | "stories";
  picture: 0 | 1 | 2;
  alt: string;
  /** Days before now the post is dated, so the list has a believable order. */
  daysAgo: number;
}

const NEUTRAL = ["groundwork/desk.jpg", "groundwork/about-desk.jpg", "groundwork/contact-desk.jpg"];

/** Three demo photos per theme, picked by eye: people and workspaces, no products, no brand marks. */
export const THEME_SAMPLE_PHOTOS: Record<string, readonly string[]> = {
  groundwork: NEUTRAL,
  fold: ["fold/cafe-interior.webp", "fold/flat-white-pour.webp", "fold/morning-counter.webp"],
  pegandgable: ["pegandgable/peg-rail-project.webp", "pegandgable/brass-hook-guide.webp", "pegandgable/pine-finish-guide.webp"],
  lucintric: ["lucintric/editorial.webp", "lucintric/menu-studio.webp", "lucintric/contact-studio.webp"],
  repvale: ["repvale/post-fit.webp", "repvale/post-layers.webp", "repvale/post-care.webp"],
  stillblock: ["stillblock/product/circuit-detail.png", "stillblock/catalog/field-utility-jacket.png", "stillblock/catalog/dune-pullover.png"],
  lacelle: ["lacelle/img/banner-left-478.webp", "lacelle/img/phone-waves-508.webp", "lacelle/img/product-satin-pouch-640.webp"],
  portfolio: NEUTRAL,
  velune: ["velune/hero.webp", "velune/card-3.webp", "velune/card-2.webp"],
  motion: ["motion/hero.webp", "motion/card-2.webp", "motion/card-1.webp"],
  "beauty-klub": ["beauty-klub/gallery-texture.webp", "beauty-klub/campaign-portrait.webp", "beauty-klub/gallery-hand.webp"],
  rosethimble: ["rosethimble/model1.jpg", "rosethimble/model2.jpg", "rosethimble/editorial.jpg"],
  glowing: ["glowing/lifestyle.jpg", "glowing/hero.jpg", "glowing/social-1.jpg"],
  morrowfen: ["morrowfen/editorial.webp", "morrowfen/hero.webp", "morrowfen/hero-inset.webp"],
  sableacre: ["sableacre/editorial.webp", "sableacre/hero.webp", "sableacre/hero-inset.webp"],
  painter: [
    "painter/blog/thumbnails/paint-finish-samples.webp",
    "painter/blog/thumbnails/floor-protection.webp",
    "painter/blog/thumbnails/painted-threshold.webp",
  ],
  plumber: [
    "plumber/blog/thumbnails/radiator-measure.webp",
    "plumber/blog/thumbnails/visit-prep.webp",
    "plumber/blog/thumbnails/tap-aerator.webp",
  ],
};

export function samplePhotosFor(themeCode?: string | null): string[] {
  return [...(THEME_SAMPLE_PHOTOS[themeCode ?? ""] ?? NEUTRAL)].map((f) => `/themes/${f}`);
}

const CATEGORIES = [
  { slug: "news", name: "News", position: 0 },
  { slug: "stories", name: "Stories", position: 1 },
] as const;

interface SampleCategory {
  slug: string;
  name: string;
  position: number;
}

function categorySlug(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "journal";
}

function packBlogPosts(themeCode?: string | null): SampleBlogPost[] | null {
  if (!themeCode || !(themeCode in SAMPLE_PACKS)) return null;
  const pack = SAMPLE_PACKS[themeCode as keyof typeof SAMPLE_PACKS];
  if (!("blogPosts" in pack) || !Array.isArray(pack.blogPosts) || pack.blogPosts.length === 0) return null;
  return pack.blogPosts;
}

function resolveSamplePosts(kind: SampleKind, themeCode?: string | null): { posts: SamplePost[]; categories: SampleCategory[] } {
  const packPosts = packBlogPosts(themeCode);
  if (!packPosts) {
    return {
      posts: copy(kind),
      categories: CATEGORIES.map((c) => ({ ...c })),
    };
  }
  const seen = new Map<string, SampleCategory>();
  const posts: SamplePost[] = packPosts.map((p, i) => {
    const name = p.category.trim() || "Journal";
    const slug = categorySlug(name);
    if (!seen.has(slug)) {
      seen.set(slug, { slug, name, position: seen.size });
    }
    return {
      title: p.title,
      slug: p.slug,
      summary: p.summary,
      paragraphs: p.paragraphs,
      list: p.list,
      category: slug as SamplePost["category"],
      picture: (i % 3) as 0 | 1 | 2,
      alt: p.title,
      daysAgo: p.daysAgo,
    };
  });
  return { posts, categories: [...seen.values()] };
}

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
      picture: 0,
      alt: "Sample photo",
      daysAgo: 2,
    },
    {
      title: "What you can write about",
      slug: "what-you-can-write-about",
      summary: `Ideas for posts that ${visitors} may like to read.`,
      paragraphs: [`A blog works best when it sounds like you. A few ideas to start with:`, `Short and honest beats long and polished.`],
      list: ["What you are working on right now", "A question you hear often, and your answer", "News or changes you want people to know about"],
      category: "stories",
      picture: 1,
      alt: "Sample photo",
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
      picture: 2,
      alt: "Sample photo",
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
  opts: { kind: SampleKind; authorName?: string | null; now?: Date; skipIfCategories?: boolean; themeCode?: string | null }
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

  const { posts: sampleList, categories } = resolveSamplePosts(opts.kind, opts.themeCode);

  const cats = await admin
    .from("blog_categories")
    .upsert(categories.map((c) => ({ store_id: storeId, ...c })), { onConflict: "store_id,slug", ignoreDuplicates: true })
    .select("id, slug");
  if (cats.error) {
    console.error("[blog samples]", storeId, cats.error.message);
    return { created: 0, skipped: "error" };
  }
  let ids = new Map((cats.data ?? []).map((c: { id: string; slug: string }) => [c.slug, c.id]));
  if (ids.size < categories.length) {
    const all = await admin.from("blog_categories").select("id, slug").eq("store_id", storeId);
    ids = new Map((all.data ?? []).map((c: { id: string; slug: string }) => [c.slug, c.id]));
  }

  const photos = samplePhotosFor(opts.themeCode);
  const now = opts.now ?? new Date();
  const author = (opts.authorName ?? "").slice(0, 80);
  const rows = sampleList.map((p) => ({
    store_id: storeId,
    title: p.title,
    slug: p.slug,
    summary: p.summary,
    body_html: bodyHtml(p),
    cover_url: photos[p.picture],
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

export const SAMPLE_POST_SLUGS = (kind: SampleKind, themeCode?: string | null) =>
  resolveSamplePosts(kind, themeCode).posts.map((p) => p.slug);

/**
 * The same three sample posts as plain list cards, for the editor preview and the demo of the
 * "Latest posts" section, so a section never looks empty before the owner has a post. Nothing is saved.
 */
export function sampleSummaries(kind: SampleKind, themeCode?: string | null, now: Date = new Date()): PostSummary[] {
  const photos = samplePhotosFor(themeCode);
  const { posts: sampleList, categories } = resolveSamplePosts(kind, themeCode);
  const names = new Map<string, string>(categories.map((c) => [c.slug, c.name]));
  return sampleList.map((p) => ({
    id: `sample-${p.slug}`,
    title: p.title,
    slug: p.slug,
    summary: p.summary,
    coverUrl: photos[p.picture],
    coverAlt: p.alt,
    category: { id: `sample-${p.category}`, slug: p.category, name: names.get(p.category) ?? p.category },
    authorName: "",
    publishedAt: new Date(now.getTime() - p.daysAgo * 864e5).toISOString(),
    readingMinutes: Math.max(1, Math.ceil(`${p.paragraphs.join(" ")} ${p.list.join(" ")}`.split(/\s+/).length / 200)),
  }));
}
