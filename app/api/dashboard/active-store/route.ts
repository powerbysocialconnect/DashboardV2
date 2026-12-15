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

  let target;
  try {
    target = await getAdminEditTarget(user.id, createAdminClient());
  } catch {
    return NextResponse.json({ error: "Could not check which store to open." }, { status: 503 });
  }
  if (!target) return NextResponse.json({ mode: "owner" });
  return NextResponse.json({
    mode: "admin",
    storeId: target.id,
    storeName: target.name,
    subdomain: target.subdomain,
  });
}
