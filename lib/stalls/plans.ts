/**
 * PixeoCommerce Stalls — Plan Limits, Feature Flags & Server-Side Validation
 *
 * Plans (founder decisions, 19 Dec 2026):
 * - Stall Basic (free):  10 items, 4 photos/item, no options/sale price/pins, no digital
 * - Stall Plus (£3.99):  40 items, 8 photos/item, options + sale price + up to 3 pins, no digital
 * - Stall Pro (£7.50):   75 items, 12 photos/item, options + sale price + up to 10 pins, digital downloads
 */

import type { StallButtonPack, StallButtonStyleValue, StallSocialShapeValue } from "./buttonTiers";
import { allowedStallButtonPacks, allowedStallButtonStyles, allowedStallSocialShapes } from "./buttonTiers";

export type StallPlanTier = "basic" | "plus" | "pro";

export interface StallPlanLimits {
  tier: StallPlanTier;
  slug: "stall-basic" | "stall-plus" | "stall-pro";
  displayName: string;
  shortLabel: "Basic" | "Plus" | "Pro";
  priceMonthly: number;
  maxItems: number;
  maxPhotosPerItem: number;
  allowOptions: boolean;
  allowSalePrice: boolean;
  maxPinnedItems: number;
  allowDigitalDownloads: boolean;
  allowIconSetChoice: boolean;
  allowSocialIconColours: boolean;
  allowCustomBackground: boolean;
  /** Every colour, font, background, spacing, button, card and section setting. Basic picks a palette. */
  allowFullCustomisation: boolean;
  allowRemoveBranding: boolean;
  /** Button styles this plan may pick. Basic: a few free presets. Plus: more. Pro: all. */
  allowedButtonStyles: readonly StallButtonStyleValue[];
  /** Button packs, such as Mochi Cat cat-style buttons (Pro). */
  allowedButtonPacks: readonly StallButtonPack[];
  allowedSocialShapes: readonly StallSocialShapeValue[];
  allowCustomDomain: boolean;
  /** Pro-only stall discount codes (percent or fixed, validated server-side at checkout). */
  discountCodes: boolean;
  /** Pro-only stall-wide timed sales (% off all or chosen items/categories). */
  stallSales: boolean;
  /** Pro-only stall announcement bar section (hidden on Basic/Plus, text kept). */
  announcementBar: boolean;
  /** Free postage over a spend, and free postage on one item (Plus and Pro). Paused, not deleted, on Basic. */
  freePostageRules: boolean;
  /** Co-owner seats in addition to the main owner (Basic: 0, Plus: 1, Pro: 3). */
  coOwnerSeats: number;
}

