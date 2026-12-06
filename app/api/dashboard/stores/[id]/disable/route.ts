import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { logStoreAction } from "@/lib/admin/logStoreAction";
import { clearHostResolutionCache } from "@/lib/stores/hostname";

type OwnerLifecycleAction = "disable" | "enable" | "close" | "restore";

/**
 * POST /api/dashboard/stores/[id]/disable
 * Allows a store owner (or admin) to disable/re-open or close/restore their own store
 * via service role, since lifecycle fields are protected from direct client updates.
 * Owners cannot re-open admin-disabled or billing-suspended stores.
 */
export async function POST(
  request: NextRequest,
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

  let action: OwnerLifecycleAction = "disable";
  try {
    const body = await request.json().catch(() => null);
    if (body && typeof body.action === "string") {
      if (["disable", "enable", "close", "restore"].includes(body.action)) {
        action = body.action as OwnerLifecycleAction;
      } else {
        return NextResponse.json({ error: "Invalid action" }, { status: 400 });
      }
    }
  } catch {
    // Default to "disable" when no JSON body is provided
  }

  const admin = createAdminClient();
  const { data: store, error: storeError } = await admin
    .from("stores")
    .select("id, owner_id, subdomain, public_status, billing_status, is_disabled, disabled_reason")
    .eq("id", storeId)
    .single();

  if (storeError || !store) {
    return NextResponse.json({ error: "Store not found" }, { status: 404 });
  }

  let isAdmin = false;
  if (store.owner_id !== user.id) {
    const { data: profile } = await admin
      .from("profiles")
      .select("is_admin")
      .eq("id", user.id)
      .maybeSingle();

    isAdmin = Boolean(profile?.is_admin);
    if (!isAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  const now = new Date().toISOString();

  if (action === "disable") {
    if (store.public_status === "trashed") {
      return NextResponse.json({ error: "Store is already trashed" }, { status: 400 });
    }

    const { error: updateError } = await admin
      .from("stores")
      .update({
        is_disabled: true,
        disabled_reason: "owner_request",
        disabled_at: now,
        disabled_by: user.id,
        updated_at: now,
      })
      .eq("id", storeId);

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    clearHostResolutionCache(store.subdomain);
    await logStoreAction(admin, {
      store_id: storeId,
      action: "merchant_disable_store",
      details: { is_disabled: true, disabled_reason: "owner_request" },
      performed_by: user.id,
    });

    return NextResponse.json({ ok: true, is_disabled: true, disabled_reason: "owner_request" });
  }

  if (action === "enable") {
    if (!isAdmin) {
      if (store.billing_status === "suspended") {
        return NextResponse.json(
          { error: "Update your payment method in Billing to restore your store." },
          { status: 403 }
        );
      }
      if (store.disabled_reason && store.disabled_reason !== "owner_request") {
        return NextResponse.json(
          { error: "This store was disabled by support. Please contact support to re-enable it." },
          { status: 403 }
        );
      }
    }

    const { error: updateError } = await admin
      .from("stores")
      .update({
        is_disabled: false,
        disabled_reason: null,
        disabled_at: null,
        disabled_by: null,
        updated_at: now,
      })
      .eq("id", storeId);

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    clearHostResolutionCache(store.subdomain);
    await logStoreAction(admin, {
      store_id: storeId,
      action: "merchant_enable_store",
      details: { is_disabled: false },
      performed_by: user.id,
    });

    return NextResponse.json({ ok: true, is_disabled: false, disabled_reason: null });
  }

  if (action === "close") {
    if (store.public_status === "trashed") {
      return NextResponse.json({ error: "Store is already closed" }, { status: 400 });
    }

    const purgeAfter = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    const { error: updateError } = await admin
      .from("stores")
      .update({
        public_status: "trashed",
        trashed_at: now,
        purge_after: purgeAfter,
        updated_at: now,
      })
      .eq("id", storeId);

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    clearHostResolutionCache(store.subdomain);
    await logStoreAction(admin, {
      store_id: storeId,
      action: "merchant_close_store",
      details: { public_status: "trashed", purge_after: purgeAfter },
      performed_by: user.id,
    });

    return NextResponse.json({
      ok: true,
      public_status: "trashed",
      trashed_at: now,
      purge_after: purgeAfter,
    });
  }

  // action === "restore"
  if (store.public_status !== "trashed") {
    return NextResponse.json({ error: "Store is not in trash" }, { status: 400 });
  }
  if (!isAdmin) {
    if (store.billing_status === "suspended") {
      return NextResponse.json(
        { error: "Update your payment method in Billing to restore your store." },
        { status: 403 }
      );
    }
    if (store.disabled_reason && store.disabled_reason !== "owner_request") {
      return NextResponse.json(
        { error: "This store was disabled by support. Please contact support to restore it." },
        { status: 403 }
      );
    }
  }

  const { error: updateError } = await admin
    .from("stores")
    .update({
      public_status: "active",
      trashed_at: null,
      purge_after: null,
      updated_at: now,
    })
    .eq("id", storeId);

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 500 });
  }

  clearHostResolutionCache(store.subdomain);
  await logStoreAction(admin, {
    store_id: storeId,
    action: "merchant_restore_store",
    details: { public_status: "active" },
    performed_by: user.id,
  });

  return NextResponse.json({ ok: true, public_status: "active", trashed_at: null, purge_after: null });
}
