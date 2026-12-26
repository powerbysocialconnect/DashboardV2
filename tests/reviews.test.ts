import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { getPlan, planIncludesReviews } from "../lib/billing/plans";
import {
  isReviewsAddonSubscriptionActive,
  isWebsiteOnlyPlanForReviews,
  REVIEWS_ADDON_SLUG,
  storeCanPurchaseReviewsAddon,
  storeHasReviews,
} from "../lib/reviews/plan";
import {
  buildProductReviewJsonLd,
  buildReviewSummary,
  checkReviewRateLimit,
  escapeIlikePattern,
  sanitizeReviewText,
  serializeReviewJsonLd,
  validateReviewSubmission,
} from "../lib/reviews/validation";
import { resolveReviewsEnabled } from "../lib/themes/storefrontConfig";
import { getThemeByCode } from "../lib/themes/registry";
import { getNavTree } from "../lib/dashboard/navigation";
import {
  handleReviewsAddonConfirmGet,
  handleReviewsAddonDelete,
  handleReviewsAddonPost,
  REVIEWS_ADDON_ENV,
} from "../lib/billing/reviewsAddon";

// ---------------------------------------------------------------------------
// 1. Plan gating (every plan in REVIEWS_PRD.md section 2)
// ---------------------------------------------------------------------------

const INCLUDED_PLANS = [
  "premium-store",
  "pro-store",
  "website-store-blog",
  "custom-store",
  "custom-site",
] as const;

const ADDON_ELIGIBLE_PLANS = [
  "launch-store",
  "starter-store",
  "growth-store",
  "maintain-store",
  "starter-site",
] as const;

const WEBSITE_ONLY_PLANS = [
  "basic-site",
  "entry-site",
  "growth-site",
  "premium-site",
  "pro-site",
  "website-blog",
  "website-bookings-blog",
  "maintenance-site",
] as const;

test("planIncludesReviews: true on Premium Store, Pro Store, Website + Store + Blog, Custom Store, Custom Site", () => {
  for (const slug of INCLUDED_PLANS) {
    assert.equal(planIncludesReviews(slug), true, `expected ${slug} to include reviews`);
    assert.equal(isWebsiteOnlyPlanForReviews(slug), false, `${slug} must not be website-only`);
    assert.equal(
      storeCanPurchaseReviewsAddon({ current_plan_name: slug }),
      false,
      `${slug} already includes reviews so add-on purchase should be false`
    );
    assert.equal(
      storeHasReviews({ current_plan_name: slug, reviews_addon_active: false }),
      true,
      `${slug} should have reviews without add-on`
    );
  }
});

test("lower shop plans + Starter Site trial: excluded by default, unlocked with £10/mo reviews add-on", () => {
  for (const slug of ADDON_ELIGIBLE_PLANS) {
    assert.equal(planIncludesReviews(slug), false, `expected ${slug} NOT to include reviews`);
    assert.equal(isWebsiteOnlyPlanForReviews(slug), false, `${slug} is eligible for add-on`);
    assert.equal(
      storeCanPurchaseReviewsAddon({ current_plan_name: slug }),
      true,
      `expected ${slug} to allow £10/month add-on`
    );
    assert.equal(
      storeHasReviews({ current_plan_name: slug, reviews_addon_active: false }),
      false,
      `${slug} without add-on should NOT have reviews`
    );
    assert.equal(
      storeHasReviews({ current_plan_name: slug, reviews_addon_active: true }),
      true,
      `${slug} WITH add-on should have reviews`
    );
  }
});

test("website-only plans: never offered reviews even if reviews_addon_active is true", () => {
  for (const slug of WEBSITE_ONLY_PLANS) {
    assert.equal(planIncludesReviews(slug), false, `expected ${slug} NOT to include reviews`);
    assert.equal(isWebsiteOnlyPlanForReviews(slug), true, `expected ${slug} to be website-only`);
    assert.equal(
      storeCanPurchaseReviewsAddon({ current_plan_name: slug }),
      false,
      `expected ${slug} NOT to allow add-on`
    );
    assert.equal(
      storeHasReviews({ current_plan_name: slug, reviews_addon_active: true }),
      false,
      `${slug} must never enable product reviews`
    );
  }
});

test("Store Maintenance display name has no emoji", () => {
  const plan = getPlan("maintain-store");
  assert.equal(plan.displayName, "Store Maintenance");
  assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(plan.displayName));
});

