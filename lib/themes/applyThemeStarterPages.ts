import type { SupabaseClient } from "@supabase/supabase-js";
import { getThemeByCode } from "@/lib/themes/registry";
import { applySamplePosts } from "@/lib/blog/applySamplePosts";
import { DEFAULT_STARTER_PAGES, ensureThemeStarterPages } from "@/lib/themes/starterPages";

/**
 * Call after a theme is applied to a store: creates the theme's missing starter pages
 * (see lib/themes/starterPages.ts). Themes without `starterPages` get the generic drafts
 * (About, Contact, Shipping & Returns, Privacy Policy) on plans without a page limit.
 * Never throws; a failure is logged and the theme switch still succeeds.
 */
export async function applyThemeStarterPages(admin: SupabaseClient, storeId: string, themeCode: string) {
  const theme = getThemeByCode(themeCode);
  const own = theme?.starterPages;
  const result = own?.length
    ? await ensureThemeStarterPages(admin, storeId, own, { publish: theme?.publishStarterPages })
    : await ensureThemeStarterPages(admin, storeId, DEFAULT_STARTER_PAGES, { unlimitedPlansOnly: true });
  if (result.error) console.error("[starter pages]", themeCode, storeId, result.error);
  await applySamplePosts(admin, storeId, { themeCode });
  return result;
}
