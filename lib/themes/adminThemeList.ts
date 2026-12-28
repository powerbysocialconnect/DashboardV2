import type { HeadlessTemplate } from "@/types/database";
import { getPlanLane, getThemeLane, isRecognizedPlanName, type ThemeLane } from "@/lib/billing/plans";
import { isCustomStallTheme } from "@/lib/stalls/themeShop";
import { isStallStore } from "@/lib/stalls/plans";
import { isSiteModeStore } from "./siteMode";
import { getAllThemes } from "./registry";

export type HeadlessTemplateRow = HeadlessTemplate;

export interface StoreLaneLike {
  lane?: string | null;
  current_plan_name?: string | null;
  branding?: Record<string, unknown> | null;
  isSiteMode?: boolean;
}

export interface AdminTheme {
  key: string;
  installed: boolean;
  row: HeadlessTemplateRow | null;
  theme_code: string;
  name: string;
  description: string | null;
  thumbnail_url: string | null;
  preview_url: string | null;
  category: string | null;
  version: string | null;
  is_system: boolean;
  required_plans: string[] | null;
  lane: ThemeLane;
}

export function listAdminThemes(rows: HeadlessTemplateRow[]): AdminTheme[] {
  const definitions = getAllThemes().filter((theme) => !isCustomStallTheme(theme.code));
  const installedCodes = new Set(definitions.map((theme) => theme.code));

  const installed = definitions.map((theme): AdminTheme => {
    const row = rows.find((candidate) => candidate.is_active && candidate.theme_code.trim().toLowerCase() === theme.code) ?? null;
    return {
      key: theme.code,
      installed: true,
      row,
      theme_code: theme.code,
      name: theme.name,
      description: row?.description || theme.description || null,
      thumbnail_url: row?.thumbnail_url || theme.thumbnail || `/themes/${theme.code}/preview.png`,
      preview_url: row?.preview_url || `/theme-preview/${theme.code}`,
      category: row?.category ?? null,
      version: row?.version || String(theme.version),
      is_system: row?.is_system ?? false,
      required_plans: row?.required_plans ?? null,
      lane: getThemeLane(theme.code, theme.websiteOnly, theme.stallOnly),
    };
  });

  const uninstalled = rows
    .filter((row) => !isCustomStallTheme(row.theme_code) && !installedCodes.has(row.theme_code.trim().toLowerCase()))
    .map((row): AdminTheme => ({
      ...row,
      key: row.id,
      installed: false,
      row,
      lane: getThemeLane(row.theme_code),
    }));

  return [...installed, ...uninstalled];
}

export function resolveStoreThemeLane(store?: StoreLaneLike | null): ThemeLane | null {
  if (!store) return null;
  if (isStallStore(store)) return "stall";
  if (store.lane === "website" || store.lane === "store") return store.lane;

  const plan = store.current_plan_name;
  if (plan === "starter-site") {
    if (typeof store.isSiteMode === "boolean") return store.isSiteMode ? "website" : "store";
    const kind =
      store.branding && typeof store.branding === "object"
        ? (store.branding as Record<string, unknown>).kind
        : null;
    if (kind === "site") return "website";
    if (kind === "store") return "store";
    return null;
  }

  if (plan && getPlanLane(plan) === "both") return null;

  if (isSiteModeStore(store)) return "website";
  if (isRecognizedPlanName(plan)) return "store";

  if (
    store.branding &&
    typeof store.branding === "object" &&
    (store.branding as Record<string, unknown>).kind === "store"
  ) {
    return "store";
  }

  return null;
}

export function filterAdminThemesForLane(
  themes: AdminTheme[],
  lane: ThemeLane | null | undefined,
  currentThemeCode?: string | null
): AdminTheme[] {
  if (!lane) return themes;
  const current = currentThemeCode?.trim().toLowerCase() || null;
  return themes.filter(
    (theme) =>
      theme.lane === lane ||
      (current !== null && theme.theme_code.trim().toLowerCase() === current)
  );
}
