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
  retrieveInvoice?: (stripeKey: string, invoiceId: string) => Promise<Stripe.Invoice>;
  retrieveCharge?: (stripeKey: string, chargeId: string) => Promise<Stripe.Charge>;
  retrievePaymentIntent?: (
    stripeKey: string,
    paymentIntentId: string
  ) => Promise<Stripe.PaymentIntent>;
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

function isStripeNotFoundError(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code;
  const statusCode = (err as { statusCode?: number } | null)?.statusCode;
  return code === "resource_missing" || statusCode === 404;
}

function isReviewsAddonMetadataSlug(value: string | null | undefined): boolean {
  const normalized = (value ?? "").trim().toLowerCase();
  return normalized === REVIEWS_ADDON_SLUG || normalized === "reviews-yearly";
}

function isChargeFullyRefunded(charge: Stripe.Charge): boolean {
  if (charge.refunded === true) return true;
  if (typeof charge.amount === "number" && charge.amount > 0) {
    return typeof charge.amount_refunded === "number" && charge.amount_refunded >= charge.amount;
  }
  return false;
}

async function isInvoiceFullyRefunded(
  stripeKey: string,
  invoiceRef: string | Stripe.Invoice | null | undefined,
  deps: ReviewsAddonDeps
): Promise<boolean> {
  if (!invoiceRef) return false;

  const invoice =
    typeof invoiceRef === "string"
      ? deps.retrieveInvoice
        ? await deps.retrieveInvoice(stripeKey, invoiceRef)
        : await new Stripe(stripeKey).invoices.retrieve(invoiceRef, {
            expand: ["charge", "payment_intent", "payment_intent.latest_charge"],
          })
      : invoiceRef;

  if (invoice.status === "void" || invoice.status === "uncollectible") {
    return true;
  }

  const chargeRef = invoice.charge;
  if (chargeRef) {
    const charge =
      typeof chargeRef === "string"
        ? deps.retrieveCharge
          ? await deps.retrieveCharge(stripeKey, chargeRef)
          : await new Stripe(stripeKey).charges.retrieve(chargeRef)
        : chargeRef;
    if (isChargeFullyRefunded(charge)) return true;
  }

  const piRef = invoice.payment_intent;
  if (piRef) {
    const pi =
      typeof piRef === "string"
        ? deps.retrievePaymentIntent
          ? await deps.retrievePaymentIntent(stripeKey, piRef)
          : await new Stripe(stripeKey).paymentIntents.retrieve(piRef, {
              expand: ["latest_charge"],
            })
        : piRef;
    const latestChargeRef = pi.latest_charge;
    if (latestChargeRef) {
      const latestCharge =
        typeof latestChargeRef === "string"
          ? deps.retrieveCharge
            ? await deps.retrieveCharge(stripeKey, latestChargeRef)
            : await new Stripe(stripeKey).charges.retrieve(latestChargeRef)
          : latestChargeRef;
      if (isChargeFullyRefunded(latestCharge)) return true;
    }
  }

  return false;
}

export type ReviewsAddonVerificationResult =
  | {
      ok: true;
      subscriptionId: string;
      subscriptionItemId: string | null;
    }
  | {
      ok: false;
      retryable: boolean;
      status: number;
      reason: string;
      message: string;
    };

/**
 * Verifies a Reviews add-on checkout session against the live Stripe subscription
 * (status active/trialing, belongs to storeId, still contains the Reviews add-on,
 * and latest invoice is not fully refunded). Never writes to the database.
 */
