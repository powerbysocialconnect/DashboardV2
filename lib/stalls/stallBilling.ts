/**
 * PixeoCommerce Stalls: Plus/Pro billing and the theme shop checkout (Batch 4b).
 *
 * Money rules:
 * - Plus and Pro are monthly subscriptions in the seller's currency (GBP, USD or EUR, from the seller's
 *   country). A missing price id for that currency fails with an error: it never falls back to GBP
 *   (see stripePrices.ts).
 * - A theme is a one-off payment, once per stall and theme.
 * - What a stall may do comes from stores.current_plan_name and stall_theme_purchases, both written
 *   only here (service role). The browser never sends a plan or a price.
 * - A gifted stall (plan_source = 'admin_gift') is never changed by billing, whatever Stripe says.
 *
 * Every function takes the admin Supabase client and, where it talks to Stripe, a Stripe client, so the
 * tests can run them with fakes.
 */
import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import { currencyForCountry, isEuCountry, isLaunchCountryEnabled, stallCurrencyOf, type StallCurrency } from "./currencies";

export { stallCurrencyOf };
import { applyPlanDowngrade } from "./downgrade";
import { getStallPlanTier, isGiftedStall, STALL_PLAN_LIMITS, type StallPlanTier } from "./plans";
import { sendStallPlanChangedEmail } from "./emailTriggers";
import { getStallPlanStripePriceId, getStallThemeStripePriceId } from "./stripePrices";
import { resolveDemoTheme } from "./demoStall";
import { buildStallPlanCheckoutUrls, parseStallThemeParam } from "./stallEntry";
import {
  mergeStallThemeCatalog,
  resolveStallThemeAccess,
  type StallThemeCatalogRow,
  type StallThemeOffer,
} from "./themeShop";

export class StallBillingError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 400, code = "BILLING_ERROR") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface StallBillingStore {
  id: string;
  name?: string | null;
  subdomain?: string | null;
  lane?: string | null;
  owner_id: string;
  country?: string | null;
  stall_shipping_config?: unknown;
  current_plan_name?: string | null;
  plan_source?: string | null;
}

type Admin = SupabaseClient;

const LIVE_STATUSES = new Set(["active", "trialing", "past_due"]);
const ENDED_STATUSES = new Set(["canceled", "unpaid", "incomplete_expired"]);

const tierName = (tier: Exclude<StallPlanTier, "basic">) => (tier === "plus" ? "Plus" : "Pro");

/** Plan and theme checkouts for EU sellers carry VAT. Production fails closed if Stripe Tax is not ready. */
export async function createWithTax<T>(
  wantTax: boolean,
  create: (extra: { automatic_tax?: { enabled: true } }) => Promise<T>
): Promise<T> {
  if (!wantTax) return create({});
  try {
    return await create({ automatic_tax: { enabled: true } });
  } catch (err) {
    if (process.env.NODE_ENV === "production") throw err;
    console.warn("[stall-billing] Stripe Tax unavailable in dev/test, retrying without automatic_tax");
    return create({});
  }
}

function assertSellable(store: StallBillingStore) {
  if (store.lane !== "stall") throw new StallBillingError("This is not a stall.", 404, "NOT_A_STALL");
  const { country } = stallCurrencyOf(store);
  if (!isLaunchCountryEnabled(country)) {
    throw new StallBillingError("Payments are not available in your country yet.", 400, "COUNTRY_NOT_AVAILABLE");
  }
}

// ---------------------------------------------------------------------------------------------
// Reading a stall's billing state

export interface StallSubscriptionRow {
  store_id: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string;
  tier: "plus" | "pro";
  currency: StallCurrency;
  status: string;
  cancel_at_period_end: boolean;
  current_period_end: string | null;
}

export async function loadStallSubscription(admin: Admin, storeId: string): Promise<StallSubscriptionRow | null> {
  const { data, error } = await admin
    .from("stall_subscriptions")
    .select("store_id, stripe_customer_id, stripe_subscription_id, tier, currency, status, cancel_at_period_end, current_period_end")
    .eq("store_id", storeId)
    .maybeSingle();
  if (error) throw new StallBillingError("We could not load your billing. Please try again.", 500, "BILLING_READ_FAILED");
  return (data as StallSubscriptionRow | null) ?? null;
}

