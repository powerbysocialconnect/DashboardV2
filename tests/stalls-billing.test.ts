import test from "node:test";
import assert from "node:assert/strict";
import {
  createPlanCheckout,
  createThemeCheckout,
  handleStallBillingCheckout,
  planFromSubscription,
  revokeStallThemePurchase,
  stallCurrencyOf,
  syncStallSubscription,
} from "@/lib/stalls/stallBilling";
import { DEFAULT_STALL_THEME_CATALOG, resolveStallThemeAccess } from "@/lib/stalls/themeShop";
import { planDowngrade } from "@/lib/stalls/downgrade";
import { stallUpgradeEligibility } from "@/lib/stalls/upgrade";
import { fakeDb } from "./helpers-fake-db";

const ENV: Record<string, string> = {
  STRIPE_STALL_PLUS_MONTHLY: "price_plus_gbp",
  STRIPE_STALL_PRO_MONTHLY: "price_pro_gbp",
  STRIPE_STALL_PLUS_MONTHLY_USD: "price_plus_usd",
  STRIPE_STALL_PRO_MONTHLY_USD: "price_pro_usd",
  STRIPE_STALL_THEME_299: "price_theme299_gbp",
  STRIPE_STALL_THEME_299_USD: "price_theme299_usd",
};
for (const key of Object.keys(process.env)) if (key.startsWith("STRIPE_STALL_")) delete process.env[key];
Object.assign(process.env, ENV);

const store = (over: Record<string, unknown> = {}) => ({
  id: "s1",
  owner_id: "u1",
  lane: "stall",
  country: "GB",
  current_plan_name: "stall-basic",
  plan_source: "signup",
  ...over,
});

function fakeStripe() {
  const sessions: any[] = [];
  const updates: any[] = [];
  const stripe: any = {
    checkout: {
      sessions: {
        create: async (p: any) => (sessions.push(p), { id: `cs_${sessions.length}`, url: `https://stripe.test/${sessions.length}` }),
      },
    },
    subscriptions: {
      retrieve: async (id: string) => ({ id, items: { data: [{ id: "si_1" }] } }),
      update: async (id: string, p: any) => (updates.push({ id, ...p }), { ...subscription({ id }), items: { data: [{ id: "si_1", price: { id: p.items[0].price } }] } }),
    },
  };
  return { stripe, sessions, updates };
}

function subscription(over: Record<string, any> = {}): any {
  return {
    id: "sub_1",
    status: "active",
    customer: "cus_1",
    cancel_at_period_end: false,
    metadata: { kind: "stall_plan", storeId: "s1", tier: "pro" },
    items: { data: [{ id: "si_1", price: { id: "price_plus_gbp" } }] },
    current_period_end: 1893456000,
    ...over,
  };
}

// ---- currency and prices -------------------------------------------------------------------

test("seller currency comes from the seller country", () => {
  assert.equal(stallCurrencyOf({ country: "GB" }).currency, "GBP");
  assert.equal(stallCurrencyOf({ country: "US" }).currency, "USD");
  assert.equal(stallCurrencyOf({ country: "DE" }).currency, "EUR");
  assert.equal(stallCurrencyOf({ country: "GB", stall_shipping_config: { countryCode: "fr" } }).currency, "EUR");
});

test("a plan checkout in a currency with no price id fails and never uses GBP", async () => {
  const { stripe, sessions } = fakeStripe();
  const { admin } = fakeDb({});
  await assert.rejects(
    createPlanCheckout({ stripe, admin, origin: "http://x" }, { store: store({ country: "DE" }), tier: "plus", existing: null, customer: {} }),
    (e: any) => e.status === 503 && e.code === "PRICE_NOT_CONFIGURED" && /EUR/.test(e.message)
  );
  assert.equal(sessions.length, 0);
});

test("a theme checkout in a currency with no price id fails and never uses GBP", async () => {
  const { stripe, sessions } = fakeStripe();
  const { admin } = fakeDb({});
  await assert.rejects(
    createThemeCheckout(
      { stripe, admin, origin: "http://x" },
      { store: store({ country: "DE" }), themeCode: "mochi-cat", catalog: DEFAULT_STALL_THEME_CATALOG, owned: new Set(), customer: {} }
    ),
    (e: any) => e.status === 503 && e.code === "PRICE_NOT_CONFIGURED"
  );
  assert.equal(sessions.length, 0);
});

test("plan checkout uses the seller's currency price and carries the store in metadata", async () => {
  const { stripe, sessions } = fakeStripe();
  const { admin } = fakeDb({});
  await createPlanCheckout({ stripe, admin, origin: "http://x" }, { store: store({ country: "US" }), tier: "pro", existing: null, customer: { email: "a@b.c" } });
  assert.equal(sessions[0].mode, "subscription");
  assert.equal(sessions[0].line_items[0].price, "price_pro_usd");
  assert.equal(sessions[0].metadata.storeId, "s1");
  assert.equal(sessions[0].subscription_data.metadata.kind, "stall_plan");
  assert.equal(sessions[0].customer_email, "a@b.c");
});