export const STALL_PLAN_LIMITS: Record<StallPlanTier, StallPlanLimits> = {
  basic: {
    tier: "basic",
    slug: "stall-basic",
    displayName: "Stall Basic",
    shortLabel: "Basic",
    priceMonthly: 0,
    maxItems: 10,
    maxPhotosPerItem: 4,
    allowOptions: false,
    allowSalePrice: false,
    maxPinnedItems: 0,
    allowDigitalDownloads: false,
    allowIconSetChoice: false,
    allowSocialIconColours: false,
    allowCustomBackground: false,
    allowFullCustomisation: false,
    allowRemoveBranding: false,
    allowCustomDomain: false,
    discountCodes: false,
    stallSales: false,
    announcementBar: false,
    freePostageRules: false,
    coOwnerSeats: 0,
    allowedButtonStyles: allowedStallButtonStyles("basic"),
    allowedButtonPacks: allowedStallButtonPacks("basic"),
    allowedSocialShapes: allowedStallSocialShapes("basic"),
  },
  plus: {
    tier: "plus",
    slug: "stall-plus",
    displayName: "Stall Plus",
    shortLabel: "Plus",
    priceMonthly: 3.99,
    maxItems: 40,
    maxPhotosPerItem: 8,
    allowOptions: true,
    allowSalePrice: true,
    maxPinnedItems: 3,
    allowDigitalDownloads: false,
    allowIconSetChoice: true,
    allowSocialIconColours: true,
    allowCustomBackground: true,
    allowFullCustomisation: true,
    allowRemoveBranding: true,
    allowCustomDomain: true,
    discountCodes: false,
    stallSales: false,
    announcementBar: false,
    freePostageRules: true,
    coOwnerSeats: 1,
    allowedButtonStyles: allowedStallButtonStyles("plus"),
    allowedButtonPacks: allowedStallButtonPacks("plus"),
    allowedSocialShapes: allowedStallSocialShapes("plus"),
  },
  pro: {
    tier: "pro",
    slug: "stall-pro",
    displayName: "Stall Pro",
    shortLabel: "Pro",
    priceMonthly: 7.5,
    maxItems: 75,
    maxPhotosPerItem: 12,
    allowOptions: true,
    allowSalePrice: true,
    maxPinnedItems: 10,
    allowDigitalDownloads: true,
    allowIconSetChoice: true,
    allowSocialIconColours: true,
    allowCustomBackground: true,
    allowFullCustomisation: true,
    allowRemoveBranding: true,
    allowCustomDomain: true,
    discountCodes: true,
    stallSales: true,
    announcementBar: true,
    freePostageRules: true,
    coOwnerSeats: 3,
    allowedButtonStyles: allowedStallButtonStyles("pro"),
    allowedButtonPacks: allowedStallButtonPacks("pro"),
    allowedSocialShapes: allowedStallSocialShapes("pro"),
  },
};

export const STALL_ITEM_LIMIT_NUDGE =
  "Running out of room? Move up to Pro (75 items) or open a full Store and keep everything.";

export function isStallPlanName(planName: string | null | undefined): boolean {
  if (!planName) return false;
  const n = planName.toLowerCase().trim();
  return n === "stall-basic" || n === "stall-plus" || n === "stall-pro" || n.startsWith("stall ");
}

export function getStallPlanTier(planName: string | null | undefined): StallPlanTier {
  const n = (planName || "").toLowerCase().trim();
  if (n === "stall-pro" || n === "stall pro") return "pro";
  if (n === "stall-plus" || n === "stall plus") return "plus";
  return "basic";
}

export function getStallPlanLimits(planName: string | null | undefined): StallPlanLimits {
  return STALL_PLAN_LIMITS[getStallPlanTier(planName)];
}

export type StallProFeature = "discountCodes" | "stallSales" | "announcementBar" | "freePostageRules";

/** Single server-side entitlement check for paid stall features. */
export function stallHasFeature(
  planName: string | null | undefined,
  feature: StallProFeature
): boolean {
  return getStallPlanLimits(planName)[feature] === true;
}

/** Maximum co-owner seats allowed on this stall plan (in addition to the main owner). */
export function stallCoOwnerSeatLimit(planName: string | null | undefined): number {
  return getStallPlanLimits(planName).coOwnerSeats;
}

/** Reads a plan from a link such as /register?stall=plus. Unknown values give null and are ignored. */
export function parseStallPlanParam(raw: string | null | undefined): StallPlanTier | null {
  const n = (raw || "").toLowerCase().trim().replace(/^stall-/, "");
  return n === "basic" || n === "plus" || n === "pro" ? n : null;
}

/**
 * Who set the plan. Plan checks never read this: they read current_plan_name whatever the source.
 * Billing webhooks must skip a stall when this is true, so a gift is never overwritten.
 */
export function isGiftedStall(store: { plan_source?: string | null } | null | undefined): boolean {
  return store?.plan_source === "admin_gift";
}

export interface StallStoreLike {
  lane?: string | null;
  current_plan_name?: string | null;
  branding?: Record<string, unknown> | null;
}

