import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { createServerSupabaseClient } from "@/lib/supabase/server";

/** Free-shipping rule columns from the request body, cleaned. Off when free_shipping is off. */
function freeShippingRuleColumns(body: any) {
  if (!body?.free_shipping) return { free_shipping_countries: null, free_shipping_max_rate: null };
  const countries = Array.isArray(body.free_shipping_countries)
    ? Array.from(new Set(body.free_shipping_countries.map((c: unknown) => String(c).trim().toUpperCase()).filter((c: string) => /^[A-Z]{2}$/.test(c))))
    : [];
  const cap = body.free_shipping_max_rate === null || body.free_shipping_max_rate === undefined || body.free_shipping_max_rate === ""
    ? null
    : Number(body.free_shipping_max_rate);
  return {
    free_shipping_countries: countries.length ? countries : null,
    free_shipping_max_rate: cap !== null && Number.isFinite(cap) && cap >= 0 ? cap : null,
  };
}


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
      .select("stripe_account_id, currency")
      .eq("id", storeId)
      .single();

    // A free-shipping-only code (value 0) changes nothing Stripe charges for goods, so it needs no
    // Stripe coupon; checkout applies the free shipping itself.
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
          ...freeShippingRuleColumns(body),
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
        ...freeShippingRuleColumns(body),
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
