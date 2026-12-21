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
export const REVIEWS_ADDON_YEARLY_ENV = "STRIPE_ADDON_REVIEWS_YEARLY";

export class ReviewsAddonCancelError extends Error {
  readonly status: number;
  readonly publicMessage: string;

  constructor(publicMessage: string, status = 500) {
    super(publicMessage);
    this.name = "ReviewsAddonCancelError";
    this.status = status;
    this.publicMessage = publicMessage;
  }
}

export function isReviewsAddonPriceId(priceId?: string | null): boolean {
  if (!priceId) return false;
  const monthly = process.env[REVIEWS_ADDON_ENV];
  const yearly = process.env[REVIEWS_ADDON_YEARLY_ENV];
  return Boolean((monthly && priceId === monthly) || (yearly && priceId === yearly));
}

export function isStandaloneReviewsSubscription(sub: Stripe.Subscription): boolean {
  const addonsMeta = (sub.metadata?.addons ?? "").trim().toLowerCase();
  const isReviewsMeta = addonsMeta === REVIEWS_ADDON_SLUG || addonsMeta === "reviews-yearly";
  if (!isReviewsMeta) return false;
  if (sub.metadata?.planSlug || sub.metadata?.planName) return false;
  const items = sub.items?.data ?? [];
  return items.length === 1;
}

export interface ReviewsAddonSubscriptionUpdate {
  storeId: string;
  update: {
    reviews_addon_active: boolean;
    reviews_addon_subscription_id: string | null;
    reviews_addon_subscription_item_id: string | null;
  };
}

/**
 * Pure resolver for `customer.subscription.updated` / `.deleted` so bundled plan
 * upgrades never briefly write `reviews_addon_active: true` on an intermediate event.
 */
export function resolveReviewsAddonSubscriptionUpdate(input: {
  eventType: string;
  subscription: Stripe.Subscription;
  matchingStore: { id: string; reviews_addon_subscription_item_id?: string | null } | null;
  reviewPriceIds: Set<string>;
}): ReviewsAddonSubscriptionUpdate | null {
  const { eventType, subscription, matchingStore, reviewPriceIds } = input;
  const subActive =
    eventType !== "customer.subscription.deleted" &&
    (subscription.status === "active" ||
      subscription.status === "trialing" ||
      subscription.status === "past_due");

  const items = subscription.items?.data ?? [];
  const matchingReviewItem = items.find((it) => {
    const pid = typeof it.price === "string" ? it.price : it.price?.id;
    return pid ? reviewPriceIds.has(pid) : false;
  });

  const planFromMeta = (subscription.metadata?.planName || subscription.metadata?.planSlug || "").trim();
  const planAlreadyIncludesReviews = Boolean(planFromMeta) && planIncludesReviews(planFromMeta);
  const isBundled =
    Boolean(subscription.metadata?.planSlug || subscription.metadata?.planName) ||
    items.length > 1;
  const standalone = isStandaloneReviewsSubscription(subscription);

  if (matchingStore) {
    const savedItemId = matchingStore.reviews_addon_subscription_item_id ?? null;
    if (savedItemId) {
      const stillHasItem =
        items.some((it) => it.id === savedItemId) || Boolean(matchingReviewItem);
      const nextItemId =
        matchingReviewItem?.id ?? (items.some((it) => it.id === savedItemId) ? savedItemId : null);
      const active = subActive && stillHasItem && !planAlreadyIncludesReviews;
      return {
        storeId: matchingStore.id,
        update: {
          reviews_addon_active: active,
          reviews_addon_subscription_id: active ? subscription.id : null,
          reviews_addon_subscription_item_id: active ? nextItemId : null,
        },
      };
    }

    if (standalone) {
      const active = subActive && !planAlreadyIncludesReviews;
      return {
        storeId: matchingStore.id,
        update: {
          reviews_addon_active: active,
          reviews_addon_subscription_id: active ? subscription.id : null,
          reviews_addon_subscription_item_id: null,
        },
      };
    }

    if (isBundled || reviewPriceIds.size > 0) {
      const active = subActive && Boolean(matchingReviewItem) && !planAlreadyIncludesReviews;
      return {
        storeId: matchingStore.id,
        update: {
          reviews_addon_active: active,
          reviews_addon_subscription_id: active ? subscription.id : null,
          reviews_addon_subscription_item_id: active ? (matchingReviewItem?.id ?? null) : null,
        },
      };
    }

    return {
      storeId: matchingStore.id,
      update: {
        reviews_addon_active: subActive,
        reviews_addon_subscription_id: subActive ? subscription.id : null,
        reviews_addon_subscription_item_id: null,
      },
    };
  }

  const storeIdFromMeta = subscription.metadata?.storeId;
  if (standalone && storeIdFromMeta) {
    return {
      storeId: storeIdFromMeta,
      update: {
        reviews_addon_active: subActive,
        reviews_addon_subscription_id: subActive ? subscription.id : null,
        reviews_addon_subscription_item_id: null,
      },
    };
  }

  return null;
}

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
  retrieveSubscription?: (
    stripeKey: string,
    subscriptionId: string
  ) => Promise<Stripe.Subscription>;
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
    console.error("[reviews-addon] Failed to start checkout:", err);
    return NextResponse.json(
      { error: "Could not start Reviews add-on checkout. Please try again." },
      { status: 500 }
    );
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
    console.error("[reviews-addon] Failed to confirm checkout:", err);
    return NextResponse.json(
      { error: "Could not confirm Reviews add-on checkout. Please try again." },
      { status: 500 }
    );
  }
}

