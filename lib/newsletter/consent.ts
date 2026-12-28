import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_NEWSLETTER_CONSENT } from "@/lib/newsletter/messages";
import { getThemeByCode } from "@/lib/themes/registry";
import { mergeThemeConfigWithDefaults } from "@/lib/themes/resolveThemeConfig";
import { sanitizeStoredConfig } from "@/lib/themes/validateThemeConfig";

/**
 * The consent line a visitor saw is what we record with their sign-up. It is worked out here on the
 * server the way the storefront works it out: the owner's saved value, then the theme's own default,
 * then the standard PixeoCommerce line. Nothing about it is taken from the browser.
 *
 * A theme keeps its line in an editable field called `consentText` (most themes) or `newsletterConsent`
 * (Beauty Klub's footer). Themes that give owners no field for it (Fold, Onyx Row, Lacelle, She Like)
 * show the standard line.
 */
export const CONSENT_FIELD_KEYS = ["consentText", "newsletterConsent"] as const;

const MAX_CONSENT_LENGTH = 500;

function clean(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, MAX_CONSENT_LENGTH) : "";
}

export interface NewsletterConsentSource {
  themeCode?: string | null;
  themeSettings?: unknown;
  homepageLayout?: unknown;
  /** Published rows of store_section_overrides for this theme (section_type, overrides). */
  sectionOverrides?: Array<{ section_type?: unknown; overrides?: unknown }> | null;
}

export function resolveNewsletterConsent(source: NewsletterConsentSource): string {
  // 1. A published per-site override of the newsletter section wins, as it does when the page is drawn.
  for (const row of source.sectionOverrides ?? []) {
    if (row?.section_type !== "newsletter") continue;
    const text = clean((row.overrides as Record<string, unknown> | null | undefined)?.consentText);
    if (text) return text;
  }

  // 2. The theme's saved sections merged over the theme's own defaults (same functions the storefront uses).
  const settings = source.themeSettings as { tokens?: unknown; sections?: unknown } | null | undefined;
  const themeDef = source.themeCode ? getThemeByCode(source.themeCode) : undefined;
  if (themeDef && settings && typeof settings === "object") {
    const stored = sanitizeStoredConfig(themeDef, {
      tokens: (settings.tokens ?? {}) as Record<string, unknown>,
      sections: (settings.sections ?? {}) as Record<string, Record<string, unknown>>,
    });
    const resolved = mergeThemeConfigWithDefaults(themeDef, stored);
    // The newsletter section first, then any other section (a footer) that carries a consent field.
    const ordered = [...themeDef.editableSections].sort(
      (a, b) => Number(b.id === "newsletter") - Number(a.id === "newsletter")
    );
    for (const section of ordered) {
      for (const field of section.fields) {
        if (!(CONSENT_FIELD_KEYS as readonly string[]).includes(field.key)) continue;
        const text = clean((resolved.sections[section.id] as Record<string, unknown> | undefined)?.[field.key]);
        if (text) return text;
      }
    }
    return DEFAULT_NEWSLETTER_CONSENT;
  }

  // 3. Older sites saved as a list of sections.
  const layout = source.homepageLayout;
  if (Array.isArray(layout)) {
    for (const entry of layout) {
      if (entry?.type === "newsletter" || entry?.id === "newsletter") {
        const text = clean(entry?.consentText);
        if (text) return text;
      }
    }
  }
  return DEFAULT_NEWSLETTER_CONSENT;
}

/**
 * Reads the site's saved settings and resolves the line. A failed read is logged (no email address is
 * ever involved here) and the standard line is recorded, rather than failing the sign-up.
 */
export async function readStoreConsentText(admin: SupabaseClient, storeId: string): Promise<string> {
  try {
    const { data: config, error } = await admin
      .from("store_theme_configs")
      .select("theme_code, theme_settings, homepage_layout")
      .eq("store_id", storeId)
      .maybeSingle();
    if (error) {
      console.warn("[newsletter] could not read the site's consent line, recording the standard one", error.code ?? "unknown");
      return DEFAULT_NEWSLETTER_CONSENT;
    }
    if (!config) return DEFAULT_NEWSLETTER_CONSENT;

    let sectionOverrides: NewsletterConsentSource["sectionOverrides"] = [];
    const { data: rows, error: overridesError } = await admin
      .from("store_section_overrides")
      .select("section_type, overrides")
      .eq("store_id", storeId)
      .eq("theme_code", (config as any).theme_code)
      .eq("is_draft", false)
      .eq("section_type", "newsletter");
    if (overridesError) {
      console.warn("[newsletter] could not read section overrides, using the saved theme settings", overridesError.code ?? "unknown");
    } else {
      sectionOverrides = (rows as any[]) ?? [];
    }

    return resolveNewsletterConsent({
      themeCode: (config as any).theme_code,
      themeSettings: (config as any).theme_settings,
      homepageLayout: (config as any).homepage_layout,
      sectionOverrides,
    });
  } catch (err) {
    console.warn("[newsletter] consent line lookup failed, recording the standard one", err instanceof Error ? err.name : "error");
    return DEFAULT_NEWSLETTER_CONSENT;
  }
}
