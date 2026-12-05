import { NextRequest } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { logStoreAction } from "@/lib/admin/logStoreAction";
import { clearHostResolutionCache } from "@/lib/stores/hostname";
import { handleAccessPatch } from "@/lib/storefront/accessHandler";

export const runtime = "nodejs";

export async function PATCH(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  const userClient = await createServerSupabaseClient();
  const admin = createAdminClient();

  return handleAccessPatch(request, storeId, {
    getAuthenticatedUserId: async () => {
      const {
        data: { user },
        error,
      } = await userClient.auth.getUser();
      if (error || !user) return null;
      return user.id;
    },
    findStoreById: async (id) => {
      const { data, error } = await admin
        .from("stores")
        .select(
          "id, owner_id, subdomain, access_mode, storefront_password_hash, storefront_password_version, storefront_page"
        )
        .eq("id", id)
        .maybeSingle();

      if (error || !data) return null;
      return data;
    },
    isAdminUser: async (userId) => {
      const { data } = await admin
        .from("profiles")
        .select("is_admin")
        .eq("id", userId)
        .maybeSingle();
      return Boolean(data?.is_admin);
    },
    updateStoreAccess: async (id, patch) => {
      const { error } = await admin.from("stores").update(patch).eq("id", id);
      return { error: error ? error.message : null };
    },
    clearHostCache: (subdomain) => {
      clearHostResolutionCache(subdomain);
    },
    logAction: async (input) => {
      await logStoreAction(admin, input);
    },
  });
}
