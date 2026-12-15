import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";

/** Signed-in owner of this store, or a platform admin. Same rule as the theme config routes. */
export async function storeApiAccess(
  storeId: string
): Promise<{ admin: SupabaseClient } | { response: NextResponse }> {
  const deny = (error: string, status: number) => ({ response: NextResponse.json({ error }, { status }) });
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return deny("Unauthorized", 401);

  const admin = createAdminClient() as SupabaseClient;
  const [{ data: store }, { data: profile }] = await Promise.all([
    admin.from("stores").select("id, owner_id, public_status").eq("id", storeId).maybeSingle(),
    admin.from("profiles").select("is_admin").eq("id", user.id).maybeSingle(),
  ]);
  if (!store) return deny("Store not found", 404);
  const isAdmin = profile?.is_admin === true;
  if (store.owner_id !== user.id && !isAdmin) return deny("Forbidden", 403);
  if (store.public_status === "trashed" && !isAdmin) return deny("Store is in trash", 403);
  return { admin };
}