// ---- plan gates ----------------------------------------------------------------------------

test("a gifted stall cannot buy a plan", async () => {
  const { stripe, sessions } = fakeStripe();
  const { admin } = fakeDb({});
  await assert.rejects(
    createPlanCheckout({ stripe, admin, origin: "http://x" }, { store: store({ plan_source: "admin_gift", current_plan_name: "stall-pro" }), tier: "plus", existing: null, customer: {} }),
    (e: any) => e.status === 409 && e.code === "GIFTED"
  );
  assert.equal(sessions.length, 0);
});

test("a store that is not a stall cannot use stall billing", async () => {
  const { stripe } = fakeStripe();
  const { admin } = fakeDb({});
  await assert.rejects(
    createPlanCheckout({ stripe, admin, origin: "http://x" }, { store: store({ lane: null }), tier: "plus", existing: null, customer: {} }),
    (e: any) => e.status === 404
  );
});

test("already on the plan is refused; a running plan is changed in place, not bought twice", async () => {
  const { stripe, sessions, updates } = fakeStripe();
  const { admin, tables } = fakeDb({ stores: [store({ current_plan_name: "stall-plus", plan_source: "stripe" })], stall_subscriptions: [] });
  const existing: any = { store_id: "s1", stripe_customer_id: "cus_1", stripe_subscription_id: "sub_1", tier: "plus", currency: "GBP", status: "active", cancel_at_period_end: false, current_period_end: null };
  await assert.rejects(
    createPlanCheckout({ stripe, admin, origin: "http://x" }, { store: store({ current_plan_name: "stall-plus" }), tier: "plus", existing, customer: {} }),
    (e: any) => e.code === "ALREADY_ON_PLAN"
  );
  const out = await createPlanCheckout({ stripe, admin, origin: "http://x" }, { store: store({ current_plan_name: "stall-plus" }), tier: "pro", existing, customer: {} });
  assert.deepEqual(out, { changed: true, tier: "pro" });
  assert.equal(sessions.length, 0);
  assert.equal(updates[0].items[0].price, "price_pro_gbp");
  assert.equal(tables.stores[0].current_plan_name, "stall-pro");
});

test("Pro-only themes cannot be bought, and owned or free themes are refused", async () => {
  const { stripe } = fakeStripe();
  const { admin } = fakeDb({});
  const base = { store: store(), catalog: DEFAULT_STALL_THEME_CATALOG, customer: {} };
  await assert.rejects(createThemeCheckout({ stripe, admin, origin: "x" }, { ...base, themeCode: "editorial-lookbook", owned: new Set() }), (e: any) => e.code === "PRO_ONLY");
  await assert.rejects(createThemeCheckout({ stripe, admin, origin: "x" }, { ...base, themeCode: "static-fm", owned: new Set() }), (e: any) => e.code === "THEME_FREE");
  await assert.rejects(createThemeCheckout({ stripe, admin, origin: "x" }, { ...base, themeCode: "mochi-cat", owned: new Set(["mochi-cat"]) }), (e: any) => e.code === "ALREADY_HAVE");
  await assert.rejects(createThemeCheckout({ stripe, admin, origin: "x" }, { ...base, themeCode: "nope", owned: new Set() }), (e: any) => e.code === "UNKNOWN_THEME");
});

test("a Basic stall buys Mochi once, with the stall in metadata", async () => {
  const { stripe, sessions } = fakeStripe();
  const { admin } = fakeDb({});
  await createThemeCheckout({ stripe, admin, origin: "http://x" }, { store: store(), themeCode: "Mochi-Cat", catalog: DEFAULT_STALL_THEME_CATALOG, owned: new Set(), customer: { email: "a@b.c" } });
  assert.equal(sessions[0].mode, "payment");
  assert.equal(sessions[0].line_items[0].price, "price_theme299_gbp");
  assert.deepEqual([sessions[0].metadata.kind, sessions[0].metadata.storeId, sessions[0].metadata.themeCode], ["stall_theme", "s1", "mochi-cat"]);
});

