import { getPlan } from "@/lib/billing/plans";
import {
  applySocialLinks,
} from "@/lib/social/links";

/**
 * Brand and logo settings: the single home for the store name, logo, browser icon
 * and social links. Nothing here touches theme colours, fonts or sections; those
 * belong to the theme editor.
 */

export const STORE_NAME_MIN = 2;
export const STORE_NAME_MAX = 80;

/** Key inside stores.branding (JSON) that holds the browser icon address. */
export const BROWSER_ICON_KEY = "faviconUrl";

/**
 * Key inside stores.branding (JSON): true only when the owner said "My prices include VAT".
 * Missing or anything else means off, so no VAT wording shows to shoppers.
 */
export const PRICES_INCLUDE_VAT_KEY = "pricesIncludeVat";

/**
 * Key inside stores.branding (JSON): true only when a Pro or Custom owner chose "Use a checkout page
 * before Stripe". Missing or anything else means off. Whether it counts is decided by the plan
 * (checkoutPageActive), never by this key alone.
 */
export const USE_CHECKOUT_PAGE_KEY = "useCheckoutPage";

export const CHECKOUT_PAGE_PLAN_NEEDED = "Pro";
export const CHECKOUT_PAGE_PLAN_ERROR = "The checkout page is available on the Pro and Custom plans.";

const SAFE_IMAGE_URL_RE = /^(\/(?![/\\])[^\s]*|https?:\/\/[^\s]+)$/;
const MAX_IMAGE_URL_LENGTH = 2048;

export type BrandStoreRow = {
  current_plan_name?: string | null;
  name?: string | null;
  logo_url?: string | null;
  branding?: unknown;
  social_links?: unknown;
};

export type BrandUpdateResult =
  | { ok: true; update: Record<string, unknown>; fields: string[] }
  | { ok: false; error: string; status?: number };

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function cleanStoreName(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== "string") return { ok: false, error: "Store name must be text." };
  // eslint-disable-next-line no-control-regex
  const value = raw.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (value.length < STORE_NAME_MIN) {
    return { ok: false, error: `Store name must be at least ${STORE_NAME_MIN} characters.` };
  }
  if (value.length > STORE_NAME_MAX) {
    return { ok: false, error: `Store name must be ${STORE_NAME_MAX} characters or fewer.` };
  }
  return { ok: true, value };
}

/** Empty string means "remove this image". */
export function cleanImageUrl(
  raw: unknown,
  label: string
): { ok: true; value: string } | { ok: false; error: string } {
  if (raw === null || raw === undefined) return { ok: true, value: "" };
  if (typeof raw !== "string") return { ok: false, error: `${label} must be an image address.` };
  const value = raw.trim();
  if (!value) return { ok: true, value: "" };
  if (value.length > MAX_IMAGE_URL_LENGTH || !SAFE_IMAGE_URL_RE.test(value)) {
    return { ok: false, error: `${label} is not a valid image address (it must start with / or http).` };
  }
  return { ok: true, value };
}

/** True only for an explicit `true`; a missing key, null or any other value is off. */
export function readPricesIncludeVat(branding: unknown): boolean {
  return asRecord(branding)[PRICES_INCLUDE_VAT_KEY] === true;
}

/** True only for an explicit `true` in the store's saved choice (plan not considered). */
export function readUseCheckoutPage(branding: unknown): boolean {
  return asRecord(branding)[USE_CHECKOUT_PAGE_KEY] === true;
}

/** Does this plan include the checkout page option? */
export function planAllowsCheckoutPage(planName: string | null | undefined): boolean {
  return getPlan(planName).features.checkoutPage === true;
}

/**
 * The one answer everything uses: the PixeoCommerce checkout page is used before Stripe only when
 * the plan includes it AND the owner turned it on. A store that moves down a plan stops using it at
 * once, with no data change, because the plan check happens here every time.
 */
export function checkoutPageActive(planName: string | null | undefined, branding: unknown): boolean {
  return planAllowsCheckoutPage(planName) && readUseCheckoutPage(branding);
}

/**
 * The VAT words under a shopper's total: null (nothing at all) unless the owner turned the
 * setting on. Wording only; it never changes a price or total.
 */
