import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { logStoreAction } from "@/lib/admin/logStoreAction";

/**
 * POST /api/dashboard/stores/[id]/disable
 * Allows a store owner (or admin) to disable their own store via service role,
 * since `is_disabled` is protected from direct client-side updates.
 */
export async function POST(
  _request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  const storeId = params.id;

  const userClient = await createServerSupabaseClient();
  const {
    data: { user },
    error: authError,
  } = await userClient.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const { data: store, error: storeError } = await admin
    .from("stores")
    .select("id, owner_id, public_status")
    .eq("id", storeId)
    .single();

  if (storeError || !store) {
    return NextResponse.json({ error: "Store not found" }, { status: 404 });
  }

  if (store.owner_id !== user.id) {
    const { data: profile } = await admin
      .from("profiles")
      .select("is_admin")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile?.is_admin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  if (store.public_status === "trashed") {
    return NextResponse.json({ error: "Store is already trashed" }, { status: 400 });
  }

  const { error: updateError } = await admin
    .from("stores")
    .update({ is_disabled: true, updated_at: new Date().toISOString() })
    .eq("id", storeId);

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 500 });
  }

  await logStoreAction(admin, {
    store_id: storeId,
    action: "merchant_disable_store",
    details: { is_disabled: true },
    performed_by: user.id,
  });

  return NextResponse.json({ ok: true, is_disabled: true });
}
