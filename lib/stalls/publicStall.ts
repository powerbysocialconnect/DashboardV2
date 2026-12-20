/**
 * What a buyer may see about a stall beyond the normal public store fields. Read on the server and
 * handed to the theme as `store.stall`; the plan name itself never reaches the browser.
 */
import { stallLocationLabel } from "@/lib/stalls/places/label";
import { STALL_FREE_SOCIAL_FALLBACK } from "./buttonTiers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { currencyForCountry, type StallCurrency } from "./currencies";
import { isStallBlocked } from "./moderation";
import { getStallPlanLimits } from "./plans";
import { readStallShippingConfig, type StallShippingConfig } from "./shipping";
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
  shipping: StallShippingConfig;
  /** Admin switch. false means no Buyer Protection fee and no Buyer Protection wording for this stall. */
  buyerProtection: boolean;
}

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

export async function loadPublicStall(admin: SupabaseClient, storeId: string): Promise<PublicStallInfo | null> {
  const { data: row } = await admin
    .from("stores")
    .select(
      "subdomain, country, current_plan_name, seller_type, business_contact, stall_open, stall_paused, stall_closed_at, stall_location, stall_bio, stall_social_config, stall_shipping_config, stripe_account_id, stripe_payouts_enabled, trader_verified_at, buyer_protection_enabled"
    )
    .eq("id", storeId)
    .maybeSingle();
  if (!row) return null;

  const limits = getStallPlanLimits(row.current_plan_name);
  const config = (row.stall_social_config ?? null) as Partial<StallSocialConfig> | null;
  const wanted = (config?.items ?? []).filter((i) => i && !i.hidden && text(i.handle));
  let socials: PublicStallInfo["socials"] = null;
  if (wanted.length > 0) {
    const { data: networks } = await admin
      .from("stall_social_networks")
      .select("slug, name, svg_markup, url_pattern")
      .eq("enabled", true)
      .in("slug", wanted.map((i) => i.slug));
    const bySlug = new Map((networks ?? []).map((n) => [n.slug as string, n]));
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

  const trader = row.seller_type === "trader";
  const traderVerified = Boolean(row.trader_verified_at);
  const shipping = readStallShippingConfig(row.stall_shipping_config, text(row.country) || "GB");
  const countryCode = shipping.countryCode;
  const currency = currencyForCountry(countryCode);
  const checkoutReady = Boolean(
    row.stall_open !== false &&
      row.stripe_account_id &&
      row.stripe_payouts_enabled &&
      (!trader || traderVerified)
  );
  const contact = (row.business_contact ?? null) as StallContact | null;
  return {
    open: row.stall_open !== false && !isStallBlocked(row),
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
    shipping,
    buyerProtection: row.buyer_protection_enabled !== false,
  };
}