export async function verifyReviewsAddonCheckoutSession(
  stripeKey: string,
  storeId: string,
  session: Stripe.Checkout.Session,
  deps: ReviewsAddonDeps = {}
): Promise<ReviewsAddonVerificationResult> {
  const isMatchingStore = session.metadata?.storeId === storeId;
  const isReviewsAddon = isReviewsAddonMetadataSlug(session.metadata?.addons);
  const isComplete = session.status === "complete";
  const isPaid =
    session.payment_status === "paid" || session.payment_status === "no_payment_required";

  if (!isMatchingStore || !isReviewsAddon || !isComplete || !isPaid) {
    return {
      ok: false,
      retryable: false,
      status: 400,
      reason: "invalid_session",
      message: "Checkout session is not a completed Reviews add-on for this store",
    };
  }

  const subId =
    typeof session.subscription === "string"
      ? session.subscription
      : session.subscription?.id ?? null;

  if (!subId) {
    return {
      ok: false,
      retryable: false,
      status: 400,
      reason: "missing_subscription",
      message: "Checkout session does not have an active Reviews add-on subscription.",
    };
  }

  return verifyLiveReviewsAddonSubscription(
    stripeKey,
    storeId,
    subId,
    session.invoice ?? null,
    deps
  );
}

/**
 * Reads the live Stripe subscription and verifies it is active/trialing, belongs to
 * storeId, still contains the Reviews add-on item, and its latest invoice is not
 * fully refunded. Never writes to the database.
 */
export async function verifyLiveReviewsAddonSubscription(
  stripeKey: string,
  storeId: string,
  subId: string,
  fallbackInvoiceRef: string | Stripe.Invoice | null | undefined,
  deps: ReviewsAddonDeps = {}
): Promise<ReviewsAddonVerificationResult> {
  let sub: Stripe.Subscription;
  try {
    sub = deps.retrieveSubscription
      ? await deps.retrieveSubscription(stripeKey, subId)
      : await new Stripe(stripeKey).subscriptions.retrieve(subId, {
          expand: [
            "latest_invoice",
            "latest_invoice.charge",
            "latest_invoice.payment_intent",
            "latest_invoice.payment_intent.latest_charge",
          ],
        });
  } catch (err: unknown) {
    if (isStripeNotFoundError(err)) {
      return {
        ok: false,
        retryable: false,
        status: 400,
        reason: "subscription_not_found",
        message: "Reviews add-on subscription is no longer active.",
      };
    }
    console.error("[reviews-addon] Failed to read subscription from Stripe:", err);
    return {
      ok: false,
      retryable: true,
      status: 503,
      reason: "stripe_read_failed",
      message: "Could not verify your Reviews subscription right now. Please try again.",
    };
  }

  if (sub.status !== "active" && sub.status !== "trialing") {
    return {
      ok: false,
      retryable: false,
      status: 400,
      reason: "subscription_inactive",
      message: "Reviews add-on subscription is not active.",
    };
  }

  if (sub.metadata?.storeId !== storeId) {
    return {
      ok: false,
      retryable: false,
      status: 400,
      reason: "subscription_wrong_store",
      message: "Reviews add-on subscription does not belong to this store.",
    };
  }

  const items = sub.items?.data ?? [];
  const hasConfiguredReviewPrices = Boolean(
    process.env[REVIEWS_ADDON_ENV] || process.env[REVIEWS_ADDON_YEARLY_ENV]
  );
  const matchingReviewItem = items.find((it) =>
    isReviewsAddonPriceId(typeof it.price === "string" ? it.price : it.price?.id)
  );
  const standalone = isStandaloneReviewsSubscription(sub);
  const stillContainsReviews = hasConfiguredReviewPrices
    ? Boolean(matchingReviewItem)
    : standalone;

  if (!stillContainsReviews) {
    return {
      ok: false,
      retryable: false,
      status: 400,
      reason: "reviews_item_missing",
      message: "Reviews add-on is no longer active on this subscription.",
    };
  }

  const invoiceRef = sub.latest_invoice ?? fallbackInvoiceRef ?? null;
  try {
    if (await isInvoiceFullyRefunded(stripeKey, invoiceRef, deps)) {
      return {
        ok: false,
        retryable: false,
        status: 400,
        reason: "purchase_refunded",
        message: "This Reviews add-on purchase was refunded.",
      };
    }
  } catch (err: unknown) {
    if (isStripeNotFoundError(err)) {
      return {
        ok: false,
        retryable: false,
        status: 400,
        reason: "invoice_not_found",
        message: "Could not verify payment for this Reviews add-on.",
      };
    }
    console.error("[reviews-addon] Failed to read invoice/refund state from Stripe:", err);
    return {
      ok: false,
      retryable: true,
      status: 503,
      reason: "stripe_read_failed",
      message: "Could not verify your Reviews subscription right now. Please try again.",
    };
  }

  return {
    ok: true,
    subscriptionId: sub.id,
    subscriptionItemId: standalone ? null : (matchingReviewItem?.id ?? null),
  };
}

