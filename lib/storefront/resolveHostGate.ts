import type { SupabaseClient } from "@supabase/supabase-js";
import type { EffectiveStoreState } from "@/lib/stores/storeState";

export interface StorefrontHostGate {
  store_id: string;
  subdomain: string;
  effective_state: EffectiveStoreState;
  public_notice_copy: string | null;
  primary_domain: string | null;
  storefront_password_version: number | null;
  custom_storefront_url?: string | null;
  hosted_site_paused_at?: string | null;
}

export async function resolveStorefrontHostGate(
  supabase: SupabaseClient,
  hostname: string
): Promise<StorefrontHostGate | null> {
  const { data, error } = await supabase.rpc("resolve_store_gate", {
    p_host: hostname.split(":")[0].toLowerCase(),
  });
  if (error) throw error;

  return (Array.isArray(data) ? data[0] : data) ?? null;
}
