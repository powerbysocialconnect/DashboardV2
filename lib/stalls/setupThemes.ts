import { canUseTheme, STALL_THEME_CODES } from "@/lib/billing/plans";
import type { StallPlanTier } from "@/lib/stalls/plans";
import { isCustomStallTheme } from "@/lib/stalls/themeShop";
import { getAllThemes } from "@/lib/themes/registry";

export interface StallSetupTheme {
  code: string;
  name: string;
  description: string;
  previewSrc: string;
  selectable: boolean;
  lockedReason: string | null;
}

const DEFAULT_ORDER: Record<string, number> = {
  "replay-rack": 0,
  "static-fm": 1,
};

/**
 * Returns every released stall theme the chosen plan allows, derived from the
 * live theme registry and `canUseTheme` (never a second hard-coded list).
 *
 * Because non-admin stalls always start on Basic, themes that require Plus or
 * Pro are returned with `selectable: false` so the UI never offers a choice
 * that the API would reject or swap for Replay Rack.
 */
export function getStallSetupThemes(
  wantedPlan: StallPlanTier | null | undefined,
  options?: { isAdmin?: boolean }
): StallSetupTheme[] {
  const tier: StallPlanTier = wantedPlan ?? "basic";
  const isAdmin = options?.isAdmin === true;
  const targetPlanSlug = `stall-${tier}`;

  const released = getAllThemes()
    .filter((theme) => !isCustomStallTheme(theme.code))
    .filter((theme) => theme.stallOnly === true || STALL_THEME_CODES.has(theme.code))
    .filter((theme) => canUseTheme(targetPlanSlug, theme.code))
    .map<StallSetupTheme>((theme) => {
      const basicAllowed = canUseTheme("stall-basic", theme.code);
      const selectable = isAdmin || basicAllowed;
      const lockedReason = selectable
        ? null
        : canUseTheme("stall-plus", theme.code)
          ? "Available after you upgrade to Plus"
          : "Available after you upgrade to Pro";

      return {
        code: theme.code,
        name: theme.name,
        description: theme.description ?? "",
        previewSrc: `/themes/${theme.code}/preview.png`,
        selectable,
        lockedReason,
      };
    });

  return released.sort((a, b) => {
    if (a.selectable !== b.selectable) return a.selectable ? -1 : 1;
    const aRank = DEFAULT_ORDER[a.code] ?? 99;
    const bRank = DEFAULT_ORDER[b.code] ?? 99;
    if (aRank !== bRank) return aRank - bRank;
    return a.name.localeCompare(b.name);
  });
}
