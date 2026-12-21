import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { parseFreeShippingRuleInput } from "@/lib/discounts/freeShippingRuleInput";
import { isStallStore, stallHasFeature } from "@/lib/stalls/plans";
import { DISCOUNT_CODES_REQUIRES_PRO_ERROR } from "@/lib/stalls/discounts";



export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const supabase = await createServerSupabaseClient();
  const storeId = params.id;

  const { data: discounts, error } = await supabase
    .from("discounts")
    .select("*")
    .eq("store_id", storeId)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ discounts });
}

export async function POST(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const supabase = await createServerSupabaseClient();
  const storeId = params.id;

  try {
    const body = await request.json();
    const { 
      code, 
      description,
      type, 
      value, 
      min_order_amount, 
      max_uses,
      starts_at,
      expires_at,
      free_shipping
    } = body;

    // 1. Fetch store for currency and stripe account
    const { data: store, error: storeError } = await supabase
      .from("stores")
      .select("stripe_account_id, currency, lane, branding, current_plan_name")
      .eq("id", storeId)
      .single();

    if (store && isStallStore(store) && !stallHasFeature(store.current_plan_name, "discountCodes")) {
      return NextResponse.json(
        {
          error: DISCOUNT_CODES_REQUIRES_PRO_ERROR,
          code: "DISCOUNT_CODES_REQUIRES_PRO",
          requiresUpgrade: true,
          requiredPlan: "Stall Pro",
        },
        { status: 403 }
      );
    }

    // A free-shipping-only code (value 0) changes nothing Stripe charges for goods, so it needs no
    // Stripe coupon; checkout applies the free shipping itself.
    const fsRule = parseFreeShippingRuleInput(body);
    if (!fsRule.ok) return NextResponse.json({ error: fsRule.error }, { status: 400 });
    const shippingOnly = Boolean(free_shipping) && Number(value) === 0;
    if (shippingOnly && max_uses !== null && max_uses !== undefined && max_uses !== "") {
      // Nothing counts uses of a code without a Stripe coupon, so a limit would never apply.
      return NextResponse.json({ error: "Free-shipping-only codes can't have a usage limit yet. Leave Max usage empty." }, { status: 400 });
    }
    if (shippingOnly) {
      if (storeError || !store) {
        return NextResponse.json({ error: "Store not found" }, { status: 404 });
      }
      const { data: discount, error: discountError } = await supabase
        .from("discounts")
        .insert({
          store_id: storeId,
          code: String(code).toUpperCase(),
          description: description || null,
          type,
          value: 0,
          min_order_amount,
          max_uses: null,
          starts_at,
          expires_at,
          stripe_coupon_id: null,
          free_shipping: true,
          ...fsRule.columns,
          is_active: true,
        })
        .select()
        .single();
      if (discountError) return NextResponse.json({ error: discountError.message }, { status: 400 });
      return NextResponse.json({ discount });
    }

    if (storeError || !store || !store.stripe_account_id) {
      return NextResponse.json({ error: "Store not connected to Stripe" }, { status: 400 });
    }

    // 2. Create Coupon in Stripe (Connected Account)
    const stripeParams: any = {
      name: `${code} (${value}${type === "percentage" ? "%" : " " + store.currency})`,
      duration: "forever",
      id: `${code}_${Date.now()}`, // Optional: unique ID in Stripe
      metadata: {
        description: description || "",
      }
    };

    if (max_uses) {
      stripeParams.max_redemptions = parseInt(max_uses);
    }

    if (type === "percentage") {
      stripeParams.percent_off = value;
    } else {
      stripeParams.amount_off = Math.round(value * 100);
      stripeParams.currency = store.currency.toLowerCase();
    }

    const coupon = await stripe.coupons.create(stripeParams, {
      stripeAccount: store.stripe_account_id,
    });

    // 3. Save to Supabase
    const { data: discount, error: discountError } = await supabase
      .from("discounts")
      .insert({
        store_id: storeId,
        code: code.toUpperCase(),
        description: description || null,
        type,
        value,
        min_order_amount,
        max_uses,
        starts_at,
        expires_at,
        stripe_coupon_id: coupon.id,
        free_shipping: Boolean(free_shipping),
        ...fsRule.columns,
        is_active: true,
      })
      .select()
      .single();

    if (discountError) {
      // Cleanup Stripe coupon if DB save fails
      await stripe.coupons.del(coupon.id, { stripeAccount: store.stripe_account_id });
      return NextResponse.json({ error: discountError.message }, { status: 400 });
    }

    return NextResponse.json({ discount });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