test("theme access matrix", () => {
  const catalog = DEFAULT_STALL_THEME_CATALOG;
  const ok = (tier: any, code: string, owned: string[] = [], current?: string) =>
    resolveStallThemeAccess({ tier, themeCode: code, catalog, owned: new Set(owned), currentCode: current }).allowed;
  assert.equal(ok("basic", "replay-rack"), true);
  assert.equal(ok("basic", "mochi-cat"), false);
  assert.equal(ok("basic", "mochi-cat", ["mochi-cat"]), true);
  assert.equal(ok("plus", "mochi-cat"), true);
  assert.equal(ok("basic", "editorial-lookbook"), false);
  assert.equal(ok("plus", "editorial-lookbook"), false);
  assert.equal(ok("pro", "editorial-lookbook"), true);
  assert.equal(ok("basic", "editorial-lookbook", ["editorial-lookbook"]), false);
  assert.equal(ok("plus", "editorial-lookbook", [], "editorial-lookbook"), true); // keeps what it has after a downgrade
  assert.equal(ok("pro", "not-a-theme"), false);
});

// ---- webhook -------------------------------------------------------------------------------

const themeSession = (over: Record<string, any> = {}): any => ({
  id: "cs_1",
  payment_status: "paid",
  payment_intent: "pi_1",
  amount_total: 299,
  currency: "gbp",
  metadata: { kind: "stall_theme", storeId: "s1", themeCode: "mochi-cat" },
  ...over,
});

test("a paid theme checkout records the purchase once, even if the event comes twice", async () => {
  const { stripe } = fakeStripe();
  const { admin, tables } = fakeDb({ stores: [store()], stall_theme_purchases: [] });
  assert.equal(await handleStallBillingCheckout(admin, themeSession(), { stripe }), true);
  assert.equal(await handleStallBillingCheckout(admin, themeSession(), { stripe }), true);
  assert.equal(tables.stall_theme_purchases.length, 1);
  assert.equal(tables.stall_theme_purchases[0].amount_minor, 299);
});

test("an unpaid theme checkout records nothing, and other checkouts are left alone", async () => {
  const { stripe } = fakeStripe();
  const { admin, tables } = fakeDb({ stores: [store()], stall_theme_purchases: [] });
  await handleStallBillingCheckout(admin, themeSession({ payment_status: "unpaid" }), { stripe });
  assert.equal(tables.stall_theme_purchases.length, 0);
  assert.equal(await handleStallBillingCheckout(admin, { id: "x", metadata: { addons: "reviews-monthly" } } as any, { stripe }), false);
});

test("a theme paid for a store that is not a stall throws so Stripe retries", async () => {
  const { stripe } = fakeStripe();
  const { admin } = fakeDb({ stores: [store({ lane: null })], stall_theme_purchases: [] });
  await assert.rejects(handleStallBillingCheckout(admin, themeSession(), { stripe }));
});

test("a refunded theme payment takes the purchase away", async () => {
  const { stripe } = fakeStripe();
  const { admin, tables } = fakeDb({ stores: [store()], stall_theme_purchases: [] });
  await handleStallBillingCheckout(admin, themeSession(), { stripe });
  assert.equal(await revokeStallThemePurchase(admin, "pi_1"), true);
  assert.equal(tables.stall_theme_purchases.length, 0);
  assert.equal(await revokeStallThemePurchase(admin, "pi_other"), false);
});

test("the plan comes from the subscription's price id, never from metadata", () => {
  const sub = subscription({ metadata: { kind: "stall_plan", storeId: "s1", tier: "pro" } });
  assert.deepEqual(planFromSubscription(sub), { tier: "plus", currency: "GBP" });
  assert.deepEqual(planFromSubscription(subscription({ items: { data: [{ price: { id: "price_pro_usd" } }] } })), { tier: "pro", currency: "USD" });
  assert.equal(planFromSubscription(subscription({ items: { data: [{ price: { id: "price_other" } }] } })), null);
});

test("an active subscription upgrades the stall; Stripe's own tier claim in metadata is ignored", async () => {
  const { admin, tables } = fakeDb({ stores: [store()], stall_subscriptions: [], products: [] });
  const out = await syncStallSubscription(admin, subscription());
  assert.equal(out.handled && out.action, "applied");
  assert.equal(tables.stores[0].current_plan_name, "stall-plus");
  assert.equal(tables.stores[0].plan_source, "stripe");
  assert.equal(tables.stall_subscriptions[0].tier, "plus");
});

test("a gifted stall is never changed by a subscription event", async () => {
  const gifted = store({ plan_source: "admin_gift", current_plan_name: "stall-pro" });
  const { admin, tables } = fakeDb({ stores: [gifted], stall_subscriptions: [], products: [] });
  const out = await syncStallSubscription(admin, subscription({ status: "canceled" }));
  assert.equal(out.handled && out.action, "skipped_gift");
  assert.equal(tables.stores[0].current_plan_name, "stall-pro");
  assert.equal(tables.stores[0].plan_source, "admin_gift");
});

