/**
 * Stall button and social icon tiers (founder decision, 20 Dec 2026).
 *
 * Basic: a few free button presets, no customising. Plus: more shapes and styles. Pro: everything,
 * including Mochi Cat cat-style buttons. One table per setting; the save, the render and the picker
 * all read it, so they cannot disagree. Pure: no imports from the rest of the app except plan types.
 */
import type { StallPlanTier } from "./plans";

export const STALL_BUTTON_STYLE_VALUES = ["pill", "rounded", "square", "outline", "soft", "hard-shadow", "text"] as const;
export type StallButtonStyleValue = (typeof STALL_BUTTON_STYLE_VALUES)[number];

/** Button packs restyle the buttons across a theme. "none" is the plain style picked above. */
export const STALL_BUTTON_PACKS = ["none", "mochi-cat"] as const;
export type StallButtonPack = (typeof STALL_BUTTON_PACKS)[number];

export const STALL_SOCIAL_SHAPES = ["circle", "square", "plain", "outline"] as const;
export type StallSocialShapeValue = (typeof STALL_SOCIAL_SHAPES)[number];

/** The lowest plan that may pick each button style. Basic gets three free presets. */
export const STALL_BUTTON_STYLE_TIER: Record<StallButtonStyleValue, StallPlanTier> = {
  pill: "basic",
  rounded: "basic",
  soft: "basic",
  outline: "plus",
  square: "plus",
  "hard-shadow": "plus",
  text: "plus",
};

export const STALL_BUTTON_PACK_TIER: Record<StallButtonPack, StallPlanTier> = {
  none: "basic",
  "mochi-cat": "pro",
};

export const STALL_SOCIAL_SHAPE_TIER: Record<StallSocialShapeValue, StallPlanTier> = {
  circle: "basic",
  square: "basic",
  plain: "plus",
  outline: "plus",
};

/** What a stall with no choice shown falls back to. Always a free preset. */
export const STALL_FREE_BUTTON_FALLBACK: StallButtonStyleValue = "pill";
export const STALL_FREE_SOCIAL_FALLBACK: StallSocialShapeValue = "square";

const RANK: Record<StallPlanTier, number> = { basic: 0, plus: 1, pro: 2 };

export function stallTierAtLeast(have: StallPlanTier, need: StallPlanTier): boolean {
  return RANK[have] >= RANK[need];
}

export function allowedStallButtonStyles(tier: StallPlanTier): StallButtonStyleValue[] {
  return STALL_BUTTON_STYLE_VALUES.filter((v) => stallTierAtLeast(tier, STALL_BUTTON_STYLE_TIER[v]));
}
export function allowedStallButtonPacks(tier: StallPlanTier): StallButtonPack[] {
  return STALL_BUTTON_PACKS.filter((v) => stallTierAtLeast(tier, STALL_BUTTON_PACK_TIER[v]));
}
export function allowedStallSocialShapes(tier: StallPlanTier): StallSocialShapeValue[] {
  return STALL_SOCIAL_SHAPES.filter((v) => stallTierAtLeast(tier, STALL_SOCIAL_SHAPE_TIER[v]));
}

export type StallButtonOptionKind = "buttonStyle" | "buttonPack" | "socialShape";

export interface StallOptionAccess {
  allowed: boolean;
  /** The plan that unlocks it. "basic" when it is free. */
  requiredTier: StallPlanTier;
  /** "Upgrade to Plus" or "Upgrade to Pro" for a locked option, else null. */
  upgradeLabel: "Upgrade to Plus" | "Upgrade to Pro" | null;
}

/** What the picker shows for one option on one plan: selectable, or locked with its upgrade label. */
export function stallOptionAccess(tier: StallPlanTier, kind: StallButtonOptionKind, value: string): StallOptionAccess {
  const table: Record<string, StallPlanTier> =
    kind === "buttonStyle" ? STALL_BUTTON_STYLE_TIER : kind === "buttonPack" ? STALL_BUTTON_PACK_TIER : STALL_SOCIAL_SHAPE_TIER;
  // An unknown value is never allowed: ask for the top plan so it cannot slip through.
  const requiredTier = table[value] ?? "pro";
  const allowed = table[value] !== undefined && stallTierAtLeast(tier, requiredTier);
  return {
    allowed,
    requiredTier,
    upgradeLabel: allowed ? null : requiredTier === "pro" ? "Upgrade to Pro" : "Upgrade to Plus",
  };
}

export interface StallButtonViolation {
  kind: StallButtonOptionKind;
  value: string;
  requiredTier: "plus" | "pro";
  message: string;
}

const TIER_NAME: Record<StallPlanTier, string> = { basic: "Basic", plus: "Plus", pro: "Pro" };
const KIND_NAME: Record<StallButtonOptionKind, string> = {
  buttonStyle: "That button style",
  buttonPack: "Cat-style buttons",
  socialShape: "That icon shape",
};

/**
 * The first button choice in a request that the plan does not allow, or null. A value that equals the
 * theme's own default is not a choice, so it is always fine to send back.
 */
export function findStallButtonViolation(
  tier: StallPlanTier,
  tokens: Record<string, unknown>,
  themeDefaults: Partial<Record<"buttonStyle" | "buttonPack", string>> = {}
): StallButtonViolation | null {
  for (const kind of ["buttonStyle", "buttonPack"] as const) {
    const value = tokens[kind];
    if (value === undefined || value === null || value === "") continue;
    if (typeof value !== "string") continue;
    if (value === themeDefaults[kind]) continue;
    // A value nobody offers is left to the normal validation, which rejects it.
    if (!(kind === "buttonStyle" ? STALL_BUTTON_STYLE_TIER : STALL_BUTTON_PACK_TIER).hasOwnProperty(value)) continue;
    const access = stallOptionAccess(tier, kind, value);
    if (!access.allowed && access.requiredTier !== "basic") {
      return {
        kind,
        value,
        requiredTier: access.requiredTier,
        message: `${KIND_NAME[kind]} comes with Stall ${TIER_NAME[access.requiredTier]}.`,
      };
    }
  }
  return null;
}