test("downgrade or add-on cancellation hides reviews on storefront (without deleting data)", () => {
  const themeDef = getThemeByCode("core");
  assert.ok(themeDef?.supportsReviews);

  // Active on Premium with reviewsEnabled = true -> visible
  assert.equal(
    resolveReviewsEnabled(
      themeDef,
      { reviewsEnabled: true },
      { current_plan_name: "premium-store", reviews_addon_active: false }
    ),
    true
  );

  // Downgraded to Growth without add-on -> hidden even though reviewsEnabled stayed true
  assert.equal(
    resolveReviewsEnabled(
      themeDef,
      { reviewsEnabled: true },
      { current_plan_name: "growth-store", reviews_addon_active: false }
    ),
    false
  );

  // Add-on purchased on Growth -> visible again
  assert.equal(
    resolveReviewsEnabled(
      themeDef,
      { reviewsEnabled: true },
      { current_plan_name: "growth-store", reviews_addon_active: true }
    ),
    true
  );

  // Add-on cancelled -> hidden again
  assert.equal(
    resolveReviewsEnabled(
      themeDef,
      { reviewsEnabled: true },
      { current_plan_name: "growth-store", reviews_addon_active: false }
    ),
    false
  );
});

// ---------------------------------------------------------------------------
// 2. All 12 shop themes declare supportsReviews: true
// ---------------------------------------------------------------------------

test("all 12 shop themes support customer product reviews", () => {
  const shopThemes = [
    "core",
    "motion",
    "velune",
    "morrowfen",
    "glowing",
    "northform",
    "rosethimble",
    "sableacre",
    "beauty-klub",
    "repvale",
    "pegandgable",
    "lucintric",
  ];
  for (const code of shopThemes) {
    const def = getThemeByCode(code);
    assert.ok(def, `missing theme ${code}`);
    assert.equal(def.supportsReviews, true, `expected ${code} to have supportsReviews: true`);
  }
});

// ---------------------------------------------------------------------------
// 3. Dashboard sidebar hides Reviews in website (site) mode
// ---------------------------------------------------------------------------

test("dashboard navigation includes Reviews for stores and hides it for websites", () => {
  const storeNav = getNavTree(false);
  const siteNav = getNavTree(true);
  assert.ok(storeNav.some((item) => item.href === "/dashboard/reviews"));
  assert.ok(!siteNav.some((item) => item.href === "/dashboard/reviews"));
});

// ---------------------------------------------------------------------------
// 4. Validation, sanitisation, JSON-LD, and rate limiting
// ---------------------------------------------------------------------------

test("validateReviewSubmission enforces required fields, strips HTML, and catches honeypot", () => {
  const bot = validateReviewSubmission({
    rating: 5,
    body: "Great product!",
    authorName: "Bot",
    authorEmail: "bot@example.com",
    website: "https://spam.example",
  });
  assert.equal(bot.ok, true);
  assert.equal(bot.honeypot, true);

  const badRating = validateReviewSubmission({
    rating: 6,
    body: "Nice item",
    authorName: "Alice",
    authorEmail: "alice@example.com",
  });
  assert.equal(badRating.ok, false);

  const ok = validateReviewSubmission({
    rating: 5,
    title: "<b>Loved it</b>",
    body: "<script>alert(1)</script>Really solid stitching and fast delivery.",
    authorName: "Jane Doe",
    authorEmail: "  JANE@Example.COM ",
  });
  assert.equal(ok.ok, true);
  if (ok.ok && !ok.honeypot) {
    assert.equal(ok.data.title, "Loved it");
    assert.equal(ok.data.body, "alert(1)Really solid stitching and fast delivery.");
    assert.equal(ok.data.authorEmail, "jane@example.com");
  }

  assert.equal(sanitizeReviewText("<p>Hello\u0000World</p>", 50), "HelloWorld");
});

