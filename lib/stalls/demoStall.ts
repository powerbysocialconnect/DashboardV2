/**
 * The public "try a demo stall" pages (/stalls and /stalls/<theme>).
 *
 * Pure helpers, no database: the demo shows a theme's own sample content, so no stall rows exist and nothing
 * can be sent, charged or stored. The theme list comes from the registry, so a new Stall theme shows up here
 * as soon as it is registered.
 */
import { getAllThemes, getThemeByCode } from "@/lib/themes/registry";
import { getThemeLane } from "@/lib/billing/plans";
import { isCustomStallTheme } from "@/lib/stalls/themeShop";
import type { ThemeDefinition } from "@/lib/themes/types";

export const DEMO_DEFAULT_THEME = "kicks-vault";
export const DEMO_BASE_PATH = "/stalls";

export type DemoTier = "Free" | "Plus" | "Pro";

export interface DemoThemeOption {
  code: string;
  name: string;
  tier: DemoTier;
  /** Chip text: a Plus theme is also included on Pro, so it reads "Plus / Pro". */
  tierLabel: string;
  href: string;
}

const RANK: Record<string, number> = { "stall-basic": 0, "stall-plus": 1, "stall-pro": 2 };

/**
 * The plan a theme comes with at no extra cost: Free (every stall), Plus or Pro.
 * `freeOnPlans` wins; otherwise a theme with no price is free and a "Stall Plus" or "Stall Pro" minimum names its plan.
 */
export function stallThemeTier(def: Pick<ThemeDefinition, "minPlan" | "pricePence" | "freeOnPlans">): DemoTier {
  const free = (def.freeOnPlans ?? []).map((p) => RANK[p]).filter((r): r is number => typeof r === "number");
  const rank = free.length > 0 ? Math.min(...free) : null;
  if (rank !== null) return rank >= 2 ? "Pro" : rank === 1 ? "Plus" : "Free";
  const min = (def.minPlan ?? "").toLowerCase();
  if (min.includes("pro")) return "Pro";
  if (min.includes("plus")) return "Plus";
  return "Free";
}

const TIER_ORDER: Record<DemoTier, number> = { Free: 0, Plus: 1, Pro: 2 };

export function isDemoStallTheme(def: ThemeDefinition | undefined | null): def is ThemeDefinition {
  return (
    Boolean(def) &&
    !isCustomStallTheme(def!.code) &&
    getThemeLane(def!.code, def!.websiteOnly, def!.stallOnly) === "stall"
  );
}

/** Every registered Stall theme, the default first, then Free, Plus and Pro, then by name. */
export function listDemoThemes(): DemoThemeOption[] {
  return getAllThemes()
    .filter(isDemoStallTheme)
    .map((def) => ({ code: def.code, name: def.name, tier: stallThemeTier(def), tierLabel: demoTierLabel(stallThemeTier(def)), href: demoHref(def.code) }))
    .sort((a, b) => {
      if (a.code === DEMO_DEFAULT_THEME) return -1;
      if (b.code === DEMO_DEFAULT_THEME) return 1;
      return TIER_ORDER[a.tier] - TIER_ORDER[b.tier] || a.name.localeCompare(b.name);
    });
}

/** Chip text for a tier. */
export const demoTierLabel = (tier: DemoTier) => (tier === "Plus" ? "Plus / Pro" : tier);

export const demoHref = (code: string) => (code === DEMO_DEFAULT_THEME ? DEMO_BASE_PATH : `${DEMO_BASE_PATH}/${code}`);

/** A registered Stall theme for the demo, or null (unknown codes and Store or Website themes are not shown). */
export function resolveDemoTheme(code: string | undefined): ThemeDefinition | null {
  const def = getThemeByCode(code ?? DEMO_DEFAULT_THEME);
  return isDemoStallTheme(def) ? def : null;
}

/**
 * The demo's stand-in for a store row. It has no `stall` info, so the stall kit shows the theme's own sample
 * content and sample badge, and `stallDemoBase` keeps every link on the demo pages.
 */
export function buildDemoStore(code: string) {
  return {
    id: "demo-stall",
    name: "Sample stall",
    subdomain: "demo",
    logo_url: null,
    currency: "GBP",
    description: "",
    social_links: {},
    stallDemoBase: code === DEMO_DEFAULT_THEME ? DEMO_BASE_PATH : `${DEMO_BASE_PATH}/${code}`,
  };
}
