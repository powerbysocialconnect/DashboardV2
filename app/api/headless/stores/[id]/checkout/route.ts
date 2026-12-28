import { NextRequest } from "next/server";
import { normalizeOrderNote } from "@/lib/orders/orderNote";
import crypto from "crypto";
import { z } from "zod";
import { stripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/server";
import { resolveSafeReturnUrl } from "@/lib/commerce/safeReturnUrl";
import { logStoreEvent } from "@/lib/commerce/logStoreEvent";
import { getStoreOrigin, getVerifiedStoreDomains } from "@/lib/stores/origin";
import {
  buildHeadlessCorsHeaders,
  handleHeadlessOptions,
  HEADLESS_NO_STORE_HEADER,
  headlessJson,
} from "@/lib/headless/http";
import { assertStoreCanSell } from "@/lib/headless/storeGate";
import { describeModifiers, encodeModifiersMetadata } from "@/lib/commerce/modifiers";
import { pickupMetadata, type PickupLocationRow } from "@/lib/shipping/pickup";
import { buildCheckoutLines, CHECKOUT_PRODUCT_SELECT } from "@/lib/commerce/checkoutLines";
import { shopperCheckoutError } from "@/lib/commerce/checkoutError";
import { toMinorUnits } from "@/lib/commerce/pricing";
import { lookupAndValidateDiscount } from "@/lib/discounts/validateDiscount";
import { evaluateCartDiscount, subtotalChanged, toCartPriceLines } from "@/lib/commerce/cartPrices";
import { discountAmount } from "@/lib/discounts/discountAmount";
import { loadShippingSetup } from "@/lib/shipping/loadShippingConfig";
import { stallPostageProfiles } from "@/lib/stalls/upgradedPostage";
import { resolveCheckoutShipping } from "@/lib/shipping/checkoutShipping";
import { applyUpgradedOffer, applyUpgradedStallLines, couponForUpgradedCode } from "@/lib/stalls/upgradedCheckout";
import { releaseReservedOffer, reserveAcceptedOffer } from "@/lib/stalls/offers";
import { DISCOUNT_OFFER_STACK_ERROR } from "@/lib/stalls/discounts";
import { FREE_SHIPPING_COLUMNS, toFreeShippingRule, type FreeShippingRule } from "@/lib/discounts/freeShippingRule";

export async function OPTIONS(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  return handleHeadlessOptions(request, params.id);
}

const CheckoutItemSchema = z.object({
  productId: z.string().uuid(),
  variantId: z.string().uuid().optional().nullable(),
  quantity: z.number().int().min(1).max(99).optional().default(1),
  modifiers: z
    .array(z.object({ id: z.string().uuid(), value: z.union([z.string().max(1000), z.boolean()]) }))
    .max(30)
    .optional()
    .nullable(),
  /** A price the seller accepted while this store was a stall. Checked on the server, used once. */
  offerToken: z.string().max(1000).optional().nullable(),
});

const CheckoutBodySchema = z.object({
  items: z.array(CheckoutItemSchema).min(1).max(50),
  success_url: z.string().optional(),
  cancel_url: z.string().optional(),
  discount_code: z.string().trim().max(100).optional().nullable(),
  customer_details: z
    .object({
      email: z.string().email().optional().or(z.literal("")),
      firstName: z.string().max(100).optional(),
      lastName: z.string().max(100).optional(),
      address: z.string().max(500).optional(),
      city: z.string().max(100).optional(),
      postcode: z.string().max(20).optional(),
      zip: z.string().max(20).optional(),
      country: z.string().max(2).optional(),
    })
    .optional(),
  /** Downloads only: the buyer gave up the 14-day cancellation right so the file can be sent at once. */
  digital_waiver_accepted: z.boolean().optional(),
  /** Destination used to quote shipping. Falls back to customer_details, then the store's default country. */
  shipping_address: z
    .object({
      country: z.string().trim().length(2),
      postcode: z.string().trim().max(20).optional().nullable(),
    })
    .optional()
    .nullable(),
  // uuid for shipping v2 / legacy methods; "legacy-free" for stores with no shipping set up.
  shipping_rate_id: z.string().trim().max(64).optional().nullable(),
  /** Shopper's cart note (delivery instructions, gift note). Cleaned and capped at 500 below. */
  order_note: z.string().max(5000).optional().nullable(),
  /**
   * Item subtotal the shopper was shown. Never used to charge: it is only compared with the
   * server's own subtotal, so a price that changed meanwhile stops the payment (409 PRICE_CHANGED).
   */
  expected_subtotal: z.number().min(0).max(100000000).optional().nullable(),
  /** Amount off the shopper was shown (0 when no code). Compared the same way, never used to charge. */
  expected_discount: z.number().min(0).max(100000000).optional().nullable(),
});

export async function POST(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const supabase = createAdminClient();
  const storeId = params.id;
  const gate = await assertStoreCanSell(request, storeId);
  if (!gate.ok) return gate.response;

  let corsHeaders = gate.corsHeaders;

  try {
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return headlessJson(
        { error: { code: "BAD_REQUEST", message: "Invalid JSON request body." } },
        { status: 400, cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
      );
    }

    const parsed = CheckoutBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      return headlessJson(
        {
          error: {
            code: "BAD_REQUEST",
            message: parsed.error.issues[0]?.message || "Invalid checkout payload.",
          },
        },
        { status: 400, cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
      );
    }

    const { items, success_url, cancel_url, discount_code, customer_details, shipping_rate_id, shipping_address, order_note, expected_subtotal, expected_discount, digital_waiver_accepted } =
      parsed.data;

    // 1. Fetch store, lifecycle status, origin fields, and Stripe Connect ID
    const { data: store, error: storeError } = await supabase
      .from("stores")
      .select(
        "stripe_account_id, name, currency, stripe_connected, is_disabled, public_status, public_notice_copy, subdomain, custom_storefront_url"
      )
      .eq("id", storeId)
      .single();

    if (storeError || !store) {
      return headlessJson(
        { error: "Store not found" },
        { status: 404, cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
      );
    }

    const { primaryDomain, domains: verifiedDomains } = await getVerifiedStoreDomains(supabase, storeId);
    corsHeaders = buildHeadlessCorsHeaders(request, store.custom_storefront_url, verifiedDomains);

    if (
      store.is_disabled ||
      store.public_status === "paused_full" ||
      store.public_status === "paused_checkout" ||
      store.public_status === "trashed"
    ) {
      return headlessJson(
        {
          error: {
            code: "STORE_CHECKOUT_DISABLED",
            message:
              store.public_notice_copy ||
              "Checkout is temporarily unavailable for this store.",
          },
        },
        { status: 403, cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
      );
    }

    if (!store.stripe_connected || !store.stripe_account_id) {
      return headlessJson(
        { error: "Store has not completed Stripe onboarding" },
        { status: 400, cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
      );
    }

    const currency = (store.currency || "GBP").toLowerCase();
    if (!/^[a-z]{3}$/.test(currency)) {
      return headlessJson(
        {
          error: {
            code: "STORE_CURRENCY_INVALID",
            message: "This store's currency is not configured.",
          },
        },
        { status: 409, cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
      );
    }

    // 3. Build line items on the server: price (incl. scheduled sales), availability and stock
    //    all come from the database via the shared commerce rules.
    const productIds = Array.from(new Set(items.map((i) => i.productId)));
    const { data: productRows, error: productsError } = await supabase
      .from("products")
      .select(CHECKOUT_PRODUCT_SELECT)
      .in("id", productIds)
      .eq("store_id", storeId);

    if (productsError) {
      console.error("[headless-checkout-products]", productsError);
      return headlessJson(
        { error: { code: "DATABASE_ERROR", message: "Could not load products for checkout." } },
        { status: 500, cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
      );
    }

    const built = buildCheckoutLines(
      items,
      new Map((productRows || []).map((p: any) => [p.id, p])),
      new Date()
    );
    if (!built.ok) {
      return headlessJson(
        { error: { code: built.code, message: built.message } },
        { status: built.status, cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
      );
    }

    const priced = await applyUpgradedStallLines(supabase, storeId, built);
    if (!priced.ok) {
      return headlessJson(
        { error: { code: priced.code, message: priced.message } },
        { status: priced.status, cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
      );
    }
    built.lines = priced.lines;
    built.subtotal = priced.subtotal;

    // Downloads keep the stall's rules: UK buyers and an agreed cancellation waiver.
    const downloadIds = new Set(priced.downloadIds);
    if (downloadIds.size > 0) {
      const claimed = (shipping_address?.country || customer_details?.country || "").toUpperCase();
      if (claimed && claimed !== "GB") {
        return headlessJson(
          { error: { code: "DOWNLOAD_UK_ONLY", message: "Downloads are available to UK buyers only." } },
          { status: 400, cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
        );
      }
      if (digital_waiver_accepted !== true) {
        return headlessJson(
          {
            error: {
              code: "DOWNLOAD_WAIVER_REQUIRED",
              message: "Please confirm that you waive your 14-day cancellation right once the digital download begins.",
            },
          },
          { status: 400, cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
        );
      }
    }

    const offered = await applyUpgradedOffer(supabase, storeId, items, built);
    if (!offered.ok) {
      return headlessJson(
        { error: { code: offered.code, message: offered.message } },
        { status: offered.status, cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
      );
    }
    built.lines = offered.lines;
    built.subtotal = offered.subtotal;
    const offer = offered.offer;
    if (offer && discount_code) {
      return headlessJson(
        { error: { code: "DISCOUNT_OFFER_NO_STACK", message: DISCOUNT_OFFER_STACK_ERROR } },
        { status: 400, cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
      );
    }

    // The shopper pays what they were shown: if a price moved since, nothing starts and the
    // page gets the current prices to show before they press pay again.
    // The amount off is compared too: the owner may change a code's rate while the page is open.
    const currentDiscount = discount_code ? await evaluateCartDiscount(supabase, storeId, discount_code, built.subtotal) : null;
    if (
      expected_subtotal != null &&
      (subtotalChanged(expected_subtotal, built.subtotal) ||
        (expected_discount != null && subtotalChanged(expected_discount, currentDiscount?.valid ? currentDiscount.amount : 0)))
    ) {
      const discount = currentDiscount;
      return headlessJson(
        {
          error: {
            code: "PRICE_CHANGED",
            message: "A price in your bag changed. Check the new total, then pay again.",
            lines: toCartPriceLines(built.lines),
            subtotal: built.subtotal,
            discount,
          },
        },
        { status: 409, cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
      );
    }

    const lineItems = built.lines.map((line) => ({
      price_data: {
        currency,
        product_data: {
          name: line.name,
          ...(line.modifiers.length ? { description: describeModifiers(line.modifiers).slice(0, 1000) } : {}),
          images: line.image && /^https:\/\//i.test(line.image) ? [line.image] : [],
          metadata: {
            supabase_product_id: line.productId,
            supabase_variant_id: line.variantId || "",
            ...(downloadIds.has(line.productId) ? { digital: "true" } : {}),
            ...encodeModifiersMetadata(line.modifiers),
          },
        },
        unit_amount: toMinorUnits(line.unitAmount),
      },
      quantity: line.quantity,
    }));

    // 4. Discount: validated on the server (active, dates, usage, minimum).
    let couponId: string | null = null;
    let discountOff = 0;
    let freeShippingCoupon: FreeShippingRule | null = null;

    if (discount_code) {
      const result = await lookupAndValidateDiscount(supabase, storeId, discount_code);
      if (!result.valid) {
        return headlessJson(
          { error: { code: "INVALID_DISCOUNT_CODE", message: result.message } },
          { status: 400, cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
        );
      }
      const { data: discountRow } = await supabase
        .from("discounts")
        .select(`stripe_coupon_id, ${FREE_SHIPPING_COLUMNS}, percentage, amount`)
        .eq("id", result.discount.id)
        .single();
      if (result.discount.min_order_amount && built.subtotal < Number(result.discount.min_order_amount)) {
        return headlessJson(
          {
            error: {
              code: "DISCOUNT_MIN_AMOUNT_NOT_MET",
              message: `Discount code requires a minimum order of ${result.discount.min_order_amount}`,
            },
          },
          { status: 400, cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
        );
      }
      couponId = discountRow?.stripe_coupon_id ?? null;
      freeShippingCoupon = toFreeShippingRule(discountRow as any);
      discountOff = discountAmount(
        { type: result.discount.type, value: result.discount.value, percentage: discountRow?.percentage, amount: discountRow?.amount },
        built.subtotal
      );
      if (!couponId && discountOff > 0) {
        couponId = await couponForUpgradedCode(supabase, stripe, {
          storeId,
          discountId: result.discount.id,
          type: result.discount.type,
          value: Number(result.discount.value),
          currency,
          stripeAccount: store.stripe_account_id,
        });
      }
      if (!couponId && discountOff > 0) {
        // A code with no Stripe coupon would be shown to the shopper but not applied by Stripe.
        console.error("[headless-checkout] discount has no stripe_coupon_id", { storeId, discountId: result.discount.id });
        return headlessJson(
          { error: { code: "INVALID_DISCOUNT_CODE", message: "This discount code can't be used right now." } },
          { status: 400, cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
        );
      }
    }

    // 4b. Shipping: quoted on the server from the store's zones and rates (after discounts).
    const setup = await loadShippingSetup(supabase, storeId);
    const { storeCountry } = setup;
    const profiles =
      (await stallPostageProfiles(supabase, storeId, built.lines, Math.max(0, built.subtotal - discountOff))) ?? setup.profiles;
    const productById = new Map<string, any>((productRows || []).map((p: any) => [p.id, p]));
    const shipping = resolveCheckoutShipping({
      lines: built.lines.map((l) => ({
        productId: l.productId,
        qty: l.quantity,
        unitPrice: l.unitAmount,
        weightKg: l.weightKg,
        requiresShipping: l.requiresShipping,
        profileId: productById.get(l.productId)?.shipping_profile_id ?? null,
      })),
      discountedSubtotal: Math.max(0, built.subtotal - discountOff),
      // A bag with a download is for UK buyers only, so delivery is quoted and locked to the UK: nobody
      // pays from abroad and waits for a refund.
      dest:
        downloadIds.size > 0
          ? { country: "GB", postcode: shipping_address?.postcode || customer_details?.postcode || customer_details?.zip || null }
          : shipping_address ?? {
              country: customer_details?.country,
              postcode: customer_details?.postcode || customer_details?.zip || null,
            },
      profiles,
      freeShippingCoupon,
      requestedRateId: shipping_rate_id,
      storeCountry,
    });
    if (!shipping.ok) {
      if (downloadIds.size > 0 && shipping.code === "NO_SHIPPING_ZONE") {
        return headlessJson(
          { error: { code: "DOWNLOAD_UK_ONLY", message: "Downloads are available to UK buyers only, and this store doesn't deliver to the UK. Remove the download to order the rest." } },
          { status: 400, cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
        );
      }
      return headlessJson(
        { error: { code: shipping.code, message: shipping.message } },
        { status: shipping.status, cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
      );
    }
    // Pickup: the chosen location (same store, active) travels with the session.
    let pickupLocation: PickupLocationRow | null = null;
    if (shipping.option?.kind === "pickup" && shipping.option.pickupLocationId) {
      const { data: loc } = await supabase
        .from("pickup_locations")
        .select("id, name, address, instructions")
        .eq("id", shipping.option.pickupLocationId)
        .eq("store_id", storeId)
        .eq("active", true)
        .maybeSingle();
      pickupLocation = (loc as PickupLocationRow | null) ?? null;
    }

    // Kept on the session for the order emails; orders have no column for these.
    const shippingChoice: Record<string, string> = shipping.option
      ? {
          shipping_method: shipping.option.name.slice(0, 500),
          delivery_estimate: String(shipping.option.estimatedDays || "").slice(0, 500),
          shipping_rate_id: shipping.option.rateId.slice(0, 64),
          // Plain name and kind so the order can show what the shopper chose (pickup flag comes from the rate, not the name).
          delivery_name: shipping.option.name.slice(0, 200),
          delivery_kind: shipping.option.kind === "pickup" ? "pickup" : "shipping",
          // What the price was quoted for, so the webhook can notice a different postcode typed on Stripe.
          ...(shipping.collectShippingAddress && shipping.quotedDest
            ? { quoted_country: shipping.quotedDest.country, quoted_postcode: (shipping.quotedDest.postcode || "").slice(0, 20) }
            : {}),
          ...pickupMetadata(shipping.option.name, pickupLocation),
        }
      : {};

    // 5. Validate return URLs against the store's own origins
    const storeOriginInput = {
      ...store,
      verified_domains: primaryDomain
        ? [primaryDomain, ...verifiedDomains.filter((d) => d !== primaryDomain)]
        : verifiedDomains,
    };
    const primaryOrigin = getStoreOrigin({ subdomain: store.subdomain, primaryDomain });
    const safeSuccess = resolveSafeReturnUrl(
      success_url,
      storeOriginInput,
      primaryOrigin,
      "/success?session_id={CHECKOUT_SESSION_ID}",
      { requireSessionIdPlaceholder: true }
    );
    const safeCancel = resolveSafeReturnUrl(
      cancel_url,
      storeOriginInput,
      primaryOrigin,
      "/cart"
    );

    if (safeSuccess.rejected || safeCancel.rejected) {
      await logStoreEvent(supabase, {
        store_id: storeId,
        source: "system",
        event_type: "checkout.return_url_rejected",
        event_status: "failed",
        payload: {
          rejected_success_url: safeSuccess.rejected ? success_url : null,
          rejected_cancel_url: safeCancel.rejected ? cancel_url : null,
        },
      });
    }

    // 6. Create Stripe Checkout Session
    const checkoutRef = crypto.randomUUID();
    const sessionParams: any = {
      payment_method_types: ["card"],
      line_items: lineItems,
      mode: "payment",
      discounts: couponId ? [{ coupon: couponId }] : undefined,
      customer_email: customer_details?.email || undefined,
      success_url: safeSuccess.url,
      cancel_url: safeCancel.url,
      metadata: {
        store_id: storeId,
        headless: "true",
        type: "store_order",
        checkout_ref: checkoutRef,
        discount_code: discount_code || "",
        customer_name: `${customer_details?.firstName || ""} ${customer_details?.lastName || ""}`.trim(),
        customer_address: customer_details?.address || "",
        ...(normalizeOrderNote(order_note) ? { order_note: normalizeOrderNote(order_note) } : {}),
        ...shippingChoice,
      },
    };

    if (shipping.option) {
      if (shipping.collectShippingAddress) {
        sessionParams.shipping_address_collection = { allowed_countries: shipping.allowedCountries };
      } else {
        sessionParams.billing_address_collection = "required";
      }
      sessionParams.shipping_options = [
        {
          shipping_rate_data: {
            display_name: shipping.option.name,
            type: "fixed_amount" as const,
            fixed_amount: { amount: toMinorUnits(shipping.option.amount), currency },
          },
        },
      ];
    } else {
      sessionParams.billing_address_collection = "required";
    }

    if (downloadIds.size > 0) {
      sessionParams.billing_address_collection = "required";
      sessionParams.metadata.digital_waiver_at = new Date().toISOString();
    }

    if (offer) {
      // Only the buyer who made the offer: Stripe shows their email and does not let it be changed.
      if (offer.buyerEmail) sessionParams.customer_email = offer.buyerEmail;
      // Shorter than the reservation, so a late payment can't use an offer that was let go.
      sessionParams.expires_at = Math.floor(Date.now() / 1000) + 45 * 60;
      sessionParams.metadata.offer_id = offer.offerId;
      sessionParams.metadata.offer_item_id = offer.itemId;
      const reserved = await reserveAcceptedOffer(supabase, {
        offerId: offer.offerId,
        storeId,
        itemId: offer.itemId,
        orderId: checkoutRef,
      });
      if (!reserved) {
        return headlessJson(
          { error: { code: "OFFER_UNAVAILABLE", message: "This accepted offer is already in a checkout or has expired. Try again in an hour." } },
          { status: 409, cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
        );
      }
    }

    let session;
    try {
      session = await stripe.checkout.sessions.create(sessionParams, {
        stripeAccount: store.stripe_account_id,
        idempotencyKey: checkoutRef,
      });
    } catch (err) {
      if (offer) await releaseReservedOffer(supabase, { offerId: offer.offerId, storeId, orderId: checkoutRef }).catch(() => {});
      throw err;
    }

    return headlessJson(
      { url: session.url },
      { cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
    );
  } catch (err: any) {
    // Keep the provider/server detail in the logs; shoppers only get a safe message.
    console.error("[headless-checkout-error]", err);
    return headlessJson(
      { error: shopperCheckoutError(err) },
      { status: 500, cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
    );
  }
}
