/**
 * Rules for the "Latest posts" Home section of a website theme. Kept apart from the theme so the
 * rules can be tested without drawing anything.
 *
 * - Only published posts are ever passed in (the loaders filter drafts and posts that are not yet
 *   due); this file also orders them and never shows more than the owner chose.
 * - The owner types how many to show (1 to 12, default 3) and picks the order: "Newest first"
 *   (automatic, default) or "Choose posts" (their own list, in their own order).
 * - The section shows only on plans that include the blog (the plan's `blogSupport` feature).
 * - On the live website a section with no posts is hidden. In the editor it stays, with sample
 *   posts and a short note, so the owner can still find and edit it.
 */
import { planHasBlog } from "./plan";
import { sampleSummaries, type SampleKind } from "./samplePosts";
import type { PostSummary } from "./loadPosts";

/** The most posts the owner can ask for. */
export const LATEST_POSTS_MAX = 12;
export const LATEST_POSTS_DEFAULT = 3;

/** Whether the plan includes the blog (the same plan feature the dashboard blog uses). */
export function latestPostsAllowed(planName: string | null | undefined): boolean {
  return planHasBlog(planName);
}

/** The typed number, 1 to 12. Old saved "3" and "6" still work; anything unusable is 3. */
export function latestPostCount(setting: unknown): number {
  const n = typeof setting === "number" ? setting : typeof setting === "string" && setting.trim() !== "" ? Number(setting) : NaN;
  if (!Number.isFinite(n)) return LATEST_POSTS_DEFAULT;
  return Math.min(LATEST_POSTS_MAX, Math.max(1, Math.floor(n)));
}

export type LatestPostsOrder = "newest" | "chosen";

export function latestPostsOrder(setting: unknown): LatestPostsOrder {
  return setting === "chosen" ? "chosen" : "newest";
}

/** The chosen post ids: strings only, no repeats, at most 12. */
export function chosenPostIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const v of value) {
    if (typeof v === "string" && v.trim() && !out.includes(v)) out.push(v);
    if (out.length >= LATEST_POSTS_MAX) break;
  }
  return out;
}

/** Reads the section's settings out of the saved list of home sections (the live page's server side). */
export function latestPostsSettings(sections: readonly Record<string, unknown>[] | null | undefined): {
  order: LatestPostsOrder;
  ids: string[];
  count: number;
} {
  const s = (sections || []).find((x) => x && x.id === "latest_posts") || {};
  return { order: latestPostsOrder(s.order), ids: chosenPostIds(s.chosen), count: latestPostCount(s.limit) };
}

/**
 * How wide each card is on a 6-column desktop grid, so any count from 1 to 12 looks planned:
 * rows of 3 cards (2 columns each); a last row of 2 gets 3 columns each; a last single card gets
 * the full row and shows beside its photo. 2 and 4 posts are rows of 2.
 */
export function latestPostsSpans(count: number): Array<2 | 3 | 6> {
  const n = Math.max(0, Math.floor(count));
  if (n === 2 || n === 4) return Array.from({ length: n }, () => 3 as const);
  const spans: Array<2 | 3 | 6> = Array.from({ length: n }, () => 2 as const);
  const rem = n % 3;
  if (n >= 1 && rem === 1) spans[n - 1] = 6;
  if (rem === 2 && n >= 2) {
    spans[n - 1] = 3;
    spans[n - 2] = 3;
  }
  return spans;
}

export const LATEST_POSTS_NOTE_EMPTY =
  "You have no published posts yet, so this section is hidden on your website. These are sample posts.";
export const LATEST_POSTS_NOTE_NONE_CHOSEN =
  "You have not chosen any posts yet, so your newest posts show. Pick posts in the settings.";

export interface LatestPostsView {
  show: boolean;
  posts: PostSummary[];
  /** A note for the owner, shown in the editor preview only. */
  note: string | null;
}

function byNewest(posts: readonly PostSummary[]): PostSummary[] {
  return [...posts].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
}

export function latestPostsView(opts: {
  posts: readonly PostSummary[];
  /** The typed "How many" (a number; an old "3" or "6" text still works). */
  setting: unknown;
  /** "newest" (default) or "chosen". */
  order?: unknown;
  /** The ids the owner chose, in their order; used when order is "chosen". */
  chosen?: unknown;
  /** Plan name of the website; empty in the editor demo, where the plan is not known. */
  planName: string | null | undefined;
  isPreview: boolean;
  themeCode?: string | null;
  /** Wording of the editor's sample posts: "store" on shop themes. */
  sampleKind?: SampleKind;
}): LatestPostsView {
  const count = latestPostCount(opts.setting);
  const allowed = opts.planName ? latestPostsAllowed(opts.planName) : opts.isPreview;

  let real: PostSummary[];
  let note: string | null = null;
  if (latestPostsOrder(opts.order) === "chosen") {
    const byId = new Map(opts.posts.map((p) => [p.id, p]));
    // A chosen post that is no longer published is simply skipped.
    const picked = chosenPostIds(opts.chosen).map((id) => byId.get(id)).filter((p): p is PostSummary => Boolean(p));
    if (picked.length > 0) real = picked;
    else {
      real = byNewest(opts.posts).slice(0, count);
      if (opts.posts.length > 0) note = LATEST_POSTS_NOTE_NONE_CHOSEN;
    }
  } else {
    real = byNewest(opts.posts).slice(0, count);
  }

  // A plan without the blog never draws the section, in the editor preview too.
  if (!allowed) return { show: false, posts: [], note: null };
  if (!opts.isPreview) return { show: real.length > 0, posts: real, note: null };
  if (opts.posts.length === 0) return { show: true, posts: sampleSummaries(opts.sampleKind ?? "website", opts.themeCode).slice(0, count),
    note: opts.sampleKind === "store" ? LATEST_POSTS_NOTE_EMPTY.replace("on your website", "on your store") : LATEST_POSTS_NOTE_EMPTY };
  return { show: true, posts: real, note };
}
