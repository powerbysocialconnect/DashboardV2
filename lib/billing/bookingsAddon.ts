/**
 * The Bookings add-on in Stripe: one subscription for one website, apart from the website's plan.
 *
 * - What we save always comes from the live subscription, never from the event or an old checkout
 *   link, so repeated, late or out-of-order webhooks end in the same state (sync_bookings_addon).
 * - pixeocommerce.com listens to the same Stripe account and treats metadata `storeId`/`userId` as
 *   "this subscription is the plan of that site". The add-on must never use those names.
 * - For the same reason it has its own Stripe customer: the main site refuses to sell a plan while the
 *   account's customer has a subscription that it does not know.
 */
import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BillingStopError } from "@/lib/billing/closeSiteSubscription";
import {
  BOOKINGS_ADDON_PRICING,
  canUseBookingsAddon,
  isBookingsAddonUnpaid,
  storeHasBookingsAddon,
  type BookingsAddonInterval,
  type BookingsAddonState,
} from "@/lib/bookings/addon";

export const BOOKINGS_ADDON_SLUG = "bookings";
export const BOOKINGS_ADDON_ENV: Record<BookingsAddonInterval, string> = {
  monthly: "STRIPE_ADDON_BOOKINGS_MONTHLY",
  yearly: "STRIPE_ADDON_BOOKINGS_YEARLY",
};

/** Says that we stopped the renewal because the website closed or its plan ended, not the owner. */
const CLOSED_MARK = "bookings_closed_site";
const ENDED = new Set(["canceled", "incomplete_expired"]);
const PAID = new Set(["active", "trialing"]);

export type AddonDb = Pick<SupabaseClient, "from" | "rpc">;
export type AddonStripe = Pick<Stripe, "subscriptions" | "checkout" | "refunds" | "invoices" | "prices">;

export interface AddonStoreRow {
  id: string;
  owner_id: string | null;
  lane: string | null;
  current_plan_name: string | null;
  branding: unknown;
  public_status: string | null;
  billing_status: string | null;
  bookings_addon_active: boolean;
  bookings_addon_status: string | null;
  bookings_addon_subscription_id: string | null;
  bookings_addon_interval: BookingsAddonInterval | null;
  bookings_addon_period_end: string | null;
  bookings_addon_cancel_at_period_end: boolean;
  bookings_addon_checkout_session_id: string | null;
  bookings_addon_admin_grant: boolean;
}

const STORE_COLUMNS =
  "id, owner_id, lane, current_plan_name, branding, public_status, billing_status, bookings_addon_active, bookings_addon_status, bookings_addon_subscription_id, bookings_addon_interval, bookings_addon_period_end, bookings_addon_cancel_at_period_end, bookings_addon_checkout_session_id, bookings_addon_admin_grant";

export function bookingsAddonPriceId(interval: BookingsAddonInterval): string | null {
  return process.env[BOOKINGS_ADDON_ENV[interval]]?.trim() || null;
}

export async function loadAddonStore(db: AddonDb, storeId: string): Promise<AddonStoreRow | null> {
  const { data, error } = await db.from("stores").select(STORE_COLUMNS).eq("id", storeId).maybeSingle();
  if (error) throw new Error(`Could not read the website: ${error.message}`);
  return data as AddonStoreRow | null;
}

/** Whether the add-on may keep renewing: an open website on a plan that has not ended. */
export function mayKeepRenewing(store: AddonStoreRow): boolean {
  return (
    canUseBookingsAddon(store) &&
    store.public_status !== "trashed" &&
    store.billing_status !== "suspended" &&
    store.billing_status !== "canceled"
  );
}

export function isBookingsAddonMetadata(metadata: Stripe.Metadata | null | undefined): boolean {
  return metadata?.pixeo_addon === BOOKINGS_ADDON_SLUG;
}

function idOf(ref: string | { id: string } | null | undefined): string | null {
  return typeof ref === "string" ? ref : ref?.id ?? null;
}

