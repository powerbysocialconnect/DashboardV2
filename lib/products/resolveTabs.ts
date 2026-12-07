/**
 * Product info tabs: store defaults + per-product overrides (+ legacy custom_content fallbacks).
 * Output HTML is sanitised and safe to render.
 */
import { isBlankHtml, sanitizeProductHtml } from "./sanitizeProductHtml";

export interface StoreTab {
  key: string;
  title: string;
  body_html: string | null;
  position: number;
  enabled: boolean;
}

export interface TabOverride {
  tab_key: string;
  title?: string | null;
  body_html?: string | null;
  hidden?: boolean | null;
  position?: number | null;
}

export interface ResolvedTab {
  key: string;
  title: string;
  html: string;
}

export const SEED_TAB_TITLES: Record<string, string> = {
  details: "Details",
  materials: "Materials",
  size_fit: "Size & Fit",
  shipping_returns: "Shipping & Returns",
};

export const STORE_TABS_SELECT = "key, title, body_html, position, enabled";
export const TAB_OVERRIDES_SELECT = "tab_key, title, body_html, hidden, position";

/** Used when a store has no tab rows (before the migration, or a failed read). */
export function defaultStoreTabs(): StoreTab[] {
  return Object.entries(SEED_TAB_TITLES).map(([key, title], position) => ({
    key,
    title,
    body_html: "",
    position,
    enabled: true,
  }));
}

const CUSTOM_DEFAULT_POSITION = 1000;

export function resolveProductTabs(
  storeTabs: StoreTab[],
  overrides: TabOverride[],
  opts: { fallbacks?: Record<string, string | null | undefined>; themeTitles?: Record<string, string | undefined> } = {}
): ResolvedTab[] {
  const byKey = new Map((overrides || []).map((o) => [o.tab_key, o]));
  const rows: { key: string; title: string; html: string; position: number; order: number }[] = [];
  let order = 0;

  const pickHtml = (...candidates: (string | null | undefined)[]) => {
    for (const c of candidates) {
      if (!c) continue;
      const clean = sanitizeProductHtml(c);
      if (!isBlankHtml(clean)) return clean;
    }
    return "";
  };

  for (const tab of storeTabs || []) {
    if (!tab.enabled) continue;
    const o = byKey.get(tab.key);
    if (o?.hidden) continue;
    const html = pickHtml(o?.body_html, tab.body_html, opts.fallbacks?.[tab.key]);
    if (!html) continue;
    const themeTitle = opts.themeTitles?.[tab.key];
    const storeTitle = themeTitle && tab.title === SEED_TAB_TITLES[tab.key] ? themeTitle : tab.title;
    rows.push({
      key: tab.key,
      title: (o?.title || "").trim() || storeTitle,
      html,
      position: o?.position ?? tab.position,
      order: order++,
    });
  }

  for (const o of overrides || []) {
    if (!o.tab_key.startsWith("custom-") || o.hidden) continue;
    const title = (o.title || "").trim();
    const html = pickHtml(o.body_html);
    if (!title || !html) continue;
    rows.push({ key: o.tab_key, title, html, position: o.position ?? CUSTOM_DEFAULT_POSITION, order: order++ });
  }

  return rows
    .sort((a, b) => a.position - b.position || a.order - b.order)
    .map(({ key, title, html }) => ({ key, title, html }));
}

/**
 * Theme wording for the standard tabs (from resolveProductPageConfig(...).infoBlockLabels).
 * Pass the result as `themeTitles` everywhere tabs are shown, storefront and dashboard preview,
 * so an untouched "Shipping & Returns" reads the same as the theme (e.g. "Delivery & returns").
 */
export function themeTabTitles(labels?: {
  details?: string;
  materials?: string;
  sizeFit?: string;
  shippingReturns?: string;
} | null): Record<string, string | undefined> {
  return {
    details: labels?.details,
    materials: labels?.materials,
    size_fit: labels?.sizeFit,
    shipping_returns: labels?.shippingReturns,
  };
}
