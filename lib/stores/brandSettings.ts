import { getPlan } from "@/lib/billing/plans";
import {
  SOCIAL_PLATFORMS,
  normaliseSocialUrl,
  type SocialPlatform,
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

/**
 * The icon browsers show in the tab: the saved browser icon, else the store logo,
 * else null (the platform default icon applies).
 */
export function resolveBrowserIcon(store: {
  logo_url?: string | null;
  branding?: unknown;
}): string | null {
  const icon = readBrowserIcon(store.branding);
  if (icon && SAFE_IMAGE_URL_RE.test(icon)) return icon;
  const logo = typeof store.logo_url === "string" ? store.logo_url.trim() : "";
  if (logo && SAFE_IMAGE_URL_RE.test(logo)) return logo;
  return null;
}

export function readSocialLinks(raw: unknown): Record<SocialPlatform, string> {
  const stored = asRecord(raw);
  return Object.fromEntries(
    SOCIAL_PLATFORMS.map((platform) => {
      const direct = typeof stored[platform] === "string" ? (stored[platform] as string) : "";
      if (!direct && platform === "x" && typeof stored.twitter === "string") {
        return [platform, stored.twitter];
      }
      return [platform, direct];
    })
  ) as Record<SocialPlatform, string>;
}

/**
 * Turns a request body into the exact store columns to change. Only name, logoUrl,
 * faviconUrl and socialLinks are read; any other key (colours, sections, hero...)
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
    const raw = input.socialLinks;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return { ok: false, error: "Invalid social links." };
    }
    const next: Record<string, string> = {};
    for (const [k, v] of Object.entries(asRecord(current.social_links))) {
      if (typeof v === "string") next[k] = v;
    }
    const rec = raw as Record<string, unknown>;
    for (const platform of SOCIAL_PLATFORMS) {
      if (!Object.hasOwn(rec, platform)) continue;
      const value = rec[platform];
      if (value !== null && value !== undefined && typeof value !== "string") {
        return { ok: false, error: `Invalid ${platform} link.` };
      }
      const normalised = normaliseSocialUrl(platform, typeof value === "string" ? value : "");
      if (!normalised.ok) return normalised;
      if (normalised.url === "") delete next[platform];
      else next[platform] = normalised.url;
      if (platform === "x") delete next.twitter;
    }
    update.social_links = next;
    fields.push("socialLinks");
  }

  return { ok: true, update, fields };
}