/** Null when Stripe does not know it any more. */
async function readSubscription(stripe: AddonStripe, id: string): Promise<Stripe.Subscription | null> {
  try {
    return await stripe.subscriptions.retrieve(id);
  } catch (error) {
    const { code, message } = error as { code?: string; message?: string };
    // "a similar object exists in live mode" means a wrong key, not a subscription that is gone.
    if (code === "resource_missing" && !/similar object exists/i.test(message ?? "")) return null;
    throw error;
  }
}

/** Ends it now. Safe to repeat. */
async function endNow(stripe: AddonStripe, subscriptionId: string): Promise<void> {
  const sub = await readSubscription(stripe, subscriptionId);
  if (!sub || ENDED.has(sub.status)) return;
  await stripe.subscriptions.cancel(subscriptionId, { prorate: false, invoice_now: false });
}

/** Ends a subscription that the owner cannot use and gives back its last payment. */
async function endAndRefund(stripe: AddonStripe, sub: Stripe.Subscription, duplicate: boolean): Promise<void> {
  console.error(`[bookings-addon] ${duplicate ? "second subscription" : "website is gone"}, ending and refunding`, sub.id);
  // The refund goes first: when it fails, the subscription is still there for Stripe's next try.
  const invoiceId = idOf(sub.latest_invoice);
  const invoice = invoiceId ? await stripe.invoices.retrieve(invoiceId) : null;
  const intent = idOf((invoice as unknown as { payment_intent?: string | { id: string } | null } | null)?.payment_intent);
  if (intent && invoice?.status === "paid" && invoice.amount_paid > 0) {
    try {
      await stripe.refunds.create(
        { payment_intent: intent, reason: duplicate ? "duplicate" : "requested_by_customer" },
        { idempotencyKey: `bookings-addon-refund-${intent}` }
      );
    } catch (error) {
      if ((error as { code?: string }).code !== "charge_already_refunded") throw error;
    }
  }
  await endNow(stripe, sub.id);
}

type SaveResult = { outcome: "applied" | "stale" | "ignored" | "duplicate" | "missing"; previous?: string | null; current?: string };

async function save(db: AddonDb, storeId: string, sub: Stripe.Subscription, checkedAt: string): Promise<SaveResult> {
  const item = sub.items?.data?.[0];
  const end =
    (sub as unknown as { current_period_end?: number }).current_period_end ??
    (item as unknown as { current_period_end?: number } | undefined)?.current_period_end;
  const recurring = item?.price?.recurring?.interval;
  const { data, error } = await db.rpc("sync_bookings_addon", {
    p_store_id: storeId,
    p_subscription_id: sub.id,
    p_status: sub.status,
    p_interval: recurring === "year" ? "yearly" : recurring === "month" ? "monthly" : null,
    p_period_end: end ? new Date(end * 1000).toISOString() : null,
    p_cancel_at_period_end: sub.cancel_at_period_end === true,
    p_checked_at: checkedAt,
  });
  if (error) throw new Error(`Could not save the Bookings add-on: ${error.message}`);
  return data as SaveResult;
}

export type SyncOutcome = SaveResult["outcome"] | "not_ours" | "refunded";

/**
 * Asks Stripe for the subscription and saves the answer. The webhook, the return from checkout,
 * cancelling and the daily job all end here. Throws when Stripe or the database fails, so that
 * the caller (or Stripe) tries again.
 */
export async function syncBookingsAddon(db: AddonDb, stripe: AddonStripe, subscriptionId: string): Promise<SyncOutcome> {
  // Taken before the question: an answer is never newer than this.
  const checkedAt = new Date().toISOString();
  const sub = await readSubscription(stripe, subscriptionId);
  if (!sub) return "not_ours";
  const storeId = sub.metadata?.bookings_store_id;
  if (!isBookingsAddonMetadata(sub.metadata) || !storeId) return "not_ours";

  let result = await save(db, storeId, sub, checkedAt);
  if (result.outcome === "duplicate" && result.current) {
    // The stored one may have ended without us knowing.
    if ((await syncBookingsAddon(db, stripe, result.current)) === "not_ours") {
      await markGone(db, storeId, result.current);
    }
    result = await save(db, storeId, sub, checkedAt);
  }

  if (result.outcome === "duplicate") {
    await endAndRefund(stripe, sub, true);
    return "refunded";
  }
  if (result.outcome === "missing") {
    if (PAID.has(sub.status) && !sub.cancel_at_period_end) {
      await endAndRefund(stripe, sub, false);
      return "refunded";
    }
    if (!ENDED.has(sub.status)) await endNow(stripe, sub.id);
    return "missing";
  }
  if (result.outcome === "applied") {
    // The owner bought it again instead of paying the failed invoice.
    if (result.previous) await endNow(stripe, result.previous);
    if (PAID.has(sub.status) && !sub.cancel_at_period_end) {
      const store = await loadAddonStore(db, storeId);
      if (store && !mayKeepRenewing(store)) await stopRenewal(db, stripe, storeId, sub);
    }
  }
  return result.outcome;
}

