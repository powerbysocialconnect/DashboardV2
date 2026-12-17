import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { PLANS, planIncludesReviews } from "@/lib/billing/plans";
import { cancelReviewsAddonSubscription } from "@/lib/billing/reviewsAddon";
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
 * Changes this site only: billing settings, stores.current_plan_name and stores.branding.kind.
 * The owner's profile holds their own Stripe subscription, which can pay for another site.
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
  // "Coming soon" plans (Website + Bookings + Blog) have nothing built behind them yet.
  if (plan.comingSoon) {
    return NextResponse.json(
      { error: `${plan.displayName} is not available yet.` },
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

  // 2. Fetch store to get existing branding
  const { data: store, error: storeError } = await adminClient
    .from("stores")
    .select("id, branding")
    .eq("id", storeId)
    .single();

  if (storeError || !store) {
    return NextResponse.json({ error: "Store not found" }, { status: 404 });
  }

  const canonicalSlug = normalizePlanSlug(plan.name) ?? plan.name;

  // 3. Upsert store_billing_settings. With a Stripe subscription on the site, subscription_* says
  // what Stripe bills and stays as it is.
  const { data: existingBilling, error: existingBillingError } = await adminClient
    .from("store_billing_settings")
    .select("stripe_subscription_id")
    .eq("store_id", storeId)
    .maybeSingle();
  if (existingBillingError) {
    console.error("[admin-plan-update] Billing read error:", existingBillingError.message);
    return NextResponse.json({ error: "Failed to update billing settings" }, { status: 500 });
  }

  const billingStatus = plan.priceMonthly === 0 ? "free" : "active";
  const billingData = {
    store_id: storeId,
    plan_name: canonicalSlug,
    billing_status: billingStatus,
    ...(existingBilling?.stripe_subscription_id
      ? {}
      : { subscription_plan: canonicalSlug, subscription_status: billingStatus }),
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

  // 5. Log the action & check domain downgrade grace period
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

  // If the new plan includes customer reviews, cancel any redundant £10/month add-on subscription
  if (planIncludesReviews(canonicalSlug)) {
    try {
      await cancelReviewsAddonSubscription(adminClient, storeId);
    } catch (err) {
      console.error("[admin-plan-update] Failed to auto-cancel reviews add-on:", err);
    }
  }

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