export async function loadOwnedThemeCodes(admin: Admin, storeId: string): Promise<Set<string>> {
  const { data, error } = await admin.from("stall_theme_purchases").select("theme_code").eq("store_id", storeId);
  if (error) throw new StallBillingError("We could not load your themes. Please try again.", 500, "BILLING_READ_FAILED");
  return new Set((data ?? []).map((row: { theme_code: string }) => row.theme_code));
}

// ---------------------------------------------------------------------------------------------
// Checkout: theme (one-off) and plan (subscription)

export interface CheckoutDeps {
  stripe: Stripe;
  admin: Admin;
  origin: string;
}

/** A Stripe customer for the checkout: the one we already know, else the buyer's email. */
type CustomerRef = { customerId?: string | null; email?: string | null };

function customerParams(ref: CustomerRef) {
  if (ref.customerId) return { customer: ref.customerId };
  return ref.email ? { customer_email: ref.email } : {};
}

/**
 * Closes the seller's earlier unpaid checkouts of the same kind before a new one opens, so two tabs cannot both
 * be paid. Stripe cannot filter sessions by metadata, so this looks at open sessions from the last day (they
 * expire after 24 hours anyway). A failure is logged and never blocks the new checkout: the webhook still
 * refunds or cancels a double payment.
 */
async function expireOpenSessions(stripe: Stripe, match: (s: Stripe.Checkout.Session) => boolean) {
  try {
    const since = Math.floor(Date.now() / 1000) - 24 * 3600;
    let startingAfter: string | undefined;
    for (let page = 0; page < 5; page++) {
      const res = await stripe.checkout.sessions.list({
        status: "open",
        created: { gte: since },
        limit: 100,
        ...(startingAfter ? { starting_after: startingAfter } : {}),
      });
      for (const s of res.data) {
        if (s.status === "open" && match(s)) await stripe.checkout.sessions.expire(s.id);
      }
      if (!res.has_more || res.data.length === 0) break;
      startingAfter = res.data[res.data.length - 1].id;
    }
  } catch (err) {
    console.error("[stall-billing] could not expire earlier checkouts", err instanceof Error ? err.message : "unknown");
  }
}

export async function createThemeCheckout(
  deps: CheckoutDeps,
  input: {
    store: StallBillingStore;
    themeCode: string;
    catalog: Record<string, StallThemeOffer>;
    owned: ReadonlySet<string>;
    customer: CustomerRef;
  }
): Promise<{ url: string; sessionId: string }> {
  const { store } = input;
  assertSellable(store);
  const code = input.themeCode.toLowerCase().trim();
  const offer = input.catalog[code];
  if (!offer || offer.kind === "custom") throw new StallBillingError("We do not sell that theme.", 404, "UNKNOWN_THEME");
  if (offer.kind === "pro_only") {
    throw new StallBillingError("This theme is only on Stall Pro. It cannot be bought on its own.", 409, "PRO_ONLY");
  }
  if (offer.kind === "starter" || !offer.priceTier) {
    throw new StallBillingError("This theme is free.", 409, "THEME_FREE");
  }
  const access = resolveStallThemeAccess({
    tier: getStallPlanTier(store.current_plan_name),
    themeCode: code,
    catalog: input.catalog,
    owned: input.owned,
  });
  if (access.allowed) {
    throw new StallBillingError("You already have this theme.", 409, "ALREADY_HAVE");
  }

  const { currency, country } = stallCurrencyOf(store);
  const price = getStallThemeStripePriceId(offer.priceTier, currency);
  if (!price.priceId) {
    console.error("[stall-billing] missing theme price", price.envVar);
    throw new StallBillingError(
      `Themes cannot be bought in ${currency} yet. Nothing was charged.`,
      503,
      "PRICE_NOT_CONFIGURED"
    );
  }

  const metadata = {
    kind: "stall_theme",
    storeId: store.id,
    themeCode: code,
    priceTier: offer.priceTier,
    currency,
  };
  const base = `${deps.origin}/dashboard/stall/theme`;
  await expireOpenSessions(
    deps.stripe,
    (s) => s.metadata?.kind === "stall_theme" && s.metadata?.storeId === store.id && s.metadata?.themeCode === code
  );
  const session = await createWithTax(isEuCountry(country), (extra) =>
    deps.stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [{ price: price.priceId!, quantity: 1 }],
      ...customerParams(input.customer),
      client_reference_id: store.id,
      metadata,
      payment_intent_data: { metadata },
      success_url: `${base}?bought=${encodeURIComponent(code)}`,
      cancel_url: `${base}?cancelled=1`,
      ...extra,
    })
  );
  if (!session.url) throw new StallBillingError("We could not start checkout. Please try again.", 502, "NO_CHECKOUT_URL");
  return { url: session.url, sessionId: session.id };
}