/** Stripe has no such subscription any more (test data that was cleared): it cannot be paid for. */
async function markGone(db: AddonDb, storeId: string, subscriptionId: string): Promise<void> {
  const gone = { id: subscriptionId, status: "canceled", cancel_at_period_end: false } as unknown as Stripe.Subscription;
  await save(db, storeId, gone, new Date().toISOString());
}

/** Syncs the subscription saved on the website and returns the fresh row. */
export async function refreshStoreAddon(db: AddonDb, stripe: AddonStripe, store: AddonStoreRow): Promise<AddonStoreRow> {
  const id = store.bookings_addon_subscription_id;
  if (!id || ENDED.has(store.bookings_addon_status ?? "")) return store;
  if ((await syncBookingsAddon(db, stripe, id)) === "not_ours") await markGone(db, store.id, id);
  return (await loadAddonStore(db, store.id)) ?? store;
}

async function stopRenewal(db: AddonDb, stripe: AddonStripe, storeId: string, sub: Stripe.Subscription): Promise<void> {
  const checkedAt = new Date().toISOString();
  const updated = await stripe.subscriptions.update(sub.id, {
    cancel_at_period_end: true,
    metadata: { [CLOSED_MARK]: storeId },
  });
  await save(db, storeId, updated, checkedAt);
}

// ---------------------------------------------------------------------------
// Webhook
// ---------------------------------------------------------------------------

/** customer.subscription.*: true when it was the add-on. */
export async function handleBookingsAddonSubscription(
  db: AddonDb,
  stripe: AddonStripe,
  subscription: Stripe.Subscription
): Promise<boolean> {
  if (!isBookingsAddonMetadata(subscription.metadata)) return false;
  await syncBookingsAddon(db, stripe, subscription.id);
  return true;
}

/** checkout.session.completed: true when it was the add-on. */
export async function handleBookingsAddonCheckout(
  db: AddonDb,
  stripe: AddonStripe,
  session: Stripe.Checkout.Session
): Promise<boolean> {
  if (!isBookingsAddonMetadata(session.metadata)) return false;
  const subscriptionId = idOf(session.subscription);
  const storeId = session.metadata?.bookings_store_id;
  const userId = session.metadata?.bookings_user_id;
  if (!subscriptionId || !storeId) return true;

  const outcome = await syncBookingsAddon(db, stripe, subscriptionId);
  if (outcome !== "applied" && outcome !== "stale") return true;
  if (!userId) return true;

  const { data: existing, error: readError } = await db
    .from("addon_purchases")
    .select("id")
    .eq("stripe_session_id", session.id)
    .maybeSingle();
  if (readError) throw new Error(`Could not read add-on purchases: ${readError.message}`);
  if (existing) return true;
  const interval = session.metadata?.bookings_interval ?? null;
  const { error } = await db.from("addon_purchases").insert({
    user_id: userId,
    store_id: storeId,
    addon_slug: interval ? `bookings-${interval}` : BOOKINGS_ADDON_SLUG,
    stripe_session_id: session.id,
    stripe_price_id: session.metadata?.bookings_price_id ?? null,
    amount_pence: session.amount_total ?? 0,
    source: "checkout",
    status: "paid",
    details: { subscription_id: subscriptionId },
  });
  // 23503: the account was deleted meanwhile. 23505: the same message, handled twice at once.
  if (error && error.code !== "23503" && error.code !== "23505") throw new Error(`Could not save the add-on purchase: ${error.message}`);
  return true;
}

