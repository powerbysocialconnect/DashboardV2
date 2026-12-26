import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import type Stripe from "stripe";
import {
  handleReviewsAddonCheckoutWebhook,
  handleReviewsAddonConfirmGet,
  handleReviewsAddonSubscriptionWebhook,
  REVIEWS_ADDON_ENV,
} from "../lib/billing/reviewsAddon";
import {
  resolveReviewsAddonConfirmBanner,
  REVIEWS_ADDON_SLUG,
  storeHasReviews,
} from "../lib/reviews/plan";

interface StoreRow {
  id: string;
  owner_id: string;
  current_plan_name?: string | null;
  reviews_addon_active?: boolean;
  reviews_addon_subscription_id?: string | null;
  reviews_addon_subscription_item_id?: string | null;
  updated_at?: string | null;
}

function makeFakeClients(initialStore: StoreRow) {
  const store: StoreRow = { ...initialStore };
  const updates: Array<{ table: string; patch: Record<string, unknown> }> = [];
  const addonPurchases: Array<Record<string, unknown>> = [];

  const createSupabase = (async () => ({
    auth: {
      getUser: async () => ({
        data: { user: { id: store.owner_id, email: "owner@test.local" } },
        error: null,
      }),
    },
  })) as any;

  const admin = {
    from: (table: string) => ({
      select: () => ({
        eq: (_col: string, val: unknown) => ({
          maybeSingle: async () => {
            if (table === "stores") {
              const current = (store as unknown as Record<string, unknown>)[_col] ?? null;
              return { data: current === val ? { ...store } : null, error: null };
            }
            if (table === "addon_purchases") {
              const found = addonPurchases.find((p) => p.stripe_session_id === val) ?? null;
              return { data: found ? { id: "ap_1" } : null, error: null };
            }
            return { data: null, error: null };
          },
          order: () => ({
            limit: () => ({
              maybeSingle: async () => ({ data: null, error: null }),
            }),
          }),
        }),
      }),
      update: (patch: Record<string, unknown>) => {
        const filters: Array<{ op: "eq" | "is"; col: string; val: unknown }> = [];
        const applyIfMatched = () => {
          if (table === "stores") {
            const matched = filters.every((f) => {
              const current = (store as unknown as Record<string, unknown>)[f.col] ?? null;
              return f.op === "is" ? current === f.val : current === f.val;
            });
            if (!matched) return false;
            updates.push({ table, patch });
            Object.assign(store, patch);
            return true;
          }
          updates.push({ table, patch });
          return true;
        };
        const chain: any = {
          eq: (col: string, val: unknown) => {
            filters.push({ op: "eq", col, val });
            return chain;
          },
          is: (col: string, val: unknown) => {
            filters.push({ op: "is", col, val });
            return chain;
          },
          select: () => ({
            maybeSingle: async () => {
              const matched = applyIfMatched();
              return { data: matched ? { id: store.id } : null, error: null };
            },
          }),
          then: (resolve: (v: unknown) => void, reject?: (e: unknown) => void) => {
            try {
              applyIfMatched();
              resolve({ data: null, error: null });
            } catch (err) {
              if (reject) reject(err);
            }
          },
        };
        return chain;
      },
      insert: async (patch: Record<string, unknown>) => {
        updates.push({ table, patch });
        if (table === "addon_purchases") addonPurchases.push(patch);
        return { data: null, error: null };
      },
    }),
  };

  return { store, updates, addonPurchases, admin: admin as any, createSupabase, createAdmin: () => admin as any };
}

