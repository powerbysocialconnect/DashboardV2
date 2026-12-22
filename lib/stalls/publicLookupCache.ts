import type { SupabaseClient } from "@supabase/supabase-js";
import type { StallThemeCatalogRow } from "./themeShop";

/**
 * Short TTL cache for shared, public, rarely changing lookup tables:
 * - stall_theme_catalog (theme price tiers & plan inclusion)
 * - stall_social_networks (enabled social icon definitions)
 *
 * Never caches store-specific stock, prices, password-lock, paused, or closed states.
 */
const DEFAULT_TTL_MS = 5 * 60 * 1000;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export interface PublicSocialNetworkRow {
  slug: string;
  name: string;
  svg_markup: string;
  url_pattern: string;
}

let themeCatalogEntry: CacheEntry<StallThemeCatalogRow[]> | null = null;
let socialNetworksEntry: CacheEntry<PublicSocialNetworkRow[]> | null = null;

export async function loadCachedStallThemeCatalog(
  admin: SupabaseClient,
  ttlMs = DEFAULT_TTL_MS
): Promise<StallThemeCatalogRow[]> {
  const now = Date.now();
  if (themeCatalogEntry && themeCatalogEntry.expiresAt > now) {
    return themeCatalogEntry.value;
  }
  const { data: rows, error } = await admin
    .from("stall_theme_catalog")
    .select("theme_code, price_tier, included_in_plus, pro_only");
  if (error) return themeCatalogEntry?.value ?? [];
  const value = (rows ?? []) as StallThemeCatalogRow[];
  themeCatalogEntry = { value, expiresAt: now + ttlMs };
  return value;
}

export async function loadCachedSocialNetworks(
  admin: SupabaseClient,
  ttlMs = DEFAULT_TTL_MS
): Promise<PublicSocialNetworkRow[]> {
  const now = Date.now();
  if (socialNetworksEntry && socialNetworksEntry.expiresAt > now) {
    return socialNetworksEntry.value;
  }
  const { data: rows, error } = await admin
    .from("stall_social_networks")
    .select("slug, name, svg_markup, url_pattern")
    .eq("enabled", true);
  if (error) return socialNetworksEntry?.value ?? [];
  const value = (rows ?? []) as PublicSocialNetworkRow[];
  socialNetworksEntry = { value, expiresAt: now + ttlMs };
  return value;
}

export function clearPublicLookupCache(): void {
  themeCatalogEntry = null;
  socialNetworksEntry = null;
}