test("buildReviewSummary and buildProductReviewJsonLd return null on 0 reviews and valid schema on >=1", () => {
  assert.equal(buildReviewSummary([]), null);
  assert.equal(
    buildProductReviewJsonLd({ productName: "Mug", summary: null, reviews: [] }),
    null
  );

  const summary = buildReviewSummary([5, 4, 5]);
  assert.deepEqual(summary, { average: 4.7, count: 3 });

  const ld = buildProductReviewJsonLd({
    productName: "Stoneware Mug",
    productUrl: "https://shop.example/product/mug",
    summary,
    reviews: [
      {
        id: "r1",
        rating: 5,
        title: "Daily favourite",
        body: "Keeps coffee warm.",
        author: "Marek",
        verified: true,
        createdAt: "2026-12-16T10:00:00.000Z",
      },
    ],
  });
  assert.ok(ld);
  assert.equal(ld["@type"], "Product");
  assert.equal((ld.aggregateRating as any).ratingValue, "4.7");
  assert.equal((ld.aggregateRating as any).reviewCount, 3);
});

test("checkReviewRateLimit blocks after 5 submissions in 15 minutes", () => {
  const key = `test-ip-${Date.now()}`;
  const now = 1_700_000_000_000;
  for (let i = 0; i < 5; i++) {
    assert.equal(checkReviewRateLimit(key, now + i * 1000), true);
  }
  assert.equal(checkReviewRateLimit(key, now + 6000), false);
  // After 15 minutes, allowed again
  assert.equal(checkReviewRateLimit(key, now + 16 * 60 * 1000), true);
});

// ---------------------------------------------------------------------------
// 5. Reviews add-on checkout route & session confirmation
// ---------------------------------------------------------------------------

function makeFakeClients(storeRow: Record<string, unknown> | null, userId = "owner-1") {
  const updates: Array<{ table: string; patch: Record<string, unknown> }> = [];
  const createSupabase = async () =>
    ({
      auth: {
        getUser: async () => ({
          data: { user: { id: userId, email: "owner@example.com" } },
          error: null,
        }),
      },
    }) as any;

  const createAdmin = () =>
    ({
      from: (table: string) => ({
        select: () => ({
          eq: () => ({
            order: () => ({
              limit: () => ({
                maybeSingle: async () => ({
                  data:
                    table === "store_theme_configs"
                      ? { id: "cfg-1", theme_code: "core", theme_settings: {} }
                      : null,
                }),
              }),
            }),
            maybeSingle: async () => ({
              data:
                table === "stores"
                  ? storeRow
                  : table === "profiles"
                    ? { stripe_customer_id: "cus_test_123" }
                    : null,
            }),
          }),
        }),
        update: (patch: Record<string, unknown>) => {
          updates.push({ table, patch });
          const chain: any = {
            eq: () => chain,
            is: () => chain,
            select: () => ({
              maybeSingle: async () => ({ data: storeRow ? { id: storeRow.id } : null, error: null }),
            }),
            then: (resolve: (v: unknown) => void) => resolve({ data: null, error: null }),
          };
          return chain;
        },
        insert: async (row: Record<string, unknown>) => {
          updates.push({ table, patch: row });
          return { error: null };
        },
      }),
    }) as any;

  return { createSupabase, createAdmin, updates };
}

