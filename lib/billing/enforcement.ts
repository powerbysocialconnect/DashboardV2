import { SupabaseClient } from "@supabase/supabase-js";
import { isTrialActive } from "./plans";
import { normalizePlanSlug, resolveStorePlan } from "./resolveStorePlan";
import { readKeptItemLimit, withKeptItemLimit } from "./keptItemLimit";
import type { Store } from "@/types/database";

export interface PlanLimitCheck {
  allowed: boolean;
  code?: "plan_limit" | "count_error";
  limit?: number | null;
  used?: number;
  plan?: string;
  currentCount: number;
  maxAllowed: number;
  message?: string;
}

export interface StoreEntitlements {
  storeId: string;
  planSlug: string;
  displayName: string;
  customDomainAllowed: boolean;
  maxProducts: number | null;
  currentProducts: number;
  remaining: number | null;
  isAtLimit: boolean;
  isNearLimit: boolean;
  recommendedUpgrade: string | null;
}

/** The owner's active admin override, if this client may read it and it names a known plan. */
async function getAdminOverrideSlug(
  supabase: SupabaseClient,
  storeId: string
): Promise<string | null> {
  try {
    const { data: store } = await supabase
      .from("stores")
      .select("owner_id")
      .eq("id", storeId)
      .maybeSingle();
    if (!store?.owner_id) return null;
    const { data } = await supabase.rpc("get_active_admin_plan_override", {
      p_user_id: store.owner_id,
    });
    const row = Array.isArray(data) ? data[0] : data;
    return normalizePlanSlug(row?.plan_slug);
  } catch {
    return null;
  }
}

/**
 * True when an admin has lifted the item cap for this one stall (stores.unlimited_items).
 * Any read problem, such as the column not existing yet, counts as "not unlimited" so the cap holds.
 */
export async function isUnlimitedItemsStore(supabase: SupabaseClient, storeId: string): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from("stores")
      .select("unlimited_items")
      .eq("id", storeId)
      .maybeSingle();
    if (error) return false;
    return (data as { unlimited_items?: boolean | null } | null)?.unlimited_items === true;
  } catch {
    return false;
  }
}

async function countNonDemoProducts(supabase: SupabaseClient, storeId: string): Promise<number | null> {
  const query = supabase
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("store_id", storeId);
  const res =
    typeof (query as { eq?: unknown }).eq === "function"
      ? await query.eq("is_demo", false)
      : await query;
  if (res?.error) return null;
  return res?.count ?? 0;
}

export async function getStoreEntitlements(
  supabase: SupabaseClient,
  storeId: string,
  fallbackPlanName?: string | null
): Promise<StoreEntitlements> {
  // 1. Try canonical DB RPC first
  const { data: rpcData, error: rpcError } = await supabase
    .rpc("get_store_entitlements", { p_store_id: storeId });

  const row = Array.isArray(rpcData) ? rpcData[0] : rpcData;
  if (!rpcError && row) {
    const hasRpcPlanSlug = typeof row.plan_slug === "string" && row.plan_slug.trim().length > 0;
    const rpcResolved = resolveStorePlan({ current_plan_name: row.plan_slug });
    const resolved = rpcResolved.slug
      ? rpcResolved
      : resolveStorePlan({ current_plan_name: fallbackPlanName });
    const plan = resolved.plan;
    // The database function already returns no cap for an unlimited stall; this keeps the app
    // correct on a database that does not have that change yet.
    const unlimited = await isUnlimitedItemsStore(supabase, storeId);
    const maxProducts: number | null = unlimited
      ? null
      : hasRpcPlanSlug
        ? row.max_products === null || row.max_products === undefined || Number(row.max_products) === -1
          ? null
          : Number(row.max_products)
        : !plan
          ? 0
          : plan.maxProducts === null || plan.maxProducts === -1
            ? null
            : Number(plan.maxProducts);
    const currentProducts = Number(row.current_products ?? 0);
    const remaining = maxProducts === null ? null : Math.max(0, maxProducts - currentProducts);
    const isAtLimit = maxProducts !== null && currentProducts >= maxProducts;
    const isNearLimit =
      maxProducts !== null && maxProducts > 0 && currentProducts / maxProducts >= 0.8;

    const upgradeMap: Record<string, string> = {
      "launch-store": "starter-store",
      "starter-store": "premium-store",
      "premium-store": "maintain-store",
    };

    return {
      storeId,
      planSlug: resolved.slug ?? (hasRpcPlanSlug ? row.plan_slug.trim() : ""),
      displayName: plan?.displayName ?? (hasRpcPlanSlug ? row.plan_slug.trim() : "No plan"),
      customDomainAllowed: Boolean(row.custom_domain_allowed ?? plan?.features.customDomain ?? false),
      maxProducts,
      currentProducts,
      remaining,
      isAtLimit,
      isNearLimit,
      recommendedUpgrade: resolved.slug ? (upgradeMap[resolved.slug] ?? null) : "starter-store",
    };
  }

  // 2. Fallback to JS plan registry if RPC isn't deployed yet.
  // Same order as get_store_entitlements: active admin override, then the store's plan.
  const override = await getAdminOverrideSlug(supabase, storeId);
  const resolved = resolveStorePlan({ current_plan_name: override ?? fallbackPlanName });
  const plan = resolved.plan;
  const unlimited = await isUnlimitedItemsStore(supabase, storeId);
  const maxProducts = unlimited
    ? null
    : !plan
      ? 0
      : plan.maxProducts === -1
        ? null
        : withKeptItemLimit(resolved.slug, plan.maxProducts, await readKeptItemLimit(supabase, storeId));
  const countedProducts = await countNonDemoProducts(supabase, storeId);
  const currentProducts = countedProducts ?? maxProducts ?? 0;
  const remaining = maxProducts === null ? null : Math.max(0, maxProducts - currentProducts);
  const isAtLimit = maxProducts !== null && currentProducts >= maxProducts;
  const isNearLimit =
    maxProducts !== null && maxProducts > 0 && currentProducts / maxProducts >= 0.8;

  return {
    storeId,
    planSlug: resolved.slug ?? "",
    displayName: plan?.displayName ?? "No plan",
    customDomainAllowed: plan?.features.customDomain ?? false,
    maxProducts,
    currentProducts,
    remaining,
    isAtLimit,
    isNearLimit,
    recommendedUpgrade:
      !resolved.slug
        ? "starter-store"
        : resolved.slug === "launch-store"
        ? "starter-store"
        : resolved.slug === "starter-store"
        ? "premium-store"
        : resolved.slug === "premium-store"
        ? "maintain-store"
        : null,
  };
}

