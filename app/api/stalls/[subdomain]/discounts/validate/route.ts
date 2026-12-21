import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getStallPlanLimits, isStallStore } from "@/lib/stalls/plans";
import { isStallBlocked } from "@/lib/stalls/money";
import { checkStallRateLimit, extractClientIp } from "@/lib/stalls/rateLimit";
import { resolveStallLineVariant, STALL_VARIANT_SELECT } from "@/lib/stalls/variants";
import { calculateStallOrderTotals, poundsToPence } from "@/lib/stalls/pricing";
import { chooseStallService, readStallShippingConfig, stallPostageMinor, type StallPostageLine } from "@/lib/stalls/shipping";
import {
  DISCOUNT_OFFER_STACK_ERROR,
  evaluateStallDiscount,
  lookupStallDiscount,
  normalizeStallDiscountCode,
  publicStallDiscountFailure,
  resolveStallSaleUnitMinor,
  STALL_DISCOUNT_BELOW_MINIMUM_ERROR,
  stripeMinimumChargeMinor,
  type StallSaleRow,
} from "@/lib/stalls/discounts";

interface ValidateItemInput {
  productId: string;
  variantId?: string;
  quantity: number;
  offerToken?: string;
}

/**
 * POST /api/stalls/[subdomain]/discounts/validate
 * Server-side discount code check for the stall cart. Computes item subtotal from DB prices
 * (never trusting client prices) and returns exact discount + Buyer Protection + total maths.
 */
export async function POST(
  req: NextRequest,
  props: { params: Promise<{ subdomain: string }> }
) {
  const { subdomain } = await props.params;
  const admin = createAdminClient();

  const allowed = await checkStallRateLimit(
    admin,
    `discount-validate:${extractClientIp(req)}:${subdomain.toLowerCase()}`,
    30,
    300,
    { failClosedInProd: true }
  );
  if (!allowed) {
    return NextResponse.json(
      { valid: false, error: "Too many code checks. Please wait a moment and try again." },
      { status: 429 }
    );
  }

  const { data: store } = await admin
    .from("stores")
    .select(
      "id, subdomain, lane, branding, current_plan_name, country, stall_shipping_config, stall_open, stall_paused, stall_closed_at, buyer_protection_enabled"
    )
    .eq("subdomain", subdomain)
    .maybeSingle();

  if (!store || !isStallStore(store)) {
    return NextResponse.json({ valid: false, error: "Stall not found." }, { status: 404 });
  }
  if (isStallBlocked(store) || store.stall_open === false) {
    return NextResponse.json(
      { valid: false, error: "This stall is not taking orders right now." },
      { status: 403 }
    );
  }

  const body = (await req.json().catch(() => ({}))) as {
    code?: string;
    items?: ValidateItemInput[];
    shippingServiceId?: string;
  };

  const code = normalizeStallDiscountCode(body.code);
  if (!code) {
    return NextResponse.json({ valid: false, error: "Enter a discount code." }, { status: 400 });
  }

  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (rawItems.some((i) => typeof i?.offerToken === "string" && i.offerToken.trim().length > 0)) {
    return NextResponse.json(
      { valid: false, reason: "OFFER_NO_STACK", error: DISCOUNT_OFFER_STACK_ERROR },
      { status: 400 }
    );
  }

  // Recompute item subtotal from DB products + any active Pro stall sale (never trust client amounts).
  const productIds = [...new Set(rawItems.map((i) => i.productId).filter(Boolean))];
  let itemSubtotalMinor = 0;
  const lineInputs: Array<{ pricePence: number; quantity: number }> = [];
  const postageLines: StallPostageLine[] = [];
  const limits = getStallPlanLimits(store.current_plan_name);

  if (productIds.length > 0) {
    const [{ data: products }, { data: sales }] = await Promise.all([
      admin
        .from("products")
        .select(`id, name, price, compare_at_price, category_id, status, stock, item_type, postage_price, free_postage, ${STALL_VARIANT_SELECT}`)
        .eq("store_id", store.id)
        .in("id", productIds),
      admin
        .from("stall_sales")
        .select("id, store_id, name, percent_off, scope, product_ids, category_ids, starts_at, ends_at, is_active")
        .eq("store_id", store.id)
        .eq("is_active", true),
    ]);

    const byId = new Map(
      ((products ?? []) as unknown as Array<{
        id: string;
        price: number;
        compare_at_price: number | null;
        category_id: string | null;
        status: string | null;
        item_type: string | null;
        postage_price: number | null;
        free_postage: boolean | null;
      }>).map((p) => [p.id, p])
    );

    const activeSales = (sales ?? []) as StallSaleRow[];
    for (const item of rawItems) {
      const p = byId.get(item.productId);
      if (!p || p.status !== "active") continue;
      const variant = resolveStallLineVariant(p, item.variantId);
      if (!variant.ok) {
        return NextResponse.json({ valid: false, reason: variant.code, error: variant.error }, { status: 400 });
      }
      const qty = Math.max(1, Math.floor(Number(item.quantity || 1)));
      const saleResolved = resolveStallSaleUnitMinor({
        planName: store.current_plan_name,
        productId: p.id,
        categoryId: p.category_id,
        priceMinor: variant.priceMinor,
        compareAtMinor: variant.compareAtMinor,
        sales: activeSales,
      });
      itemSubtotalMinor += saleResolved.unitMinor * qty;
      lineInputs.push({ pricePence: saleResolved.unitMinor, quantity: qty });
      const digital = p.item_type === "digital";
      postageLines.push({
        digital,
        freePostage: limits.freePostageRules && !digital && p.free_postage === true,
        postageMinor: digital ? 0 : poundsToPence(Number(p.postage_price ?? 0)),
        priceMinor: saleResolved.unitMinor * qty,
      });
    }
  }

  const { discount, activeReservedCount } = await lookupStallDiscount(admin, store.id, code);
  const result = evaluateStallDiscount({
    planName: store.current_plan_name,
    discount,
    itemSubtotalMinor,
    activeReservedCount,
  });

  if (!result.valid) {
    const failure = publicStallDiscountFailure(result);
    return NextResponse.json({ valid: false, reason: failure.reason, error: failure.error });
  }

  // Postage as checkout works it out, on what is left to pay after this code. Nothing the bag says about it counts.
  const { currency, services, freeOverMinor } = readStallShippingConfig(store.stall_shipping_config, store.country || "GB");
  const order = {
    lines: postageLines,
    services,
    subtotalMinor: itemSubtotalMinor - result.discountMinor,
    freeOverMinor: limits.freePostageRules ? freeOverMinor : null,
  };
  const postageMinor = stallPostageMinor({ ...order, service: chooseStallService(order, body.shippingServiceId) });
  const totals = calculateStallOrderTotals(
    lineInputs,
    postageMinor,
    currency,
    store.buyer_protection_enabled !== false,
    result.discountMinor
  );

  if (totals.totalPence < stripeMinimumChargeMinor(currency)) {
    return NextResponse.json({
      valid: false,
      reason: "DISCOUNT_BELOW_MINIMUM_CHARGE",
      error: STALL_DISCOUNT_BELOW_MINIMUM_ERROR,
    });
  }

  return NextResponse.json({
    valid: true,
    discount: {
      id: result.discount.id,
      code: result.discount.code,
      type: result.discount.type,
      value: result.discount.value,
      min_order_amount: result.discount.min_order_amount,
    },
    discountMinor: result.discountMinor,
    totals,
  });
}