test("handleReviewsAddonPost enforces plan eligibility, honest 503 when env missing, and creates checkout session", async () => {
  const req = new NextRequest("http://localhost:3000/api/dashboard/stores/s1/reviews-addon", {
    method: "POST",
  });

  // Website-only plan -> 400
  {
    const { createSupabase, createAdmin } = makeFakeClients({
      id: "s1",
      owner_id: "owner-1",
      current_plan_name: "entry-site",
      reviews_addon_active: false,
    });
    const res = await handleReviewsAddonPost(req, "s1", { createSupabase, createAdmin });
    assert.equal(res.status, 400);
    const json = await res.json();
    assert.equal(json.code, "website_only_plan");
  }

  // Premium plan -> 400 already included
  {
    const { createSupabase, createAdmin } = makeFakeClients({
      id: "s1",
      owner_id: "owner-1",
      current_plan_name: "premium-store",
      reviews_addon_active: false,
    });
    const res = await handleReviewsAddonPost(req, "s1", { createSupabase, createAdmin });
    assert.equal(res.status, 400);
    const json = await res.json();
    assert.equal(json.code, "already_included");
  }

  // Missing STRIPE_ADDON_REVIEWS_MONTHLY -> honest 503
  const prevPrice = process.env[REVIEWS_ADDON_ENV];
  const prevKey = process.env.STRIPE_SECRET_KEY;
  try {
    delete process.env[REVIEWS_ADDON_ENV];
    process.env.STRIPE_SECRET_KEY = "sk_test_fake";
    const { createSupabase, createAdmin } = makeFakeClients({
      id: "s1",
      owner_id: "owner-1",
      current_plan_name: "growth-store",
      reviews_addon_active: false,
    });
    const res = await handleReviewsAddonPost(req, "s1", { createSupabase, createAdmin });
    assert.equal(res.status, 503);
    const json = await res.json();
    assert.equal(json.error, "Reviews add-on checkout is not configured yet");

    // Configured -> creates Stripe subscription checkout session with reviews-monthly metadata
    process.env[REVIEWS_ADDON_ENV] = "price_test_reviews_10gbp";
    let capturedParams: any = null;
    const resOk = await handleReviewsAddonPost(req, "s1", {
      createSupabase,
      createAdmin,
      createCheckoutSession: async (_key, params) => {
        capturedParams = params;
        return { id: "cs_test_123", url: "https://checkout.stripe.com/c/pay/cs_test_123" };
      },
    });
    assert.equal(resOk.status, 200);
    const okJson = await resOk.json();
    assert.equal(okJson.sessionId, "cs_test_123");
    assert.equal(capturedParams.mode, "subscription");
    assert.equal(capturedParams.metadata.addons, REVIEWS_ADDON_SLUG);
    assert.equal(capturedParams.line_items[0].price, "price_test_reviews_10gbp");
  } finally {
    if (prevPrice === undefined) delete process.env[REVIEWS_ADDON_ENV];
    else process.env[REVIEWS_ADDON_ENV] = prevPrice;
    if (prevKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = prevKey;
  }
});

test("handleReviewsAddonConfirmGet activates add-on and switches storefront reviews on", async () => {
  const prevKey = process.env.STRIPE_SECRET_KEY;
  process.env.STRIPE_SECRET_KEY = "sk_test_fake";
  try {
    const req = new NextRequest(
      "http://localhost:3000/api/dashboard/stores/s1/reviews-addon?session_id=cs_test_paid"
    );
    const { createSupabase, createAdmin, updates } = makeFakeClients({
      id: "s1",
      owner_id: "owner-1",
    });
    const res = await handleReviewsAddonConfirmGet(req, "s1", {
      createSupabase,
      createAdmin,
      retrieveCheckoutSession: async () =>
        ({
          id: "cs_test_paid",
          status: "complete",
          payment_status: "paid",
          subscription: "sub_test_999",
          metadata: { storeId: "s1", addons: REVIEWS_ADDON_SLUG },
        }) as any,
      retrieveSubscription: async () =>
        ({
          id: "sub_test_999",
          status: "active",
          metadata: { storeId: "s1", addons: REVIEWS_ADDON_SLUG },
          items: { data: [{ id: "si_test_999", price: { id: "price_reviews_monthly" } }] },
          latest_invoice: {
            id: "in_test_999",
            status: "paid",
            charge: { id: "ch_test_999", refunded: false, amount: 1000, amount_refunded: 0 },
          },
        }) as any,
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.addonActive, true);
    assert.ok(
      updates.some(
        (u) =>
          u.table === "stores" &&
          u.patch.reviews_addon_active === true &&
          u.patch.reviews_addon_subscription_id === "sub_test_999"
      )
    );
    assert.ok(
      updates.some(
        (u) =>
          u.table === "store_theme_configs" &&
          (u.patch.theme_settings as any)?.reviewsEnabled === true
      )
    );
  } finally {
    if (prevKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = prevKey;
  }
});

// ---------------------------------------------------------------------------
// 5. Security & lifecycle regressions (Sage review)
// ---------------------------------------------------------------------------

test("serializeReviewJsonLd escapes </script breakout and U+2028/U+2029", () => {
  const jsonLd = buildProductReviewJsonLd({
    productName: "Mug </script><script>alert(1)</script>",
    summary: { average: 5, count: 1 },
    reviews: [
      {
        id: "r-xss",
        author: "Alex",
        rating: 5,
        title: "Great </script\u2028line\u2029para",
        body: "Still valid JSON after escaping.",
        createdAt: "2026-12-17T00:00:00.000Z",
        verified: false,
      },
    ],
  });
  assert.ok(jsonLd);
  const serialized = serializeReviewJsonLd(jsonLd);
  assert.ok(!serialized.includes("<"), "raw '<' must never appear in script JSON-LD");
  assert.ok(!serialized.toLowerCase().includes("</script"), "must not contain closing script tag");
  assert.ok(!serialized.includes("\u2028"), "must escape U+2028");
  assert.ok(!serialized.includes("\u2029"), "must escape U+2029");
  assert.ok(serialized.includes("\\u003c/script"));
  const parsed = JSON.parse(serialized);
  assert.equal(parsed.review[0].name, "Great </script\u2028line\u2029para");
});

test("escapeIlikePattern neutralises LIKE wildcards such as %@x.co", () => {
  assert.equal(escapeIlikePattern("%@x.co"), "\\%@x.co");
  assert.equal(escapeIlikePattern("a_b\\c%@x.co"), "a\\_b\\\\c\\%@x.co");
  assert.equal(escapeIlikePattern("shopper@example.com"), "shopper@example.com");
});

test("isReviewsAddonSubscriptionActive keeps reviews on while past_due, hides on canceled/unpaid/deleted", () => {
  assert.equal(isReviewsAddonSubscriptionActive("customer.subscription.updated", "active"), true);
  assert.equal(isReviewsAddonSubscriptionActive("customer.subscription.updated", "trialing"), true);
  assert.equal(isReviewsAddonSubscriptionActive("customer.subscription.updated", "past_due"), true);
  assert.equal(isReviewsAddonSubscriptionActive("customer.subscription.updated", "canceled"), false);
  assert.equal(isReviewsAddonSubscriptionActive("customer.subscription.updated", "unpaid"), false);
  assert.equal(isReviewsAddonSubscriptionActive("customer.subscription.deleted", "active"), false);
});

test("handleReviewsAddonDelete cancels standalone Stripe subscription and clears add-on flags", async () => {
  const prevKey = process.env.STRIPE_SECRET_KEY;
  process.env.STRIPE_SECRET_KEY = "sk_test_fake";
  try {
    const req = new NextRequest(
      "http://localhost:3000/api/dashboard/stores/s1/reviews-addon",
      { method: "DELETE" }
    );
    const { createSupabase, createAdmin, updates } = makeFakeClients({
      id: "s1",
      owner_id: "owner-1",
      reviews_addon_active: true,
      reviews_addon_subscription_id: "sub_redundant_123",
    });
    const cancelledSubs: string[] = [];
    const res = await handleReviewsAddonDelete(req, "s1", {
      createSupabase,
      createAdmin,
      retrieveSubscription: async () =>
        ({
          id: "sub_redundant_123",
          status: "active",
          metadata: { storeId: "s1", addons: REVIEWS_ADDON_SLUG },
          items: { data: [{ id: "si_standalone_1", price: { id: "price_reviews_m" } }] },
        }) as any,
      cancelSubscription: async (_key, subId) => {
        cancelledSubs.push(subId);
      },
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.cancelled, true);
    assert.equal(json.mode, "subscription");
    assert.deepEqual(cancelledSubs, ["sub_redundant_123"]);
    assert.ok(
      updates.some(
        (u) =>
          u.table === "stores" &&
          u.patch.reviews_addon_active === false &&
          u.patch.reviews_addon_subscription_id === null &&
          u.patch.reviews_addon_subscription_item_id === null
      )
    );
  } finally {
    if (prevKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = prevKey;
  }
});

test("handleReviewsAddonDelete (bundled, item id null) retrieves sub, finds reviews item by price id, and deletes ONLY that item", async () => {
  const prevKey = process.env.STRIPE_SECRET_KEY;
  const prevMonthly = process.env[REVIEWS_ADDON_ENV];
  process.env.STRIPE_SECRET_KEY = "sk_test_fake";
  process.env[REVIEWS_ADDON_ENV] = "price_reviews_monthly_test";
  try {
    const req = new NextRequest(
      "http://localhost:3000/api/dashboard/stores/s1/reviews-addon",
      { method: "DELETE" }
    );
    const { createSupabase, createAdmin, updates } = makeFakeClients({
      id: "s1",
      owner_id: "owner-1",
      reviews_addon_active: true,
      reviews_addon_subscription_id: "sub_bundled_plan_789",
      reviews_addon_subscription_item_id: null,
    });
    const cancelledSubs: string[] = [];
    const deletedItems: string[] = [];
    const res = await handleReviewsAddonDelete(req, "s1", {
      createSupabase,
      createAdmin,
      retrieveSubscription: async () =>
        ({
          id: "sub_bundled_plan_789",
          status: "active",
          metadata: { planSlug: "growth-store", addons: REVIEWS_ADDON_SLUG },
          items: {
            data: [
              { id: "si_plan_growth", price: { id: "price_growth_monthly" } },
              { id: "si_reviews_found", price: { id: "price_reviews_monthly_test" } },
            ],
          },
        }) as any,
      cancelSubscription: async (_key, subId) => {
        cancelledSubs.push(subId);
      },
      deleteSubscriptionItem: async (_key, itemId) => {
        deletedItems.push(itemId);
      },
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.cancelled, true);
    assert.equal(json.mode, "item");
    assert.equal(json.subscriptionItemId, "si_reviews_found");
    assert.deepEqual(deletedItems, ["si_reviews_found"]);
    assert.deepEqual(cancelledSubs, [], "must NEVER cancel the bundled plan subscription");
    assert.ok(
      updates.some(
        (u) =>
          u.table === "stores" &&
          u.patch.reviews_addon_active === false &&
          u.patch.reviews_addon_subscription_id === null &&
          u.patch.reviews_addon_subscription_item_id === null
      )
    );
  } finally {
    if (prevKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = prevKey;
    if (prevMonthly === undefined) delete process.env[REVIEWS_ADDON_ENV];
    else process.env[REVIEWS_ADDON_ENV] = prevMonthly;
  }
});

test("handleReviewsAddonDelete (bundled, item id null, unknown price) returns 409 and changes nothing", async () => {
  const prevKey = process.env.STRIPE_SECRET_KEY;
  const prevMonthly = process.env[REVIEWS_ADDON_ENV];
  process.env.STRIPE_SECRET_KEY = "sk_test_fake";
  delete process.env[REVIEWS_ADDON_ENV];
  try {
    const req = new NextRequest(
      "http://localhost:3000/api/dashboard/stores/s1/reviews-addon",
      { method: "DELETE" }
    );
    const { createSupabase, createAdmin, updates } = makeFakeClients({
      id: "s1",
      owner_id: "owner-1",
      reviews_addon_active: true,
      reviews_addon_subscription_id: "sub_bundled_plan_789",
      reviews_addon_subscription_item_id: null,
    });
    const cancelledSubs: string[] = [];
    const deletedItems: string[] = [];
    const res = await handleReviewsAddonDelete(req, "s1", {
      createSupabase,
      createAdmin,
      retrieveSubscription: async () =>
        ({
          id: "sub_bundled_plan_789",
          status: "active",
          metadata: { planSlug: "growth-store", addons: REVIEWS_ADDON_SLUG },
          items: {
            data: [
              { id: "si_plan_growth", price: { id: "price_growth_monthly" } },
              { id: "si_reviews_unmatched", price: { id: "price_unknown_reviews" } },
            ],
          },
        }) as any,
      cancelSubscription: async (_key, subId) => {
        cancelledSubs.push(subId);
      },
      deleteSubscriptionItem: async (_key, itemId) => {
        deletedItems.push(itemId);
      },
    });
    assert.equal(res.status, 409);
    assert.deepEqual(cancelledSubs, []);
    assert.deepEqual(deletedItems, []);
    assert.equal(updates.length, 0, "must NOT clear DB flags when item cannot be determined");
  } finally {
    if (prevKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = prevKey;
    if (prevMonthly === undefined) delete process.env[REVIEWS_ADDON_ENV];
    else process.env[REVIEWS_ADDON_ENV] = prevMonthly;
  }
});

test("handleReviewsAddonDelete fails with 503 and keeps DB flags intact when STRIPE_SECRET_KEY is missing", async () => {
  const prevKey = process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_SECRET_KEY;
  try {
    const req = new NextRequest(
      "http://localhost:3000/api/dashboard/stores/s1/reviews-addon",
      { method: "DELETE" }
    );
    const { createSupabase, createAdmin, updates } = makeFakeClients({
      id: "s1",
      owner_id: "owner-1",
      reviews_addon_active: true,
      reviews_addon_subscription_id: "sub_active_123",
      reviews_addon_subscription_item_id: "si_reviews_123",
    });
    const res = await handleReviewsAddonDelete(req, "s1", {
      createSupabase,
      createAdmin,
    });
    assert.equal(res.status, 503);
    assert.equal(updates.length, 0, "must NOT clear DB flags when Stripe key is missing");
  } finally {
    if (prevKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = prevKey;
  }
});

test("reviewsAddon handlers never leak raw Stripe error messages in 500 responses", async () => {
  const prevKey = process.env.STRIPE_SECRET_KEY;
  const prevPrice = process.env[REVIEWS_ADDON_ENV];
  process.env.STRIPE_SECRET_KEY = "sk_test_fake";
  process.env[REVIEWS_ADDON_ENV] = "price_reviews_m";
  const secretLeak = "Stripe internal detail: cus_secret_999 invalid";
  try {
    // POST
    {
      const req = new NextRequest("http://localhost:3000/api/dashboard/stores/s1/reviews-addon", {
        method: "POST",
      });
      const { createSupabase, createAdmin } = makeFakeClients({
        id: "s1",
        owner_id: "owner-1",
        current_plan_name: "growth-store",
        reviews_addon_active: false,
      });
      const res = await handleReviewsAddonPost(req, "s1", {
        createSupabase,
        createAdmin,
        createCheckoutSession: async () => {
          throw new Error(secretLeak);
        },
      });
      assert.equal(res.status, 500);
      const json = await res.json();
      assert.ok(!String(json.error).includes("cus_secret_999"));
    }
    // GET confirm
    {
      const req = new NextRequest(
        "http://localhost:3000/api/dashboard/stores/s1/reviews-addon?session_id=cs_test_err"
      );
      const { createSupabase, createAdmin } = makeFakeClients({
        id: "s1",
        owner_id: "owner-1",
      });
      const res = await handleReviewsAddonConfirmGet(req, "s1", {
        createSupabase,
        createAdmin,
        retrieveCheckoutSession: async () => {
          throw new Error(secretLeak);
        },
      });
      assert.equal(res.status, 500);
      const json = await res.json();
      assert.ok(!String(json.error).includes("cus_secret_999"));
    }
    // DELETE
    {
      const req = new NextRequest("http://localhost:3000/api/dashboard/stores/s1/reviews-addon", {
        method: "DELETE",
      });
      const { createSupabase, createAdmin } = makeFakeClients({
        id: "s1",
        owner_id: "owner-1",
        reviews_addon_active: true,
        reviews_addon_subscription_id: "sub_err",
        reviews_addon_subscription_item_id: "si_err",
      });
      const res = await handleReviewsAddonDelete(req, "s1", {
        createSupabase,
        createAdmin,
        deleteSubscriptionItem: async () => {
          throw new Error(secretLeak);
        },
      });
      assert.equal(res.status, 500);
      const json = await res.json();
      assert.ok(!String(json.error).includes("cus_secret_999"));
    }
  } finally {
    if (prevKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = prevKey;
    if (prevPrice === undefined) delete process.env[REVIEWS_ADDON_ENV];
    else process.env[REVIEWS_ADDON_ENV] = prevPrice;
  }
});

test("handleReviewsAddonDelete deletes ONLY the subscription item when bundled in a plan subscription", async () => {
  const prevKey = process.env.STRIPE_SECRET_KEY;
  process.env.STRIPE_SECRET_KEY = "sk_test_fake";
  try {
    const req = new NextRequest(
      "http://localhost:3000/api/dashboard/stores/s1/reviews-addon",
      { method: "DELETE" }
    );
    const { createSupabase, createAdmin, updates } = makeFakeClients({
      id: "s1",
      owner_id: "owner-1",
      reviews_addon_active: true,
      reviews_addon_subscription_id: "sub_growth_plan_123",
      reviews_addon_subscription_item_id: "si_reviews_item_456",
    });
    const cancelledSubs: string[] = [];
    const deletedItems: string[] = [];
    const res = await handleReviewsAddonDelete(req, "s1", {
      createSupabase,
      createAdmin,
      cancelSubscription: async (_key, subId) => {
        cancelledSubs.push(subId);
      },
      deleteSubscriptionItem: async (_key, itemId) => {
        deletedItems.push(itemId);
      },
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.cancelled, true);
    assert.equal(json.mode, "item");
    assert.deepEqual(deletedItems, ["si_reviews_item_456"]);
    assert.deepEqual(cancelledSubs, [], "must NOT cancel the bundled plan subscription");
    assert.ok(
      updates.some(
        (u) =>
          u.table === "stores" &&
          u.patch.reviews_addon_active === false &&
          u.patch.reviews_addon_subscription_id === null &&
          u.patch.reviews_addon_subscription_item_id === null
      )
    );
  } finally {
    if (prevKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = prevKey;
  }
});
