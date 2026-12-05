import { SupabaseClient } from "@supabase/supabase-js";
import type { ResolvedHostRecord } from "./routing";
import type { EffectiveStoreState } from "./storeState";

const HOST_CACHE_HIT_TTL_MS = 30_000;
const HOST_CACHE_MISS_TTL_MS = 10_000;

export interface ResolvedGateRecord {
  store_id: string;
  subdomain: string;
  effective_state: EffectiveStoreState;
  public_notice_copy: string | null;
  name: string | null;
  logo_url: string | null;
  primary_domain: string | null;
  storefront_password_version: number;
}

const hostCache = new Map<
  string,
  { value: ResolvedHostRecord | null; expiresAt: number }
>();

const gateCache = new Map<
  string,
  { value: ResolvedGateRecord | null; expiresAt: number }
>();

export function clearHostResolutionCache(hostOrSubdomain?: string) {
  if (hostOrSubdomain) {
    const clean = hostOrSubdomain.split(":")[0].toLowerCase().trim();
    if (!clean) return;
    hostCache.delete(clean);
    gateCache.delete(clean);

    const prefix = `${clean}.`;
    for (const [key, entry] of hostCache.entries()) {
      if (key.startsWith(prefix) || entry.value?.subdomain === clean) {
        hostCache.delete(key);
      }
    }
    for (const [key, entry] of gateCache.entries()) {
      if (key.startsWith(prefix) || entry.value?.subdomain === clean) {
        gateCache.delete(key);
      }
    }
  } else {
    hostCache.clear();
    gateCache.clear();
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

export async function resolveStoreGateCached(
  supabase: SupabaseClient,
  hostname: string
): Promise<ResolvedGateRecord | null> {
  const cleanHost = hostname.split(":")[0].toLowerCase().trim();
  if (!cleanHost) return null;

  const now = Date.now();
  const cached = gateCache.get(cleanHost);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const { data, error } = await supabase.rpc("resolve_store_gate", {
    p_host: cleanHost,
  });

  if (error) {
    // Graceful fallback if B1 migration has not been applied yet
    const fallback = await resolveStoreHostCached(supabase, cleanHost);
    if (!fallback) return null;
    const state =
      fallback.public_status === "paused_checkout" ? "paused_checkout" : "active";
    return {
      store_id: fallback.store_id,
      subdomain: fallback.subdomain,
      effective_state: state,
      public_notice_copy: null,
      name: null,
      logo_url: null,
      primary_domain: fallback.primary_domain,
      storefront_password_version: 0,
    };
  }

  const row = Array.isArray(data) ? data[0] : data;
  const resolved: ResolvedGateRecord | null = row
    ? {
        store_id: row.store_id,
        subdomain: row.subdomain,
        effective_state: row.effective_state as EffectiveStoreState,
        public_notice_copy: row.public_notice_copy ?? null,
        name: row.name ?? null,
        logo_url: row.logo_url ?? null,
        primary_domain: row.primary_domain ?? null,
        storefront_password_version:
          typeof row.storefront_password_version === "number"
            ? row.storefront_password_version
            : 0,
      }
    : null;

  gateCache.set(cleanHost, {
    value: resolved,
    expiresAt: now + (resolved ? HOST_CACHE_HIT_TTL_MS : HOST_CACHE_MISS_TTL_MS),
  });

  return resolved;
}