interface StoreReviewsAddonStateRow {
  id: string;
  reviews_addon_active?: boolean | null;
  reviews_addon_subscription_id?: string | null;
  reviews_addon_subscription_item_id?: string | null;
  updated_at?: string | null;
}

/**
 * Verifies the live Stripe subscription and activates the store's Reviews add-on
 * using an optimistic-concurrency update so a concurrent cancellation cannot be
 * overwritten by a stale Stripe read, and an old link never clobbers a newer active
 * subscription.
 */
async function activateVerifiedReviewsAddonWithVerifier(
  admin: ReturnType<typeof createAdminClient>,
  storeId: string,
  verify: () => Promise<ReviewsAddonVerificationResult>,
  initialStore?: StoreReviewsAddonStateRow,
  enableStorefrontReviews = true
): Promise<ReviewsAddonVerificationResult> {
  for (let attempt = 0; attempt < 2; attempt++) {
    let storeRow: StoreReviewsAddonStateRow | null =
      attempt === 0 && initialStore ? initialStore : null;

    if (!storeRow) {
      const { data, error: loadError } = await admin
        .from("stores")
        .select(
          "id, reviews_addon_active, reviews_addon_subscription_id, reviews_addon_subscription_item_id, updated_at"
        )
        .eq("id", storeId)
        .maybeSingle();

      if (loadError) {
        throw new Error(`Could not load store billing state: ${loadError.message}`);
      }
      storeRow = (data as StoreReviewsAddonStateRow | null) ?? null;
    }

    if (!storeRow) {
      return {
        ok: false,
        retryable: false,
        status: 404,
        reason: "store_not_found",
        message: "Store not found.",
      };
    }

    const verification = await verify();
    if (!verification.ok) {
      return verification;
    }

    const currentActive = Boolean(storeRow.reviews_addon_active);
    const currentSubId = (storeRow.reviews_addon_subscription_id as string | null) ?? null;
    const currentItemId = (storeRow.reviews_addon_subscription_item_id as string | null) ?? null;

    // Never overwrite a different active subscription ID (e.g. old link opened after re-buying).
    if (currentActive && currentSubId && currentSubId !== verification.subscriptionId) {
      return {
        ok: false,
        retryable: false,
        status: 409,
        reason: "different_active_subscription",
        message: "A different Reviews add-on subscription is already active on this store.",
      };
    }

    // Repeat visit while already active on this exact subscription: no DB write needed.
    if (
      currentActive &&
      currentSubId === verification.subscriptionId &&
      currentItemId === verification.subscriptionItemId
    ) {
      if (enableStorefrontReviews) {
        await setStorefrontReviewsEnabled(admin, storeId, true, true);
      }
      return verification;
    }

    const patch: Record<string, unknown> = {
      reviews_addon_active: true,
      reviews_addon_subscription_id: verification.subscriptionId,
      reviews_addon_subscription_item_id: verification.subscriptionItemId,
      updated_at: new Date().toISOString(),
    };

    let updateQuery = admin
      .from("stores")
      .update(patch)
      .eq("id", storeId)
      .eq("reviews_addon_active", currentActive);

    if (currentSubId) {
      updateQuery = updateQuery.eq("reviews_addon_subscription_id", currentSubId);
    } else {
      updateQuery = updateQuery.is("reviews_addon_subscription_id", null);
    }

    if (storeRow.updated_at) {
      updateQuery = updateQuery.eq("updated_at", storeRow.updated_at);
    }

    const { data: updatedRow, error: updateError } = await updateQuery
      .select("id")
      .maybeSingle();

    if (updateError) {
      throw new Error(`Could not activate Reviews add-on: ${updateError.message}`);
    }

    if (updatedRow) {
      if (enableStorefrontReviews) {
        await setStorefrontReviewsEnabled(admin, storeId, true, true);
      }
      return verification;
    }

    // 0 rows matched: another writer (e.g. cancelReviewsAddonSubscription or a webhook)
    // modified this store between our read and our write. Re-read store & Stripe on next loop.
  }

  return {
    ok: false,
    retryable: true,
    status: 409,
    reason: "concurrent_update",
    message: "Store billing state changed while confirming. Please try again.",
  };
}

