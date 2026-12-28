/**
 * What a buyer may see about a stall beyond the normal public store fields. Read on the server and
 * handed to the theme as `store.stall`; the plan name itself never reaches the browser.
 */
import { stallLocationLabel } from "@/lib/stalls/places/label";
import { STALL_FREE_SOCIAL_FALLBACK } from "./buttonTiers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { currencyForCountry, type StallCurrency } from "./currencies";
import { isStallBlocked } from "./moderation";
import { getStallPlanLimits, readStallUpgrade, stallHasFeature } from "./plans";
import { loadShippingConfig } from "@/lib/shipping/loadShippingConfig";
import { upgradedStallShipping } from "./upgradedStorefront";
import type { PublicStallSale } from "./saleDisplay";
import { readStallShippingConfig, type StallShippingConfig } from "./shipping";
import { loadCachedSocialNetworks } from "./publicLookupCache";
import { buildSocialProfileUrl, sanitizeHex, sanitizeSvgMarkup, type StallSocialConfig } from "./social";

export interface StallContact {
  businessName?: string;
  address?: string;
  email?: string;
  phone?: string;
}

export interface PublicStallSocial {
  slug: string;
  name: string;
  url: string;
  svg: string;
  bg: string;
  fg: string;
}

export interface PublicStallInfo {
  open: boolean;
  location: string;
  bio: string;
  trader: boolean;
  traderVerified: boolean;
  contact: StallContact | null;
  socials: { shape: string; items: PublicStallSocial[] } | null;
  maxPinned: number;
  canHideBranding: boolean;
  subdomain: string;
  countryCode: string;
  currency: StallCurrency;
  checkoutReady: boolean;
  /** freeOverMinor is null here while the plan does not include free postage rules. */
  shipping: StallShippingConfig;
  /** True on Plus and Pro. False pauses "free postage on this item" everywhere; the saved setting stays. */
  freePostageRules: boolean;
  /** Admin switch. false means no Buyer Protection fee and no Buyer Protection wording for this stall. */
  buyerProtection: boolean;
  /** Pro stall-wide sales that are on right now. Empty on Basic and Plus, and when none is running. */
  sales: PublicStallSale[];
  /** True on Pro: the cart shows a discount code field. */
  discountCodes: boolean;
  /** When the server read `sales`. Every price on the page is worked out as of this moment. */
  salesAsOf: string;
  /** Set on a store that was a stall: its cart is quoted and paid through store checkout. */
  storeCheckout?: { storeId: string };
}

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