export function isStallStore(store: StallStoreLike | null | undefined): boolean {
  if (!store) return false;
  if (store.lane === "stall") return true;
  if (isStallPlanName(store.current_plan_name)) return true;
  return Boolean(
    store.branding &&
      typeof store.branding === "object" &&
      (store.branding as Record<string, unknown>).kind === "stall"
  );
}

/** What a store had as a stall (stores.stall_upgrade, written only by upgrade_stall_to_store). */
export interface UpgradedStall {
  plan: "stall-basic" | "stall-plus" | "stall-pro";
  theme: string | null;
  /** Postage still follows the stall's rule: the owner has not set store rates of their own. */
  stallPostage?: true;
}

/** Null for a stall, and for a store that never was one. */
export function readStallUpgrade(
  store: (StallStoreLike & { stall_upgrade?: unknown }) | null | undefined
): UpgradedStall | null {
  if (!store || isStallStore(store)) return null;
  const raw = store.stall_upgrade as { plan?: unknown; theme?: unknown; stallPostage?: unknown } | null | undefined;
  if (!raw || typeof raw !== "object") return null;
  const tier = getStallPlanTier(typeof raw.plan === "string" ? raw.plan : null);
  return {
    plan: `stall-${tier}`,
    theme: typeof raw.theme === "string" && raw.theme.trim() ? raw.theme.trim().toLowerCase() : null,
    ...(raw.stallPostage === true ? { stallPostage: true as const } : {}),
  };
}

/** The item room of the Store plan behind a store that was a stall. null: no cap. */
export interface StallItemRoom {
  maxItems: number | null;
}

/**
 * The limits an item screen works to. A co-owner of a store that was a stall gets the Store plan's item
 * room, and the photos, options and sale prices any store has. Pins, downloads and free postage stay as
 * the stall had them, which is also what the owner gets on that store.
 */
export function itemLimitsFor(planName: string | null | undefined, room?: StallItemRoom | null): StallPlanLimits {
  const own = getStallPlanLimits(planName);
  if (!room) return own;
  return {
    ...own,
    maxItems: room.maxItems ?? own.maxItems,
    maxPhotosPerItem: STALL_PLAN_LIMITS.pro.maxPhotosPerItem,
    allowOptions: true,
    allowSalePrice: true,
  };
}

/** True when current item count has reached or exceeded 80% of the plan's item limit. */
export function shouldShowStallItemNudge(currentCount: number, maxItems: number): boolean {
  if (maxItems <= 0) return false;
  return currentCount / maxItems >= 0.8;
}

/**
 * The most items a stall may hold, or null when an admin has made it unlimited.
 * Only the stored admin flag lifts the cap; a plan never does.
 */
export function stallItemCap(
  planName: string | null | undefined,
  unlimitedItems?: boolean | null
): number | null {
  return unlimitedItems === true ? null : getStallPlanLimits(planName).maxItems;
}

/** "Unlimited" for an admin-lifted stall, else the plan's number. */
export function stallItemCapLabel(planName: string | null | undefined, unlimitedItems?: boolean | null): string {
  const cap = stallItemCap(planName, unlimitedItems);
  return cap === null ? "Unlimited" : String(cap);
}

export interface StallItemValidationInput {
  planName: string | null | undefined;
  /** Set by an admin only (stores.unlimited_items). Lifts the item count cap, nothing else. */
  unlimitedItems?: boolean | null;
  /** Set for a co-owner of a store that was a stall: the Store plan's room instead of the stall plan's. */
  storeRoom?: StallItemRoom | null;
  isNewItem: boolean;
  existingItemCount: number;
  existingPinnedCount: number;
  wasPreviouslyPinned?: boolean;
  photoCount: number;
  itemType: "physical" | "digital";
  hasSizeOrColourOptions: boolean;
  hasSalePrice: boolean;
  pinned: boolean;
}

