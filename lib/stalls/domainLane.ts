/**
 * Domain orders serve three lanes: stalls, stores and websites. The lane decides the words owners and
 * admins see ("stall", "store" or "website", never mixed), where the owner's domain page lives, and
 * which plan rule gates buying. The lane is stored on each order (stall_domain_orders.lane).
 */
import { isStallStore } from "./plans";
import { isSiteModeStore } from "@/lib/themes/siteMode";

export type DomainLane = "stall" | "store" | "website";

export const DOMAIN_LANES: DomainLane[] = ["stall", "store", "website"];

export function isDomainLane(v: unknown): v is DomainLane {
  return v === "stall" || v === "store" || v === "website";
}

/**
 * Stall first. Then the record's own lane (stores.lane) if it says store or website. Then the plan's mode:
 * a plan with no products is a website plan. Both-lane plans (Starter Site trial) follow the site's own mode
 * (branding.kind "site"), otherwise they are a store.
 */
export function domainLaneOf(
  store: (Parameters<typeof isStallStore>[0] & Parameters<typeof isSiteModeStore>[0]) & { lane?: string | null }
): DomainLane {
  if (isStallStore(store)) return "stall";
  if (store?.lane === "website" || store?.lane === "store") return store.lane;
  const plan = (store as { current_plan_name?: string | null })?.current_plan_name;
  if (plan === "starter-site") {
    const own = store as { isSiteMode?: boolean; branding?: unknown };
    if (typeof own.isSiteMode === "boolean") return own.isSiteMode ? "website" : "store";
    const kind = own.branding && typeof own.branding === "object" ? (own.branding as Record<string, unknown>).kind : null;
    return kind === "site" ? "website" : "store";
  }
  if (isSiteModeStore(store)) return "website";
  return "store";
}

/** Safe reading of a stored value (old rows have no lane: they are stalls). */
export function laneOrStall(v: unknown): DomainLane {
  return isDomainLane(v) ? v : "stall";
}

/** The owner's domain page for this lane. */
export function laneDomainPath(lane: DomainLane): string {
  return lane === "stall" ? "/dashboard/stall/domain" : "/dashboard/domain";
}

export const LANE_UPGRADE_URL: Record<DomainLane, string> = {
  stall: "/dashboard/stall/plan?plan=plus",
  store: "/dashboard/billing",
  website: "/dashboard/billing",
};

/** "stall", "store" or "website" (lowercase, for the middle of a sentence). */
export const laneNoun = (lane: DomainLane): string => lane;

/** "Stall", "Store" or "Website". */
export const laneTitle = (lane: DomainLane): string => lane.charAt(0).toUpperCase() + lane.slice(1);

/** What a visitor of that lane sees as the group: used in "Turn off ... emails" and "Visit ...". */
export const laneVisit = (lane: DomainLane): string => (lane === "website" ? "View website" : `Visit ${lane}`);

/** The registrar help line for admins. */
export const ADMIN_REGISTRAR_HELP = "Register paid domains at Cloudflare (cheapest renewal), then mark them purchased.";