export function vatNote(branding: unknown, page: "cart" | "checkout"): string | null {
  if (!readPricesIncludeVat(branding)) return null;
  return page === "cart" ? "Including VAT" : "Inc. VAT";
}

/** Browser icon saved for the store, if any. */
export function readBrowserIcon(branding: unknown): string {
  const value = asRecord(branding)[BROWSER_ICON_KEY];
  return typeof value === "string" ? value.trim() : "";
}

export interface BrowserIconThemeInput {
  /** Raw saved theme_settings from store_theme_configs (never merged with demo defaults). */
  themeSettings?: unknown;
  /** The ThemeDefinition for the store's theme_code, if available. */
  themeDefinition?: {
    editableSections?: ReadonlyArray<{
      id: string;
      fields: ReadonlyArray<{ key: string; type: string; defaultValue?: unknown }>;
    }>;
    builtInBrowserIcon?: {
      icon: string;
      apple?: string;
    };
  } | null;
}

export interface ResolvedBrowserIcons {
  icon: string;
  shortcut: string;
  apple: string;
  /** True only when apple points to a theme's dedicated 180x180 PNG icon. */
  appleIs180Png?: boolean;
}

function isSafeIconUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= MAX_IMAGE_URL_LENGTH && SAFE_IMAGE_URL_RE.test(trimmed);
}

/**
 * Reads a logo the owner explicitly uploaded in the theme's own header section.
 * Demo/sample defaults and bundled /themes/ assets are ignored so shared themes
 * never leak a sample logo into a store's browser tab icon.
 */
export function readThemeHeaderLogo(theme?: BrowserIconThemeInput | null): string | null {
  if (!theme) return null;
  const settings = asRecord(theme.themeSettings);
  const sections = asRecord(settings.sections);
  const rawHeader = asRecord(sections.header);
  if (Object.keys(rawHeader).length === 0) return null;

  const headerDef = theme.themeDefinition?.editableSections?.find((s) => s.id === "header");
  const defaultByKey = new Map<string, string>();
  const candidateKeys = new Set<string>(["logo", "logoUrl"]);
  if (headerDef) {
    for (const field of headerDef.fields) {
      if (field.type === "image" && /^logo(Url|Image)?$/i.test(field.key)) {
        candidateKeys.add(field.key);
        if (typeof field.defaultValue === "string") {
          defaultByKey.set(field.key, field.defaultValue.trim());
        }
      }
    }
  }

  for (const key of candidateKeys) {
    const raw = rawHeader[key];
    if (!isSafeIconUrl(raw)) continue;
    const value = raw.trim();
    const defaultVal = defaultByKey.get(key);
    if (defaultVal && value === defaultVal) continue;
    if (value.startsWith("/themes/")) continue;
    return value;
  }
  return null;
}

/**
 * The icon browsers show in the tab, in order:
 * 1. Browser icon the owner saved in Brand and logo
 * 2. The store's logo in Brand and logo
 * 3. A logo the owner uploaded in the theme's own header field
 * 4. The theme's built-in icon (only for custom single-client themes that declare it)
 * 5. null (the PixeoCommerce platform default icon applies)
 */
export function resolveBrowserIcon(
  store: {
    logo_url?: string | null;
    branding?: unknown;
  },
  theme?: BrowserIconThemeInput | null
): string | null {
  const icon = readBrowserIcon(store.branding);
  if (isSafeIconUrl(icon)) return icon.trim();

  if (isSafeIconUrl(store.logo_url)) return store.logo_url.trim();

  const headerLogo = readThemeHeaderLogo(theme);
  if (headerLogo) return headerLogo;

  const builtIn = theme?.themeDefinition?.builtInBrowserIcon?.icon;
  if (isSafeIconUrl(builtIn)) return builtIn.trim();

  return null;
}

/**
 * Resolves favicon, shortcut, and Apple touch icon URLs using the same 5-step order.
 * For a theme's built-in icon, uses its dedicated PNG Apple icon when provided (since
 * iOS does not reliably render SVG touch icons).
 */