function withStripeEnv<T>(fn: () => Promise<T>): Promise<T> {
  const prevKey = process.env.STRIPE_SECRET_KEY;
  const prevPrice = process.env[REVIEWS_ADDON_ENV];
  process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
  process.env[REVIEWS_ADDON_ENV] = "price_reviews_monthly";
  return fn().finally(() => {
    if (prevKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = prevKey;
    if (prevPrice === undefined) delete process.env[REVIEWS_ADDON_ENV];
    else process.env[REVIEWS_ADDON_ENV] = prevPrice;
  });
}

function makeSession(overrides: Record<string, unknown> = {}): Stripe.Checkout.Session {
  return {
    id: "cs_test_1",
    status: "complete",
    payment_status: "paid",
    subscription: "sub_test_1",
    amount_total: 1000,
    metadata: { storeId: "s1", userId: "owner-1", addons: REVIEWS_ADDON_SLUG },
    ...overrides,
  } as unknown as Stripe.Checkout.Session;
}

function makeSub(overrides: Record<string, unknown> = {}): Stripe.Subscription {
  return {
    id: "sub_test_1",
    status: "active",
    metadata: { storeId: "s1", addons: REVIEWS_ADDON_SLUG },
    items: { data: [{ id: "si_reviews_1", price: { id: "price_reviews_monthly" } }] },
    latest_invoice: {
      id: "in_1",
      status: "paid",
      charge: { id: "ch_1", refunded: false, amount: 1000, amount_refunded: 0 },
    },
    ...overrides,
  } as unknown as Stripe.Subscription;
}

test("REPRO: reopening an old success link after cancelling must NOT reactivate Reviews", async () => {
  await withStripeEnv(async () => {
    const req = new NextRequest(
      "http://localhost:3000/api/dashboard/stores/s1/reviews-addon?session_id=cs_old_cancelled"
    );
    const { store, updates, createSupabase, createAdmin } = makeFakeClients({
      id: "s1",
      owner_id: "owner-1",
      current_plan_name: "launch-store",
      reviews_addon_active: false,
      reviews_addon_subscription_id: null,
      reviews_addon_subscription_item_id: null,
    });

    const res = await handleReviewsAddonConfirmGet(req, "s1", {
      createSupabase,
      createAdmin,
      retrieveCheckoutSession: async () =>
        makeSession({ id: "cs_old_cancelled", subscription: "sub_cancelled_1" }),
      retrieveSubscription: async () =>
        makeSub({ id: "sub_cancelled_1", status: "canceled" }),
    });

    assert.equal(res.status, 400);
    assert.equal(store.reviews_addon_active, false);
    assert.equal(updates.length, 0);
  });
});

test("REPRO: old link opened after re-buying must NOT overwrite the new subscription ID", async () => {
  await withStripeEnv(async () => {
    const req = new NextRequest(
      "http://localhost:3000/api/dashboard/stores/s1/reviews-addon?session_id=cs_old_cancelled"
    );
    const { store, updates, createSupabase, createAdmin } = makeFakeClients({
      id: "s1",
      owner_id: "owner-1",
      current_plan_name: "launch-store",
      reviews_addon_active: true,
      reviews_addon_subscription_id: "sub_new_active_2",
      reviews_addon_subscription_item_id: null,
    });

    const res = await handleReviewsAddonConfirmGet(req, "s1", {
      createSupabase,
      createAdmin,
      retrieveCheckoutSession: async () =>
        makeSession({ id: "cs_old_cancelled", subscription: "sub_old_cancelled_1" }),
      retrieveSubscription: async () =>
        makeSub({ id: "sub_old_cancelled_1", status: "canceled" }),
    });

    assert.equal(res.status, 400);
    assert.equal(store.reviews_addon_active, true);
    assert.equal(store.reviews_addon_subscription_id, "sub_new_active_2");
    assert.equal(updates.length, 0);
  });
});

test("refuses expired, unpaid, incomplete, missing-subscription, wrong-store, and unknown subscriptions with zero DB writes", async () => {
  await withStripeEnv(async () => {
    const cases: Array<{
      name: string;
      session: Stripe.Checkout.Session;
      retrieveSubscription?: () => Promise<Stripe.Subscription>;
    }> = [
      {
        name: "expired session",
        session: makeSession({ status: "expired", payment_status: "unpaid" }),
      },
      {
        name: "complete but unpaid session",
        session: makeSession({ status: "complete", payment_status: "unpaid" }),
      },
      {
        name: "missing subscription on session",
        session: makeSession({ subscription: null }),
      },
      {
        name: "another store session",
        session: makeSession({ metadata: { storeId: "other-store", addons: REVIEWS_ADDON_SLUG } }),
      },
      {
        name: "another store subscription metadata",
        session: makeSession(),
        retrieveSubscription: async () =>
          makeSub({ metadata: { storeId: "other-store", addons: REVIEWS_ADDON_SLUG } }),
      },
      {
        name: "incomplete subscription",
        session: makeSession(),
        retrieveSubscription: async () => makeSub({ status: "incomplete" }),
      },
      {
        name: "incomplete_expired subscription",
        session: makeSession(),
        retrieveSubscription: async () => makeSub({ status: "incomplete_expired" }),
      },
      {
        name: "unpaid subscription",
        session: makeSession(),
        retrieveSubscription: async () => makeSub({ status: "unpaid" }),
      },
      {
        name: "subscription Stripe no longer knows (resource_missing)",
        session: makeSession(),
        retrieveSubscription: async () => {
          const err = Object.assign(new Error("No such subscription"), {
            code: "resource_missing",
            statusCode: 404,
          });
          throw err;
        },
      },
    ];

    for (const c of cases) {
      const req = new NextRequest(
        "http://localhost:3000/api/dashboard/stores/s1/reviews-addon?session_id=cs_test_refuse"
      );
      const { store, updates, createSupabase, createAdmin } = makeFakeClients({
        id: "s1",
        owner_id: "owner-1",
        current_plan_name: "launch-store",
        reviews_addon_active: false,
        reviews_addon_subscription_id: null,
      });

      const res = await handleReviewsAddonConfirmGet(req, "s1", {
        createSupabase,
        createAdmin,
        retrieveCheckoutSession: async () => c.session,
        retrieveSubscription: c.retrieveSubscription ?? (async () => makeSub()),
      });

      assert.equal(res.status, 400, `expected 400 for ${c.name}`);
      assert.equal(store.reviews_addon_active, false, `must not activate for ${c.name}`);
      assert.equal(updates.length, 0, `must write nothing for ${c.name}`);
    }
  });
});

test("bundled plan subscription stays active after deleting Reviews item: confirm link must refuse", async () => {
  await withStripeEnv(async () => {
    const req = new NextRequest(
      "http://localhost:3000/api/dashboard/stores/s1/reviews-addon?session_id=cs_bundled_removed"
    );
    const { store, updates, createSupabase, createAdmin } = makeFakeClients({
      id: "s1",
      owner_id: "owner-1",
      current_plan_name: "growth-store",
      reviews_addon_active: false,
      reviews_addon_subscription_id: null,
      reviews_addon_subscription_item_id: null,
    });

    const res = await handleReviewsAddonConfirmGet(req, "s1", {
      createSupabase,
      createAdmin,
      retrieveCheckoutSession: async () =>
        makeSession({ id: "cs_bundled_removed", subscription: "sub_bundled_1" }),
      retrieveSubscription: async () =>
        makeSub({
          id: "sub_bundled_1",
          status: "active",
          metadata: { storeId: "s1", planSlug: "growth-store", addons: REVIEWS_ADDON_SLUG },
          items: { data: [{ id: "si_plan_only", price: { id: "price_growth_plan" } }] },
        }),
    });

    assert.equal(res.status, 400);
    assert.equal(store.reviews_addon_active, false);
    assert.equal(updates.length, 0);
  });
});

test("fully refunded purchase on an active subscription must NOT activate Reviews", async () => {
  await withStripeEnv(async () => {
    // 1. Refunded directly on invoice.charge
    {
      const req = new NextRequest(
        "http://localhost:3000/api/dashboard/stores/s1/reviews-addon?session_id=cs_refunded_1"
      );
      const { store, updates, createSupabase, createAdmin } = makeFakeClients({
        id: "s1",
        owner_id: "owner-1",
        reviews_addon_active: false,
        reviews_addon_subscription_id: null,
      });

      const res = await handleReviewsAddonConfirmGet(req, "s1", {
        createSupabase,
        createAdmin,
        retrieveCheckoutSession: async () => makeSession({ id: "cs_refunded_1" }),
        retrieveSubscription: async () =>
          makeSub({
            status: "active",
            latest_invoice: {
              id: "in_ref_1",
              status: "paid",
              charge: { id: "ch_ref_1", refunded: true, amount: 1000, amount_refunded: 1000 },
            },
          }),
      });

      assert.equal(res.status, 400);
      assert.equal(store.reviews_addon_active, false);
      assert.equal(updates.length, 0);
    }

    // 2. Refunded via invoice.payment_intent.latest_charge (when invoice.charge is null)
    {
      const req = new NextRequest(
        "http://localhost:3000/api/dashboard/stores/s1/reviews-addon?session_id=cs_refunded_2"
      );
      const { store, updates, createSupabase, createAdmin } = makeFakeClients({
        id: "s1",
        owner_id: "owner-1",
        reviews_addon_active: false,
        reviews_addon_subscription_id: null,
      });

      const res = await handleReviewsAddonConfirmGet(req, "s1", {
        createSupabase,
        createAdmin,
        retrieveCheckoutSession: async () => makeSession({ id: "cs_refunded_2" }),
        retrieveSubscription: async () =>
          makeSub({
            status: "active",
            latest_invoice: {
              id: "in_ref_2",
              status: "paid",
              charge: null,
              payment_intent: {
                id: "pi_ref_2",
                latest_charge: { id: "ch_ref_2", refunded: false, amount: 1000, amount_refunded: 1000 },
              },
            },
          }),
      });

      assert.equal(res.status, 400);
      assert.equal(store.reviews_addon_active, false);
      assert.equal(updates.length, 0);
    }
  });
});

test("transient Stripe read failure returns retryable 503 and does NOT activate", async () => {
  await withStripeEnv(async () => {
    const req = new NextRequest(
      "http://localhost:3000/api/dashboard/stores/s1/reviews-addon?session_id=cs_stripe_down"
    );
    const { store, updates, createSupabase, createAdmin } = makeFakeClients({
      id: "s1",
      owner_id: "owner-1",
      reviews_addon_active: false,
      reviews_addon_subscription_id: null,
    });

    const res = await handleReviewsAddonConfirmGet(req, "s1", {
      createSupabase,
      createAdmin,
      retrieveCheckoutSession: async () => makeSession({ id: "cs_stripe_down" }),
      retrieveSubscription: async () => {
        throw new Error("ETIMEDOUT connecting to api.stripe.com");
      },
    });

    assert.equal(res.status, 503);
    const json = await res.json();
    assert.ok(!String(json.error).includes("ETIMEDOUT"));
    assert.equal(store.reviews_addon_active, false);
    assert.equal(updates.length, 0);
  });
});

test("valid flows still work: first purchase, trialing, buying again after cancel, repeat visit while active, plans including Reviews", async () => {
  await withStripeEnv(async () => {
    // 1. First purchase + 2. Repeat visit while active
    {
      const { store, updates, createSupabase, createAdmin } = makeFakeClients({
        id: "s1",
        owner_id: "owner-1",
        current_plan_name: "launch-store",
        reviews_addon_active: false,
        reviews_addon_subscription_id: null,
        updated_at: "2026-12-26T09:00:00.000Z",
      });

      const req = new NextRequest(
        "http://localhost:3000/api/dashboard/stores/s1/reviews-addon?session_id=cs_first"
      );
      const res1 = await handleReviewsAddonConfirmGet(req, "s1", {
        createSupabase,
        createAdmin,
        retrieveCheckoutSession: async () => makeSession({ id: "cs_first", subscription: "sub_first" }),
        retrieveSubscription: async () => makeSub({ id: "sub_first", status: "active" }),
      });
      assert.equal(res1.status, 200);
      assert.equal(store.reviews_addon_active, true);
      assert.equal(store.reviews_addon_subscription_id, "sub_first");

      const storeUpdatesBeforeRepeat = updates.filter((u) => u.table === "stores").length;
      const res2 = await handleReviewsAddonConfirmGet(req, "s1", {
        createSupabase,
        createAdmin,
        retrieveCheckoutSession: async () => makeSession({ id: "cs_first", subscription: "sub_first" }),
        retrieveSubscription: async () => makeSub({ id: "sub_first", status: "active" }),
      });
      assert.equal(res2.status, 200);
      assert.equal(
        updates.filter((u) => u.table === "stores").length,
        storeUpdatesBeforeRepeat,
        "repeat visit while active should not rewrite stores"
      );
    }

    // 3. Trialing subscription with no_payment_required
    {
      const { store, createSupabase, createAdmin } = makeFakeClients({
        id: "s1",
        owner_id: "owner-1",
        reviews_addon_active: false,
        reviews_addon_subscription_id: null,
      });
      const req = new NextRequest(
        "http://localhost:3000/api/dashboard/stores/s1/reviews-addon?session_id=cs_trial"
      );
      const res = await handleReviewsAddonConfirmGet(req, "s1", {
        createSupabase,
        createAdmin,
        retrieveCheckoutSession: async () =>
          makeSession({ id: "cs_trial", payment_status: "no_payment_required", subscription: "sub_trial" }),
        retrieveSubscription: async () =>
          makeSub({ id: "sub_trial", status: "trialing", latest_invoice: null }),
      });
      assert.equal(res.status, 200);
      assert.equal(store.reviews_addon_active, true);
      assert.equal(store.reviews_addon_subscription_id, "sub_trial");
    }

    // 4. Buying again after cancelling
    {
      const { store, createSupabase, createAdmin } = makeFakeClients({
        id: "s1",
        owner_id: "owner-1",
        reviews_addon_active: false,
        reviews_addon_subscription_id: null,
      });
      const req = new NextRequest(
        "http://localhost:3000/api/dashboard/stores/s1/reviews-addon?session_id=cs_rebuy"
      );
      const res = await handleReviewsAddonConfirmGet(req, "s1", {
        createSupabase,
        createAdmin,
        retrieveCheckoutSession: async () => makeSession({ id: "cs_rebuy", subscription: "sub_rebuy_2" }),
        retrieveSubscription: async () => makeSub({ id: "sub_rebuy_2", status: "active" }),
      });
      assert.equal(res.status, 200);
      assert.equal(store.reviews_addon_active, true);
      assert.equal(store.reviews_addon_subscription_id, "sub_rebuy_2");
    }

    // 5. Plans that include Reviews keep Reviews even when an old cancelled add-on link is refused
    {
      const { store, createSupabase, createAdmin } = makeFakeClients({
        id: "s1",
        owner_id: "owner-1",
        current_plan_name: "premium-store",
        reviews_addon_active: false,
        reviews_addon_subscription_id: null,
      });
      const req = new NextRequest(
        "http://localhost:3000/api/dashboard/stores/s1/reviews-addon?session_id=cs_old_pre_upgrade"
      );
      const res = await handleReviewsAddonConfirmGet(req, "s1", {
        createSupabase,
        createAdmin,
        retrieveCheckoutSession: async () => makeSession({ id: "cs_old_pre_upgrade" }),
        retrieveSubscription: async () => makeSub({ status: "canceled" }),
      });
      assert.equal(res.status, 400);
      assert.equal(store.reviews_addon_active, false);
      assert.equal(storeHasReviews(store), true, "plan that includes Reviews still has Reviews");
    }
  });
});

test("race condition: owner cancels between Stripe read and DB write -> CAS catches it and refuses", async () => {
  await withStripeEnv(async () => {
    const req = new NextRequest(
      "http://localhost:3000/api/dashboard/stores/s1/reviews-addon?session_id=cs_race"
    );
    const { store, updates, createSupabase, createAdmin } = makeFakeClients({
      id: "s1",
      owner_id: "owner-1",
      reviews_addon_active: false,
      reviews_addon_subscription_id: null,
      updated_at: "2026-12-26T09:00:00.000Z",
    });

    let stripeCalls = 0;
    const res = await handleReviewsAddonConfirmGet(req, "s1", {
      createSupabase,
      createAdmin,
      retrieveCheckoutSession: async () => makeSession({ id: "cs_race", subscription: "sub_race" }),
      retrieveSubscription: async () => {
        stripeCalls++;
        if (stripeCalls === 1) {
          // Simulate owner cancelling right after the first Stripe read completes:
          // DB updated_at advances and Stripe sub becomes canceled before our DB write runs.
          store.updated_at = "2026-12-26T09:00:01.000Z";
          return makeSub({ id: "sub_race", status: "active" });
        }
        return makeSub({ id: "sub_race", status: "canceled" });
      },
    });

    assert.equal(stripeCalls, 2, "should re-verify against Stripe after CAS miss");
    assert.equal(res.status, 400, "must refuse once re-read sees cancellation");
    assert.equal(store.reviews_addon_active, false);
    assert.equal(updates.length, 0);
  });
});

test("webhook checkout.session.completed: refuses cancelled sub, keeps addon_purchases record, and throws on transient Stripe error for retry", async () => {
  await withStripeEnv(async () => {
    // 1. Late/resent webhook after cancellation: does NOT reactivate store, DOES keep purchase record
    {
      const { store, addonPurchases, admin } = makeFakeClients({
        id: "s1",
        owner_id: "owner-1",
        reviews_addon_active: false,
        reviews_addon_subscription_id: null,
      });

      const handled = await handleReviewsAddonCheckoutWebhook(
        admin,
        makeSession({ id: "cs_late_webhook", subscription: "sub_cancelled" }),
        {
          retrieveSubscription: async () => makeSub({ id: "sub_cancelled", status: "canceled" }),
        }
      );

      assert.equal(handled, true);
      assert.equal(store.reviews_addon_active, false, "late webhook must not reactivate cancelled add-on");
      assert.equal(addonPurchases.length, 1, "must keep addon_purchases record");
      assert.equal(addonPurchases[0].stripe_session_id, "cs_late_webhook");
    }

    // 2. Active subscription via webhook: activates store and records purchase
    {
      const { store, addonPurchases, admin } = makeFakeClients({
        id: "s1",
        owner_id: "owner-1",
        reviews_addon_active: false,
        reviews_addon_subscription_id: null,
      });

      const handled = await handleReviewsAddonCheckoutWebhook(
        admin,
        makeSession({ id: "cs_live_webhook", subscription: "sub_live" }),
        {
          retrieveSubscription: async () => makeSub({ id: "sub_live", status: "active" }),
        }
      );

      assert.equal(handled, true);
      assert.equal(store.reviews_addon_active, true);
      assert.equal(store.reviews_addon_subscription_id, "sub_live");
      assert.equal(addonPurchases.length, 1);
    }

    // 3. Transient Stripe read failure in webhook: throws so webhook rolls back dedupe & Stripe retries
    {
      const { store, addonPurchases, admin } = makeFakeClients({
        id: "s1",
        owner_id: "owner-1",
        reviews_addon_active: false,
        reviews_addon_subscription_id: null,
      });

      await assert.rejects(
        handleReviewsAddonCheckoutWebhook(
          admin,
          makeSession({ id: "cs_retry_webhook", subscription: "sub_retry" }),
          {
            retrieveSubscription: async () => {
              throw new Error("Stripe 502 Bad Gateway");
            },
          }
        ),
        /Could not verify your Reviews subscription/
      );
      assert.equal(store.reviews_addon_active, false);
      assert.equal(addonPurchases.length, 0, "failed retryable webhook must not insert partial purchase");
    }
  });
});

test("subscription webhook: late active updated event after cancel must NOT reactivate Reviews", async () => {
  await withStripeEnv(async () => {
    const { store, updates, admin } = makeFakeClients({
      id: "s1",
      owner_id: "owner-1",
      reviews_addon_active: false,
      reviews_addon_subscription_id: null,
      reviews_addon_subscription_item_id: null,
      updated_at: "2026-12-26T09:05:00.000Z",
    });

    // Delayed/retried customer.subscription.updated carrying old "active" snapshot after cancel
    const staleActiveEventSub = makeSub({ id: "sub_cancelled_old", status: "active" });
    await handleReviewsAddonSubscriptionWebhook(
      admin,
      "customer.subscription.updated",
      staleActiveEventSub,
      {
        retrieveSubscription: async () => makeSub({ id: "sub_cancelled_old", status: "canceled" }),
      }
    );

    assert.equal(store.reviews_addon_active, false, "must not reactivate from stale active snapshot");
    assert.equal(store.reviews_addon_subscription_id, null);
    assert.equal(updates.length, 0);
  });
});

test("subscription webhook: late deleted event for old subscription must NOT switch off newly bought subscription", async () => {
  await withStripeEnv(async () => {
    const { store, updates, admin } = makeFakeClients({
      id: "s1",
      owner_id: "owner-1",
      reviews_addon_active: true,
      reviews_addon_subscription_id: "sub_new_active_2",
      reviews_addon_subscription_item_id: null,
      updated_at: "2026-12-26T09:10:00.000Z",
    });

    const oldDeletedSub = makeSub({ id: "sub_old_cancelled_1", status: "canceled" });
    await handleReviewsAddonSubscriptionWebhook(
      admin,
      "customer.subscription.deleted",
      oldDeletedSub,
      {
        retrieveSubscription: async () => {
          throw new Error("should not even need to call Stripe for unmatched deleted event");
        },
      }
    );

    assert.equal(store.reviews_addon_active, true, "must keep new active subscription on");
    assert.equal(store.reviews_addon_subscription_id, "sub_new_active_2");
    assert.equal(updates.length, 0);
  });
});

test("subscription webhook: unmatched active event activates when live Stripe confirms active, never overwrites another active sub, and throws on transient Stripe error", async () => {
  await withStripeEnv(async () => {
    // 1. Live active standalone subscription activates cleanly
    {
      const { store, admin } = makeFakeClients({
        id: "s1",
        owner_id: "owner-1",
        reviews_addon_active: false,
        reviews_addon_subscription_id: null,
      });

      const sub = makeSub({ id: "sub_brand_new", status: "active" });
      await handleReviewsAddonSubscriptionWebhook(admin, "customer.subscription.updated", sub, {
        retrieveSubscription: async () => sub,
      });

      assert.equal(store.reviews_addon_active, true);
      assert.equal(store.reviews_addon_subscription_id, "sub_brand_new");
    }

    // 2. Different active subscription already saved on store: never overwritten
    {
      const { store, updates, admin } = makeFakeClients({
        id: "s1",
        owner_id: "owner-1",
        reviews_addon_active: true,
        reviews_addon_subscription_id: "sub_current_active",
      });

      const otherSub = makeSub({ id: "sub_other_active", status: "active" });
      await handleReviewsAddonSubscriptionWebhook(admin, "customer.subscription.updated", otherSub, {
        retrieveSubscription: async () => otherSub,
      });

      assert.equal(store.reviews_addon_active, true);
      assert.equal(store.reviews_addon_subscription_id, "sub_current_active");
      assert.equal(updates.length, 0);
    }

    // 3. Transient Stripe read failure throws so webhook rolls back dedupe & Stripe retries
    {
      const { store, updates, admin } = makeFakeClients({
        id: "s1",
        owner_id: "owner-1",
        reviews_addon_active: false,
        reviews_addon_subscription_id: null,
      });

      const sub = makeSub({ id: "sub_transient", status: "active" });
      await assert.rejects(
        handleReviewsAddonSubscriptionWebhook(admin, "customer.subscription.updated", sub, {
          retrieveSubscription: async () => {
            throw new Error("Stripe 503 Service Unavailable");
          },
        }),
        /Could not verify your Reviews subscription/
      );

      assert.equal(store.reviews_addon_active, false);
      assert.equal(updates.length, 0);
    }
  });
});


test("dashboard confirm banner: honest wording for ok, refused 4xx, already-active 409, and retryable 503/network", () => {
  const okBanner = resolveReviewsAddonConfirmBanner({ ok: true, status: 200 });
  assert.equal(okBanner.tone, "ok");
  assert.match(okBanner.text, /now active/i);

  const refused400 = resolveReviewsAddonConfirmBanner({
    ok: false,
    status: 400,
    code: "subscription_inactive",
  });
  assert.equal(refused400.tone, "err");
  assert.match(refused400.text, /can't switch Reviews on/i);
  assert.ok(!/payment received/i.test(refused400.text), "refused link must never claim payment received");

  const alreadyActive409 = resolveReviewsAddonConfirmBanner({
    ok: false,
    status: 409,
    code: "different_active_subscription",
  });
  assert.equal(alreadyActive409.tone, "info");
  assert.match(alreadyActive409.text, /already active/i);
  assert.ok(!/payment received/i.test(alreadyActive409.text));
  assert.ok(!/can't switch Reviews on/i.test(alreadyActive409.text));

  for (const retryCase of [
    { ok: false, status: 503, code: "stripe_read_failed" },
    { ok: false, status: 500, code: null },
    { ok: false, status: null, code: null },
    { ok: false, status: 409, code: "concurrent_update" },
  ]) {
    const b = resolveReviewsAddonConfirmBanner(retryCase);
    assert.equal(b.tone, "info");
    assert.match(b.text, /couldn't confirm/i);
    assert.match(b.text, /refresh/i);
    assert.ok(!/payment received/i.test(b.text));
    assert.ok(!/will finish activating/i.test(b.text));
  }
});


test("subscription webhook: throws on DB lookup or update error so Stripe retries", async () => {
  await withStripeEnv(async () => {
    const sub = makeSub({ id: "sub_db_err", status: "canceled" });

    // 1. Lookup error on deleted event must throw (never silently ignore)
    const failingLookupAdmin = {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: { message: "connection reset" } }),
          }),
        }),
      }),
    } as any;

    await assert.rejects(
      handleReviewsAddonSubscriptionWebhook(
        failingLookupAdmin,
        "customer.subscription.deleted",
        sub
      ),
      /Could not look up Reviews add-on subscription store/
    );

    // 2. Update error on matched store must throw so Stripe retries
    const failingUpdateAdmin = {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: { id: "s1", reviews_addon_subscription_item_id: null },
              error: null,
            }),
          }),
        }),
        update: () => {
          const chain: any = {
            eq: () => chain,
            then: (resolve: (v: unknown) => void) =>
              resolve({ data: null, error: { message: "deadlock detected" } }),
          };
          return chain;
        },
      }),
    } as any;

    await assert.rejects(
      handleReviewsAddonSubscriptionWebhook(
        failingUpdateAdmin,
        "customer.subscription.deleted",
        sub
      ),
      /Could not update Reviews add-on subscription state/
    );
  });
});