export interface StallItemValidationResult {
  ok: boolean;
  error?: string;
  code?:
    | "ITEM_LIMIT_REACHED"
    | "PHOTO_LIMIT_EXCEEDED"
    | "DIGITAL_REQUIRES_PRO"
    | "OPTIONS_REQUIRE_PLUS"
    | "SALE_PRICE_REQUIRES_PLUS"
    | "PIN_REQUIRES_PLUS"
    | "PIN_LIMIT_REACHED";
}

export function itemLimitMessage(limits: StallPlanLimits, room?: StallItemRoom | null): string {
  return room
    ? `This store's plan allows up to ${limits.maxItems} items. The store owner can move up a Store plan to add more.`
    : `Your ${limits.displayName} plan allows up to ${limits.maxItems} items. Upgrade your plan or open a full Store to add more.`;
}

/**
 * Server-side enforcement of all Stall plan item limits (called by POST/PATCH stall-items routes).
 */
export function validateStallItemForPlan(
  input: StallItemValidationInput
): StallItemValidationResult {
  const limits = itemLimitsFor(input.planName, input.storeRoom);

  const itemCap = input.unlimitedItems === true || input.storeRoom?.maxItems === null ? null : limits.maxItems;
  if (input.isNewItem && itemCap !== null && input.existingItemCount >= itemCap) {
    return {
      ok: false,
      code: "ITEM_LIMIT_REACHED",
      error: itemLimitMessage(limits, input.storeRoom),
    };
  }

  if (input.photoCount > limits.maxPhotosPerItem) {
    return {
      ok: false,
      code: "PHOTO_LIMIT_EXCEEDED",
      error: `Your ${limits.displayName} plan allows up to ${limits.maxPhotosPerItem} photos per item.`,
    };
  }

  if (input.itemType === "digital" && !limits.allowDigitalDownloads) {
    return {
      ok: false,
      code: "DIGITAL_REQUIRES_PRO",
      error: "Digital downloads require Stall Pro.",
    };
  }

  if (input.hasSizeOrColourOptions && !limits.allowOptions) {
    return {
      ok: false,
      code: "OPTIONS_REQUIRE_PLUS",
      error: "Size and colour options require Stall Plus or Pro.",
    };
  }

  if (input.hasSalePrice && !limits.allowSalePrice) {
    return {
      ok: false,
      code: "SALE_PRICE_REQUIRES_PLUS",
      error: "Sale prices (was/now) require Stall Plus or Pro.",
    };
  }

  if (input.pinned) {
    if (limits.maxPinnedItems <= 0) {
      return {
        ok: false,
        code: "PIN_REQUIRES_PLUS",
        error: "Pinning items to the top of your stall requires Stall Plus or Pro.",
      };
    }
    const effectivePinned = input.wasPreviouslyPinned
      ? input.existingPinnedCount
      : input.existingPinnedCount + 1;
    if (effectivePinned > limits.maxPinnedItems) {
      return {
        ok: false,
        code: "PIN_LIMIT_REACHED",
        error: `Your ${limits.displayName} plan allows up to ${limits.maxPinnedItems} pinned items.`,
      };
    }
  }

  return { ok: true };
}

export type PinActionState =
  | { kind: "unpin" }
  | { kind: "can_pin" }
  | { kind: "full"; note: string }
  | { kind: "locked"; note: string };

/** UI state for the "Pin to top of stall" control on a single item. */
export function getPinActionState(input: {
  pinned: boolean;
  maxPinnedItems: number;
  pinnedCount: number;
}): PinActionState {
  if (input.pinned) return { kind: "unpin" };
  if (input.maxPinnedItems <= 0) {
    return { kind: "locked", note: "Pins come with Plus." };
  }
  if (input.pinnedCount >= input.maxPinnedItems) {
    return {
      kind: "full",
      note: `All ${input.maxPinnedItems} pins used. Unpin an item to pin this one.`,
    };
  }
  return { kind: "can_pin" };
}