/**
 * Cancels an active £10/month (£100/year) Reviews add-on in Stripe and clears the
 * store's add-on flags.
 *
 * - Bundled add-on (when `reviews_addon_subscription_item_id` is set): deletes ONLY
 *   that recurring subscription item so the store's main plan subscription stays active.
 * - When `reviews_addon_subscription_item_id` is null and `reviews_addon_subscription_id`
 *   is set: retrieves the Stripe subscription first. Cancels the whole subscription ONLY
 *   if it is a standalone reviews subscription (`metadata.addons` is `reviews-monthly` or
 *   `reviews-yearly`, with no plan metadata and no other items). Otherwise finds the
 *   reviews item by price ID (`STRIPE_ADDON_REVIEWS_MONTHLY` / `STRIPE_ADDON_REVIEWS_YEARLY`)
 *   and deletes ONLY that item. If neither can be determined, throws an error and changes
 *   nothing in Stripe or the database.
 */
export async function cancelReviewsAddonSubscription(
  admin: ReturnType<typeof createAdminClient>,
  storeId: string,
  deps: Pick<
    ReviewsAddonDeps,
    "retrieveSubscription" | "cancelSubscription" | "deleteSubscriptionItem"
  > = {}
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

  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey) {
    console.error("[reviews-addon] STRIPE_SECRET_KEY missing during cancel for store", storeId);
    throw new ReviewsAddonCancelError(
      "Billing is not configured right now. Please try again later.",
      503
    );
  }

  let mode: "item" | "subscription" | "none" = "none";
  let resolvedItemId: string | null = itemId;

  if (itemId) {
    mode = "item";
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
  } else if (subId) {
    let sub: Stripe.Subscription | null = null;
    try {
      sub = deps.retrieveSubscription
        ? await deps.retrieveSubscription(stripeKey, subId)
        : await new Stripe(stripeKey).subscriptions.retrieve(subId);
    } catch (err: unknown) {
      const code = (err as { code?: string; statusCode?: number } | null)?.code;
      const statusCode = (err as { statusCode?: number } | null)?.statusCode;
      if (code === "resource_missing" || statusCode === 404) {
        sub = null;
      } else {
        throw err;
      }
    }

    if (!sub || sub.status === "canceled") {
      mode = "subscription";
    } else if (isStandaloneReviewsSubscription(sub)) {
      mode = "subscription";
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
    } else {
      const items = sub.items?.data ?? [];
      const matchedReviewsItem = items.find((it) =>
        isReviewsAddonPriceId(typeof it.price === "string" ? it.price : it.price?.id)
      );

      if (!matchedReviewsItem) {
        console.error(
          "[reviews-addon] Refusing to cancel subscription without confirmed standalone metadata or matching reviews price item",
          { storeId, subId, itemCount: items.length }
        );
        throw new ReviewsAddonCancelError(
          "Could not safely identify the Reviews add-on on your subscription. Nothing was changed; please contact support.",
          409
        );
      }

      mode = "item";
      resolvedItemId = matchedReviewsItem.id;
      try {
        if (deps.deleteSubscriptionItem) {
          await deps.deleteSubscriptionItem(stripeKey, matchedReviewsItem.id);
        } else {
          await new Stripe(stripeKey).subscriptionItems.del(matchedReviewsItem.id);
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

  return { cancelled: true, subscriptionId: subId, subscriptionItemId: resolvedItemId, mode };
}

/**
 * DELETE /api/dashboard/stores/[id]/reviews-addon
 * Cancels the store's £10/month (£100/year) Reviews add-on immediately
 * (deleting only the subscription item when bundled, or cancelling the standalone
 * add-on subscription).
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
    if (err instanceof ReviewsAddonCancelError) {
      return NextResponse.json({ error: err.publicMessage }, { status: err.status });
    }
    console.error("[reviews-addon] Failed to cancel add-on:", err);
    return NextResponse.json(
      { error: "Could not cancel the Reviews add-on. Please try again." },
      { status: 500 }
    );
  }
}
