import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Validates that a redirect destination is a safe relative storefront path
 * (blocks protocol-relative `//host`, absolute external URLs, and backslash tricks).
 */
export function isSafeStoreRedirectTarget(target: string | null | undefined): target is string {
  if (!target) return false;
  const trimmed = target.trim();
  if (!trimmed.startsWith("/")) return false;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return false;
  if (trimmed.includes("\\") || /[\r\n]/.test(trimmed)) return false;
  return true;
}

/**
 * Looks up an automatic store redirect (e.g. /products/old-handle -> /product/new-handle)
 * before a storefront renders 404.
 */
export async function lookupStoreRedirect(
  client: SupabaseClient,
  storeId: string,
  fromPath: string
): Promise<string | null> {
  const normalized = fromPath.startsWith("/") ? fromPath.trim() : `/${fromPath.trim()}`;
  if (normalized.length <= 1) return null;

  const { data } = await client
    .from("store_redirects")
    .select("to_path")
    .eq("store_id", storeId)
    .eq("from_path", normalized)
    .maybeSingle();

  const target = (data as { to_path?: string | null } | null)?.to_path;
  return isSafeStoreRedirectTarget(target) ? target.trim() : null;
}
