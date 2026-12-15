/**
 * The posts the live home page needs for its "Latest posts" section: the newest ones, plus any
 * posts the owner chose by hand. Only visible (published) posts are ever returned.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadLatestPosts, loadPostsByIds, type PostSummary } from "./loadPosts";
import { LATEST_POSTS_MAX, latestPostsSettings } from "./latestPosts";

export async function loadHomePosts(
  client: SupabaseClient,
  storeId: string,
  sections: readonly Record<string, unknown>[] | null | undefined,
  now = new Date()
): Promise<PostSummary[]> {
  const { order, ids } = latestPostsSettings(sections);
  const newest = await loadLatestPosts(client, storeId, LATEST_POSTS_MAX, now);
  if (order !== "chosen" || ids.length === 0) return newest;
  const chosen = await loadPostsByIds(client, storeId, ids, now);
  const seen = new Set(chosen.map((p) => p.id));
  return [...chosen, ...newest.filter((p) => !seen.has(p.id))];
}