export async function createPlanCheckout(
  deps: CheckoutDeps,
  input: {
    store: StallBillingStore;
    tier: Exclude<StallPlanTier, "basic">;
    existing: StallSubscriptionRow | null;
    customer: CustomerRef;
    theme?: string | null;
  }
): Promise<{ url: string; sessionId: string } | { changed: true; tier: Exclude<StallPlanTier, "basic"> }> {
  const { store, tier } = input;
  assertSellable(store);
  if (isGiftedStall(store)) {
    throw new StallBillingError(
      "Your plan is a free gift from PixeoCommerce, so there is nothing to buy.",
      409,
      "GIFTED"
    );
  }
  const { currency, country } = stallCurrencyOf(store);
  const price = getStallPlanStripePriceId(tier, currency);
  if (!price.priceId) {
    console.error("[stall-billing] missing plan price", price.envVar);
    throw new StallBillingError(
      `Stall ${tierName(tier)} cannot be bought in ${currency} yet. Nothing was charged.`,
      503,
      "PRICE_NOT_CONFIGURED"
    );
  }

  const existing = input.existing;
  if (existing && LIVE_STATUSES.has(existing.status)) {
    if (existing.tier === tier && !existing.cancel_at_period_end) {
      throw new StallBillingError(`You are already on Stall ${tierName(tier)}.`, 409, "ALREADY_ON_PLAN");
    }
    if (existing.currency !== currency) {
      throw new StallBillingError(
        "Your plan is billed in another currency. Open Manage billing to change it.",
        409,
        "CURRENCY_MISMATCH"
      );
    }
    // Change the running subscription in place: a new checkout would bill them twice.
    const sub = await deps.stripe.subscriptions.retrieve(existing.stripe_subscription_id);
    const item = sub.items.data[0];
    if (!item) throw new StallBillingError("We could not read your subscription. Please try again.", 502, "NO_ITEM");
    const updated = await deps.stripe.subscriptions.update(existing.stripe_subscription_id, {
      items: [{ id: item.id, price: price.priceId }],
      proration_behavior: "create_prorations",
      cancel_at_period_end: false,
      metadata: { kind: "stall_plan", storeId: store.id, tier, currency },
    });
    await syncStallSubscription(deps.admin, updated, { stripe: deps.stripe, fresh: true });
    return { changed: true, tier };
  }

  const metadata = { kind: "stall_plan", storeId: store.id, tier, currency };
  const parsedTheme = parseStallThemeParam(input.theme);
  const validTheme = parsedTheme ? resolveDemoTheme(parsedTheme)?.code ?? null : null;
  const { successUrl, cancelUrl } = buildStallPlanCheckoutUrls(deps.origin, tier, validTheme);
  await expireOpenSessions(
    deps.stripe,
    (s) => s.metadata?.kind === "stall_plan" && s.metadata?.storeId === store.id
  );
  const session = await createWithTax(isEuCountry(country), (extra) =>
    deps.stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: price.priceId!, quantity: 1 }],
      ...customerParams(input.customer),
      client_reference_id: store.id,
      metadata,
      subscription_data: { metadata },
      success_url: successUrl,
      cancel_url: cancelUrl,
      ...extra,
    })
  );
  if (!session.url) throw new StallBillingError("We could not start checkout. Please try again.", 502, "NO_CHECKOUT_URL");
  return { url: session.url, sessionId: session.id };
}

export async function createBillingPortal(
  deps: CheckoutDeps,
  input: { store: StallBillingStore; existing: StallSubscriptionRow | null }
): Promise<{ url: string }> {
  if (isGiftedStall(input.store)) {
    throw new StallBillingError("Your plan is a free gift from PixeoCommerce, so there is no billing to manage.", 409, "GIFTED");
  }
  if (!input.existing?.stripe_customer_id) {
    throw new StallBillingError("You have no paid plan to manage.", 409, "NO_SUBSCRIPTION");
  }
  const session = await deps.stripe.billingPortal.sessions.create({
    customer: input.existing.stripe_customer_id,
    return_url: `${deps.origin}/dashboard/stall/plan`,
  });
  return { url: session.url };
}

