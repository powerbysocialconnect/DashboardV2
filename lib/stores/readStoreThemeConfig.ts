import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Reads a store's saved theme config.
 *
 * `store_theme_configs` has RLS enabled with no policies, so the anonymous /
 * storefront client returns no row. Callers must pass the service-role admin
 * client after they have already gated public access on the `stores` row,
 * which is fetched with the caller's client.
 */
export async function readStoreThemeConfig(
  client: SupabaseClient,
  storeId: string
) {
  const { data } = await client
    .from("store_theme_configs")
    .select("*")
    .eq("store_id", storeId)
    .maybeSingle();

  return data;
}
