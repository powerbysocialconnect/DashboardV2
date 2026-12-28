import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import {
  buildStallCheckoutBranding,
  createStallCheckoutSession,
  type StallCheckoutSessionCreateParams,
} from "@/lib/stalls/checkoutBranding";
import { currencyForCountry, isEuCountry, isLaunchCountryEnabled } from "@/lib/stalls/currencies";
import {
  aggregateCheckoutQuantities,
  deriveOrderBuyerToken,
  generateBuyerAccessToken,
  isStallBlocked,
  stockKey,
  storeOrderBuyerToken,
} from "@/lib/stalls/money";
import { getVerifiedStoreDomains } from "@/lib/stores/origin";
import { isLocalDevHost, isPlatformControlPlaneHost, isPlatformDomainHost } from "@/lib/stores/routing";
import {
  getAcceptedOfferByToken,
  releaseReservedOffer,
  reserveAcceptedOffer,
  resolveOfferLinePricing,
} from "@/lib/stalls/offers";
import { getStallPlanLimits, isStallStore } from "@/lib/stalls/plans";
import {
  allocateDiscountToStripeLines,
  DISCOUNT_OFFER_STACK_ERROR,
  evaluateStallDiscount,
  lookupStallDiscount,
  normalizeStallDiscountCode,
  publicStallDiscountFailure,
  STALL_DISCOUNT_BELOW_MINIMUM_ERROR,
  stripeMinimumChargeMinor,
  releaseStallDiscountSlot,
  reserveStallDiscountSlot,
  resolveStallSaleUnitMinor,
  type StallSaleRow,
} from "@/lib/stalls/discounts";
import {
  buyerProtectionStripeLines,
  calculateStallOrderTotals,
  poundsToPence,
} from "@/lib/stalls/pricing";
import { checkStallRateLimit, extractClientIp } from "@/lib/stalls/rateLimit";
import {
  chooseStallService,
  stallPostageMinor,
  isDomesticShippingAllowed,
  readStallShippingConfig,
  resolveShippingCaps,
  type ShippingCapOverride,
} from "@/lib/stalls/shipping";
import { getStallBuyer } from "@/lib/stalls/buyer";
import { checkStallSelfBuy, isAuthLookupServerFailure } from "@/lib/stalls/selfBuy";
import { resolveStallLineVariant, STALL_VARIANT_SELECT, type StallLineVariant } from "@/lib/stalls/variants";
import { DEMO_ITEM_ERROR_CODE, DEMO_ITEM_PURCHASE_ERROR } from "@/lib/commerce/demoGuard";

interface CheckoutItemInput {
  productId: string;
  /** The Colour / Size combination, for an item that has them. */
  variantId?: string;
  quantity: number;
  size?: string;
  colour?: string;
  offerToken?: string;
}

/**
 * POST /api/stalls/[subdomain]/checkout
 * Separate charges & transfers: buyer pays into PixeoCommerce's platform balance.
 * Payout is held until "All good", expected delivery + 7 days (tracked and untracked), or 7 days after payment (digital).
 */
