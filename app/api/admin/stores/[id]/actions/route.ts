import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/admin/auth";
import { getStoreActions } from "@/lib/admin/logStoreAction";
import { isStoreId } from "@/lib/admin/editStore";

/**
 * GET /api/admin/stores/[id]/actions
 * The store's History ("Admin Actions"). Admins only. Read on the server because
 * the database does not let the browser read store_admin_actions.
 */
export async function GET(_request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  try {
    const supabase = await createServerSupabaseClient();
    await requireAdmin(supabase);
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isStoreId(id)) return NextResponse.json({ error: "That store id is not valid." }, { status: 400 });

  const actions = await getStoreActions(createAdminClient(), id);
  return NextResponse.json({ actions });
}
