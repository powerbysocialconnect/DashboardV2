import type { SupabaseClient } from "@supabase/supabase-js";
import { getThemeByCode } from "@/lib/themes/registry";
import { applySamplePosts } from "@/lib/blog/applySamplePosts";
import { applySampleHeaderMenu } from "@/lib/menus/applySampleHeaderMenu";
import { applySampleProjects } from "@/lib/portfolio/applySampleProjects";
import { starterLabelsFor } from "@/lib/themes/starterCopy";
import { ensureThemeStarterPages } from "@/lib/themes/starterPages";

/**
 * Call after a theme is applied to a store: creates the theme's missing starter pages
 * (see lib/themes/starterPages.ts). Themes without `starterPages` get the generic drafts on plans
 * without a page limit: About, Contact, Shipping & Returns and Privacy Policy for a store, only
 * About and Contact for a website theme. A website never gets a shop-only page (starterLabelsFor).
 * Never throws; a failure is logged and the theme switch still succeeds.
 */
export async function applyThemeStarterPages(admin: SupabaseClient, storeId: string, themeCode: string) {
  const theme = getThemeByCode(themeCode);
  const { labels, publish, generic } = starterLabelsFor(theme);
  const result = await ensureThemeStarterPages(admin, storeId, labels, {
    publish,
    unlimitedPlansOnly: generic,
    website: Boolean(theme?.websiteOnly),
  });
  if (result.error) console.error("[starter pages]", themeCode, storeId, result.error);
  const menuResult = await applySampleHeaderMenu(admin, storeId, themeCode);
  if (menuResult.error) console.error("[sample header menu]", themeCode, storeId, menuResult.error);
  await applySamplePosts(admin, storeId, { themeCode });
  await applySampleProjects(admin, storeId, { themeCode });
  return result;
}