/** checkout.session.expired: true when it was the add-on. */
export async function handleBookingsAddonCheckoutExpired(db: AddonDb, session: Stripe.Checkout.Session): Promise<boolean> {
  if (!isBookingsAddonMetadata(session.metadata)) return false;
  const { error } = await db
    .from("stores")
    .update({ bookings_addon_checkout_session_id: null })
    .eq("bookings_addon_checkout_session_id", session.id);
  if (error) throw new Error(`Could not clear the add-on checkout: ${error.message}`);
  return true;
}

// ---------------------------------------------------------------------------
// Buying and cancelling
// ---------------------------------------------------------------------------

/** A refusal with words for the owner. */
export class BookingsAddonError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(message: string, status: number, code: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.name = "BookingsAddonError";
  }
}

/** Why this website cannot buy the add-on, or null. */
export function buyingBlockedReason(store: AddonStoreRow): string | null {
  if (!canUseBookingsAddon(store)) return "Bookings is only for websites on a paid website plan.";
  if (!store.current_plan_name) return "Choose a website plan first, then you can add Bookings.";
  if (!mayKeepRenewing(store)) return "Your website plan is not active. Renew it first, then you can add Bookings.";
  return null;
}

/** What the owner's pages show. A Stripe problem only hides the link to the unpaid invoice. */
export async function readBookingsAddonState(stripe: AddonStripe, store: AddonStoreRow, canManage: boolean): Promise<BookingsAddonState> {
  const status = store.bookings_addon_status;
  let payUrl: string | null = null;
  if (canManage && store.bookings_addon_subscription_id && isBookingsAddonUnpaid(status)) {
    payUrl = await bookingsAddonPayUrl(stripe, store.bookings_addon_subscription_id).catch((error) => {
      console.error("[bookings-addon] could not read the unpaid invoice", error);
      return null;
    });
  }
  return {
    on: storeHasBookingsAddon(store),
    givenByTeam: store.bookings_addon_admin_grant,
    status,
    interval: store.bookings_addon_interval,
    periodEnd: store.bookings_addon_period_end,
    cancelAtPeriodEnd: store.bookings_addon_cancel_at_period_end,
    blockedReason: buyingBlockedReason(store),
    options: { monthly: Boolean(bookingsAddonPriceId("monthly")), yearly: Boolean(bookingsAddonPriceId("yearly")) },
    payUrl,
    canManage,
  };
}

const already = () => new BookingsAddonError("Bookings is already on for this website.", 409, "already_active");
const busy = () =>
  new BookingsAddonError("A checkout for this website was just started somewhere else. Please try again.", 409, "checkout_open");

/**
 * Verifies the configured Stripe Price matches BOOKINGS_ADDON_PRICING (amount, currency, recurring interval, active)
 * so we can never display one price on screen and charge something else.
 */
export async function verifyBookingsAddonStripePrice(
  stripe: Pick<AddonStripe, "prices">,
  priceId: string,
  interval: BookingsAddonInterval
): Promise<void> {
  const expected = BOOKINGS_ADDON_PRICING[interval];
  let stripePrice: Stripe.Price;
  try {
    stripePrice = await stripe.prices.retrieve(priceId);
  } catch (error) {
    console.error("[bookings-addon] could not verify Stripe price", priceId, error);
    throw new BookingsAddonError(
      "Bookings pricing could not be verified right now. Please try again shortly.",
      503,
      "addon_price_mismatch"
    );
  }
  const actualCurrency = (stripePrice.currency ?? "").toLowerCase();
  const actualInterval = stripePrice.recurring?.interval ?? null;
  const actualIntervalCount = stripePrice.recurring?.interval_count ?? 1;
  const matches =
    stripePrice.active === true &&
    stripePrice.unit_amount === expected.amountPence &&
    actualCurrency === BOOKINGS_ADDON_PRICING.currency &&
    actualInterval === expected.stripeInterval &&
    actualIntervalCount === expected.intervalCount;

  if (!matches) {
    console.error("[bookings-addon] Stripe price mismatch", {
      priceId,
      interval,
      expected: {
        amountPence: expected.amountPence,
        currency: BOOKINGS_ADDON_PRICING.currency,
        stripeInterval: expected.stripeInterval,
        intervalCount: expected.intervalCount,
      },
      actual: {
        active: stripePrice.active,
        unit_amount: stripePrice.unit_amount,
        currency: actualCurrency,
        recurring: stripePrice.recurring,
      },
    });
    throw new BookingsAddonError(
      "Bookings pricing is temporarily unavailable. Please try again shortly.",
      503,
      "addon_price_mismatch"
    );
  }
}

