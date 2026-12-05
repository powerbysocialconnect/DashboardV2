import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/server";

export async function getStorefrontSessionRole(
  supabase: SupabaseClient,
  store: { owner_id: string | null } | { id: string } | null
) {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;

  const admin = createAdminClient();
  if (store && "owner_id" in store && user.id === store.owner_id) return "owner";
  if (store && "id" in store) {
    const { data, error: storeError } = await admin
      .from("stores")
      .select("owner_id")
      .eq("id", store.id)
      .maybeSingle();
    if (storeError) return null;
    if (user.id === data?.owner_id) return "owner";
  }

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .maybeSingle();

  return !profileError && profile?.is_admin === true ? "admin" : null;
}
