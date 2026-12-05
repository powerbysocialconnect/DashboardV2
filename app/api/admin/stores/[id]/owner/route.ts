import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { sendStoreReadyWelcomeEmail } from "@/lib/email/resend";

/**
 * PUT /api/admin/stores/[id]/owner
 * Update the owner of a store.
 * Admins only.
 */
export async function PUT(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const storeId = params.id;
  const { ownerId } = await request.json();

  if (!ownerId) {
    return NextResponse.json({ error: "Missing ownerId" }, { status: 400 });
  }

  const supabase = await createServerSupabaseClient();
  const adminClient = createAdminClient();

  // 1. Verify admin status
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: adminProfile } = await adminClient
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .single();

  if (!adminProfile?.is_admin) {
    return NextResponse.json({ error: "Forbidden - Admin only" }, { status: 403 });
  }

  // 2. Read previous owner & perform ownership update
  const { data: existingStore } = await adminClient
    .from("stores")
    .select("owner_id, name, subdomain")
    .eq("id", storeId)
    .maybeSingle();

  const { error: updateError } = await adminClient
    .from("stores")
    .update({ owner_id: ownerId })
    .eq("id", storeId);

  if (updateError) {
    console.error("[admin-owner-update] Update error:", updateError.message);
    return NextResponse.json({ error: "Failed to update store owner" }, { status: 500 });
  }

  // 3. Log the action
  await adminClient.from("store_admin_actions").insert({
    store_id: storeId,
    action: "owner_changed",
    details: { new_owner_id: ownerId, performed_by: user.email },
    performed_by: user.id,
  });

  // 4. Send store-ready welcome email only when owner actually changed
  if (existingStore && existingStore.owner_id !== ownerId) {
    try {
      const { data: ownerProfile } = await adminClient
        .from("profiles")
        .select("email")
        .eq("id", ownerId)
        .maybeSingle();
      if (ownerProfile?.email) {
        await sendStoreReadyWelcomeEmail({
          to: ownerProfile.email,
          storeName: existingStore.name || "Your Store",
          subdomain: existingStore.subdomain,
        });
      }
    } catch (emailErr) {
      console.error("[admin-owner-update] Welcome email dispatch failed:", emailErr);
    }
  }

  return NextResponse.json({ success: true });
}