async function activateVerifiedReviewsAddon(
  admin: ReturnType<typeof createAdminClient>,
  stripeKey: string,
  storeId: string,
  session: Stripe.Checkout.Session,
  deps: ReviewsAddonDeps = {},
  initialStore?: StoreReviewsAddonStateRow
): Promise<ReviewsAddonVerificationResult> {
  return activateVerifiedReviewsAddonWithVerifier(
    admin,
    storeId,
    () => verifyReviewsAddonCheckoutSession(stripeKey, storeId, session, deps),
    initialStore,
    true
  );
}

/**
 * Webhook handler for customer.subscription.updated / customer.subscription.deleted
 * for the Reviews add-on.
 * - When a store holds this subscription ID, resolves the update and writes guarded by that ID.
 * - When no store holds this subscription ID:
 *   * Ignores inactive/deleted events (so a late deleted event for an old subscription can never
 *     switch off a newly bought subscription).
 *   * For an active/trialing standalone subscription event, verifies the LIVE subscription in
 *     Stripe (never trusts the event snapshot) and activates via the guarded CAS update (which
 *     never overwrites a different active subscription ID). Throws on transient Stripe errors so
 *     Stripe retries.
 */
export async function handleReviewsAddonSubscriptionWebhook(
  admin: ReturnType<typeof createAdminClient>,
  eventType: string,
  subscription: Stripe.Subscription,
  deps: ReviewsAddonDeps = {}
): Promise<void> {
  const reviewPriceIds = new Set(
    [
      process.env[REVIEWS_ADDON_ENV],
      process.env[REVIEWS_ADDON_YEARLY_ENV],
    ].filter((v): v is string => Boolean(v))
  );

  const { data: matchingStore, error: lookupError } = await admin
    .from("stores")
    .select("id, reviews_addon_subscription_item_id")
    .eq("reviews_addon_subscription_id", subscription.id)
    .maybeSingle();

  if (lookupError) {
    throw new Error(`Could not look up Reviews add-on subscription store: ${lookupError.message}`);
  }

  if (matchingStore) {
    const resolved = resolveReviewsAddonSubscriptionUpdate({
      eventType,
      subscription,
      matchingStore: {
        id: matchingStore.id as string,
        reviews_addon_subscription_item_id:
          (matchingStore.reviews_addon_subscription_item_id as string | null) ?? null,
      },
      reviewPriceIds,
    });
    if (!resolved) return;

    const { error: updateError } = await admin
      .from("stores")
      .update({ ...resolved.update, updated_at: new Date().toISOString() })
      .eq("id", resolved.storeId)
      .eq("reviews_addon_subscription_id", subscription.id);

    if (updateError) {
      throw new Error(`Could not update Reviews add-on subscription state: ${updateError.message}`);
    }
    return;
  }

  // No store currently holds this subscription ID.
  // Never deactivate a store for an ID it does not hold, and never trust a stale event snapshot.
  const storeIdFromMeta = subscription.metadata?.storeId;
  if (!isStandaloneReviewsSubscription(subscription) || !storeIdFromMeta) {
    return;
  }
  if (
    eventType === "customer.subscription.deleted" ||
    (subscription.status !== "active" && subscription.status !== "trialing")
  ) {
    return;
  }

  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey) {
    throw new Error("STRIPE_SECRET_KEY missing while verifying Reviews add-on subscription webhook");
  }

  const result = await activateVerifiedReviewsAddonWithVerifier(
    admin,
    storeIdFromMeta,
    () =>
      verifyLiveReviewsAddonSubscription(
        stripeKey,
        storeIdFromMeta,
        subscription.id,
        null,
        deps
      ),
    undefined,
    false
  );

  if (!result.ok && result.retryable) {
    throw new Error(result.message);
  }
}

