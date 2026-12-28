import type { HeadlessTemplate } from "@/types/database";
import { getThemeLane, type ThemeLane } from "@/lib/billing/plans";
import { isCustomStallTheme } from "@/lib/stalls/themeShop";
import { getAllThemes } from "./registry";

export type HeadlessTemplateRow = HeadlessTemplate;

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