export async function POST(req: NextRequest, props: { params: Promise<{ subdomain: string }> }) {
  const { subdomain } = await props.params;
  const admin = createAdminClient();

  // Should-Fix (g) & (b): DB-backed rate limit on checkout (fails closed in production)
  const allowed = await checkStallRateLimit(
    admin,
    `checkout:${extractClientIp(req)}:${subdomain.toLowerCase()}`,
    20,
    300,
    { failClosedInProd: true }
  );
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many checkout attempts. Please wait a moment and try again." },
      { status: 429 }
    );
  }

  const { data: store } = await admin
    .from("stores")
    .select("*")
    .eq("subdomain", subdomain)
    .maybeSingle();

  if (!store || !isStallStore(store)) {
    return NextResponse.json({ error: "Stall not found." }, { status: 404 });
  }
  if (isStallBlocked(store as { stall_closed_at?: string | null; stall_paused?: boolean | null })) {
    return NextResponse.json(
      { error: "This stall isn't taking orders right now" },
      { status: 403 }
    );
  }
  if (store.stall_open === false) {
    return NextResponse.json({ error: "This stall is currently closed." }, { status: 400 });
  }
  const body = (await req.json().catch(() => ({}))) as {
    items?: CheckoutItemInput[];
    shippingServiceId?: string;
    buyerCountry?: string;
    buyerState?: string;
    buyerEmail?: string;
    digitalWaiverAccepted?: boolean;
    discountCode?: string;
  };

  // A bag with a sample item says so first: finishing payouts or verification would not make it buyable.
  const payoutsReady = Boolean(store.stripe_account_id && store.stripe_payouts_enabled && store.stripe_charges_enabled);
  const traderReady = store.seller_type !== "trader" || Boolean(store.trader_verified_at);
  if (!payoutsReady || !traderReady) {
    const ids = [...new Set((Array.isArray(body.items) ? body.items : []).map((i) => String(i?.productId ?? "").split("|")[0]).filter(Boolean))].slice(0, 50);
    if (ids.length > 0) {
      const { data: samples } = await admin
        .from("products")
        .select("id")
        .eq("store_id", store.id)
        .eq("is_demo", true)
        .in("id", ids);
      if (samples?.length) {
        return NextResponse.json({ error: DEMO_ITEM_PURCHASE_ERROR, code: DEMO_ITEM_ERROR_CODE }, { status: 400 });
      }
    }
  }
  if (!payoutsReady) {
    return NextResponse.json(
      { error: "This seller has not finished setting up payouts yet." },
      { status: 400 }
    );
  }
  if (!traderReady) {
    return NextResponse.json(
      { error: "This business seller is still completing verification before checkout opens." },
      { status: 400 }
    );
  }

  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (rawItems.length === 0 || rawItems.length > 30) {
    return NextResponse.json({ error: "Your cart is empty." }, { status: 400 });
  }

  // Resolve server-side authenticated identity early so a signed-in owner/co-owner is refused
  // immediately. Always check both the stall buyer cookie and any sb- dashboard session (even when
  // a stall buyer cookie for another account is present), failing closed on real lookup outages
  // while allowing expired, missing, or invalid sessions to continue as guests.
  let buyer: Awaited<ReturnType<typeof getStallBuyer>> = null;
  try {
    buyer = await getStallBuyer(admin, req, store.id);
  } catch (err) {
    console.error("[stall-checkout] Buyer sign-in lookup failed:", err);
    return NextResponse.json(
      { error: "Could not verify checkout right now. Please try again shortly.", code: "CHECKOUT_UNAVAILABLE" },
      { status: 503 }
    );
  }

  let sessionUser: { id: string; email: string | null } | null = null;
  if (req.cookies.getAll().some((c) => c.name.startsWith("sb-"))) {
    try {
      const supabase = await createServerSupabaseClient();
      const authRes = await supabase.auth.getUser();
      if (authRes?.error) {
        if (isAuthLookupServerFailure(authRes.error)) {
          console.error("[stall-checkout] Dashboard session lookup failed:", authRes.error.message);
          return NextResponse.json(
            { error: "Could not verify checkout right now. Please try again shortly.", code: "CHECKOUT_UNAVAILABLE" },
            { status: 503 }
          );
        }
      } else if (authRes?.data?.user) {
        sessionUser = { id: authRes.data.user.id, email: authRes.data.user.email ?? null };
      }
    } catch (err) {
      console.error("[stall-checkout] Dashboard session lookup threw:", err);
      return NextResponse.json(
        { error: "Could not verify checkout right now. Please try again shortly.", code: "CHECKOUT_UNAVAILABLE" },
        { status: 503 }
      );
    }
  }

  const signedInSelfBuy = await checkStallSelfBuy(admin, {
    storeId: store.id,
    ownerId: store.owner_id,
    buyerUserIds: [buyer?.userId, sessionUser?.id],
    signedInEmails: [buyer?.email, sessionUser?.email],
  });
  if (signedInSelfBuy.blocked) {
    return NextResponse.json(
      { error: signedInSelfBuy.error, code: signedInSelfBuy.code },
      { status: signedInSelfBuy.status }
    );
  }

  const shippingConfig = readStallShippingConfig(store.stall_shipping_config, store.country || "GB");
  const sellerCountry = shippingConfig.countryCode;
  if (!isLaunchCountryEnabled(sellerCountry)) {
    return NextResponse.json({ error: "Checkout is not available in this country yet." }, { status: 400 });
  }
  const currency = currencyForCountry(sellerCountry);
  const buyerCountry = (body.buyerCountry || sellerCountry).trim().toUpperCase();
  const buyerState =
    buyerCountry === "US" && typeof body.buyerState === "string"
      ? body.buyerState.trim().toUpperCase().slice(0, 2)
      : null;

  const productIds = [...new Set(rawItems.map((i) => i.productId).filter(Boolean))];
  const limits = getStallPlanLimits(store.current_plan_name);
  const [{ data: products }, { data: activeSaleRows }] = await Promise.all([
    admin
      .from("products")
      .select(
        `id, name, price, compare_at_price, category_id, stock, status, item_type, one_of_one, postage_price, postage_service, free_postage, image_url, digital_file_path, is_demo, ${STALL_VARIANT_SELECT}`
      )
      .eq("store_id", store.id)
      .in("id", productIds),
    limits.stallSales
      ? admin
          .from("stall_sales")
          .select(
            "id, store_id, name, percent_off, scope, product_ids, category_ids, starts_at, ends_at, is_active"
          )
          .eq("store_id", store.id)
          .eq("is_active", true)
      : Promise.resolve({ data: [] as StallSaleRow[] }),
  ]);

  interface CheckoutProductRow {
    id: string;
    name: string;
    price: number;
    compare_at_price: number | null;
    category_id: string | null;
    stock: number | null;
    status: string | null;
    item_type: string | null;
    one_of_one: boolean | null;
    postage_price: number | null;
    postage_service: string | null;
    free_postage: boolean | null;
    image_url: string | null;
    digital_file_path: string | null;
    is_demo?: boolean | null;
  }
  const byId = new Map<string, CheckoutProductRow>(
    ((products ?? []) as unknown as CheckoutProductRow[]).map((p) => [p.id, p])
  );
  const activeSales = (activeSaleRows ?? []) as StallSaleRow[];

  // Each line names the exact variant. Its price and stock come from the database, and a variant of another item
  // (or one the seller removed) is refused.
  type CheckoutLine = {
    item: CheckoutItemInput;
    product: CheckoutProductRow;
    variant: Extract<StallLineVariant, { ok: true }>;
    /** An offer line is always one item, also when the offer turns out to be used or expired. */
    quantity: number;
  };
  const lines: CheckoutLine[] = [];
  for (const item of rawItems) {
    const product = byId.get(item.productId);
    if (!product || product.status !== "active") {
      return NextResponse.json({ error: "One of the items in your cart is no longer available." }, { status: 400 });
    }
    if (product.is_demo === true) {
      return NextResponse.json({ error: DEMO_ITEM_PURCHASE_ERROR, code: DEMO_ITEM_ERROR_CODE }, { status: 400 });
    }
    const variant = resolveStallLineVariant(product, item.variantId);
    if (!variant.ok) {
      return NextResponse.json({ error: variant.error, code: variant.code }, { status: 400 });
    }
    lines.push({
      item,
      product,
      variant,
      quantity: item.offerToken ? 1 : Math.max(1, Math.floor(Number(item.quantity || 1))),
    });
  }

  // Must-Fix 6: Aggregate duplicate lines of the same item and variant before stock validation.
  const aggregatedQty = aggregateCheckoutQuantities(
    lines.map((l) => ({ productId: l.product.id, variantId: l.variant.variantId, quantity: l.quantity }))
  );
  for (const { product, variant } of lines) {
    // An item without variants and without a stock number has none to sell here, as before.
    const stock = variant.variantId ? variant.stock : Number(product.stock ?? 0);
    const maxStock = product.one_of_one ? Math.min(1, stock) : stock;
    if ((aggregatedQty.get(stockKey(product.id, variant.variantId)) ?? 0) > maxStock) {
      const name = variant.label ? `${product.name} (${variant.label})` : product.name;
      return NextResponse.json(
        { error: maxStock > 0 ? `Only ${maxStock} left of "${name}".` : `"${name}" is sold out.` },
        { status: 400 }
      );
    }
  }

  let hasDigital = false;
  let hasPhysical = false;
  let acceptedOffer: { offerId: string; itemId: string; buyerEmail: string | null } | null = null;
  let appliedSaleId: string | null = null;
  const offerWarnings: string[] = [];
  const resolvedLines: Array<{
    productId: string;
    variantId: string | null;
    variantLabel: string;
    name: string;
    quantity: number;
    unitMinor: number;
    postageMinor: number;
    digital: boolean;
    freePostage: boolean;
    imageUrl: string | null;
    meta: string;
  }> = [];

  for (const { item, product, variant, quantity } of lines) {
    let qty = quantity;
    const isDigital = product.item_type === "digital";
    if (isDigital) {
      if (!limits.allowDigitalDownloads) {
        return NextResponse.json({ error: "Digital downloads require Stall Pro." }, { status: 400 });
      }
      hasDigital = true;
    } else {
      hasPhysical = true;
    }

    const saleResolved = resolveStallSaleUnitMinor({
      planName: store.current_plan_name,
      productId: product.id,
      categoryId: product.category_id,
      priceMinor: variant.priceMinor,
      compareAtMinor: variant.compareAtMinor,
      sales: activeSales,
    });
    let unitMinor = saleResolved.unitMinor;
    if (saleResolved.appliedSaleId && !appliedSaleId) {
      appliedSaleId = saleResolved.appliedSaleId;
    }
    if (typeof item.offerToken === "string" && item.offerToken.trim()) {
      const offer = await getAcceptedOfferByToken(admin, {
        storeId: store.id,
        itemId: product.id,
        token: item.offerToken.trim(),
      });
      // The seller agreed a price for one variant. It never carries over to another one.
      const matchesScope =
        offer !== null &&
        offer.storeId === store.id &&
        offer.itemId === product.id &&
        offer.variantId === variant.variantId;
      const notExpired = offer !== null && new Date(offer.expiresAt).getTime() > Date.now();
      if (offer && matchesScope && notExpired && offer.pricePence > 0) {
        // An order holds and uses up one offer, so a second offer line would be sold cheap without being counted.
        if (acceptedOffer) {
          return NextResponse.json(
            { error: "You can use one accepted offer per order. Remove one of them and check out again.", code: "ONE_OFFER_PER_ORDER" },
            { status: 400 }
          );
        }
        const applied = resolveOfferLinePricing(unitMinor, offer.pricePence);
        unitMinor = applied.unitMinor;
        qty = applied.quantity; // Accepted offer price applies to quantity 1 at min(offer, current item price).
        acceptedOffer = { offerId: offer.offerId, itemId: product.id, buyerEmail: offer.buyerEmail };
      } else {
        offerWarnings.push(
          `Your accepted offer for "${product.name}" has expired or is no longer valid — normal item price applied.`
        );
      }
    }

    resolvedLines.push({
      productId: product.id,
      variantId: variant.variantId,
      variantLabel: variant.label,
      name: product.name,
      quantity: qty,
      unitMinor,
      postageMinor: isDigital ? 0 : poundsToPence(Number(product.postage_price ?? 0)),
      digital: isDigital,
      freePostage: limits.freePostageRules && !isDigital && product.free_postage === true,
      imageUrl: variant.image ?? product.image_url ?? null,
      meta: variant.label || [item.size ? `Size ${item.size}` : "", item.colour || ""].filter(Boolean).join(" · "),
    });
  }

  // Digital downloads: UK buyers only at launch + required 14-day cancellation waiver.
  if (hasDigital) {
    if (buyerCountry !== "GB") {
      return NextResponse.json(
        { error: "Digital downloads on Stalls are available to UK buyers only at launch." },
        { status: 400 }
      );
    }
    if (body.digitalWaiverAccepted !== true) {
      return NextResponse.json(
        {
          error:
            "Please confirm that you waive your 14-day cancellation right once the digital download begins.",
        },
        { status: 400 }
      );
    }
  }

  // Physical items: domestic shipping only at launch.
  if (hasPhysical && !isDomesticShippingAllowed(sellerCountry, buyerCountry)) {
    return NextResponse.json(
      { error: `This stall currently ships within ${sellerCountry} only.` },
      { status: 400 }
    );
  }

  const itemSubtotalMinor = resolvedLines.reduce((sum, l) => sum + l.unitMinor * l.quantity, 0);

  // Server-side Pro discount code validation (never stacks with accepted offers; never trusts client totals).
  const requestedDiscountCode = normalizeStallDiscountCode(body.discountCode);
  let appliedDiscount: { id: string; code: string; discountMinor: number } | null = null;
  if (requestedDiscountCode) {
    const hasAnyOfferToken =
      acceptedOffer !== null ||
      rawItems.some((i) => typeof i.offerToken === "string" && i.offerToken.trim().length > 0);
    if (hasAnyOfferToken) {
      return NextResponse.json(
        { error: DISCOUNT_OFFER_STACK_ERROR, code: "DISCOUNT_OFFER_NO_STACK" },
        { status: 400 }
      );
    }
    const { discount, activeReservedCount } = await lookupStallDiscount(
      admin,
      store.id,
      requestedDiscountCode
    );
    const evalRes = evaluateStallDiscount({
      planName: store.current_plan_name,
      discount,
      itemSubtotalMinor,
      activeReservedCount,
    });
    if (!evalRes.valid) {
      const failure = publicStallDiscountFailure(evalRes);
      return NextResponse.json({ error: failure.error, code: failure.reason }, { status: 400 });
    }
    appliedDiscount = {
      id: evalRes.discount.id,
      code: evalRes.discount.code,
      discountMinor: evalRes.discountMinor,
    };
  }

  // Should-Fix (d): Load admin cap overrides and re-clamp postage (both service & fallback) to hard cap.
  const { data: capRows } = await admin
    .from("stall_shipping_cap_overrides")
    .select("country_code, carrier_name, service_name, soft_cap_minor, hard_cap_minor")
    .eq("country_code", sellerCountry);
  const capOverrides: ShippingCapOverride[] = (
    (capRows ?? []) as Array<{
      country_code: string;
      carrier_name: string;
      service_name: string;
      soft_cap_minor: number;
      hard_cap_minor: number;
    }>
  ).map((r) => ({
    countryCode: r.country_code,
    carrierName: r.carrier_name,
    serviceName: r.service_name,
    softCapMinor: r.soft_cap_minor,
    hardCapMinor: r.hard_cap_minor,
  }));

  // The same sum the bag shows: saved prices, the seller's rules and the real discount. Only physical items count
  // towards the spend rule. With no saved services it is the highest postage of the items that are not free.
  const postageOrder = {
    lines: resolvedLines.map((l) => ({ ...l, priceMinor: l.unitMinor * l.quantity })),
    services: shippingConfig.services,
    subtotalMinor: itemSubtotalMinor - (appliedDiscount?.discountMinor ?? 0),
    freeOverMinor: limits.freePostageRules ? shippingConfig.freeOverMinor : null,
  };
  const selectedService = chooseStallService(postageOrder, body.shippingServiceId);

  let postageMinor = 0;
  let shippingServiceName: string | null = null;
  let shippingSpeed: "Standard" | "Express" | null = null;
  let shippingTracked = true;

  if (hasPhysical) {
    const rawPostage = stallPostageMinor({ ...postageOrder, service: selectedService });
    if (selectedService) {
      const caps = resolveShippingCaps(
        sellerCountry,
        selectedService.carrierName,
        selectedService.serviceName,
        selectedService.speed,
        capOverrides
      );
      postageMinor = Math.min(rawPostage, caps.hardCapMinor);
      shippingServiceName = `${selectedService.carrierName} — ${selectedService.serviceName}`;
      shippingSpeed = selectedService.speed;
      shippingTracked = selectedService.tracked;
    } else {
      // No carrier list saved yet: clamped to the Standard hard cap.
      const fallbackCaps = resolveShippingCaps(
        sellerCountry,
        "Other",
        "Standard domestic postage",
        "Standard",
        capOverrides
      );
      postageMinor = Math.min(rawPostage, fallbackCaps.hardCapMinor);
      shippingServiceName = "Standard domestic postage";
      shippingSpeed = "Standard";
      shippingTracked = true;
    }
  }

  const buyerProtectionOn = store.buyer_protection_enabled !== false;
  const totals = calculateStallOrderTotals(
    resolvedLines.map((l) => ({ pricePence: l.unitMinor, quantity: l.quantity })),
    postageMinor,
    currency,
    // Always read from the database here. A cart built before an admin switched this stall is
    // simply recomputed with the current setting; client totals are display only.
    buyerProtectionOn,
    appliedDiscount?.discountMinor ?? 0
  );

  // Stripe Checkout refuses a payment below its minimum (e.g. a 100% code with free postage and
  // Buyer Protection off). Refuse before reserving the code so nothing is held.
  if (appliedDiscount && totals.totalPence < stripeMinimumChargeMinor(currency)) {
    return NextResponse.json(
      { error: STALL_DISCOUNT_BELOW_MINIMUM_ERROR, code: "DISCOUNT_BELOW_MINIMUM_CHARGE" },
      { status: 400 }
    );
  }

  // Run guest-only and accepted-offer email checks after items/shipping/discounts are validated
  // (so made-up product IDs cannot be used to probe emails), and before any order, hold, or Stripe session.
  const guestEmailsToCheck = [
    typeof body.buyerEmail === "string" ? body.buyerEmail : null,
    acceptedOffer?.buyerEmail ?? null,
  ];
  if (guestEmailsToCheck.some((e) => Boolean(e && e.trim()))) {
    const guestSelfBuy = await checkStallSelfBuy(admin, {
      storeId: store.id,
      ownerId: store.owner_id,
      buyerEmails: guestEmailsToCheck,
    });
    if (guestSelfBuy.blocked) {
      return NextResponse.json(
        { error: guestSelfBuy.error, code: guestSelfBuy.code },
        { status: guestSelfBuy.status }
      );
    }
  }

  const now = new Date().toISOString();

  const { data: order, error: orderError } = await admin
    .from("orders")
    .insert({
      store_id: store.id,
      status: "pending",
      payment_status: "pending",
      total: totals.totalPence / 100,
      subtotal: totals.discountedSubtotalPence / 100,
      discount_amount: totals.discountPence / 100,
      discount_minor: totals.discountPence,
      stall_discount_id: appliedDiscount?.id ?? null,
      discount_code: appliedDiscount?.code ?? null,
      stall_sale_id: appliedSaleId,
      shipping_cost: totals.postagePence / 100,
      currency,
      products: resolvedLines.map((l) => ({
        product_id: l.productId,
        ...(l.variantId ? { variant_id: l.variantId, variant_label: l.variantLabel } : {}),
        name: l.name,
        quantity: l.quantity,
        price: l.unitMinor / 100,
        digital: l.digital,
        meta: l.meta,
        image_url: l.imageUrl,
      })),
      is_stall_order: true,
      seller_type_at_purchase: store.seller_type === "trader" ? "trader" : "private",
      ...(buyer ? { buyer_user_id: buyer.userId } : {}),
      buyer_protection_fee_minor: totals.buyerProtectionPence,
      seller_payout_minor: totals.sellerReceivesPence,
      buyer_country: buyerCountry,
      buyer_state: buyerState,
      shipping_service_name: shippingServiceName,
      shipping_speed: shippingSpeed,
      shipping_tracked: shippingTracked,
      payout_status: "pending",
      digital_waiver_accepted_at: hasDigital ? now : null,
      offer_id: acceptedOffer?.offerId ?? null,
    })
    .select("id")
    .single();

  if (orderError || !order) {
    console.error("[stall-checkout] Failed to create pending order:", orderError);
    return NextResponse.json({ error: "Could not start checkout." }, { status: 500 });
  }

  // Derive the buyer order token from order.id + server secret so receipt/posted/refunded emails can
  // build the private order link without storing a raw token in the DB, Stripe metadata, or logs
  // (success_url still carries it to land the buyer on their order page, as before).
  const buyerAccessToken = deriveOrderBuyerToken(order.id) ?? generateBuyerAccessToken();
  // Must-Fix 1: Store sha256 hash of buyer token in service-role-only stall_order_tokens.
  const tokenStored = await storeOrderBuyerToken(admin, order.id, buyerAccessToken);
  if (!tokenStored) {
    await admin.from("orders").delete().eq("id", order.id);
    return NextResponse.json({ error: "Could not initialize secure order link." }, { status: 500 });
  }

  // Must-Fix 7: Atomically reserve the accepted offer (accepted AND expires_at > now -> reserved) before Stripe Checkout.
  if (acceptedOffer) {
    const reserved = await reserveAcceptedOffer(admin, {
      offerId: acceptedOffer.offerId,
      storeId: store.id,
      itemId: acceptedOffer.itemId,
      orderId: order.id,
    });
    if (!reserved) {
      await admin
        .from("orders")
        .update({ status: "cancelled", payment_status: "failed", payout_status: "cancelled" })
        .eq("id", order.id);
      return NextResponse.json(
        {
          error:
            "This accepted offer is already in use or has expired. Refresh your cart to check out at the normal price.",
        },
        { status: 409 }
      );
    }
  }

  // Atomically reserve a discount code slot before opening Stripe Checkout (counted only when paid).
  if (appliedDiscount) {
    const reservationExpiresAt = new Date(Date.now() + 50 * 60 * 1000).toISOString();
    const reserved = await reserveStallDiscountSlot(admin, {
      discountId: appliedDiscount.id,
      storeId: store.id,
      orderId: order.id,
      code: appliedDiscount.code,
      discountMinor: appliedDiscount.discountMinor,
      expiresAt: reservationExpiresAt,
    });
    if (!reserved) {
      await admin
        .from("orders")
        .update({ status: "cancelled", payment_status: "failed", payout_status: "cancelled" })
        .eq("id", order.id);
      return NextResponse.json(
        { error: "This discount code is no longer available or has reached its usage limit." },
        { status: 409 }
      );
    }
  }

  const rawForwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const rawHost = req.headers.get("host")?.trim();
  const candidateHost = rawForwardedHost || rawHost || "";
  const candidateCleanHost = candidateHost.split(":")[0].toLowerCase();
  const rootDomain = (process.env.NEXT_PUBLIC_ROOT_DOMAIN || "pixeocommerce.com").toLowerCase();
  const verifiedDomains = candidateCleanHost
    ? (await getVerifiedStoreDomains(admin, store.id).catch(() => ({ domains: [] as string[] }))).domains
    : [];
  const isAllowedVisitorHost =
    Boolean(candidateCleanHost) &&
    (isLocalDevHost(candidateCleanHost) ||
      isPlatformDomainHost(candidateCleanHost, rootDomain) ||
      (candidateCleanHost.endsWith(".vercel.app") && candidateCleanHost.split(".").length <= 3) ||
      verifiedDomains.includes(candidateCleanHost));
  const forwardedProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const proto = forwardedProto || req.nextUrl.protocol.replace(/:$/, "") || "https";
  const fallbackOrigin =
    (process.env.NEXT_PUBLIC_APP_URL || "").trim().replace(/\/+$/, "") ||
    req.nextUrl.origin ||
    "http://localhost:3017";
  const origin = isAllowedVisitorHost ? `${proto}://${candidateHost}` : fallbackOrigin;
  const effectiveCleanHost = new URL(origin).hostname.toLowerCase();
  const cancelUrl = isPlatformControlPlaneHost(effectiveCleanHost, rootDomain)
    ? `${origin}/store/${store.subdomain}?checkout=cancelled`
    : `${origin}/?checkout=cancelled`;
  const discountedLines = allocateDiscountToStripeLines(resolvedLines, totals.discountPence);
  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [
    ...discountedLines.map((l) => {
      const descParts = [
        l.meta,
        appliedDiscount ? `Discount ${appliedDiscount.code} applied` : "",
      ].filter(Boolean);
      return {
        quantity: l.stripeQuantity,
        price_data: {
          currency: currency.toLowerCase(),
          unit_amount: l.stripeUnitMinor,
          tax_behavior: "inclusive" as const,
          product_data: {
            name: l.stripeName,
            ...(descParts.length > 0 ? { description: descParts.join(" · ") } : {}),
            ...(l.digital ? { tax_code: "txcd_10501000" } : {}),
          },
        },
      };
    }),
    ...(totals.postagePence > 0
      ? [
          {
            quantity: 1,
            price_data: {
              currency: currency.toLowerCase(),
              unit_amount: totals.postagePence,
              tax_behavior: "inclusive" as const,
              product_data: {
                name: shippingServiceName || "Postage",
                description: shippingTracked ? "Tracked domestic delivery" : "Untracked domestic delivery",
              },
            },
          },
        ]
      : []),
    // No Buyer Protection line at all on a stall where an admin switched it off.
    ...buyerProtectionStripeLines(totals.buyerProtectionPence, buyerProtectionOn, currency, store.id),
  ];

  // Stripe Tax for EU VAT (inclusive on Buyer Protection) and Pro digital downloads.
  const enableStripeTax = isEuCountry(buyerCountry) || hasDigital;
  const isDigitalOnly = hasDigital && !hasPhysical;
  // Should-Fix (h): Expire Checkout session after 45 minutes (within 30-60 min) so late payments can't land on expired orders.
  const checkoutExpiresAt = Math.floor(Date.now() / 1000) + 45 * 60;

  const stallBranding = buildStallCheckoutBranding({
    name: store.name,
    subdomain: store.subdomain,
    logo_url: store.logo_url,
  });

  const baseParams: StallCheckoutSessionCreateParams = {
    mode: "payment",
    expires_at: checkoutExpiresAt,
    line_items: lineItems,
    ...(buyer || body.buyerEmail ? { customer_email: buyer?.email ?? body.buyerEmail!.trim() } : {}),
    // Should-Fix (e): Require billing address on digital orders so webhook can verify billing country.
    ...(hasDigital ? { billing_address_collection: "required" as const } : {}),
    ...(hasPhysical
      ? {
          shipping_address_collection: {
            allowed_countries: [
              sellerCountry as Stripe.Checkout.SessionCreateParams.ShippingAddressCollection.AllowedCountry,
            ],
          },
        }
      : {}),
    payment_intent_data: {
      // Must-Fix 4: transfer_group = exact order.id
      transfer_group: order.id,
      ...(stallBranding.statementDescriptorSuffix
        ? { statement_descriptor_suffix: stallBranding.statementDescriptorSuffix }
        : {}),
      metadata: {
        is_stall_order: "true",
        order_id: order.id,
        store_id: store.id,
      },
    },
    ...(stallBranding.brandingSettings ? { branding_settings: stallBranding.brandingSettings } : {}),
    metadata: {
      is_stall_order: "true",
      order_id: order.id,
      store_id: store.id,
      currency,
      buyer_protection_fee_minor: String(totals.buyerProtectionPence),
      seller_payout_minor: String(totals.sellerReceivesPence),
      buyer_country: buyerCountry,
      buyer_state: buyerState || "",
      is_digital_only: String(isDigitalOnly),
      ...(acceptedOffer ? { offer_id: acceptedOffer.offerId, offer_item_id: acceptedOffer.itemId } : {}),
      ...(appliedDiscount
        ? {
            stall_discount_id: appliedDiscount.id,
            discount_code: appliedDiscount.code,
            discount_minor: String(appliedDiscount.discountMinor),
          }
        : {}),
    },
    success_url: `${origin}/stall-order/${order.id}?token=${buyerAccessToken}&paid=1`,
    cancel_url: cancelUrl,
  };

  let session: Stripe.Checkout.Session;
  try {
    session = await createStallCheckoutSession({
      ...baseParams,
      ...(enableStripeTax ? { automatic_tax: { enabled: true } } : {}),
    });
  } catch (err) {
    // Should-Fix (c): Never silently fall back without Stripe Tax in production.
    if (enableStripeTax && process.env.NODE_ENV !== "production") {
      console.warn("[stall-checkout] Stripe Tax unavailable in dev/test, retrying without automatic_tax:", err);
      try {
        session = await createStallCheckoutSession(baseParams);
      } catch (retryErr) {
        if (acceptedOffer) {
          await releaseReservedOffer(admin, {
            offerId: acceptedOffer.offerId,
            storeId: store.id,
            orderId: order.id,
          }).catch(() => {});
        }
        if (appliedDiscount) {
          await releaseStallDiscountSlot(admin, order.id).catch(() => {});
        }
        throw retryErr;
      }
    } else {
      if (acceptedOffer) {
        await releaseReservedOffer(admin, {
          offerId: acceptedOffer.offerId,
          storeId: store.id,
          orderId: order.id,
        }).catch(() => {});
      }
      if (appliedDiscount) {
        await releaseStallDiscountSlot(admin, order.id).catch(() => {});
      }
      if (enableStripeTax) {
        return NextResponse.json(
          { error: "Tax calculation is temporarily unavailable. Please try again shortly." },
          { status: 503 }
        );
      }
      throw err;
    }
  }

  await admin
    .from("orders")
    .update({ stripe_session_id: session.id })
    .eq("id", order.id);

  return NextResponse.json({
    url: session.url,
    sessionId: session.id,
    orderId: order.id,
    buyerAccessToken,
    ...(offerWarnings.length > 0 ? { warnings: offerWarnings } : {}),
  });
}
