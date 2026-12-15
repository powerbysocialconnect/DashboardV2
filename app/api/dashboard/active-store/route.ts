import { NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { getAdminEditTarget } from "@/lib/admin/editStoreServer";

/**
 * Which store the dashboard should load. "admin" only for a signed-in admin
 * with a valid "Edit this store" session; everyone else gets "owner".
 */
export async function GET() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ mode: "owner" }, { status: 401 });

  const target = await getAdminEditTarget(user.id, createAdminClient());
  if (!target) return NextResponse.json({ mode: "owner" });
  return NextResponse.json({
    mode: "admin",
    storeId: target.id,
    storeName: target.name,
    subdomain: target.subdomain,
  });
}
