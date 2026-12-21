import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { formatStallMoney } from "@/lib/stalls/currencies";
import { getStallPlanTier } from "@/lib/stalls/plans";
import { getStallThemeStripePriceId } from "@/lib/stalls/stripePrices";
import {
  isVisibleInStallThemeShop,
  mergeStallThemeCatalog,
  resolveStallThemeAccess,
  STALL_THEME_GBP_PENCE,
  type StallThemeCatalogRow,
} from "@/lib/stalls/themeShop";
import { loadOwnedThemeCodes, stallCurrencyOf } from "@/lib/stalls/stallBilling";
import { billingErrorResponse, openBillingStall } from "@/lib/stalls/billingRoute";

type Props = { params: Promise<{ id: string }> };

/** What the seller sees in the theme shop: every stall theme, its state, and its price in their currency. */
export async function GET(_req: NextRequest, { params }: Props) {
  try {
    const { id } = await params;
    const opened = await openBillingStall(id);
    if ("error" in opened) return opened.error;
    const { access, store } = opened;
    const admin = access.admin;

    const [owned, catalogRows] = await Promise.all([
      loadOwnedThemeCodes(admin, id),
      admin.from("stall_theme_catalog").select("theme_code, price_tier, included_in_plus, pro_only"),
    ]);
    const catalog = mergeStallThemeCatalog((catalogRows.data ?? []) as StallThemeCatalogRow[]);
    const tier = getStallPlanTier(store.current_plan_name);
    const { currency } = stallCurrencyOf(store);
    const currentCode = ((store.branding as { themeCode?: string } | null)?.themeCode ?? null) as string | null;

    const prices = new Map<string, number | null>();
    for (const level of ["199", "299", "499"] as const) {
      if (currency === "GBP") {
        prices.set(level, STALL_THEME_GBP_PENCE[level]);
        continue;
      }
      const resolved = getStallThemeStripePriceId(level, currency);
      if (!resolved.priceId) {
        prices.set(level, null);
        continue;
      }
      try {
        const price = await stripe.prices.retrieve(resolved.priceId);
        prices.set(level, price.unit_amount ?? null);
      } catch {
        prices.set(level, null);
      }
    }

    const themes = Object.values(catalog)
      .filter((offer) => isVisibleInStallThemeShop(offer, id))
      .map((offer) => {
        const access = resolveStallThemeAccess({ tier, themeCode: offer.code, catalog, owned, currentCode, storeId: id });
      const minor = offer.priceTier ? prices.get(offer.priceTier) ?? null : null;
      return {
        code: offer.code,
        kind: offer.kind,
        state: access.state,
        allowed: access.allowed,
        freeOn: access.freeOn,
        owned: owned.has(offer.code),
        priceMinor: minor,
        // A level with no price id in this currency cannot be sold: the buy button stays off.
        buyable: access.state === "buy" && Boolean(offer.priceTier) && getStallThemeStripePriceId(offer.priceTier!, currency).priceId !== null,
        priceLabel: minor !== null ? formatStallMoney(minor, currency) : null,
      };
      });
    return NextResponse.json({ currency, tier, currentCode, themes });
  } catch (err) {
    return billingErrorResponse(err);
  }
}
