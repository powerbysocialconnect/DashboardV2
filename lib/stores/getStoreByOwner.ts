import { SupabaseClient } from "@supabase/supabase-js";
import type { Store, StoreWithConfig } from "@/types/database";

function stripStoreSecret(row: Record<string, unknown>): Store {
  if ("storefront_password_hash" in row) {
    const { storefront_password_hash: _omitted, ...safe } = row;
    return safe as unknown as Store;
  }
  return row as unknown as Store;
}

export async function getStoresByOwner(
  supabase: SupabaseClient,
  ownerId: string
): Promise<Store[]> {
  const { data, error } = await supabase
    .from("stores")
    .select("*")
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return ((data || []) as Record<string, unknown>[]).map(stripStoreSecret);
}

export async function getStoreWithConfig(
  supabase: SupabaseClient,
  storeId: string
): Promise<StoreWithConfig | null> {
  const { data: store, error } = await supabase
    .from("stores")
    .select("*")
    .eq("id", storeId)
    .single();

  if (error || !store) return null;

  const [themeConfigRes, tasksRes, domainsRes] = await Promise.all([
    supabase
      .from("store_theme_configs")
      .select("*")
      .eq("store_id", storeId)
      .single(),
    supabase
      .from("store_onboarding_tasks")
      .select("*")
      .eq("store_id", storeId)
      .order("created_at"),
    supabase
      .from("store_domains")
      .select("*")
      .eq("store_id", storeId)
      .order("is_primary", { ascending: false }),
  ]);

  return {
    ...stripStoreSecret(store as Record<string, unknown>),
    theme_config: themeConfigRes.data || null,
    onboarding_tasks: tasksRes.data || [],
    domains: domainsRes.data || [],
  };
}
