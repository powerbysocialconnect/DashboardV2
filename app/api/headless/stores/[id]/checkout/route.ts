import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { z } from "zod";
import { stripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/server";
import { resolveSafeReturnUrl } from "@/lib/commerce/safeReturnUrl";
import { logStoreEvent } from "@/lib/commerce/logStoreEvent";
import { getStoreOrigin, getVerifiedStoreDomains } from "@/lib/stores/origin";
import {
  buildHeadlessCorsHeaders,
  getStoreCorsHeaders,
  handleHeadlessOptions,
  HEADLESS_NO_STORE_HEADER,
  headlessJson,
} from "@/lib/headless/http";
import { assertStoreCanSell } from "@/lib/headless/storeGate";

export async function OPTIONS(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  return handleHeadlessOptions(request, params.id);
}

const CheckoutItemSchema = z.object({
  productId: z.string().uuid(),
  variantId: z.string().uuid().optional().nullable(),
  quantity: z.number().int().min(1).max(99).optional().default(1),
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
    })
    .optional(),
  shipping_rate_id: z.string().uuid().optional().nullable(),
});

// shipping_methods has no country column yet; narrowed from 32 countries to UK/IE until per-store shipping zones are added.
const ALLOWED_SHIPPING_COUNTRIES = ["GB", "IE"] as const;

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

    const { items, success_url, cancel_url, discount_code, customer_details, shipping_rate_id } =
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

    // 2. Fetch Shipping Method if provided (scoped to storeId)
    let shippingRateData = null;
    let shippingChoice: Record<string, string> = {};
    if (shipping_rate_id) {
      const { data: shippingMethod } = await supabase
        .from("shipping_methods")
        .select("*")
        .eq("id", shipping_rate_id)
        .eq("store_id", storeId)
        .single();

      if (shippingMethod) {
        // Kept on the session for the order emails; orders have no column for either.
        shippingChoice = {
          shipping_method: String(shippingMethod.name || "").slice(0, 500),
          delivery_estimate: String(shippingMethod.estimated_days || "").slice(0, 500),
        };
        shippingRateData = {
          display_name: shippingMethod.name,
          type: "fixed_amount" as const,
          fixed_amount: {
            amount: Math.round(shippingMethod.rate * 100),
            currency,
          },
        };
      }
    }

    // 3. Prepare line items for Stripe and validate stock
    const lineItems = [];
    let needsShipping = false;

    for (const item of items) {
      // Fetch relational product and variant data
      const { data: product, error: productError } = await supabase
        .from("products")
        .select(
          `
          name,
          price,
          image_urls,
          stock,
          requires_shipping,
          product_variants(
            id,
            sku,
            price,
            stock,
            image_url,
            active,
            product_variant_options(
              product_option_values(
                value,
                product_option_groups(name)
              )
            )
          )
        `
        )
        .eq("id", item.productId)
        .eq("store_id", storeId)
        .single();

      if (productError || !product) {
        return NextResponse.json(
          {
            error: {
              code: "PRODUCT_NOT_FOUND",
              message: `Product with ID ${item.productId} was not found.`,
            },
          },
          { status: 404 }
        );
      }

      if (product.requires_shipping !== false) {
        needsShipping = true;
      }

      // Find specific variant if requested
      const variant = item.variantId
        ? (product.product_variants || []).find((v: any) => v.id === item.variantId)
        : null;

      // Construct descriptive name
      let displayName = product.name;
      if (variant) {
        const options = (variant.product_variant_options || [])
          .map((vo: any) => vo.product_option_values?.value)
          .filter(Boolean);

        if (options.length > 0) {
          displayName = `${product.name} - ${options.join(" / ")}`;
        } else if (variant.sku) {
          displayName = `${product.name} (${variant.sku})`;
        }
      }

      // Stock Validation
      const availableStock = variant ? (variant.stock ?? 0) : (product.stock ?? 0);
      const requestedQuantity = item.quantity;

      if (availableStock < requestedQuantity) {
        return NextResponse.json(
          {
            error: {
              code: "OUT_OF_STOCK",
              message: `Not enough stock for ${displayName}. Available: ${availableStock}`,
            },
          },
          { status: 400 }
        );
      }

      const price = variant ? (variant.price || product.price) : product.price;

      const lineImage = variant?.image_url || product.image_urls?.[0];
      lineItems.push({
        price_data: {
          currency,
          product_data: {
            name: displayName,
            images: lineImage ? [lineImage] : [],
            metadata: {
              supabase_product_id: item.productId,
              supabase_variant_id: item.variantId || "",
            },
          },
          unit_amount: Math.round(price * 100),
        },
        quantity: requestedQuantity,
      });
    }

    // 4. Handle Discount Code
    let couponId = null;

    if (discount_code) {
      const { data: discount } = await supabase
        .from("discounts")
        .select("stripe_coupon_id, min_order_amount, is_active")
        .eq("store_id", storeId)
        .eq("code", discount_code.toUpperCase())
        .single();

      if (discount && discount.is_active) {
        const subtotal =
          lineItems.reduce((acc, item) => acc + item.price_data.unit_amount * item.quantity, 0) /
          100;
        if (!discount.min_order_amount || subtotal >= discount.min_order_amount) {
          couponId = discount.stripe_coupon_id;
        } else {
          return NextResponse.json(
            {
              error: {
                code: "DISCOUNT_MIN_AMOUNT_NOT_MET",
                message: `Discount code requires a minimum order of ${discount.min_order_amount}`,
              },
            },
            { status: 400 }
          );
        }
      } else {
        return NextResponse.json(
          {
            error: {
              code: "INVALID_DISCOUNT_CODE",
              message: "The discount code provided is invalid or expired.",
            },
          },
          { status: 400 }
        );
      }
    }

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
        ...(needsShipping ? shippingChoice : {}),
      },
    };

    if (needsShipping) {
      sessionParams.shipping_address_collection = {
        allowed_countries: [...ALLOWED_SHIPPING_COUNTRIES],
      };
      if (shippingRateData) {
        sessionParams.shipping_options = [{ shipping_rate_data: shippingRateData }];
      }
    } else {
      sessionParams.billing_address_collection = "required";
    }

    const session = await stripe.checkout.sessions.create(sessionParams, {
      stripeAccount: store.stripe_account_id,
      idempotencyKey: checkoutRef,
    });

    return headlessJson(
      { url: session.url },
      { cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
    );
  } catch (err: any) {
    console.error("[headless-checkout-error]", err);
    return headlessJson(
      {
        error: {
          code: "INTERNAL_SERVER_ERROR",
          message: err.message || "An unexpected error occurred during checkout creation.",
        },
      },
      { status: 500, cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
    );
  }
}