/**
 * Webhook handler for checkout.session.completed / checkout.session.async_payment_succeeded
 * for the Reviews add-on. Uses the same live Stripe subscription verification as the confirm link,
 * throws on transient Stripe read errors so Stripe retries, and preserves the addon_purchases record.
 */
export async function handleReviewsAddonCheckoutWebhook(
  admin: ReturnType<typeof createAdminClient>,
  session: Stripe.Checkout.Session,
  deps: ReviewsAddonDeps = {}
): Promise<boolean> {
  if (!isReviewsAddonMetadataSlug(session.metadata?.addons) || !session.metadata?.storeId) {
    return false;
  }

  const addonStoreId = session.metadata.storeId;
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey) {
    throw new Error("STRIPE_SECRET_KEY missing while handling Reviews add-on checkout webhook");
  }

  const result = await activateVerifiedReviewsAddon(admin, stripeKey, addonStoreId, session, deps);
  if (!result.ok && result.retryable) {
    throw new Error(result.message);
  }

  // Keep the purchase record when the checkout session was paid, even if the subscription
  // has since been cancelled before this late/resent webhook arrived.
  const isPaidSession =
    session.status === "complete" &&
    (session.payment_status === "paid" || session.payment_status === "no_payment_required");
  if (isPaidSession && session.metadata.userId) {
    const subId =
      typeof session.subscription === "string"
        ? session.subscription
        : session.subscription?.id ?? null;

    const { data: existingAddon } = await admin
      .from("addon_purchases")
      .select("id")
      .eq("stripe_session_id", session.id)
      .maybeSingle();

    if (!existingAddon) {
      const normalizedAddonSlug =
        (session.metadata.addons ?? "").trim().toLowerCase() === "reviews-yearly"
          ? "reviews-yearly"
          : REVIEWS_ADDON_SLUG;
      await admin.from("addon_purchases").insert({
        user_id: session.metadata.userId,
        store_id: addonStoreId,
        addon_slug: normalizedAddonSlug,
        stripe_session_id: session.id,
        stripe_price_id:
          normalizedAddonSlug === "reviews-yearly"
            ? (process.env[REVIEWS_ADDON_YEARLY_ENV] ?? null)
            : (process.env[REVIEWS_ADDON_ENV] ?? null),
        amount_pence: session.amount_total ?? 1000,
        source: "buy_extras",
        status: "paid",
        details: subId ? { subscription_id: subId } : {},
      });
    }
  }

  return true;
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
      .select(
        "id, owner_id, reviews_addon_active, reviews_addon_subscription_id, reviews_addon_subscription_item_id, updated_at"
      )
      .eq("id", storeId)
      .maybeSingle();

    if (!store || store.owner_id !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const stripeKey = process.env.STRIPE_SECRET_KEY;
    if (!stripeKey) {
      return NextResponse.json({ error: "Stripe is not configured" }, { status: 503 });
    }

    let session: Stripe.Checkout.Session;
    try {
      session = deps.retrieveCheckoutSession
        ? await deps.retrieveCheckoutSession(stripeKey, sessionId)
        : await new Stripe(stripeKey).checkout.sessions.retrieve(sessionId);
    } catch (err: unknown) {
      if (isStripeNotFoundError(err)) {
        return NextResponse.json(
          { error: "Checkout session is not a completed Reviews add-on for this store" },
          { status: 400 }
        );
      }
      throw err;
    }

    const result = await activateVerifiedReviewsAddon(
      admin,
      stripeKey,
      storeId,
      session,
      deps,
      store as StoreReviewsAddonStateRow
    );

    if (!result.ok) {
      return NextResponse.json(
        { error: result.message, code: result.reason },
        { status: result.status }
      );
    }

    return NextResponse.json({
      ok: true,
      addonActive: true,
      subscriptionId: result.subscriptionId,
    });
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
      updated_at: new Date().toISOString(),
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
