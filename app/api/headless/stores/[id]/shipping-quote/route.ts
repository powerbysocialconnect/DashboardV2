import { NextRequest } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/server";
import { handleHeadlessOptions, HEADLESS_NO_STORE_HEADER, headlessJson } from "@/lib/headless/http";
import { assertStorePublic } from "@/lib/headless/storeGate";
import { buildCheckoutLines, CHECKOUT_PRODUCT_SELECT } from "@/lib/commerce/checkoutLines";
import { lookupAndValidateDiscount } from "@/lib/discounts/validateDiscount";
import { discountAmount } from "@/lib/discounts/discountAmount";
import { loadShippingSetup } from "@/lib/shipping/loadShippingConfig";
import { stallPostageProfiles } from "@/lib/stalls/upgradedPostage";
import { defaultShippingCountry, postcodeCountries, quoteShipping, shippingCountries } from "@/lib/shipping/quote";
import { applyUpgradedOffer, applyUpgradedStallLines } from "@/lib/stalls/upgradedCheckout";
import { FREE_SHIPPING_COLUMNS, toFreeShippingRule, type FreeShippingRule } from "@/lib/discounts/freeShippingRule";

/**
 * POST { items, dest?: { country, postcode? }, discount_code? }
 * → { ok, options, freeShipping, countries, dest } or { ok: false, reason, message }.
 * Same engine as checkout, so the cart, the free-shipping bar and the charge agree.
 */

const BodySchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        variantId: z.string().uuid().optional().nullable(),
        quantity: z.number().int().min(1).max(99).optional().default(1),
        modifiers: z
          .array(z.object({ id: z.string().uuid(), value: z.union([z.string().max(1000), z.boolean()]) }))
          .max(30)
          .optional()
          .nullable(),
        offerToken: z.string().max(1000).optional().nullable(),
      })
    )
    .max(50),
  dest: z
    .object({ country: z.string().trim().length(2), postcode: z.string().trim().max(20).optional().nullable() })
    .optional()
    .nullable(),
  discount_code: z.string().trim().max(100).optional().nullable(),
});

const MESSAGES: Record<string, string> = {
  no_zone: "We don't ship to this address yet.",
  no_rate: "No delivery option fits this order. Please contact the store.",
  nothing_to_ship: "Nothing in your bag needs delivery.",
};

export async function OPTIONS(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  return handleHeadlessOptions(request, params.id);
}

export async function POST(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id: storeId } = await props.params;
  const gate = await assertStorePublic(request, storeId);
  if (!gate.ok) return gate.response;
  const corsHeaders = gate.corsHeaders;
  const reply = (body: unknown, status = 200) =>
    headlessJson(body, { status, cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders });

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return reply({ error: { code: "BAD_REQUEST", message: "Invalid JSON request body." } }, 400);
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) {
    return reply({ error: { code: "BAD_REQUEST", message: parsed.error.issues[0]?.message || "Invalid request." } }, 400);
  }
  const { items, dest, discount_code } = parsed.data;

  try {
    const admin = createAdminClient();
    const setup = await loadShippingSetup(admin, storeId);
    const { storeCountry } = setup;
    let profiles = setup.profiles;
    let countries = shippingCountries(profiles);
    const postcodeNeeded = postcodeCountries(profiles);
    const destination = dest ? { country: dest.country.toUpperCase(), postcode: dest.postcode ?? null } : { country: defaultShippingCountry(profiles, storeCountry) || "", postcode: null };

    if (items.length === 0) {
      return reply({ ok: true, options: [], freeShipping: null, countries, postcodeCountries: postcodeNeeded, dest: destination });
    }

    const productIds = Array.from(new Set(items.map((i) => i.productId)));
    const { data: rows, error } = await admin
      .from("products")
      .select(CHECKOUT_PRODUCT_SELECT)
      .in("id", productIds)
      .eq("store_id", storeId);
    if (error) throw new Error(error.message);

    const built = buildCheckoutLines(items, new Map((rows || []).map((p: any) => [p.id, p])), new Date(), {
      modifiers: "lenient",
    });
    if (!built.ok) {
      return reply({ error: { code: built.code, message: built.message } }, built.status);
    }

    const priced = await applyUpgradedStallLines(admin, storeId, built);
    if (!priced.ok) {
      return reply({ error: { code: priced.code, message: priced.message } }, priced.status);
    }
    built.lines = priced.lines;
    built.subtotal = priced.subtotal;

    // Postage is worked out on the price checkout will charge, an accepted offer included.
    const offered = await applyUpgradedOffer(admin, storeId, items, built);
    if (!offered.ok) {
      return reply({ error: { code: offered.code, message: offered.message } }, offered.status);
    }
    built.lines = offered.lines;
    built.subtotal = offered.subtotal;

    let off = 0;
    let freeShippingCoupon: FreeShippingRule | null = null;
    if (discount_code) {
      const result = await lookupAndValidateDiscount(admin, storeId, discount_code);
      if (result.valid && (!result.discount.min_order_amount || built.subtotal >= Number(result.discount.min_order_amount))) {
        const { data: d } = await admin.from("discounts").select(`${FREE_SHIPPING_COLUMNS}, percentage, amount`).eq("id", result.discount.id).single();
        freeShippingCoupon = toFreeShippingRule(d as any);
        off = discountAmount({ type: result.discount.type, value: result.discount.value, percentage: d?.percentage, amount: d?.amount }, built.subtotal);
      }
    }

    const stallProfiles = await stallPostageProfiles(admin, storeId, built.lines, Math.max(0, built.subtotal - off));
    if (stallProfiles) {
      profiles = stallProfiles;
      countries = shippingCountries(profiles);
    }

    const byId = new Map<string, any>((rows || []).map((p: any) => [p.id, p]));
    const quote = quoteShipping({
      lines: built.lines.map((l) => ({
        productId: l.productId,
        qty: l.quantity,
        unitPrice: l.unitAmount,
        weightKg: l.weightKg,
        requiresShipping: l.requiresShipping,
        profileId: byId.get(l.productId)?.shipping_profile_id ?? null,
      })),
      discountedSubtotal: Math.max(0, built.subtotal - off),
      dest: destination,
      profiles,
      freeShippingCoupon,
    });

    if (!quote.ok) {
      return reply({ ok: false, reason: quote.reason, message: MESSAGES[quote.reason], countries, postcodeCountries: postcodeNeeded, dest: destination });
    }
    return reply({
      ok: true,
      options: quote.options,
      freeShipping: quote.freeShipping,
      subtotal: built.subtotal,
      discount: off,
      countries,
      postcodeCountries: postcodeNeeded,
      dest: destination,
      storeCountry,
    });
  } catch (err) {
    console.error("[headless-shipping-quote]", err);
    return reply({ error: { code: "INTERNAL_SERVER_ERROR", message: "Could not calculate delivery." } }, 500);
  }
}
