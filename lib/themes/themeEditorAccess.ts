import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";

/**
 * Owner (or admin) check for a store's theme editor API. Trashed stores are
 * blocked for non-admins. Returns an error status, or the user and admin client.
 */
export async function assertStoreOwnerOrAdmin(storeId: string) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "Unauthorized", status: 401 } as const;
  }

  const admin = createAdminClient();
  const [{ data: store }, { data: profile }] = await Promise.all([
    admin
      .from("stores")
      .select("id, owner_id, public_status")
      .eq("id", storeId)
      .maybeSingle(),
    admin.from("profiles").select("is_admin").eq("id", user.id).maybeSingle(),
  ]);

  if (!store) {
    return { error: "Store not found", status: 404 } as const;
  }

  const isAdmin = profile?.is_admin === true;
  if (store.owner_id !== user.id && !isAdmin) {
    return { error: "Forbidden", status: 403 } as const;
  }

  if (store.public_status === "trashed" && !isAdmin) {
    return { error: "Store is in trash", status: 403 } as const;
  }

  return { user, admin, isAdmin } as const;
}
