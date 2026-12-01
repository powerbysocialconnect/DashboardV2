import { createClient } from "@supabase/supabase-js";

const publicFields = "id, subdomain, name, public_notice_copy";

function pausedStoreClient() {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) return null;
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

// Full pauses are hidden by public RLS. Select only the public holding-page fields.
export async function findPausedStore(subdomain: string) {
  const client = pausedStoreClient();
  if (!client) return null;
  const { data } = await client.from("stores").select(publicFields)
    .eq("subdomain", subdomain).eq("public_status", "paused_full").maybeSingle();
  return data;
}

export async function findOfflineStoreForHost(host: string, rootDomain: string) {
  const client = pausedStoreClient();
  if (!client) return null;
  const query = client.from("stores").select("subdomain, public_status")
    .in("public_status", ["paused_full", "trashed"]);
  if (host.endsWith("." + rootDomain) || host.endsWith(".localhost") || host.endsWith(".local")) {
    const { data } = await query.eq("subdomain", host.split(".")[0]).maybeSingle();
    return data;
  }
  const { data: domain } = await client.from("store_domains").select("store_id")
    .eq("domain", host).eq("verification_status", "verified").maybeSingle();
  const { data } = await (domain ? query.eq("id", domain.store_id) :
    query.eq("custom_domain", host).eq("domain_verified", true)).maybeSingle();
  return data;
}
