import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { PLANS } from "@/lib/billing/plans";
import { normalizePlanSlug } from "@/lib/billing/resolveStorePlan";
import { logStoreAction } from "@/lib/admin/logStoreAction";
import { handlePlanDowngradeDomainCheck } from "@/lib/domains/downgrade";

export interface AdminPlanRouteDeps {
  createSupabase: typeof createServerSupabaseClient;
  createAdmin: typeof createAdminClient;
  logAction: typeof logStoreAction;
  checkDowngradeDomain: typeof handlePlanDowngradeDomainCheck;
}

const defaultDeps: AdminPlanRouteDeps = {
  createSupabase: createServerSupabaseClient,
  createAdmin: createAdminClient,
  logAction: logStoreAction,
  checkDowngradeDomain: handlePlanDowngradeDomainCheck,
};

/**
 * Core handler for PUT /api/admin/stores/[id]/plan.
 * Updates billing settings, stores.current_plan_name, stores.branding.kind, and owner profile.
 */
export async function handleAdminStorePlanPut(
  request: NextRequest,
  storeId: string,
  deps: AdminPlanRouteDeps = defaultDeps
) {
  const { planName } = await request.json();

  if (!planName) {
    return NextResponse.json({ error: "Missing planName" }, { status: 400 });
  }

  // Validate plan exists
  const plan = PLANS[planName.toLowerCase()];
  if (!plan) {
    return NextResponse.json(
      { error: `Invalid plan: ${planName}. Valid plans: ${Object.keys(PLANS).join(", ")}` },
      { status: 400 }
    );
  }

  const supabase = await deps.createSupabase();
  const adminClient = deps.createAdmin();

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

  // 2. Fetch store to get owner_id and existing branding
  const { data: store, error: storeError } = await adminClient
    .from("stores")
    .select("id, owner_id, branding")
    .eq("id", storeId)
    .single();

  if (storeError || !store) {
    return NextResponse.json({ error: "Store not found" }, { status: 404 });
  }

  const canonicalSlug = normalizePlanSlug(plan.name) ?? plan.name;

  // 3. Upsert store_billing_settings
  const billingData = {
    store_id: storeId,
    plan_name: canonicalSlug,
    subscription_plan: canonicalSlug,
    billing_status: plan.priceMonthly === 0 ? "free" : "active",
    subscription_status: plan.priceMonthly === 0 ? "free" : "active",
  };

  const { error: billingError } = await adminClient
    .from("store_billing_settings")
    .upsert(billingData, { onConflict: "store_id" });

  if (billingError) {
    console.error("[admin-plan-update] Billing update error:", billingError.message);
    return NextResponse.json({ error: "Failed to update billing settings" }, { status: 500 });
  }

  // 4. Sync stores.current_plan_name and merge branding.kind
  const existingBranding =
    store.branding && typeof store.branding === "object" && !Array.isArray(store.branding)
      ? (store.branding as Record<string, unknown>)
      : {};
  const nextKind = plan.maxProducts === 0 ? "site" : "store";

  const { error: storeUpdateError } = await adminClient
    .from("stores")
    .update({
      current_plan_name: canonicalSlug,
      branding: {
        ...existingBranding,
        kind: nextKind,
      },
    })
    .eq("id", storeId);

  if (storeUpdateError) {
    console.error("[admin-plan-update] Store update error:", storeUpdateError.message);
    return NextResponse.json({ error: "Failed to update store plan" }, { status: 500 });
  }

  // 5. Update owner profile subscription info
  if (store.owner_id) {
    await adminClient
      .from("profiles")
      .update({
        subscription_plan: canonicalSlug,
        subscription_status: plan.priceMonthly === 0 ? "free" : "active",
      })
      .eq("id", store.owner_id);
  }

  // 6. Log the action & check domain downgrade grace period
  await deps.logAction(adminClient, {
    store_id: storeId,
    action: "plan_changed",
    details: {
      new_plan: canonicalSlug,
      display_name: plan.displayName,
      transaction_fee: plan.transactionFeePercent,
      performed_by: user.email,
    },
    performed_by: user.id,
  });

  await deps.checkDowngradeDomain(storeId, canonicalSlug);

  return NextResponse.json({
    success: true,
    plan: {
      name: canonicalSlug,
      displayName: plan.displayName,
      transactionFeePercent: plan.transactionFeePercent,
      priceMonthly: plan.priceMonthly,
    },
  });
}

/**
 * PUT /api/admin/stores/[id]/plan
 * Update the billing plan for a store.
 * Admins only.
 */
export async function PUT(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  return handleAdminStorePlanPut(request, params.id);
}