export function resolveBrowserIcons(
  store: {
    logo_url?: string | null;
    branding?: unknown;
  },
  theme: BrowserIconThemeInput | null | undefined,
  platformIcon: string
): ResolvedBrowserIcons {
  const icon = readBrowserIcon(store.branding);
  if (isSafeIconUrl(icon)) {
    const val = icon.trim();
    return { icon: val, shortcut: val, apple: val };
  }

  if (isSafeIconUrl(store.logo_url)) {
    const val = store.logo_url.trim();
    return { icon: val, shortcut: val, apple: val };
  }

  const headerLogo = readThemeHeaderLogo(theme);
  if (headerLogo) {
    return { icon: headerLogo, shortcut: headerLogo, apple: headerLogo };
  }

  const builtIn = theme?.themeDefinition?.builtInBrowserIcon;
  if (builtIn && isSafeIconUrl(builtIn.icon)) {
    const iconVal = builtIn.icon.trim();
    const hasDedicatedApple = isSafeIconUrl(builtIn.apple);
    const appleVal = hasDedicatedApple ? builtIn.apple!.trim() : iconVal;
    return { icon: iconVal, shortcut: iconVal, apple: appleVal, appleIs180Png: hasDedicatedApple && appleVal.split(/[?#]/, 1)[0].toLowerCase().endsWith(".png") };
  }

  return { icon: platformIcon, shortcut: platformIcon, apple: platformIcon };
}

/**
 * Turns a request body into the exact store columns to change. Only name, logoUrl,
 * faviconUrl, socialLinks and socialOrder are read; any other key (colours, sections, hero...)
 * is ignored, so saving here can never change theme settings.
 */
export function planBrandUpdate(current: BrandStoreRow, body: unknown): BrandUpdateResult {
  const input = asRecord(body);
  const update: Record<string, unknown> = {};
  const fields: string[] = [];
  // Both branding keys share one object, so build it once and keep every other key as it is.
  const nextBranding = { ...asRecord(current.branding) };

  if (Object.hasOwn(input, "name")) {
    const name = cleanStoreName(input.name);
    if (!name.ok) return name;
    update.name = name.value;
    fields.push("name");
  }

  if (Object.hasOwn(input, "logoUrl")) {
    const logo = cleanImageUrl(input.logoUrl, "Logo");
    if (!logo.ok) return logo;
    update.logo_url = logo.value || null;
    fields.push("logo");
  }

  if (Object.hasOwn(input, "faviconUrl")) {
    const icon = cleanImageUrl(input.faviconUrl, "Browser icon");
    if (!icon.ok) return icon;
    if (icon.value) nextBranding[BROWSER_ICON_KEY] = icon.value;
    else delete nextBranding[BROWSER_ICON_KEY];
    update.branding = nextBranding;
    fields.push("browserIcon");
  }

  if (Object.hasOwn(input, "pricesIncludeVat")) {
    if (typeof input.pricesIncludeVat !== "boolean") {
      return { ok: false, error: "Prices include VAT must be on or off." };
    }
    if (input.pricesIncludeVat) nextBranding[PRICES_INCLUDE_VAT_KEY] = true;
    else delete nextBranding[PRICES_INCLUDE_VAT_KEY];
    update.branding = nextBranding;
    fields.push("pricesIncludeVat");
  }

  if (Object.hasOwn(input, "useCheckoutPage")) {
    if (typeof input.useCheckoutPage !== "boolean") {
      return { ok: false, error: "Use a checkout page must be on or off." };
    }
    if (input.useCheckoutPage) {
      // Enforced here on the server; the dashboard only shows the switch locked.
      if (!planAllowsCheckoutPage(current.current_plan_name)) {
        return { ok: false, error: CHECKOUT_PAGE_PLAN_ERROR, status: 403 };
      }
      nextBranding[USE_CHECKOUT_PAGE_KEY] = true;
    } else delete nextBranding[USE_CHECKOUT_PAGE_KEY];
    update.branding = nextBranding;
    fields.push("useCheckoutPage");
  }

  if (Object.hasOwn(input, "socialLinks")) {
    const social = applySocialLinks(current.social_links, input.socialLinks, input.socialOrder);
    if (!social.ok) return social;
    update.social_links = social.links;
    fields.push("socialLinks");
  }

  return { ok: true, update, fields };
}
