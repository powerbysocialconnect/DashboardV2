import type { SupabaseClient } from "@supabase/supabase-js";
import { getThemeByCode } from "@/lib/themes/registry";
import { ensureThemeStarterPages } from "@/lib/themes/starterPages";

/**
 * Call after a theme is applied to a store: creates the theme's missing starter pages
 * (see lib/themes/starterPages.ts). Themes without `starterPages` are left untouched.
 * Never throws; a failure is logged and the theme switch still succeeds.
 */
export async function applyThemeStarterPages(admin: SupabaseClient, storeId: string, themeCode: string) {
  const labels = getThemeByCode(themeCode)?.starterPages;
  if (!labels?.length) return { created: [] as string[] };
  const result = await ensureThemeStarterPages(admin, storeId, labels);
  if (result.error) console.error("[starter pages]", themeCode, storeId, result.error);
  return result;
}