export async function startBookingsAddonCheckout(
  db: AddonDb,
  stripe: AddonStripe,
  input: { storeId: string; user: { id: string; email?: string | null }; interval: BookingsAddonInterval; origin: string }
): Promise<{ url: string }> {
  const { storeId, user, interval, origin } = input;
  const price = bookingsAddonPriceId(interval);
  if (!price) {
    throw new BookingsAddonError(`Paying ${interval} is not available yet.`, 503, "addon_price_missing");
  }
  await verifyBookingsAddonStripePrice(stripe, price, interval);
  let store = await loadAddonStore(db, storeId);
  if (!store) throw new BookingsAddonError("Website not found.", 404, "not_found");
  const blocked = buyingBlockedReason(store);
  if (blocked) throw new BookingsAddonError(blocked, 400, "not_eligible");

  store = await refreshStoreAddon(db, stripe, store);
  if (store.bookings_addon_active) throw already();
  if (isBookingsAddonUnpaid(store.bookings_addon_status)) {
    throw new BookingsAddonError("Your last payment did not go through. Pay that invoice, or cancel the add-on first.", 409, "payment_failed");
  }

  const openId = store.bookings_addon_checkout_session_id;
  if (openId) {
    const open = await stripe.checkout.sessions.retrieve(openId).catch((error: { code?: string }) => {
      if (error?.code === "resource_missing") return null;
      throw error;
    });
    if (open?.status === "complete") {
      const subscriptionId = idOf(open.subscription);
      if (subscriptionId) await syncBookingsAddon(db, stripe, subscriptionId);
      if ((await loadAddonStore(db, storeId))?.bookings_addon_active) throw already();
    } else if (open?.status === "open") {
      if (open.metadata?.bookings_price_id === price && open.url) return { url: open.url };
      // Fails when it was paid a moment ago; then there must not be a second one.
      await stripe.checkout.sessions.expire(openId).catch(() => {
        throw busy();
      });
    }
  }

  const earlier = store.bookings_addon_subscription_id
    ? await readSubscription(stripe, store.bookings_addon_subscription_id)
    : null;
  const customer = idOf(earlier?.customer);
  const metadata = {
    pixeo_addon: BOOKINGS_ADDON_SLUG,
    bookings_store_id: storeId,
    bookings_user_id: user.id,
    bookings_interval: interval,
    bookings_price_id: price,
  };
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    ...(customer ? { customer } : { customer_email: user.email ?? undefined }),
    line_items: [{ price, quantity: 1 }],
    success_url: `${origin}/dashboard/bookings?addon_session={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/dashboard/bookings`,
    expires_at: Math.floor(Date.now() / 1000) + 60 * 60,
    metadata,
    subscription_data: { metadata },
  });

  // Only one checkout per website can win here; the other one is closed before anybody can pay it.
  const claim = async (expected: string | null) => {
    const update = db
      .from("stores")
      .update({ bookings_addon_checkout_session_id: session.id })
      .eq("id", storeId)
      .eq("bookings_addon_active", false);
    const { data, error } = await (expected
      ? update.eq("bookings_addon_checkout_session_id", expected)
      : update.is("bookings_addon_checkout_session_id", null)
    ).select("id");
    if (error) {
      await stripe.checkout.sessions.expire(session.id);
      throw new Error(`Could not save the add-on checkout: ${error.message}`);
    }
    return Boolean(data?.length);
  };
  // Stripe's message about the checkout that we just closed can clear the saved id before we get here.
  const won = (openId ? await claim(openId) : false) || (await claim(null));
  if (!won || !session.url) {
    await stripe.checkout.sessions.expire(session.id);
    throw busy();
  }
  return { url: session.url };
}

