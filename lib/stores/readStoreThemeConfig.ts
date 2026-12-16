import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Reads a store's saved theme config.
 *
 * `store_theme_configs` has RLS enabled with no policies, so the anonymous /
 * storefront client returns no row. Callers must pass the service-role admin
 * client after they have already gated public access on the `stores` row,
 * which is fetched with the caller's client.
 *
 * Returns null only when no row exists (the caller then uses its fallback
 * theme). A real read error, such as a statement timeout, throws, so the shop
 * never silently shows the default design in place of its own.
 */
export async function readStoreThemeConfig(
  client: SupabaseClient,
  storeId: string
) {
  const { data, error } = await client
    .from("store_theme_configs")
    .select("*")
    .eq("store_id", storeId)
    .maybeSingle();

  if (error) throw error;
  return data;
}
