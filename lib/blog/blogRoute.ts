import type { SupabaseClient } from "@supabase/supabase-js";
import { pageIsVisible } from "@/lib/stores/pageVisibility";
import { planHasBlog } from "./plan";

interface BlogAccess {
  client: SupabaseClient;
  isSiteMode?: boolean;
  store: { id: string; current_plan_name?: string | null };
  isAdmin?: () => Promise<boolean>;
}

/**
 * Whether the blog addresses (/blog, a post, a category, the RSS feed) are open on this site.
 * Shops keep their old behaviour. A website needs a plan with the blog, and when it has a Blog page
 * (the starter page every website theme gets), that page must be shown to visitors: hiding it in
 * Pages hides the whole blog, the same rule the menu follows. The owner's preview still opens it.
 */
export async function blogIsOpen(access: BlogAccess, ownerPreview = false): Promise<boolean> {
  if (!access.isSiteMode) return true;
  if (!planHasBlog(access.store.current_plan_name)) return false;
  const { data } = await access.client
    .from("store_pages")
    .select("id, is_published")
    .eq("store_id", access.store.id)
    .eq("slug", "blog")
    .maybeSingle();
  // A website from before the Blog page existed has no row: its blog stays open, as it was.
  if (!data) return true;
  return pageIsVisible(data, ownerPreview);
}
