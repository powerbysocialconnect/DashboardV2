import assert from "node:assert/strict";
import test from "node:test";
import type Stripe from "stripe";
import { resolveReviewsAddonSubscriptionUpdate } from "../lib/billing/reviewsAddon";

function makeSub(overrides: Partial<Stripe.Subscription> & { itemsData?: Array<{ id: string; priceId: string }> }): Stripe.Subscription {
  const { itemsData = [], ...rest } = overrides;
  return {
    id: "sub_test_1",
    status: "active",
    metadata: {},
    items: {
      data: itemsData.map((it) => ({
        id: it.id,
        price: { id: it.priceId },
      })),
    },
    ...rest,
  } as unknown as Stripe.Subscription;
}

const reviewPrices = new Set(["price_reviews_monthly", "price_reviews_yearly"]);

test("bundled upgrade to plan that includes reviews immediately clears add-on (no flicker)", () => {
  const sub = makeSub({
    id: "sub_bundled_1",
    status: "active",
    metadata: { storeId: "store_1", planSlug: "premium", addons: "reviews-monthly" },
    itemsData: [
      { id: "si_plan", priceId: "price_premium" },
      { id: "si_reviews_old", priceId: "price_reviews_monthly" },
    ],
  });

  const first = resolveReviewsAddonSubscriptionUpdate({
    eventType: "customer.subscription.updated",
    subscription: sub,
    matchingStore: { id: "store_1", reviews_addon_subscription_item_id: "si_reviews_old" },
    reviewPriceIds: reviewPrices,
  });
  const second = resolveReviewsAddonSubscriptionUpdate({
    eventType: "customer.subscription.updated",
    subscription: sub,
    matchingStore: { id: "store_1", reviews_addon_subscription_item_id: "si_reviews_old" },
    reviewPriceIds: reviewPrices,
  });

  assert.deepEqual(first, {
    storeId: "store_1",
    update: {
      reviews_addon_active: false,
      reviews_addon_subscription_id: null,
      reviews_addon_subscription_item_id: null,
    },
  });
  assert.deepEqual(second, first);
});

test("bundled subscription with null savedItemId and no reviews item clears add-on", () => {
  const sub = makeSub({
    id: "sub_bundled_2",
    status: "active",
    metadata: { storeId: "store_2", planSlug: "growth", addons: "reviews-monthly" },
    itemsData: [{ id: "si_plan", priceId: "price_growth" }],
  });

  const result = resolveReviewsAddonSubscriptionUpdate({
    eventType: "customer.subscription.updated",
    subscription: sub,
    matchingStore: { id: "store_2", reviews_addon_subscription_item_id: null },
    reviewPriceIds: reviewPrices,
  });

  assert.deepEqual(result, {
    storeId: "store_2",
    update: {
      reviews_addon_active: false,
      reviews_addon_subscription_id: null,
      reviews_addon_subscription_item_id: null,
    },
  });
});

test("unmatched bundled subscription with addons=reviews-monthly metadata does not re-enable add-on", () => {
  const sub = makeSub({
    id: "sub_bundled_3",
    status: "active",
    metadata: { storeId: "store_3", planSlug: "growth", addons: "reviews-monthly" },
    itemsData: [
      { id: "si_plan", priceId: "price_growth" },
      { id: "si_reviews", priceId: "price_reviews_monthly" },
    ],
  });

  const result = resolveReviewsAddonSubscriptionUpdate({
    eventType: "customer.subscription.updated",
    subscription: sub,
    matchingStore: null,
    reviewPriceIds: reviewPrices,
  });

  assert.equal(result, null);
});

test("standalone reviews-monthly subscription activates when active and deactivates on delete", () => {
  const activeSub = makeSub({
    id: "sub_standalone_1",
    status: "active",
    metadata: { storeId: "store_4", addons: "reviews-monthly" },
    itemsData: [{ id: "si_reviews", priceId: "price_reviews_monthly" }],
  });

  assert.deepEqual(
    resolveReviewsAddonSubscriptionUpdate({
      eventType: "customer.subscription.updated",
      subscription: activeSub,
      matchingStore: null,
      reviewPriceIds: reviewPrices,
    }),
    {
      storeId: "store_4",
      update: {
        reviews_addon_active: true,
        reviews_addon_subscription_id: "sub_standalone_1",
        reviews_addon_subscription_item_id: null,
      },
    }
  );

  assert.deepEqual(
    resolveReviewsAddonSubscriptionUpdate({
      eventType: "customer.subscription.deleted",
      subscription: activeSub,
      matchingStore: { id: "store_4", reviews_addon_subscription_item_id: null },
      reviewPriceIds: reviewPrices,
    }),
    {
      storeId: "store_4",
      update: {
        reviews_addon_active: false,
        reviews_addon_subscription_id: null,
        reviews_addon_subscription_item_id: null,
      },
    }
  );
});