test("a cancelled subscription drops the stall to Basic and hides items over the limit", async () => {
  const products = Array.from({ length: 14 }, (_, i) => ({
    id: `p${i}`, store_id: "s1", status: "active", item_type: "physical", pinned: i < 2, created_at: `2026-01-${String(i + 1).padStart(2, "0")}`,
  }));
  const { admin, tables } = fakeDb({
    stores: [store({ current_plan_name: "stall-plus", plan_source: "stripe" })],
    stall_subscriptions: [{ store_id: "s1", stripe_subscription_id: "sub_1", status: "active" }],
    products,
  });
  const out = await syncStallSubscription(admin, subscription({ status: "canceled" }));
  assert.equal(out.handled && out.action, "downgraded");
  assert.equal(tables.stores[0].current_plan_name, "stall-basic");
  assert.equal(tables.stores[0].plan_source, "signup");
  assert.equal(tables.products.filter((p) => p.status === "draft").length, 4); // Basic keeps 10
  assert.equal(tables.products.filter((p) => p.pinned).length, 0); // Basic pins none
  assert.equal(tables.products.length, 14); // nothing deleted
});

test("an old subscription ending does not downgrade a newer live one", async () => {
  const { admin, tables } = fakeDb({
    stores: [store({ current_plan_name: "stall-pro", plan_source: "stripe" })],
    stall_subscriptions: [{ store_id: "s1", stripe_subscription_id: "sub_new", status: "active" }],
    products: [],
  });
  const out = await syncStallSubscription(admin, subscription({ id: "sub_old", status: "canceled" }));
  assert.equal(out.handled && out.action, "ignored_stale");
  assert.equal(tables.stores[0].current_plan_name, "stall-pro");
});

test("a past-due subscription keeps the plan while Stripe retries", async () => {
  const { admin, tables } = fakeDb({ stores: [store({ current_plan_name: "stall-plus", plan_source: "stripe" })], stall_subscriptions: [], products: [] });
  const out = await syncStallSubscription(admin, subscription({ status: "past_due" }));
  assert.equal(out.handled && out.action, "kept");
  assert.equal(tables.stores[0].current_plan_name, "stall-plus");
});

test("a subscription for something else, or on a price we do not know, is not ours", async () => {
  const { admin } = fakeDb({ stores: [store()], stall_subscriptions: [], products: [] });
  assert.equal((await syncStallSubscription(admin, subscription({ metadata: {} }))).handled, false);
  assert.equal((await syncStallSubscription(admin, subscription({ items: { data: [{ price: { id: "price_x" } }] } }))).handled, false);
});

test("a plan checkout completing syncs the subscription", async () => {
  const { stripe } = fakeStripe();
  const { admin, tables } = fakeDb({ stores: [store()], stall_subscriptions: [], products: [] });
  (stripe.subscriptions as any).retrieve = async () => subscription({ items: { data: [{ id: "si_1", price: { id: "price_pro_gbp" } }] } });
  await handleStallBillingCheckout(admin, { id: "cs", subscription: "sub_1", metadata: { kind: "stall_plan", storeId: "s1" } } as any, { stripe });
  assert.equal(tables.stores[0].current_plan_name, "stall-pro");
});

// ---- downgrade and upgrade -----------------------------------------------------------------

test("downgrade hides digital items without Pro and keeps the oldest items", () => {
  const items = [
    { id: "a", status: "active", item_type: "digital", pinned: false, created_at: "2026-01-01" },
    { id: "b", status: "active", item_type: "physical", pinned: true, created_at: "2026-01-02" },
  ];
  const plan = planDowngrade(items, "plus");
  assert.deepEqual([...plan.hide], ["a"]);
  assert.equal(planDowngrade(items, "pro").hide.size, 0);
});

test("the Store upgrade needs a real Store subscription and never charges", () => {
  const sub = { stripe_subscription_id: "sub_s", subscription_plan: "growth", subscription_status: "active", subscription_frequency: "monthly" };
  assert.equal(stallUpgradeEligibility({ sitePlan: "stall-plus", billing: null, account: null, ownerSiteCount: 1 }).eligible, false);
  assert.equal(stallUpgradeEligibility({ sitePlan: "stall-plus", billing: null, account: sub, ownerSiteCount: 1 }).eligible, true);
  assert.equal(stallUpgradeEligibility({ sitePlan: "stall-plus", billing: null, account: sub, ownerSiteCount: 2 }).eligible, false);
  assert.equal(stallUpgradeEligibility({ sitePlan: "stall-plus", billing: { ...sub, subscription_plan: "stall-plus" }, account: null, ownerSiteCount: 1 }).eligible, false);
  assert.equal(stallUpgradeEligibility({ sitePlan: null, billing: { ...sub, subscription_status: "unpaid" }, account: null, ownerSiteCount: 1 }).eligible, false);
});
