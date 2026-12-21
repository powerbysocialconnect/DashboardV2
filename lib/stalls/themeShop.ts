/**
 * PixeoCommerce Stalls: the stall theme shop (founder, 19 Dec 2026).
 *
 * - Starter themes are free for everyone.
 * - Paid themes are bought once per stall at one of three levels (199 / 299 / 499), kept forever, and
 *   still owned after an upgrade or downgrade. Plus gets the themes flagged `includedInPlus` for free.
 * - Pro gets every theme free, including Pro-only themes.
 * - A Pro-only theme is never sold one-off: Basic and Plus see it locked with "Get it on Pro".
 *
 * This file is pure (no database, no Stripe), so the same rule runs in the theme route, the shop listing
 * and the tests. The server loads purchases and any admin overrides, then calls resolveStallThemeAccess.
 * A theme that is not in the catalogue is never allowed: new stall themes must be listed here (or in
 * stall_theme_catalog) before anyone can use them.
 */
import type { StallPlanTier } from "./plans";
import type { StallThemeTierPrice } from "./stripePrices";

export type StallThemeKind = "starter" | "paid" | "pro_only" | "custom";

export interface StallThemeOffer {
  code: string;
  kind: StallThemeKind;
  /** The one-off price level. Only paid themes have one. */
  priceTier: StallThemeTierPrice | null;
  /** Free on Plus (and Pro). Paid themes only. */
  includedInPlus: boolean;
  /** For kind="custom": exact stall store IDs allowed to view and apply this theme. */
  customForStoreIds?: readonly string[];
}

/** Built-in catalogue. Rows in stall_theme_catalog override a paid theme's level and plan inclusion. */
export const DEFAULT_STALL_THEME_CATALOG: Readonly<Record<string, StallThemeOffer>> = {
  "replay-rack": { code: "replay-rack", kind: "starter", priceTier: null, includedInPlus: true },
  "static-fm": { code: "static-fm", kind: "starter", priceTier: null, includedInPlus: true },
  "poppy-pink": { code: "poppy-pink", kind: "starter", priceTier: null, includedInPlus: true },
  "kicks-vault": { code: "kicks-vault", kind: "starter", priceTier: null, includedInPlus: true },
  "half-frame": { code: "half-frame", kind: "starter", priceTier: null, includedInPlus: true },
  // Mochi Cat: GBP 2.99 one-off on Basic, free on Plus and Pro.
  "mochi-cat": { code: "mochi-cat", kind: "paid", priceTier: "299", includedInPlus: true },
  // Bubblegum Pop: Plus theme (free on Plus and Pro, GBP 2.99 one-off on Basic).
  "bubblegum-pop": { code: "bubblegum-pop", kind: "paid", priceTier: "299", includedInPlus: true },
  // Plus themes: locked on Basic (buy one-off for GBP 2.99 or upgrade to Plus), free on Plus and Pro (founder-confirmed, 20 Dec 2026).
  "sneaker-flare": { code: "sneaker-flare", kind: "paid", priceTier: "299", includedInPlus: true },
  "velvet-blush": { code: "velvet-blush", kind: "paid", priceTier: "299", includedInPlus: true },
  // Editorial Lookbook: the first Pro-only theme.
  "editorial-lookbook": { code: "editorial-lookbook", kind: "pro_only", priceTier: null, includedInPlus: false },
  // Still Kiln: Pro-only ceramics stall theme.
  "still-kiln": { code: "still-kiln", kind: "pro_only", priceTier: null, includedInPlus: false },
  // Rose Reverie: Pro-only occasionwear editorial theme.
  "rose-reverie": { code: "rose-reverie", kind: "pro_only", priceTier: null, includedInPlus: false },
  // Noir Editorial (Vesper Assembly): Pro-only monochrome eveningwear editorial theme.
  "noir-editorial": { code: "noir-editorial", kind: "pro_only", priceTier: null, includedInPlus: false },
  // Foil Pop: Pro-only Y2K accessories theme.
  "foil-pop": { code: "foil-pop", kind: "pro_only", priceTier: null, includedInPlus: false },
  // La Famous Boutique: private custom stall theme, locked to the founder's stall only.
  "la-famous-boutique": {
    code: "la-famous-boutique",
    kind: "custom",
    priceTier: null,
    includedInPlus: false,
    customForStoreIds: ["9b5469b4-ddaf-4f41-b3de-b7ace2b74e54"],
  },
};

/** A row of public.stall_theme_catalog. */
export interface StallThemeCatalogRow {
  theme_code: string;
  price_tier: string | null;
  included_in_plus: boolean;
  pro_only: boolean;
}

const PRICE_TIERS = new Set<string>(["199", "299", "499"]);

