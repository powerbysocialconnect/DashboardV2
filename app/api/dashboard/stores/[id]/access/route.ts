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
      const { data: store, error } = await admin
        .from("stores")
        .select(
          "id, owner_id, subdomain, access_mode, storefront_password_version, storefront_page"
        )
        .eq("id", id)
        .maybeSingle();

      if (error || !store) return null;

      const { data: secret, error: secretError } = await admin
        .from("store_access_secrets")
        .select("password_hash")
        .eq("store_id", store.id)
        .maybeSingle();

      if (secretError) return null;

      return {
        ...store,
        storefront_password_hash: secret?.password_hash ?? null,
      };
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
      const { storefront_password_hash, ...storePatch } = patch;

      if (typeof storefront_password_hash === "string") {
        const { error: secretError } = await admin
          .from("store_access_secrets")
          .upsert(
            {
              store_id: id,
              password_hash: storefront_password_hash,
              updated_at: patch.updated_at,
            },
            { onConflict: "store_id" }
          );
        if (secretError) {
          return { error: secretError.message };
        }
      }

      const { error: storeError } = await admin
        .from("stores")
        .update(storePatch)
        .eq("id", id);
      if (storeError) {
        return { error: storeError.message };
      }

      if (storefront_password_hash === null) {
        const { error: deleteError } = await admin
          .from("store_access_secrets")
          .delete()
          .eq("store_id", id);
        if (deleteError) {
          return { error: deleteError.message };
        }
      }

      return { error: null };
    },
    clearHostCache: (subdomain) => {
      clearHostResolutionCache(subdomain);
    },
    logAction: async (input) => {
      await logStoreAction(admin, input);
    },
  });
}
