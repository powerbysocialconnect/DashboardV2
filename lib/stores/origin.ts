import type { SupabaseClient } from "@supabase/supabase-js";

const ROOT_DOMAIN = process.env.NEXT_PUBLIC_ROOT_DOMAIN || "pixeocommerce.com";

export function getStoreOrigin(input: {
  subdomain: string;
  primaryDomain?: string | null;
}): string {
  if (input.primaryDomain && input.primaryDomain.trim()) {
    const clean = input.primaryDomain
      .trim()
      .replace(/^https?:\/\//i, "")
      .replace(/\/+$/, "");
    return `https://${clean}`;
  }
  return `https://${input.subdomain}.${ROOT_DOMAIN}`;
}

export async function getVerifiedStoreDomains(
  supabase: SupabaseClient,
  storeId: string
): Promise<{ primaryDomain: string | null; domains: string[] }> {
  const { data } = await supabase
    .from("store_domains")
    .select("domain, is_primary")
    .eq("store_id", storeId)
    .eq("verification_status", "verified");

  const rows = data || [];
  const primaryRow = rows.find((r: any) => r.is_primary);
  return {
    primaryDomain: primaryRow?.domain ?? null,
    domains: rows.map((r: any) => String(r.domain).toLowerCase()).filter(Boolean),
  };
}

export async function getPrimaryStoreOrigin(
  supabase: SupabaseClient,
  store: { id: string; subdomain: string }
): Promise<string> {
  const { primaryDomain } = await getVerifiedStoreDomains(supabase, store.id);
  return getStoreOrigin({ subdomain: store.subdomain, primaryDomain });
}
