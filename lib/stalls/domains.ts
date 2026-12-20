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
export function stallDomainPurchaseOn(env: Record<string, string | undefined> = process.env): boolean {
  return env.STALL_DOMAIN_PURCHASE === "1" && Boolean(env.STRIPE_SECRET_KEY);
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
