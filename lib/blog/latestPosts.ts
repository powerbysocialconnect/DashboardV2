/**
 * Rules for the "Latest posts" Home section of a website theme. Kept apart from the theme so the
 * rules can be tested without drawing anything.
 *
 * - Only published posts are ever passed in (loadLatestPosts filters drafts and posts that are not
 *   yet due); this file also puts them newest first and never shows more than the owner chose.
 * - The section shows only on plans that include the blog (the plan's `blogSupport` feature).
 * - On the live website a section with no posts is hidden. In the editor it stays, with sample
 *   posts and a short note, so the owner can still find and edit it.
 */
import { getPlan } from "../billing/plans";
import { sampleSummaries } from "./samplePosts";
import type { PostSummary } from "./loadPosts";

/** The most posts the owner can ask for; the page loads this many and the setting picks 3 or 6. */
export const LATEST_POSTS_MAX = 6;

/** Whether the plan includes the blog (the same plan feature the dashboard blog uses). */
export function latestPostsAllowed(planName: string | null | undefined): boolean {
  return getPlan(planName).features.blogSupport === true;
}

/** "3" (default) or "6". Anything else is 3. */
export function latestPostCount(setting: unknown): number {
  return String(setting) === "6" ? 6 : 3;
}

export const LATEST_POSTS_NOTE_PLAN = "Your plan does not include the blog, so this section is hidden on your website.";
export const LATEST_POSTS_NOTE_EMPTY =
  "You have no published posts yet, so this section is hidden on your website. These are sample posts.";

export interface LatestPostsView {
  show: boolean;
  posts: PostSummary[];
  /** A note for the owner, shown in the editor preview only. */
  note: string | null;
}

export function latestPostsView(opts: {
  posts: readonly PostSummary[];
  setting: unknown;
  /** Plan name of the website; empty in the editor demo, where the plan is not known. */
  planName: string | null | undefined;
  isPreview: boolean;
  themeCode?: string | null;
}): LatestPostsView {
  const count = latestPostCount(opts.setting);
  const allowed = opts.planName ? latestPostsAllowed(opts.planName) : opts.isPreview;
  const real = [...opts.posts]
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .slice(0, count);
  if (!opts.isPreview) return { show: allowed && real.length > 0, posts: real, note: null };
  if (!allowed) return { show: true, posts: real.length ? real : sampleSummaries("website", opts.themeCode).slice(0, count), note: LATEST_POSTS_NOTE_PLAN };
  if (real.length === 0) return { show: true, posts: sampleSummaries("website", opts.themeCode).slice(0, count), note: LATEST_POSTS_NOTE_EMPTY };
  return { show: true, posts: real, note: null };
}
