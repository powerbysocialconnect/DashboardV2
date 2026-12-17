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
  retrieveCheckoutSession?: (
    stripeKey: string,
    sessionId: string
  ) => Promise<Stripe.Checkout.Session>;
  cancelSubscription?: (stripeKey: string, subscriptionId: string) => Promise<void>;
  deleteSubscriptionItem?: (stripeKey: string, subscriptionItemId: string) => Promise<void>;
}

export async function setStorefrontReviewsEnabled(
  admin: ReturnType<typeof createAdminClient>,
  storeId: string,
  enabled: boolean,
  onlyIfUnset = false
): Promise<boolean> {
  const { data: existing } = await admin
    .from("store_theme_configs")
    .select("id, theme_code, theme_settings")
    .eq("store_id", storeId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const currentSettings =
    existing?.theme_settings && typeof existing.theme_settings === "object"
      ? ({ ...(existing.theme_settings as Record<string, unknown>) } as Record<string, unknown>)
      : {};

  if (onlyIfUnset && typeof currentSettings.reviewsEnabled === "boolean") {
    return currentSettings.reviewsEnabled;
  }

  const nextSettings = { ...currentSettings, reviewsEnabled: enabled };
  if (existing?.id) {
    await admin
      .from("store_theme_configs")
      .update({ theme_settings: nextSettings, updated_at: new Date().toISOString() })
      .eq("id", existing.id);
  } else {
    await admin.from("store_theme_configs").insert({
      store_id: storeId,
      theme_code: "core",
      theme_settings: { themeCode: "core", version: 2, tokens: {}, sections: {}, ...nextSettings },
      homepage_layout: [],
    });
  }
  return enabled;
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

/**
 * GET /api/dashboard/stores/[id]/reviews-addon?session_id=cs_...
 * Confirms a completed Stripe Checkout session on return to /dashboard/reviews
 * (ensures immediate activation even when webhooks are delayed or running locally).
 */
export async function handleReviewsAddonConfirmGet(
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

    const sessionId = request.nextUrl.searchParams.get("session_id")?.trim() || "";
    if (!sessionId || !sessionId.startsWith("cs_")) {
      return NextResponse.json({ error: "Missing or invalid session_id" }, { status: 400 });
    }

    const admin = createAdmin();
    const { data: store } = await admin
      .from("stores")
      .select("id, owner_id")
      .eq("id", storeId)
      .maybeSingle();

    if (!store || store.owner_id !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const stripeKey = process.env.STRIPE_SECRET_KEY;
    if (!stripeKey) {
      return NextResponse.json({ error: "Stripe is not configured" }, { status: 503 });
    }

    const session = deps.retrieveCheckoutSession
      ? await deps.retrieveCheckoutSession(stripeKey, sessionId)
      : await new Stripe(stripeKey).checkout.sessions.retrieve(sessionId);

    const isMatchingStore = session.metadata?.storeId === storeId;
    const isReviewsAddon = session.metadata?.addons === REVIEWS_ADDON_SLUG;
    const isPaid =
      session.payment_status === "paid" ||
      session.payment_status === "no_payment_required" ||
      session.status === "complete";

    if (!isMatchingStore || !isReviewsAddon || !isPaid) {
      return NextResponse.json(
        { error: "Checkout session is not a completed Reviews add-on for this store" },
        { status: 400 }
      );
    }

    const subId =
      typeof session.subscription === "string"
        ? session.subscription
        : session.subscription?.id ?? null;

    await admin
      .from("stores")
      .update({
        reviews_addon_active: true,
        ...(subId ? { reviews_addon_subscription_id: subId } : {}),
      })
      .eq("id", storeId);

    await setStorefrontReviewsEnabled(admin, storeId, true, true);

    return NextResponse.json({ ok: true, addonActive: true, subscriptionId: subId });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to confirm Reviews add-on checkout";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * Cancels an active £10/month (£100/year) Reviews add-on in Stripe and clears the
 * store's add-on flags.
 *
 * - Bundled add-on (when `reviews_addon_subscription_item_id` is set): deletes ONLY
 *   that recurring subscription item so the store's main plan subscription stays active.
 * - Standalone add-on (bought later from /dashboard/reviews, item ID is null):
 *   cancels the standalone `reviews_addon_subscription_id` subscription.
 */
export async function cancelReviewsAddonSubscription(
  admin: ReturnType<typeof createAdminClient>,
  storeId: string,
  deps: Pick<ReviewsAddonDeps, "cancelSubscription" | "deleteSubscriptionItem"> = {}
): Promise<{
  cancelled: boolean;
  subscriptionId: string | null;
  subscriptionItemId: string | null;
  mode: "item" | "subscription" | "none";
}> {
  const { data: store } = await admin
    .from("stores")
    .select(
      "id, reviews_addon_active, reviews_addon_subscription_id, reviews_addon_subscription_item_id"
    )
    .eq("id", storeId)
    .maybeSingle();

  if (!store) {
    return { cancelled: false, subscriptionId: null, subscriptionItemId: null, mode: "none" };
  }

  const subId = (store.reviews_addon_subscription_id as string | null) ?? null;
  const itemId = (store.reviews_addon_subscription_item_id as string | null) ?? null;
  if (!store.reviews_addon_active && !subId && !itemId) {
    return { cancelled: false, subscriptionId: null, subscriptionItemId: null, mode: "none" };
  }

  let mode: "item" | "subscription" | "none" = "none";
  const stripeKey = process.env.STRIPE_SECRET_KEY;

  if (itemId) {
    mode = "item";
    if (stripeKey) {
      try {
        if (deps.deleteSubscriptionItem) {
          await deps.deleteSubscriptionItem(stripeKey, itemId);
        } else {
          await new Stripe(stripeKey).subscriptionItems.del(itemId);
        }
      } catch (err: unknown) {
        const code = (err as { code?: string; statusCode?: number } | null)?.code;
        const statusCode = (err as { statusCode?: number } | null)?.statusCode;
        if (code !== "resource_missing" && statusCode !== 404) {
          throw err;
        }
      }
    }
  } else if (subId) {
    mode = "subscription";
    if (stripeKey) {
      try {
        if (deps.cancelSubscription) {
          await deps.cancelSubscription(stripeKey, subId);
        } else {
          await new Stripe(stripeKey).subscriptions.cancel(subId);
        }
      } catch (err: unknown) {
        const code = (err as { code?: string; statusCode?: number } | null)?.code;
        const statusCode = (err as { statusCode?: number } | null)?.statusCode;
        if (code !== "resource_missing" && statusCode !== 404) {
          throw err;
        }
      }
    }
  }

  await admin
    .from("stores")
    .update({
      reviews_addon_active: false,
      reviews_addon_subscription_id: null,
      reviews_addon_subscription_item_id: null,
    })
    .eq("id", storeId);

  return { cancelled: true, subscriptionId: subId, subscriptionItemId: itemId, mode };
}

/**
 * DELETE /api/dashboard/stores/[id]/reviews-addon
 * Cancels the store's £10/month Reviews add-on subscription (e.g. after upgrading
 * to a plan that already includes reviews).
 */
export async function handleReviewsAddonDelete(
  _request: NextRequest,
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
      .select("id, owner_id")
      .eq("id", storeId)
      .maybeSingle();

    if (!store || store.owner_id !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const result = await cancelReviewsAddonSubscription(admin, storeId, deps);
    return NextResponse.json({ ok: true, ...result });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to cancel Reviews add-on";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