export async function checkProductLimit(
  supabase: SupabaseClient,
  storeId: string,
  planName: string | null
): Promise<PlanLimitCheck> {
  // Same rule as the insert trigger: admin override, then the store's plan, else no products.
  const override = await getAdminOverrideSlug(supabase, storeId);
  const { slug, plan } = resolveStorePlan({ current_plan_name: override ?? planName });

  if (await isUnlimitedItemsStore(supabase, storeId)) {
    return { allowed: true, currentCount: 0, maxAllowed: -1 };
  }

  if (!plan) {
    return {
      allowed: false,
      code: "plan_limit",
      limit: 0,
      currentCount: 0,
      maxAllowed: 0,
      message: "Your shop doesn't have a plan that includes products yet. Contact us to choose a plan.",
    };
  }

  if (plan.maxProducts === null || plan.maxProducts === -1) {
    return { allowed: true, currentCount: 0, maxAllowed: -1 };
  }

  const limit = withKeptItemLimit(slug, plan.maxProducts, await readKeptItemLimit(supabase, storeId)) ?? plan.maxProducts;
  const currentCount = await countNonDemoProducts(supabase, storeId);

  if (currentCount === null) {
    return {
      allowed: false,
      code: "count_error",
      limit,
      currentCount: 0,
      maxAllowed: limit,
      message: "Could not verify your current product count. Please try again.",
    };
  }

  if (currentCount >= limit) {
    return {
      allowed: false,
      code: "plan_limit",
      limit: limit,
      used: currentCount,
      plan: plan.name,
      currentCount,
      maxAllowed: limit,
      message: `You've reached the ${plan.displayName} plan limit of ${limit} products. Upgrade to add more.`,
    };
  }

  return {
    allowed: true,
    currentCount,
    maxAllowed: limit,
  };
}

export async function checkStoreAccess(
  supabase: SupabaseClient,
  store: Store
): Promise<{ allowed: boolean; reason?: string }> {
  // Respect existing is_disabled flag (backward compat with V1/V2)
  if (store.is_disabled) {
    return { allowed: false, reason: "Store is disabled" };
  }

  // If store has a trial_ends_at and it's expired, check billing
  if (store.trial_ends_at && !isTrialActive(store.trial_ends_at)) {
    const { data: billing } = await supabase
      .from("store_billing_settings")
      .select("billing_status, stripe_subscription_id")
      .eq("store_id", store.id)
      .single();

    if (!billing?.stripe_subscription_id || billing.billing_status !== "active") {
      return {
        allowed: false,
        reason: "Trial expired. Please subscribe to continue.",
      };
    }
  }

  return { allowed: true };
}

export async function getStoreBillingState(
  supabase: SupabaseClient,
  storeId: string
) {
  const [storeRes, billingRes] = await Promise.all([
    supabase
      .from("stores")
      .select("status, trial_ends_at, is_disabled")
      .eq("id", storeId)
      .single(),
    supabase
      .from("store_billing_settings")
      .select("*")
      .eq("store_id", storeId)
      .single(),
  ]);

  const store = storeRes.data;
  const billing = billingRes.data;

  return {
    storeStatus: store?.status || "draft",
    isDisabled: store?.is_disabled || false,
    trialEndsAt: store?.trial_ends_at || null,
    trialActive: isTrialActive(store?.trial_ends_at),
    planName: billing?.plan_name || null,
    billingStatus: billing?.billing_status || null,
    subscriptionId: billing?.stripe_subscription_id || null,
  };
}
