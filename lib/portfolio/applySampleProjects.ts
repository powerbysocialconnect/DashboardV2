import type { SupabaseClient } from "@supabase/supabase-js";
import { ensureSampleProjects, type SampleProjectsResult } from "./sampleProjects";

/**
 * Seeds the 4 sample projects when a Portfolio website is created or first gets the Portfolio
 * theme, and has no project rows yet. Never throws.
 */
export async function applySampleProjects(
  admin: SupabaseClient,
  storeId: string,
  opts: { themeCode?: string | null } = {}
): Promise<SampleProjectsResult> {
  try {
    let themeCode = opts.themeCode;
    if (themeCode === undefined) {
      const { data: cfg } = await admin
        .from("store_theme_configs")
        .select("theme_code")
        .eq("store_id", storeId)
        .maybeSingle();
      themeCode = cfg?.theme_code ?? null;
    }
    if (themeCode !== "portfolio" && themeCode !== "groundwork") {
      return { created: 0, skipped: "not-portfolio" };
    }
    return await ensureSampleProjects(admin, storeId, themeCode);
  } catch (error) {
    console.error("[portfolio samples]", storeId, error);
    return { created: 0, skipped: "error" };
  }
}