/** The return from checkout. The live subscription decides, so an old link switches nothing on. */
export async function confirmBookingsAddonCheckout(
  db: AddonDb,
  stripe: AddonStripe,
  storeId: string,
  sessionId: string
): Promise<void> {
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  if (!isBookingsAddonMetadata(session.metadata) || session.metadata?.bookings_store_id !== storeId) return;
  const subscriptionId = idOf(session.subscription);
  if (session.status === "complete" && subscriptionId) await syncBookingsAddon(db, stripe, subscriptionId);
}

const noSubscription = () => new BookingsAddonError("There is no add-on to change for this website.", 404, "no_subscription");

/** Paid: stops at the end of the time that is paid for. Not paid: ends now. */
export async function cancelBookingsAddon(db: AddonDb, stripe: AddonStripe, storeId: string): Promise<void> {
  const store = await loadAddonStore(db, storeId);
  const id = store?.bookings_addon_subscription_id;
  const sub = id ? await readSubscription(stripe, id) : null;
  if (!store || !id) throw noSubscription();
  if (sub && PAID.has(sub.status)) {
    // An empty mark: the owner's own choice, so a restore must not turn it back on.
    await stripe.subscriptions.update(id, { cancel_at_period_end: true, metadata: { [CLOSED_MARK]: "" } });
  } else if (sub) {
    await endNow(stripe, id);
  }
  await refreshStoreAddon(db, stripe, store);
}

/** Takes back a cancellation while the paid time is still running. */
export async function keepBookingsAddon(db: AddonDb, stripe: AddonStripe, storeId: string): Promise<void> {
  const store = await loadAddonStore(db, storeId);
  const id = store?.bookings_addon_subscription_id;
  const sub = id ? await readSubscription(stripe, id) : null;
  if (!store || !id || !sub || !PAID.has(sub.status)) throw noSubscription();
  const blocked = buyingBlockedReason(store);
  if (blocked) throw new BookingsAddonError(blocked, 400, "not_eligible");
  await stripe.subscriptions.update(id, { cancel_at_period_end: false, metadata: { [CLOSED_MARK]: "" } });
  await refreshStoreAddon(db, stripe, store);
}

/** Where the owner can pay a failed renewal. */
export async function bookingsAddonPayUrl(stripe: AddonStripe, subscriptionId: string): Promise<string | null> {
  const sub = await readSubscription(stripe, subscriptionId);
  const invoiceId = idOf(sub?.latest_invoice);
  if (!invoiceId) return null;
  const invoice = await stripe.invoices.retrieve(invoiceId);
  return invoice.status === "open" ? invoice.hosted_invoice_url ?? null : null;
}

// ---------------------------------------------------------------------------
// The website closes, comes back, or loses its plan
// ---------------------------------------------------------------------------

async function orStop<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof BillingStopError) throw error;
    console.error("[bookings-addon]", error);
    throw new BillingStopError(error);
  }
}

/**
 * A closed website must not keep paying for bookings.
 * "trash": it does not renew, and a restore turns the renewal back on. "delete": it ends now.
 */
export async function stopBookingsAddon(
  db: AddonDb,
  stripe: AddonStripe,
  storeId: string,
  mode: "trash" | "delete"
): Promise<"none" | "stopped" | "ended"> {
  return orStop(async () => {
    const store = await loadAddonStore(db, storeId);
    if (!store) return "none";
    if (store.bookings_addon_checkout_session_id) {
      // Already paid or expired: then the subscription below, or the webhook, takes care of it.
      await stripe.checkout.sessions.expire(store.bookings_addon_checkout_session_id).catch(() => {});
    }
    const id = store.bookings_addon_subscription_id;
    if (!id || ENDED.has(store.bookings_addon_status ?? "")) return "none";
    const sub = await readSubscription(stripe, id);
    if (sub && PAID.has(sub.status) && mode === "trash") {
      if (sub.cancel_at_period_end) return "none";
      await stopRenewal(db, stripe, storeId, sub);
      return "stopped";
    }
    if (sub) await endNow(stripe, id);
    await refreshStoreAddon(db, stripe, store);
    return "ended";
  });
}

