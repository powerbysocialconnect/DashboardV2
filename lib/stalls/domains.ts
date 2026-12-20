/**
 * Custom domain for a stall (Plus and Pro). Connecting reuses the Store domain system (store_domains,
 * Vercel project domains, DNS check). This file only adds the stall rules and wording:
 * - the plan gate (Basic is refused, a gifted Plus or Pro is allowed, a closed or paused stall is refused),
 * - the stall upgrade message,
 * - buying a domain (see domainPurchase.ts).
 */
import { getStallPlanLimits } from "./plans";
import { isStallBlocked } from "./moderation";

export const STALL_DOMAIN_UPGRADE_URL = "/dashboard/stall/plan?plan=plus";

/**
 * Buying a domain through PixeoCommerce. OFF by default: it needs STALL_DOMAIN_PURCHASE=1 (and payments set up),
 * so a push cannot take real domain money until the founder flips it.
 */
export function domainPurchaseOn(env: Record<string, string | undefined> = process.env): boolean {
  return (env.DOMAIN_PURCHASE === "1" || env.STALL_DOMAIN_PURCHASE === "1") && Boolean(env.STRIPE_SECRET_KEY);
}

/** Kept for the stall code and tests: the same switch now serves stalls, stores and websites. */
export const stallDomainPurchaseOn = domainPurchaseOn;

/** The plan rule for stores and websites: the same Starter-and-up custom domain rule as connecting your own. */
export function storeDomainGate(entitlements: { customDomainAllowed: boolean }, lane: "store" | "website"): StallDomainGate {
  if (!entitlements.customDomainAllowed) {
    return {
      allowed: false,
      code: "PLAN_UPGRADE_REQUIRED",
      message: `Your own domain is not included in this ${lane} plan. Upgrade to add one.`,
      upgradeUrl: "/dashboard/billing",
    };
  }
  return { allowed: true, tier: "plus" };
}

export type StallDomainGate =
  | { allowed: true; tier: "plus" | "pro" }
  | { allowed: false; code: "PLAN_UPGRADE_REQUIRED" | "STALL_BLOCKED"; message: string; upgradeUrl: string | null };

export function stallDomainGate(
  store: {
    current_plan_name?: string | null;
    stall_closed_at?: string | null;
    stall_paused?: boolean | null;
  } | null
): StallDomainGate {
  const limits = getStallPlanLimits(store?.current_plan_name);
  if (!limits.allowCustomDomain) {
    return {
      allowed: false,
      code: "PLAN_UPGRADE_REQUIRED",
      message: "Your own domain comes with Stall Plus or Stall Pro.",
      upgradeUrl: STALL_DOMAIN_UPGRADE_URL,
    };
  }
  if (isStallBlocked(store)) {
    return {
      allowed: false,
      code: "STALL_BLOCKED",
      message: "This stall is closed or paused, so domains cannot be changed right now.",
      upgradeUrl: null,
    };
  }
  return { allowed: true, tier: limits.tier as "plus" | "pro" };
}
