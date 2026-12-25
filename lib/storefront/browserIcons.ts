import "server-only";
import type { Metadata } from "next";
import { resolveBrowserIcons, type ResolvedBrowserIcons } from "@/lib/stores/brandSettings";
import { getThemeByCode } from "@/lib/themes/registry";
import { createAdminClient } from "@/lib/supabase/server";

// Browser-tab icon when a store has no icon or logo: a 64px copy of the PixeoCommerce dashboard icon.
export const PLATFORM_BROWSER_ICON = "/pimain2-64.png";

export function iconMimeType(url: string): string | undefined {
  const clean = url.split(/[?#]/, 1)[0].toLowerCase();
  if (clean.endsWith(".svg")) return "image/svg+xml";
  if (clean.endsWith(".png")) return "image/png";
  if (clean.endsWith(".ico")) return "image/x-icon";
  if (clean.endsWith(".webp")) return "image/webp";
  return undefined;
}

function escapeAttr(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export async function readStoreThemeForIcon(storeId: string) {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("store_theme_configs")
      .select("theme_code, theme_settings")
      .eq("store_id", storeId)
      .maybeSingle();
    if (error || !data) return null;
    const themeCode = typeof data.theme_code === "string" ? data.theme_code : "";
    return {
      themeSettings: data.theme_settings,
      themeDefinition: themeCode ? getThemeByCode(themeCode) ?? null : null,
    };
  } catch {
    return null;
  }
}

export async function getStoreBrowserIcons(store: {
  id: string;
  logo_url?: string | null;
  branding?: unknown;
}): Promise<ResolvedBrowserIcons> {
  const theme = await readStoreThemeForIcon(store.id);
  return resolveBrowserIcons(store, theme, PLATFORM_BROWSER_ICON);
}

export function buildBrowserIconMetadata(icons: ResolvedBrowserIcons): Metadata {
  const iconType = iconMimeType(icons.icon);
  const appleType = iconMimeType(icons.apple);
  return {
    icons: {
      icon: [{ url: icons.icon, ...(iconType ? { type: iconType } : {}) }],
      shortcut: icons.shortcut,
      apple: [
        {
          url: icons.apple,
          ...(appleType ? { type: appleType } : {}),
          ...(icons.appleIs180Png ? { sizes: "180x180" } : {}),
        },
      ],
    },
  };
}

export function renderBrowserIconLinksHtml(icons: ResolvedBrowserIcons): string {
  const iconType = iconMimeType(icons.icon);
  const appleType = iconMimeType(icons.apple);
  const iconTypeAttr = iconType ? ` type="${escapeAttr(iconType)}"` : "";
  const appleTypeAttr = appleType ? ` type="${escapeAttr(appleType)}"` : "";
  const appleSizesAttr = icons.appleIs180Png ? ' sizes="180x180"' : "";
  return [
    `<link rel="shortcut icon" href="${escapeAttr(icons.shortcut)}">`,
    `<link rel="icon" href="${escapeAttr(icons.icon)}"${iconTypeAttr}>`,
    `<link rel="apple-touch-icon" href="${escapeAttr(icons.apple)}"${appleTypeAttr}${appleSizesAttr}>`,
  ].join("\n  ");
}
