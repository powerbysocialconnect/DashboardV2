import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { resolveStorePlan } from "@/lib/billing/resolveStorePlan";
import {
  isWebsiteOnlyPlanForReviews,
  planIncludesReviews,
  REVIEWS_ADDON_SLUG,
} from "@/lib/reviews/plan";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";

export const REVIEWS_ADDON_ENV = "STRIPE_ADDON_REVIEWS_MONTHLY";

export interface ReviewsAddonDeps {
  createSupabase?: typeof createServerSupabaseClient;
  createAdmin?: typeof createAdminClient;
  createCheckoutSession?: (
    stripeKey: string,
    params: Stripe.Checkout.SessionCreateParams
  ) => Promise<{ id: string; url: string | null }>;
}

export async function handleReviewsAddonPost(
  request: NextRequest,
  storeId: string,
  deps: ReviewsAddonDeps = {}
) {
  try {
    const createSupabase = deps.createSupabase ?? createServerSupabaseClient;
    const createAdmin = deps.createAdmin ?? createAdminClient;
    const supabase = await createSupabase();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = createAdmin();
    const { data: store } = await admin
      .from("stores")
      .select("id, owner_id, current_plan_name, reviews_addon_active")
      .eq("id", storeId)
      .maybeSingle();

    if (!store || store.owner_id !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (isWebsiteOnlyPlanForReviews(store.current_plan_name)) {
      return NextResponse.json(
        {
          code: "website_only_plan",
          error: "Customer product reviews are only available for online stores.",
        },
        { status: 400 }
      );
    }

    if (planIncludesReviews(store.current_plan_name)) {
      return NextResponse.json(
        {
          code: "already_included",
          error: "Customer reviews are already included in your current plan.",
        },
        { status: 400 }
      );
    }

    if (store.reviews_addon_active) {
      return NextResponse.json(
        {
          code: "already_active",
          error: "The Reviews add-on is already active on this store.",
        },
        { status: 400 }
      );
    }

    const priceId = process.env[REVIEWS_ADDON_ENV];
    const stripeKey = process.env.STRIPE_SECRET_KEY;
    if (!priceId || !stripeKey) {
      return NextResponse.json(
        {
          error: "Reviews add-on checkout is not configured yet",
          code: "addon_price_missing",
        },
        { status: 503 }
      );
    }

    const { data: profile } = await admin
      .from("profiles")
      .select("stripe_customer_id")
      .eq("id", user.id)
      .maybeSingle();

    const resolvedPlan = resolveStorePlan(store);
    const origin = request.nextUrl.origin;
    const params: Stripe.Checkout.SessionCreateParams = {
      ...(profile?.stripe_customer_id
        ? { customer: profile.stripe_customer_id }
        : { customer_email: user.email }),
      line_items: [{ price: priceId, quantity: 1 }],
      mode: "subscription",
      success_url: `${origin}/dashboard/reviews?reviews_addon_success=true&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/dashboard/reviews?reviews_addon_canceled=true`,
      metadata: {
        userId: user.id,
        storeId,
        planSlug: resolvedPlan.slug || "",
        source: "buy_extras",
        addons: REVIEWS_ADDON_SLUG,
      },
      subscription_data: {
        metadata: {
          userId: user.id,
          storeId,
          addons: REVIEWS_ADDON_SLUG,
        },
      },
    };

    const session = deps.createCheckoutSession
      ? await deps.createCheckoutSession(stripeKey, params)
      : await new Stripe(stripeKey).checkout.sessions.create(params);

    return NextResponse.json({ sessionId: session.id, url: session.url });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to start Reviews add-on checkout";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
