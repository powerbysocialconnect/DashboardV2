import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { logStoreAction } from "@/lib/admin/logStoreAction";
import { stripe } from "@/lib/stripe";
import {
  BillingStopError,
  resumeSiteSubscription,
  stopSiteSubscription,
} from "@/lib/billing/closeSiteSubscription";
import { resumeBookingsAddon, stopBookingsAddon } from "@/lib/billing/bookingsAddon";
import { needsPlanAfterRestore, offlineUntilPaid } from "@/lib/stores/restoreSite";
import { clearHostResolutionCache } from "@/lib/stores/hostname";
import { isStallStore } from "@/lib/stalls/plans";

type OwnerLifecycleAction = "disable" | "enable" | "close" | "restore";

/**
 * POST /api/dashboard/stores/[id]/disable
 * Allows a store owner (or admin) to disable/re-open or close/restore their own store
 * via service role, since lifecycle fields are protected from direct client updates.
 * Owners cannot re-open admin-disabled or billing-suspended stores, and cannot replace a support
 * disable with their own, which would let them back in. Nor can they lift a pause by closing and restoring.
 * Closing also stops the site's subscription from renewing; restoring turns it back on.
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
    .select("id, owner_id, subdomain, lane, public_status, billing_status, is_disabled, disabled_reason, paused_at")
    .eq("id", storeId)
    .single();

  if (storeError || !store) {
    return NextResponse.json({ error: "Store not found" }, { status: 404 });
  }

  let isAdmin = false;
  if (store.owner_id !== user.id) {
    if (isStallStore(store)) {
      return NextResponse.json(
        { error: "Only the stall owner can close or delete a stall." },
        { status: 403 }
      );
    }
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
  // Only the owner's own "take offline" is theirs to change. Some admin actions (billing disable, full
  // pause, Trash) set is_disabled without a reason, so a missing reason counts as ours too.
  const notTheirs = store.disabled_reason ? store.disabled_reason !== "owner_request" : Boolean(store.is_disabled);
  const supportOnly = (verb: string) =>
    NextResponse.json(
      { error: `This store was disabled by support. Please contact support to ${verb} it.` },
      { status: 403 }
    );

  // Null when the billing service did not answer: then nothing is closed or restored.
  const billing = async <T,>(work: () => Promise<T>): Promise<T | null> => {
    try {
      return await work();
    } catch (error) {
      if (error instanceof BillingStopError) return null;
      throw error;
    }
  };
  const billingDown = () =>
    NextResponse.json(
      { error: "We could not reach the billing service, so nothing was changed. Please try again in a moment." },
      { status: 502 }
    );

  if (action === "disable") {
    if (store.public_status === "trashed") {
      return NextResponse.json({ error: "Store is already trashed" }, { status: 400 });
    }
    if (!isAdmin && notTheirs) {
      if (store.disabled_reason === "unpaid") {
        return NextResponse.json(
          { error: "This store is already offline until a plan is paid. Sort it out in Billing." },
          { status: 403 }
        );
      }
      return supportOnly("change");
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
      if (notTheirs) return supportOnly("re-enable");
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

    // First the subscription: a closed site must never keep charging its owner.
    const addon = await billing(() => stopBookingsAddon(admin, stripe, storeId, "trash"));
    if (!addon) return billingDown();
    const undoAddon = async () => {
      if (addon === "stopped") await billing(() => resumeBookingsAddon(admin, stripe, storeId));
    };
    const subscription = await billing(() => stopSiteSubscription(admin, stripe, storeId, "trash"));
    if (!subscription) {
      await undoAddon();
      return billingDown();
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
      await undoAddon();
      if (subscription === "stopped") {
        await billing(() => resumeSiteSubscription(admin, stripe, storeId, { closeFailed: true }));
      }
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    clearHostResolutionCache(store.subdomain);
    await logStoreAction(admin, {
      store_id: storeId,
      action: "merchant_close_store",
      details: { public_status: "trashed", purge_after: purgeAfter, subscription },
      performed_by: user.id,
    });

    return NextResponse.json({
      ok: true,
      public_status: "trashed",
      trashed_at: now,
      purge_after: purgeAfter,
      subscription,
    });
  }

  // action === "restore"
  if (store.public_status !== "trashed") {
    return NextResponse.json({ error: "Store is not in trash" }, { status: 400 });
  }
  // A site without a paid plan may leave the Trash too: Billing only offers plans for sites that are
  // not in it. It stays offline until a plan is paid.
  // With no reason but disabled, restoring would label it "unpaid" and a payment would lift our disable.
  if (!isAdmin && notTheirs && store.disabled_reason !== "unpaid") return supportOnly("restore");
  // Restoring writes "active", which would lift our pause. Only admin pause sets paused_at.
  if (!isAdmin && store.paused_at) {
    return NextResponse.json(
      { error: "This store was paused by support. Please contact support to restore it." },
      { status: 403 }
    );
  }

  const resumed = await billing(() => resumeSiteSubscription(admin, stripe, storeId));
  if (!resumed) return billingDown();
  const offline = await needsPlanAfterRestore(admin, store, resumed);

  const { error: updateError } = await admin
    .from("stores")
    .update({
      public_status: "active",
      trashed_at: null,
      purge_after: null,
      updated_at: now,
      ...(offline ? offlineUntilPaid(now) : {}),
    })
    .eq("id", storeId);

  if (updateError) {
    // Still in the Trash, so it must not renew.
    await billing(() => stopSiteSubscription(admin, stripe, storeId, "trash", resumed.droppedPlanChange));
    return NextResponse.json({ error: updateError.message }, { status: 500 });
  }

  // The website is back whatever happens here; the daily job tries the add-on again.
  await billing(() => resumeBookingsAddon(admin, stripe, storeId));

  clearHostResolutionCache(store.subdomain);
  await logStoreAction(admin, {
    store_id: storeId,
    action: "merchant_restore_store",
    details: { public_status: "active", offline },
    performed_by: user.id,
  });

  return NextResponse.json({
    ok: true,
    public_status: "active",
    trashed_at: null,
    purge_after: null,
    ...(offline ? offlineUntilPaid(now) : {}),
    offline,
    droppedPlanChange: resumed.droppedPlanChange,
  });
}