/** Turns the renewal back on, but only when we were the ones who stopped it. */
export async function resumeBookingsAddon(db: AddonDb, stripe: AddonStripe, storeId: string): Promise<boolean> {
  return orStop(async () => {
    const store = await loadAddonStore(db, storeId);
    const id = store?.bookings_addon_subscription_id;
    if (!id || !mayKeepRenewing(store)) return false;
    const sub = await readSubscription(stripe, id);
    if (!sub || !PAID.has(sub.status) || !sub.cancel_at_period_end || !sub.metadata?.[CLOSED_MARK]) return false;
    const checkedAt = new Date().toISOString();
    const updated = await stripe.subscriptions.update(id, { cancel_at_period_end: false, metadata: { [CLOSED_MARK]: "" } });
    await save(db, storeId, updated, checkedAt);
    return true;
  });
}

/**
 * Daily safety net. The website plan is changed by pixeocommerce.com too, so this also finds websites
 * that lost their plan there. One website that fails never stops the others.
 */
export async function sweepBookingsAddons(
  db: AddonDb,
  stripe: AddonStripe,
  opts?: { deadlineMs?: number; now?: () => number; perStoreTimeoutMs?: number }
): Promise<{ stopped: number; resumed: number; failed: number; timedOut?: boolean }> {
  const nowFn = opts?.now ?? Date.now;
  const deadlineMs = opts?.deadlineMs;
  const maxPerStoreMs = opts?.perStoreTimeoutMs ?? 10_000;
  const result = { stopped: 0, resumed: 0, failed: 0 };
  let timedOut = false;
  const { data, error } = await db
    .from("stores")
    .select(STORE_COLUMNS)
    .not("bookings_addon_subscription_id", "is", null)
    .neq("bookings_addon_status", "canceled")
    .neq("bookings_addon_status", "incomplete_expired")
    .limit(1000);
  if (error) {
    console.error("[bookings-addon] sweep could not read websites:", error.message);
    return { ...result, failed: 1 };
  }
  for (const row of (data ?? []) as unknown as AddonStoreRow[]) {
    const remainingMs = deadlineMs !== undefined ? deadlineMs - nowFn() : undefined;
    if (remainingMs !== undefined && remainingMs <= 0) {
      timedOut = true;
      break;
    }
    const processStore = async () => {
      // A renewal date in the past means that we missed Stripe's message.
      const late = row.bookings_addon_period_end !== null && Date.parse(row.bookings_addon_period_end) < nowFn() - 60 * 60 * 1000;
      const store = late ? await refreshStoreAddon(db, stripe, row) : row;
      if (!mayKeepRenewing(store)) {
        if (!store.bookings_addon_cancel_at_period_end && (await stopBookingsAddon(db, stripe, store.id, "trash")) !== "none") {
          result.stopped++;
        }
      } else if (store.bookings_addon_cancel_at_period_end && (await resumeBookingsAddon(db, stripe, store.id))) {
        result.resumed++;
      }
    };
    try {
      if (remainingMs !== undefined) {
        const timeoutMs = Math.max(1, Math.min(maxPerStoreMs, remainingMs));
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          await Promise.race([
            processStore(),
            new Promise<never>((_, reject) => {
              timer = setTimeout(() => reject(new Error("addon_sweep_store_timeout")), timeoutMs);
            }),
          ]);
        } finally {
          if (timer !== undefined) clearTimeout(timer);
        }
      } else {
        await processStore();
      }
    } catch (err) {
      if (err instanceof Error && err.message === "addon_sweep_store_timeout") {
        timedOut = true;
        result.failed++;
        console.error("[bookings-addon] sweep timed out for", row.id);
        if (deadlineMs !== undefined && nowFn() >= deadlineMs) break;
      } else {
        result.failed++;
        console.error("[bookings-addon] sweep failed for", row.id, err instanceof Error ? err.message : err);
      }
    }
  }
  return timedOut ? { ...result, timedOut: true } : result;
}
