/**
 * PixeoCommerce Stalls: what happens to a stall's items when its plan gets smaller.
 *
 * Nothing is deleted. Items over the new plan's limit and digital items without Pro are hidden (saved as
 * drafts), and pins over the new limit are unpinned. Moving back up does not bring them back by itself:
 * the seller publishes what they want again, which the normal item limits check. Extra photos on an item
 * are kept; the seller trims them when they next edit it.
 *
 * Untouched samples are left out of all of this: they are not on the plan, so they never take the place
 * of an item or a pin of the seller.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getStallPlanLimits,
  isStallPlanName,
  STALL_PLAN_LIMITS,
  type StallPlanTier,
} from "./plans";
import { isUnlimitedItemsStore } from "@/lib/billing/enforcement";
import { canUseTheme, STALL_THEME_CODES, THEME_REQUIRED_TIER } from "@/lib/billing/plans";

interface ItemRow {
  id: string;
  status: string | null;
  item_type: string | null;
  pinned: boolean | null;
  created_at: string | null;
  is_demo?: boolean | null;
}

export interface DowngradeResult {
  hidden: number;
  unpinned: number;
  discountsDisabled: number;
  salesDisabled: number;
}

/** Plain decision for the rows, so it can be tested without a database. */
export function planDowngrade(rows: readonly ItemRow[], tier: StallPlanTier, opts: { unlimitedItems?: boolean } = {}) {
  const limits = STALL_PLAN_LIMITS[tier];
  const items = rows.filter((row) => row.is_demo !== true);
  const byAge = [...items].sort((a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? ""));
  const hide = new Set<string>();
  let kept = 0;
  for (const item of byAge) {
    const digitalBlocked = item.item_type === "digital" && !limits.allowDigitalDownloads;
    if (digitalBlocked) {
      hide.add(item.id);
      continue;
    }
    // Hidden items do not count against the limit: only what the public can still see does.
    // Sample products do not count either, so they never take a place from the seller's own items.
    if (item.status === "draft" || item.is_demo === true) continue;
    kept += 1;
    if (opts.unlimitedItems !== true && kept > limits.maxItems) hide.add(item.id);
  }
  const pinned = byAge.filter((i) => i.pinned && !hide.has(i.id) && i.is_demo !== true);
  // Keep the pins the seller added first; drop the newest ones.
  const unpin = new Set<string>(
    pinned.slice(limits.maxPinnedItems).map((i) => i.id).concat(items.filter((i) => i.pinned && hide.has(i.id)).map((i) => i.id))
  );
  return { hide, unpin };
}

export async function applyPlanDowngrade(
  admin: SupabaseClient,
  storeId: string,
  tier: StallPlanTier
): Promise<DowngradeResult> {
  const { data, error } = await admin
    .from("products")
    .select("id, status, item_type, pinned, created_at, is_demo")
    .eq("store_id", storeId);
  if (error) throw new Error(`Could not read items to apply the plan limits: ${error.code ?? "unknown"}`);
  const { hide, unpin } = planDowngrade((data ?? []) as ItemRow[], tier, {
    unlimitedItems: await isUnlimitedItemsStore(admin, storeId),
  });

  if (hide.size > 0) {
    const { error: hideError } = await admin
      .from("products")
      .update({ status: "draft", visibility: "hidden" })
      .eq("store_id", storeId)
      .in("id", [...hide]);
    if (hideError) throw new Error(`Could not hide items over the plan limit: ${hideError.code ?? "unknown"}`);
  }
  if (unpin.size > 0) {
    const { error: unpinError } = await admin
      .from("products")
      .update({ pinned: false })
      .eq("store_id", storeId)
      .in("id", [...unpin]);
    if (unpinError) throw new Error(`Could not unpin items over the plan limit: ${unpinError.code ?? "unknown"}`);
  }
  let discountsDisabled = 0;
  let salesDisabled = 0;
  const limits = STALL_PLAN_LIMITS[tier];

  // On downgrade from Pro: switch off discount codes (kept, not deleted) and stop running stall sales.
  if (!limits.discountCodes) {
    const { data: disabledCodes, error: discountErr } = await admin
      .from("stall_discounts")
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq("store_id", storeId)
      .eq("is_active", true)
      .select("id");
    if (discountErr && discountErr.code !== "42P01") {
      throw new Error(`Could not switch off discount codes on downgrade: ${discountErr.code ?? "unknown"}`);
    }
    discountsDisabled = disabledCodes?.length ?? 0;
  }

  if (!limits.stallSales) {
    const { data: disabledSales, error: saleErr } = await admin
      .from("stall_sales")
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq("store_id", storeId)
      .eq("is_active", true)
      .select("id");
    if (saleErr && saleErr.code !== "42P01") {
      throw new Error(`Could not stop stall sales on downgrade: ${saleErr.code ?? "unknown"}`);
    }
    salesDisabled = disabledSales?.length ?? 0;
  }

  return { hidden: hide.size, unpinned: unpin.size, discountsDisabled, salesDisabled };
}

// ---------------------------------------------------------------------------
// Storefront theme guard (Editorial Lookbook Pro-only themes)
// ---------------------------------------------------------------------------


import { isCustomStallTheme } from "./themeShop";

export const STALL_FALLBACK_THEME = "replay-rack";
const PRO_ONLY_TIER = 2;

/**
 * What the storefront renders.
 * - A stall that left Pro while on a Pro-only theme shows the free default; the saved row is never written.
 * - Custom stall themes are exempt so an allow-listed stall keeps rendering on any plan.
 * - On Basic and Plus stalls (including existing ones), the announcement bar section is hidden while
 *   keeping its saved text intact for an upgrade to Pro.
 */
export function renderableStallThemeConfig<
  T extends { theme_code: string; theme_settings?: unknown; homepage_layout?: unknown; custom_css?: unknown },
>(config: T | null, planName: string | null | undefined): T | null {
  if (!config) return config;
  const code = config.theme_code;
  const isStall = STALL_THEME_CODES.has(code) || isStallPlanName(planName);
  let next: T = config;

  if (!isCustomStallTheme(code) && STALL_THEME_CODES.has(code) && THEME_REQUIRED_TIER[code] === PRO_ONLY_TIER && !canUseTheme(planName, code)) {
    next = {
      ...config,
      theme_code: STALL_FALLBACK_THEME,
      theme_settings: { themeCode: STALL_FALLBACK_THEME, version: 1, tokens: {}, sections: {} },
      homepage_layout: [],
      custom_css: null,
    };
  }

  if (isStall && !getStallPlanLimits(planName).announcementBar) {
    const settings =
      next.theme_settings && typeof next.theme_settings === "object"
        ? (next.theme_settings as Record<string, unknown>)
        : {};
    const sections =
      settings.sections && typeof settings.sections === "object"
        ? (settings.sections as Record<string, Record<string, unknown>>)
        : {};
    const prevBar =
      sections.announcement_bar && typeof sections.announcement_bar === "object"
        ? sections.announcement_bar
        : {};
    next = {
      ...next,
      theme_settings: {
        ...settings,
        sections: {
          ...sections,
          announcement_bar: { ...prevBar, enabled: false },
        },
      },
    };
  }

  return next;
}
