import type { SupabaseClient } from "@supabase/supabase-js";

export interface FindStoreCandidate {
  id: string;
  name: string;
  subdomain: string;
  ownerEmail: string | null;
  theme_code: string;
  status: string;
  liveUrl: string;
}

function normalizeLiveUrl(subdomain: string, customUrl?: string | null): string {
  if (customUrl && customUrl.trim()) {
    const trimmed = customUrl.trim();
    return trimmed.startsWith("http") ? trimmed : `https://${trimmed}`;
  }
  return `https://${subdomain}.pixeocommerce.com`;
}

function stripDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "");
}

/**
 * Resolves stores in priority order:
 *  1. exact subdomain
 *  2. exact custom domain (store_domains or custom_storefront_url)
 *  3. exact owner email
 *  4. name ILIKE %q%
 *  5. subdomain ILIKE %q%
 */
export async function findStores(
  supabase: SupabaseClient,
  query: string,
  options?: { limit?: number }
): Promise<FindStoreCandidate[]> {
  const q = query.trim();
  const limit = options?.limit ?? 20;
  if (!q) return [];

  const lower = q.toLowerCase();
  const domainKey = stripDomain(q);

  const orderedIds: string[] = [];
  const rawStores = new Map<string, any>();

  const collect = (rows: any[] | null | undefined) => {
    for (const row of rows || []) {
      if (!row?.id) continue;
      if (!rawStores.has(row.id)) {
        orderedIds.push(row.id);
        rawStores.set(row.id, row);
      }
    }
  };

  // 1. Exact subdomain
  const { data: exactSub } = await supabase
    .from("stores")
    .select("id, name, subdomain, status, custom_storefront_url, owner_id")
    .eq("subdomain", lower)
    .limit(limit);
  collect(exactSub);

  // 2. Exact custom domain (store_domains table + custom_storefront_url)
  if (domainKey.includes(".")) {
    const { data: domainRows } = await supabase
      .from("store_domains")
      .select("store_id")
      .eq("domain", domainKey)
      .limit(limit);
    const domainStoreIds = (domainRows || []).map((d: any) => d.store_id).filter(Boolean);
    if (domainStoreIds.length > 0) {
      const { data: domainStores } = await supabase
        .from("stores")
        .select("id, name, subdomain, status, custom_storefront_url, owner_id")
        .in("id", domainStoreIds);
      collect(domainStores);
    }

    const { data: customUrlStores } = await supabase
      .from("stores")
      .select("id, name, subdomain, status, custom_storefront_url, owner_id")
      .or(`custom_storefront_url.eq.${domainKey},custom_storefront_url.eq.https://${domainKey}`)
      .limit(limit);
    collect(customUrlStores);
  }

  // 3. Exact owner email
  if (q.includes("@")) {
    const { data: ownerProfiles } = await supabase
      .from("profiles")
      .select("id, email")
      .ilike("email", lower)
      .limit(limit);
    const ownerIds = (ownerProfiles || []).map((p: any) => p.id).filter(Boolean);
    if (ownerIds.length > 0) {
      const { data: ownerStores } = await supabase
        .from("stores")
        .select("id, name, subdomain, status, custom_storefront_url, owner_id")
        .in("owner_id", ownerIds);
      collect(ownerStores);
    }
  }

  // 4. name ILIKE %q%
  if (orderedIds.length < limit) {
    const { data: byName } = await supabase
      .from("stores")
      .select("id, name, subdomain, status, custom_storefront_url, owner_id")
      .ilike("name", `%${q}%`)
      .limit(limit);
    collect(byName);
  }

  // 5. subdomain ILIKE %q%
  if (orderedIds.length < limit) {
    const { data: bySub } = await supabase
      .from("stores")
      .select("id, name, subdomain, status, custom_storefront_url, owner_id")
      .ilike("subdomain", `%${q}%`)
      .limit(limit);
    collect(bySub);
  }

  const finalIds = orderedIds.slice(0, limit);
  if (finalIds.length === 0) return [];

  const ownerIds = Array.from(
    new Set(
      finalIds
        .map((id) => rawStores.get(id)?.owner_id)
        .filter((v): v is string => typeof v === "string" && v.length > 0)
    )
  );

  const [profilesRes, themeConfigsRes] = await Promise.all([
    ownerIds.length > 0
      ? supabase.from("profiles").select("id, email").in("id", ownerIds)
      : Promise.resolve({ data: [] as any[] }),
    supabase
      .from("store_theme_configs")
      .select("store_id, theme_code")
      .in("store_id", finalIds),
  ]);

  const emailMap = new Map<string, string>();
  for (const p of profilesRes.data || []) {
    if (p?.id && p?.email) emailMap.set(p.id, p.email);
  }

  const themeMap = new Map<string, string>();
  for (const tc of themeConfigsRes.data || []) {
    if (tc?.store_id && tc?.theme_code) themeMap.set(tc.store_id, tc.theme_code);
  }

  return finalIds.map((id) => {
    const s = rawStores.get(id);
    return {
      id: s.id,
      name: s.name,
      subdomain: s.subdomain,
      ownerEmail: s.owner_id ? emailMap.get(s.owner_id) ?? null : null,
      theme_code: themeMap.get(s.id) || "core",
      status: s.status,
      liveUrl: normalizeLiveUrl(s.subdomain, s.custom_storefront_url),
    };
  });
}