// ---------------------------------------------------------------------------------------------
// Webhook side

/** Which of our plan prices a subscription is on. Unknown prices (not ours) give null. */
export function planFromSubscription(
  sub: Pick<Stripe.Subscription, "items">
): { tier: Exclude<StallPlanTier, "basic">; currency: StallCurrency } | null {
  const ids = new Map<string, { tier: Exclude<StallPlanTier, "basic">; currency: StallCurrency }>();
  for (const currency of ["GBP", "USD", "EUR"] as const) {
    for (const tier of ["plus", "pro"] as const) {
      const id = getStallPlanStripePriceId(tier, currency).priceId;
      if (id) ids.set(id, { tier, currency });
    }
  }
  for (const item of sub.items?.data ?? []) {
    const hit = ids.get(item.price?.id ?? "");
    if (hit) return hit;
  }
  return null;
}

interface SyncDeps {
  stripe?: Stripe;
  /** The subscription was just read from Stripe, so it is not read again. */
  fresh?: boolean;
}

export type SyncOutcome =
  | { handled: false }
  | {
      handled: true;
      action: "applied" | "downgraded" | "kept" | "skipped_gift" | "ignored_stale" | "duplicate_cancelled";
      tier?: StallPlanTier;
    };

/**
 * Brings one stall in line with its Stripe subscription. Called for subscription created, updated and
 * deleted events and after a plan checkout. Safe to run twice and in any order.
 */
export async function syncStallSubscription(
  admin: Admin,
  eventSub: Stripe.Subscription,
  deps: SyncDeps = {}
): Promise<SyncOutcome> {
  // Webhook events can arrive late or out of order (an old "active" after "deleted"). Act on what Stripe says
  // now, not on the event payload.
  const sub = deps.stripe && !deps.fresh ? await deps.stripe.subscriptions.retrieve(eventSub.id) : eventSub;
  const storeIdFromMeta = sub.metadata?.storeId;
  const isOurs = sub.metadata?.kind === "stall_plan";

  const { data: row } = await admin
    .from("stall_subscriptions")
    .select("store_id, stripe_subscription_id, status")
    .eq("stripe_subscription_id", sub.id)
    .maybeSingle();
  const storeId: string | undefined = (row as { store_id?: string } | null)?.store_id ?? (isOurs ? storeIdFromMeta : undefined);
  if (!storeId) return { handled: false };

  const { data: store } = await admin
    .from("stores")
    .select("id, lane, current_plan_name, plan_source")
    .eq("id", storeId)
    .maybeSingle();
  if (!store || store.lane !== "stall") return { handled: false };

  const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer?.id ?? null;
  const plan = planFromSubscription(sub);
  // A subscription on a price we do not know is not a stall plan: leave the stall alone and say so.
  if (!plan) {
    console.error("[stall-billing] subscription on an unknown price", sub.id);
    return { handled: false };
  }

  const current = await loadStallSubscription(admin, storeId);
  const ended = ENDED_STATUSES.has(sub.status);

  // A second live subscription for the same stall (two checkouts paid): keep the first, cancel and refund this one.
  if (current && current.stripe_subscription_id !== sub.id && LIVE_STATUSES.has(sub.status)) {
    let currentLive = LIVE_STATUSES.has(current.status);
    if (currentLive && deps.stripe) {
      const stored = await deps.stripe.subscriptions.retrieve(current.stripe_subscription_id);
      currentLive = LIVE_STATUSES.has(stored.status);
    }
    if (currentLive) {
      if (!deps.stripe) throw new Error("A duplicate stall subscription needs Stripe to cancel it");
      await cancelDuplicateSubscription(deps.stripe, sub);
      return { handled: true, action: "duplicate_cancelled" };
    }
  }

  // An old subscription ending must not downgrade the stall's newer one.
  if (current && current.stripe_subscription_id !== sub.id && LIVE_STATUSES.has(current.status) && ended) {
    return { handled: true, action: "ignored_stale" };
  }

  const periodEndUnix = (sub as unknown as { current_period_end?: number }).current_period_end
    ?? (sub.items?.data?.[0] as unknown as { current_period_end?: number } | undefined)?.current_period_end;
  const { error: upsertError } = await admin.from("stall_subscriptions").upsert(
    {
      store_id: storeId,
      stripe_customer_id: customerId,
      stripe_subscription_id: sub.id,
      tier: plan.tier,
      currency: plan.currency,
      status: sub.status,
      cancel_at_period_end: sub.cancel_at_period_end === true,
      current_period_end: periodEndUnix ? new Date(periodEndUnix * 1000).toISOString() : null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "store_id" }
  );
  if (upsertError) throw new Error(`Could not save the stall subscription: ${upsertError.code ?? "unknown"}`);

  if (isGiftedStall(store)) {
    console.warn("[stall-billing] subscription event for a gifted stall left alone", storeId);
    return { handled: true, action: "skipped_gift" };
  }

  if (sub.status === "active" || sub.status === "trialing") {
    return { handled: true, ...(await setStallPlan(admin, store, plan.tier, "stripe")) };
  }
  if (ended) {
    return { handled: true, ...(await setStallPlan(admin, store, "basic", "signup")) };
  }
  // past_due, incomplete, paused: Stripe is still retrying or waiting. The plan stays as it is.
  return { handled: true, action: "kept" };
}

