import { SupabaseClient } from "@supabase/supabase-js";
import type { ResolvedHostRecord } from "./routing";

const HOST_CACHE_HIT_TTL_MS = 60_000;
const HOST_CACHE_MISS_TTL_MS = 10_000;

const hostCache = new Map<
  string,
  { value: ResolvedHostRecord | null; expiresAt: number }
>();

export function clearHostResolutionCache(host?: string) {
  if (host) {
    hostCache.delete(host.split(":")[0].toLowerCase());
  } else {
    hostCache.clear();
  }
}

export async function resolveStoreHostCached(
  supabase: SupabaseClient,
  hostname: string
): Promise<ResolvedHostRecord | null> {
  const cleanHost = hostname.split(":")[0].toLowerCase().trim();
  if (!cleanHost) return null;

  const now = Date.now();
  const cached = hostCache.get(cleanHost);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const { data, error } = await supabase.rpc("resolve_store_host", {
    p_host: cleanHost,
  });

  if (error) {
    console.warn("[hostname] resolve_store_host error:", error.message);
    return null;
  }

  const row = Array.isArray(data) ? data[0] : data;
  const resolved: ResolvedHostRecord | null = row
    ? {
        store_id: row.store_id,
        subdomain: row.subdomain,
        public_status: row.public_status,
        primary_domain: row.primary_domain ?? null,
      }
    : null;

  hostCache.set(cleanHost, {
    value: resolved,
    expiresAt: now + (resolved ? HOST_CACHE_HIT_TTL_MS : HOST_CACHE_MISS_TTL_MS),
  });

  return resolved;
}
