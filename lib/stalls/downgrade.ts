import { canUseTheme, STALL_THEME_CODES, THEME_REQUIRED_TIER } from "@/lib/billing/plans";

export const STALL_FALLBACK_THEME = "replay-rack";
const PRO_ONLY_TIER = 2;

/**
 * What the storefront renders. A stall that left Pro while on a Pro-only theme shows the free default;
 * the saved row is never written, so the seller's design comes back when they upgrade again.
 */
export function renderableStallThemeConfig<
  T extends { theme_code: string; theme_settings?: unknown; homepage_layout?: unknown; custom_css?: unknown },
>(config: T | null, planName: string | null | undefined): T | null {
  if (!config) return config;
  const code = config.theme_code;
  if (!STALL_THEME_CODES.has(code) || THEME_REQUIRED_TIER[code] !== PRO_ONLY_TIER || canUseTheme(planName, code)) {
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