export async function refundInvoicePayment(stripe: Stripe, invoiceRef: string | Stripe.Invoice | null | undefined) {
  if (!invoiceRef) return;
  const invoice = typeof invoiceRef === "string" ? await stripe.invoices.retrieve(invoiceRef) : invoiceRef;
  const pi = (invoice as unknown as { payment_intent?: string | { id: string } | null }).payment_intent;
  const intentId = typeof pi === "string" ? pi : pi?.id;
  if (!intentId) return;
  await stripe.refunds.create({ payment_intent: intentId, reason: "duplicate" }, { idempotencyKey: `stall-dup-${intentId}` });
}

async function cancelDuplicateSubscription(stripe: Stripe, sub: Stripe.Subscription) {
  console.error("[stall-billing] duplicate stall subscription, cancelling and refunding", sub.id);
  await stripe.subscriptions.cancel(sub.id, { prorate: false, invoice_now: false });
  await refundInvoicePayment(stripe, sub.latest_invoice as string | Stripe.Invoice | null);
}

/**
 * A plan change decides what happens to connected domains: dropping to Basic starts the same 14-day grace as
 * a Store (domain keeps working, seller is told), going back to Plus or Pro clears it. Never blocks billing.
 */
async function syncDomainGrace(storeId: string, planSlug: string, customDomainAllowed: boolean) {
  try {
    const { handlePlanDowngradeDomainCheck } = await import("@/lib/domains/downgrade");
    await handlePlanDowngradeDomainCheck(storeId, planSlug, customDomainAllowed);
  } catch (err) {
    console.error("[stall-billing] domain grace check failed", err instanceof Error ? err.message : "unknown");
  }
}

/**
 * Plus and Pro include some paid themes (Mochi Cat). They are written down as purchases of 0 so the stall keeps
 * them after the plan ends, and so the shop can tell a kept theme from one whose purchase was refunded.
 */
async function grantIncludedThemes(admin: Admin, storeId: string) {
  const { data: rows } = await admin.from("stall_theme_catalog").select("theme_code, price_tier, included_in_plus, pro_only");
  const catalog = mergeStallThemeCatalog((rows ?? []) as StallThemeCatalogRow[]);
  const included = Object.values(catalog).filter((o) => o.kind === "paid" && o.includedInPlus);
  if (included.length === 0) return;
  const { error } = await admin.from("stall_theme_purchases").upsert(
    included.map((o) => ({
      store_id: storeId,
      theme_code: o.code,
      currency: "GBP",
      amount_minor: 0,
      stripe_session_id: `plan_included:${storeId}:${o.code}`,
      stripe_payment_intent_id: null,
    })),
    { onConflict: "store_id,theme_code", ignoreDuplicates: true }
  );
  if (error) console.error("[stall-billing] could not record included themes", error.code);
}

