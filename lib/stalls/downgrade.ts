/**
 * PixeoCommerce Stalls: what happens to a stall's items when its plan gets smaller.
 *
 * Nothing is deleted. Items over the new plan's limit and digital items without Pro are hidden (saved as
 * drafts), and pins over the new limit are unpinned. Moving back up does not bring them back by itself:
 * the seller publishes what they want again, which the normal item limits check. Extra photos on an item
 * are kept; the seller trims them when they next edit it.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { STALL_PLAN_LIMITS, type StallPlanTier } from "./plans";
import { isUnlimitedItemsStore } from "@/lib/billing/enforcement";
import { canUseTheme, STALL_THEME_CODES, THEME_REQUIRED_TIER } from "@/lib/billing/plans";

interface ItemRow {
  id: string;
  status: string | null;
  item_type: string | null;
  pinned: boolean | null;
  created_at: string | null;
}

export interface DowngradeResult {
  hidden: number;
  unpinned: number;
}

/** Plain decision for the rows, so it can be tested without a database. */
export function planDowngrade(items: readonly ItemRow[], tier: StallPlanTier, opts: { unlimitedItems?: boolean } = {}) {
  const limits = STALL_PLAN_LIMITS[tier];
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
    if (item.status === "draft") continue;
    kept += 1;
    if (opts.unlimitedItems !== true && kept > limits.maxItems) hide.add(item.id);
  }
  const pinned = byAge.filter((i) => i.pinned && !hide.has(i.id));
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
    .select("id, status, item_type, pinned, created_at")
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
  return { hidden: hide.size, unpinned: unpin.size };
}

// ---------------------------------------------------------------------------
// Storefront theme guard (Editorial Lookbook Pro-only themes)
// ---------------------------------------------------------------------------


import { isCustomStallTheme } from "./themeShop";

export const STALL_FALLBACK_THEME = "replay-rack";
const PRO_ONLY_TIER = 2;

/**
 * What the storefront renders. A stall that left Pro while on a Pro-only theme shows the free default;
 * the saved row is never written, so the seller's design comes back when they upgrade again.
 * Custom stall themes are exempt so an allow-listed stall keeps rendering on any plan.
 */
export function renderableStallThemeConfig<
  T extends { theme_code: string; theme_settings?: unknown; homepage_layout?: unknown; custom_css?: unknown },
>(config: T | null, planName: string | null | undefined): T | null {
  if (!config) return config;
  const code = config.theme_code;
  if (isCustomStallTheme(code) || !STALL_THEME_CODES.has(code) || THEME_REQUIRED_TIER[code] !== PRO_ONLY_TIER || canUseTheme(planName, code)) {
    return config;
  }
  return {
    ...config,
    theme_code: STALL_FALLBACK_THEME,
    theme_settings: { themeCode: STALL_FALLBACK_THEME, version: 1, tokens: {}, sections: {} },
    homepage_layout: [],
    custom_css: null,
  };
}
