import { isSiteModeStore } from "@/lib/themes/siteMode";
import { isStallStore } from "@/lib/stalls/plans";

/** Safe to import in the browser: pure rules only, no Stripe and no database. */

export type BookingsAddonInterval = "monthly" | "yearly";

/**
 * Single source of truth for the Bookings add-on price (£12/month or £120/year, on top of the website plan).
 * Both UI copy and the server-side Stripe Price verification read from this object.
 */
export const BOOKINGS_ADDON_PRICING = {
  currency: "gbp",
  currencySymbol: "£",
  monthly: {
    amountPence: 1200,
    stripeInterval: "month" as const,
    intervalCount: 1,
  },
  yearly: {
    amountPence: 12000,
    stripeInterval: "year" as const,
    intervalCount: 1,
  },
} as const;

export function formatBookingsAddonPrice(interval: BookingsAddonInterval): string {
  const { amountPence } = BOOKINGS_ADDON_PRICING[interval];
  const pounds = amountPence % 100 === 0 ? String(amountPence / 100) : (amountPence / 100).toFixed(2);
  const unit = interval === "monthly" ? "month" : "year";
  return `${BOOKINGS_ADDON_PRICING.currencySymbol}${pounds}/${unit}`;
}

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

/** What GET /api/dashboard/stores/[id]/bookings-addon answers. Display prices come from BOOKINGS_ADDON_PRICING. */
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
