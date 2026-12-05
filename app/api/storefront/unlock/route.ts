import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { handleUnlockRequest } from "@/lib/storefront/unlockHandler";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const admin = createAdminClient();

  return handleUnlockRequest(request, {
    findStoreBySubdomain: async (subdomain) => {
      const { data, error } = await admin
        .from("stores")
        .select(
          "id, subdomain, access_mode, storefront_password_hash, storefront_password_version, public_status, billing_status, is_disabled"
        )
        .eq("subdomain", subdomain)
        .maybeSingle();

      if (error || !data) return null;
      return data;
    },
    countRecentFailures: async (storeId, ipHash, sinceIso) => {
      const { count } = await admin
        .from("storefront_unlock_attempts")
        .select("id", { count: "exact", head: true })
        .eq("store_id", storeId)
        .eq("ip_hash", ipHash)
        .eq("success", false)
        .gte("created_at", sinceIso);

      return count ?? 0;
    },
    recordAttempt: async ({ storeId, ipHash, success }) => {
      await admin.from("storefront_unlock_attempts").insert({
        store_id: storeId,
        ip_hash: ipHash,
        success,
      });
    },
  });
}
