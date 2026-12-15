import type { SupabaseClient } from "@supabase/supabase-js";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { ensureSamplePosts, type SampleResult } from "./samplePosts";

/**
 * Gives a site its 3 sample posts when it has none (see samplePosts.ts). Called when a theme is
 * applied, the moment every new website and store gets its starter content. Never throws.
 */
export async function applySamplePosts(admin: SupabaseClient, storeId: string, opts: { skipIfCategories?: boolean; themeCode?: string | null } = {}): Promise<SampleResult> {
  try {
    const { data: store } = await admin.from("stores").select("name, current_plan_name, branding").eq("id", storeId).maybeSingle();
    if (!store) return { created: 0, skipped: "error" };
    let themeCode = opts.themeCode;
    if (themeCode === undefined) {
      const { data: cfg } = await admin.from("store_theme_configs").select("theme_code").eq("store_id", storeId).maybeSingle();
      themeCode = cfg?.theme_code ?? null;
    }
    const kind = isSiteModeStore({ current_plan_name: store.current_plan_name, branding: store.branding }) ? "website" : "store";
    return await ensureSamplePosts(admin, storeId, { kind, authorName: store.name, skipIfCategories: opts.skipIfCategories ?? true, themeCode });
  } catch (error) {
    console.error("[blog samples]", storeId, error);
    return { created: 0, skipped: "error" };
  }
}
