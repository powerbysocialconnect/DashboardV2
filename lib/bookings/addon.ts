import { isSiteModeStore } from "@/lib/themes/siteMode";
import { isStallStore } from "@/lib/stalls/plans";

/** Safe to import in the browser: pure rules only, no Stripe and no database. */

export type BookingsAddonInterval = "monthly" | "yearly";

export interface BookingsWebsite {
  lane?: string | null;
  current_plan_name?: string | null;
  branding?: unknown;
}

/**
 * The add-on fields are required on purpose: a query that forgets to select them is a type error,
 * not a website whose bookings silently switch off.
 */
export interface BookingsAddonStore extends BookingsWebsite {
  bookings_addon_active: boolean | null;
  bookings_addon_admin_grant: boolean | null;
}

/** Websites only: never a store or a stall. */
export function canUseBookingsAddon(store: BookingsWebsite | null | undefined): boolean {
  if (!store) return false;
  if (isStallStore(store as Record<string, unknown>)) return false;
  return isSiteModeStore(store as Record<string, unknown>);
}

/** The one rule for bookings: a website whose add-on is paid for, or switched on by an admin. No plan includes it. */
export function storeHasBookingsAddon(store: BookingsAddonStore | null | undefined): boolean {
  if (!store || !canUseBookingsAddon(store)) return false;
  return store.bookings_addon_active === true || store.bookings_addon_admin_grant === true;
}

/** What GET /api/dashboard/stores/[id]/bookings-addon answers. No prices: Stripe shows them before the owner pays. */
export interface BookingsAddonState {
  /** Paid for, or switched on by our team. */
  on: boolean;
  givenByTeam: boolean;
  /** Stripe status of the last subscription, or null when it was never bought. */
  status: string | null;
  interval: BookingsAddonInterval | null;
  periodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  /** Why it cannot be bought now, in words for the owner. Null when it can. */
  blockedReason: string | null;
  /** Which prices are set up. An option without a price cannot be bought. */
  options: Record<BookingsAddonInterval, boolean>;
  /** The unpaid invoice of a failed renewal. */
  payUrl: string | null;
  /** False for an admin who is editing somebody else's website. */
  canManage: boolean;
}

/** A failed payment: Stripe still has the subscription, but it gives no access until it is paid. */
export function isBookingsAddonUnpaid(status: string | null | undefined): boolean {
  return status === "past_due" || status === "unpaid" || status === "paused";
}