export async function loadPublicStall(admin: SupabaseClient, storeId: string): Promise<PublicStallInfo | null> {
  const { data: row } = await admin
    .from("stores")
    .select(
      "subdomain, country, current_plan_name, seller_type, business_contact, stall_open, stall_paused, stall_closed_at, stall_location, stall_bio, stall_social_config, stall_shipping_config, stripe_account_id, stripe_payouts_enabled, trader_verified_at, buyer_protection_enabled, lane, branding, stall_upgrade, stripe_connected"
    )
    .eq("id", storeId)
    .maybeSingle();
  if (!row) return null;

  // A store that was a stall keeps the perks of the stall plan it had.
  const upgraded = readStallUpgrade(row);
  const planName = upgraded?.plan ?? row.current_plan_name;
  const limits = getStallPlanLimits(planName);
  const config = (row.stall_social_config ?? null) as Partial<StallSocialConfig> | null;
  const wanted = (config?.items ?? []).filter((i) => i && !i.hidden && text(i.handle));
  let socials: PublicStallInfo["socials"] = null;
  if (wanted.length > 0) {
    const wantedSet = new Set(wanted.map((i) => i.slug));
    const allNetworks = await loadCachedSocialNetworks(admin);
    const networks = allNetworks.filter((n) => wantedSet.has(n.slug));
    const bySlug = new Map(networks.map((n) => [n.slug, n]));
    const all = config?.colourMode === "all";
    socials = {
      // A downgraded stall shows a free shape, whatever was saved before.
      shape: (limits.allowedSocialShapes as readonly string[]).includes(text(config?.shape))
        ? text(config?.shape)
        : STALL_FREE_SOCIAL_FALLBACK,
      items: wanted.flatMap((item) => {
        const network = bySlug.get(item.slug);
        const url = network ? buildSocialProfileUrl(network.url_pattern, item.handle) : null;
        const svg = network ? sanitizeSvgMarkup(network.svg_markup) : "";
        if (!network || !url || !svg) return [];
        return [
          {
            slug: item.slug,
            name: network.name as string,
            url,
            svg,
            bg: limits.allowSocialIconColours ? sanitizeHex(all ? config?.allBgColor : item.bgColor) : "",
            fg: limits.allowSocialIconColours ? sanitizeHex(all ? config?.allFgColor : item.fgColor) : "",
          },
        ];
      }),
    };
  }

  const salesAsOf = new Date().toISOString();
  let sales: PublicStallSale[] = [];
  if (stallHasFeature(planName, "stallSales")) {
    const { data: saleRows } = await admin
      .from("stall_sales")
      .select("id, percent_off, scope, product_ids, category_ids, starts_at, ends_at")
      .eq("store_id", storeId)
      .eq("is_active", true)
      .lte("starts_at", salesAsOf);
    sales = (saleRows ?? [])
      .filter((s) => !s.ends_at || new Date(s.ends_at as string).getTime() > Date.parse(salesAsOf))
      .map((s) => ({
        id: s.id as string,
        percentOff: Number(s.percent_off),
        scope: s.scope as PublicStallSale["scope"],
        productIds: (s.product_ids as string[] | null) ?? [],
        categoryIds: (s.category_ids as string[] | null) ?? [],
        startsAt: s.starts_at as string,
        endsAt: (s.ends_at as string | null) ?? null,
      }));
  }

  const trader = row.seller_type === "trader";
  const traderVerified = Boolean(row.trader_verified_at);
  const shipping = readStallShippingConfig(row.stall_shipping_config, text(row.country) || "GB");
  // While the stall's postage rule still applies, the pages quote it from the stall settings.
  const storeShipping = upgraded && !upgraded.stallPostage
    ? upgradedStallShipping(shipping, await loadShippingConfig(admin, storeId, shipping.countryCode))
    : null;
  const countryCode = shipping.countryCode;
  const currency = currencyForCountry(countryCode);
  // A store has no stall open/closed switch, so one left off before the upgrade closes nothing.
  const switchedOff = !upgraded && row.stall_open === false;
  const checkoutReady = Boolean(
    !switchedOff &&
      row.stripe_account_id &&
      (upgraded ? row.stripe_connected : row.stripe_payouts_enabled) &&
      (!trader || traderVerified)
  );
  const contact = (row.business_contact ?? null) as StallContact | null;
  return {
    open: !switchedOff && !isStallBlocked(row),
    location: stallLocationLabel(text(row.stall_location), text(row.country)),
    bio: text(row.stall_bio),
    trader,
    traderVerified,
    contact:
      trader && contact
        ? {
            businessName: text(contact.businessName),
            address: text(contact.address),
            email: text(contact.email),
            phone: text(contact.phone),
          }
        : null,
    socials,
    maxPinned: limits.maxPinnedItems,
    canHideBranding: limits.allowRemoveBranding,
    subdomain: text(row.subdomain),
    countryCode,
    currency,
    checkoutReady,
    shipping: storeShipping ?? (limits.freePostageRules ? shipping : { ...shipping, freeOverMinor: null }),
    freePostageRules: limits.freePostageRules,
    // Store checkout charges no Buyer Protection fee.
    buyerProtection: !upgraded && row.buyer_protection_enabled !== false,
    sales,
    // Every store plan has discount codes.
    discountCodes: Boolean(upgraded) || stallHasFeature(planName, "discountCodes"),
    salesAsOf,
    ...(upgraded ? { storeCheckout: { storeId } } : {}),
  };
}
