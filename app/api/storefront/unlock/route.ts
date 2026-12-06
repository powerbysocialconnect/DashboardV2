import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { handleUnlockRequest } from "@/lib/storefront/unlockHandler";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const admin = createAdminClient();

  return handleUnlockRequest(request, {
    findStoreBySubdomain: async (subdomain) => {
      const { data: store, error } = await admin
        .from("stores")
        .select(
          "id, subdomain, access_mode, storefront_password_version, public_status, billing_status, is_disabled"
        )
        .eq("subdomain", subdomain)
        .maybeSingle();

      if (error || !store) return null;

      let passwordHash: string | null = null;
      if (store.access_mode === "password") {
        const { data: secret, error: secretError } = await admin
          .from("store_access_secrets")
          .select("password_hash")
          .eq("store_id", store.id)
          .maybeSingle();

        if (secretError) return null;
        passwordHash = secret?.password_hash ?? null;
      }

      return {
        ...store,
        storefront_password_hash: passwordHash,
      };
    },
    countRecentFailures: async (storeId, ipHash, sinceIso) => {
      const { count, error } = await admin
        .from("storefront_unlock_attempts")
        .select("id", { count: "exact", head: true })
        .eq("store_id", storeId)
        .eq("ip_hash", ipHash)
        .eq("success", false)
        .gte("created_at", sinceIso);

      if (error) {
        throw new Error(`Rate-limit lookup failed: ${error.message}`);
      }
      return count ?? 0;
    },
    recordAttempt: async ({ storeId, ipHash, success }) => {
      const { error } = await admin.from("storefront_unlock_attempts").insert({
        store_id: storeId,
        ip_hash: ipHash,
        success,
      });

      if (error) {
        throw new Error(`Rate-limit record failed: ${error.message}`);
      }
    },
  });
}