/** The built-in catalogue with admin overrides on top. A bad override row is ignored, never trusted. */
export function mergeStallThemeCatalog(
  rows: readonly StallThemeCatalogRow[] | null | undefined
): Record<string, StallThemeOffer> {
  const catalog: Record<string, StallThemeOffer> = { ...DEFAULT_STALL_THEME_CATALOG };
  for (const row of rows ?? []) {
    const code = (row?.theme_code || "").toLowerCase().trim();
    const base = catalog[code];
    // Only themes we know can be re-priced; starters and custom stall themes stay locked whatever a row says.
    if (!base || base.kind === "starter" || base.kind === "custom") continue;
    if (row.pro_only === true) {
      catalog[code] = { code, kind: "pro_only", priceTier: null, includedInPlus: false };
    } else if (row.price_tier && PRICE_TIERS.has(row.price_tier)) {
      catalog[code] = {
        code,
        kind: "paid",
        priceTier: row.price_tier as StallThemeTierPrice,
        includedInPlus: row.included_in_plus === true,
      };
    }
  }
  return catalog;
}

export type StallThemeState =
  /** The theme on the stall now. Kept even if the plan no longer includes it. */
  | "current"
  /** Free for everyone. */
  | "starter"
  /** Bought by this stall. */
  | "owned"
  /** Included in the stall's plan. */
  | "included"
  /** Not owned: can be bought one-off. */
  | "buy"
  /** Pro-only theme the stall's plan does not include. */
  | "pro_only"
  /** Not a known stall theme. */
  | "unknown";

export interface StallThemeAccess {
  allowed: boolean;
  state: StallThemeState;
  /** For a locked paid theme: the level to buy it at. */
  priceTier: StallThemeTierPrice | null;
  /** For a locked theme: where it unlocks without buying ("Plus" or "Pro"), when it does. */
  freeOn: "Plus" | "Pro" | null;
}

export function isCustomStallTheme(
  code: string | null | undefined,
  catalog: Readonly<Record<string, StallThemeOffer>> = DEFAULT_STALL_THEME_CATALOG
): boolean {
  const offer = catalog[(code || "").toLowerCase().trim()];
  return offer?.kind === "custom";
}

export function isVisibleInStallThemeShop(
  offer: StallThemeOffer,
  storeId?: string | null
): boolean {
  if (offer.kind !== "custom") return true;
  const id = (storeId || "").toLowerCase().trim();
  if (!id || !offer.customForStoreIds?.length) return false;
  return offer.customForStoreIds.some((allowed) => allowed.toLowerCase().trim() === id);
}

export function resolveStallThemeAccess(input: {
  tier: StallPlanTier;
  themeCode: string | null | undefined;
  catalog: Readonly<Record<string, StallThemeOffer>>;
  /** Theme codes this stall bought. */
  owned: ReadonlySet<string>;
  /** The theme the stall uses now, if any. */
  currentCode?: string | null;
  /** The stall store ID, required to unlock custom themes locked to specific stalls. */
  storeId?: string | null;
}): StallThemeAccess {
  const code = (input.themeCode || "").toLowerCase().trim();
  const offer = input.catalog[code];
  if (!offer) return { allowed: false, state: "unknown", priceTier: null, freeOn: null };

  if (offer.kind === "custom") {
    if (isVisibleInStallThemeShop(offer, input.storeId)) {
      return { allowed: true, state: "included", priceTier: null, freeOn: null };
    }
    return { allowed: false, state: "unknown", priceTier: null, freeOn: null };
  }

  if (offer.kind === "starter") return { allowed: true, state: "starter", priceTier: null, freeOn: null };
  if (input.tier === "pro") return { allowed: true, state: "included", priceTier: null, freeOn: null };
  if (offer.kind === "paid" && input.owned.has(code)) {
    return { allowed: true, state: "owned", priceTier: null, freeOn: null };
  }
  if (offer.kind === "paid" && offer.includedInPlus && input.tier === "plus") {
    return { allowed: true, state: "included", priceTier: null, freeOn: null };
  }
  // Switching back to the theme already on the stall is never a way round the shop: it only keeps what
  // the stall has (after a downgrade, say). Choosing any other theme goes through the rules above.
  if (input.currentCode && input.currentCode.toLowerCase().trim() === code) {
    return { allowed: true, state: "current", priceTier: null, freeOn: null };
  }
  if (offer.kind === "pro_only") return { allowed: false, state: "pro_only", priceTier: null, freeOn: "Pro" };
  return { allowed: false, state: "buy", priceTier: offer.priceTier, freeOn: offer.includedInPlus ? "Plus" : "Pro" };
}

/** True when the code is a stall theme we sell or give (starter, paid or Pro-only). */
export function isCataloguedStallTheme(
  code: string | null | undefined,
  catalog: Readonly<Record<string, StallThemeOffer>> = DEFAULT_STALL_THEME_CATALOG
): boolean {
  return Boolean(catalog[(code || "").toLowerCase().trim()]);
}

/** GBP list prices of the three levels, in pence. USD and EUR amounts are read from Stripe. */
export const STALL_THEME_GBP_PENCE: Record<StallThemeTierPrice, number> = { "199": 199, "299": 299, "499": 499 };
