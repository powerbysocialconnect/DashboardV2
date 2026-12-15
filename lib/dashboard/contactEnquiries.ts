/**
 * Server side of the website contact-form alerts: who may see a store's enquiries,
 * how many are still unread, and marking them read. Used by the dashboard routes
 * under /api/dashboard/stores/[id]/contact-messages/.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";

export type EnquiryAccess =
  | { ok: true; userId: string }
  | { ok: false; status: 401 | 403 | 404; error: string };

/** The owner of the store, or a platform admin, may read its enquiries (same rule as the messages list). */
export async function checkEnquiryAccess(storeId: string): Promise<EnquiryAccess> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  const admin = createAdminClient();
  const [{ data: store }, { data: profile }] = await Promise.all([
    admin.from("stores").select("id, owner_id").eq("id", storeId).maybeSingle(),
    admin.from("profiles").select("is_admin").eq("id", user.id).maybeSingle(),
  ]);

  if (!store) {
    return { ok: false, status: 404, error: "Store not found" };
  }
  if (store.owner_id !== user.id && !profile?.is_admin) {
    return { ok: false, status: 403, error: "Forbidden" };
  }
  return { ok: true, userId: user.id };
}

/** Number of enquiries for this store that nobody has opened yet (viewed = false). */
export async function countUnreadEnquiries(admin: SupabaseClient, storeId: string): Promise<number> {
  const { count, error } = await admin
    .from("contact_messages")
    .select("id", { count: "exact", head: true })
    .eq("store_id", storeId)
    .eq("viewed", false);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

/** Marks this store's unread enquiries as viewed. Returns how many rows changed. */
export async function markEnquiriesViewed(admin: SupabaseClient, storeId: string): Promise<number> {
  const { data, error } = await admin
    .from("contact_messages")
    .update({ viewed: true })
    .eq("store_id", storeId)
    .eq("viewed", false)
    .select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length;
}