async function setStallPlan(
  admin: Admin,
  store: { id: string; current_plan_name?: string | null; plan_source?: string | null },
  tier: StallPlanTier,
  source: "stripe" | "signup"
): Promise<{ action: "applied" | "downgraded" | "kept"; tier: StallPlanTier }> {
  const before = getStallPlanTier(store.current_plan_name);
  const slug = STALL_PLAN_LIMITS[tier].slug;
  const rank = { basic: 0, plus: 1, pro: 2 } as const;
  // Never overwrite a gift, even if it changed since we read the row.
  const { data, error } = await admin
    .from("stores")
    .update({ current_plan_name: slug, plan_source: source })
    .eq("id", store.id)
    .eq("lane", "stall")
    .neq("plan_source", "admin_gift")
    .select("id");
  if (error) throw new Error(`Could not set the stall plan: ${error.code ?? "unknown"}`);
  if (!data || data.length === 0) return { action: "kept", tier: before };
  await syncDomainGrace(store.id, slug, STALL_PLAN_LIMITS[tier].allowCustomDomain);
  if (tier !== "basic") await grantIncludedThemes(admin, store.id);
  if (before !== tier) {
    const event = tier === "basic" ? "cancelled" : before === "basic" ? "started" : "changed";
    await sendStallPlanChangedEmail(admin, {
      storeId: store.id,
      event,
      newPlanCode: slug,
      previousPlanCode: STALL_PLAN_LIMITS[before].slug,
      dedupeKey: `${event}-${slug}-${new Date().toISOString().slice(0, 10)}`,
    });
  }
  if (rank[tier] < rank[before]) {
    await applyPlanDowngrade(admin, store.id, tier);
    return { action: "downgraded", tier };
  }
  return { action: "applied", tier };
}

/** checkout.session.completed / async_payment_succeeded for the theme shop and plan checkouts. */
export async function handleStallBillingCheckout(
  admin: Admin,
  session: Stripe.Checkout.Session,
  deps: { stripe: Stripe }
): Promise<boolean> {
  const kind = session.metadata?.kind;
  if (kind !== "stall_theme" && kind !== "stall_plan") return false;
  const storeId = session.metadata?.storeId;
  if (!storeId) throw new Error("Stall billing checkout without a store");

  if (kind === "stall_theme") {
    // Delayed payment methods finish later; the success event comes again as async_payment_succeeded.
    if (session.payment_status !== "paid") return true;
    const code = (session.metadata?.themeCode || "").toLowerCase();
    const { data: store } = await admin.from("stores").select("id, lane").eq("id", storeId).maybeSingle();
    if (!store || store.lane !== "stall") throw new Error("Stall theme paid for a store that is not a stall");
    const intent = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null;
    const { data: inserted, error } = await admin
      .from("stall_theme_purchases")
      .upsert(
        {
          store_id: storeId,
          theme_code: code,
          currency: (session.currency || session.metadata?.currency || "gbp").toUpperCase(),
          amount_minor: Math.max(0, Math.round(session.amount_total ?? 0)),
          stripe_session_id: session.id,
          stripe_payment_intent_id: intent,
        },
        { onConflict: "store_id,theme_code", ignoreDuplicates: true }
      )
      .select("id");
    if (error) throw new Error(`Could not save the theme purchase: ${error.code ?? "unknown"}`);
    if (!inserted || inserted.length === 0) {
      // The stall already has this theme. The same event again is fine; a different payment is a double
      // purchase (two open checkouts) and is refunded.
      const { data: existing } = await admin
        .from("stall_theme_purchases")
        .select("stripe_session_id, stripe_payment_intent_id")
        .eq("store_id", storeId)
        .eq("theme_code", code)
        .maybeSingle();
      const sameSale = existing?.stripe_session_id === session.id || (intent && existing?.stripe_payment_intent_id === intent);
      if (!sameSale && intent) {
        console.error("[stall-billing] theme bought twice, refunding the second payment", storeId, code);
        await deps.stripe.refunds.create({ payment_intent: intent, reason: "duplicate" }, { idempotencyKey: `stall-dup-${intent}` });
      }
    }
    return true;
  }

  const subId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
  if (!subId) return true;
  const sub = await deps.stripe.subscriptions.retrieve(subId);
  await syncStallSubscription(admin, sub, { ...deps, fresh: true });
  return true;
}

/** A refunded or disputed theme payment takes the purchase away again. */
export async function revokeStallThemePurchase(admin: Admin, paymentIntentId: string): Promise<boolean> {
  const { data, error } = await admin
    .from("stall_theme_purchases")
    .delete()
    .eq("stripe_payment_intent_id", paymentIntentId)
    .select("id");
  if (error) throw new Error(`Could not remove the theme purchase: ${error.code ?? "unknown"}`);
  return Boolean(data && data.length > 0);
}
