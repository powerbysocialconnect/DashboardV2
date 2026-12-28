import test from "node:test";
import assert from "node:assert/strict";
import {
  currencyForCountry,
  formatStallMoney,
  isEuCountry,
  isLaunchCountryEnabled,
} from "@/lib/stalls/currencies";
import {
  buyerProtectionFormulaLabel,
  calculateStallOrderTotals,
  stallHeadlinePrice,
  stallPostageLabel,
} from "@/lib/stalls/pricing";
import {
  stallPostageMinor,
  getCountryCarriers,
  getLaunchCountries,
  isDomesticShippingAllowed,
  parseStallShippingConfig,
  TRACKED_AUTO_RELEASE_DAYS,
  UNTRACKED_AUTO_RELEASE_DAYS,
  validateSellerShippingOption,
} from "@/lib/stalls/shipping";
import {
  aggregateCheckoutQuantities,
  computeStallReleaseAt,
  hashBuyerAccessToken,
  isEuWithdrawalEligible,
  isStallBlocked,
  isStorePayoutsFrozen,
  parseMaxDeliveryDays,
  STALL_DIGITAL_BUCKET,
  validateStallDigitalFilePath,
  verifyBuyerAccessTokenHash,
} from "@/lib/stalls/moneyRules";
import { resolveOfferLinePricing } from "@/lib/stalls/offers";
import {
  getStallPlanStripePriceId,
  getStallThemeStripePriceId,
  STALL_STRIPE_TAX_BEHAVIOR,
} from "@/lib/stalls/stripePrices";
import { checkStallRateLimit } from "@/lib/stalls/rateLimit";
import type { SupabaseClient } from "@supabase/supabase-js";
import type Stripe from "stripe";

async function loadWebhookDeps() {
  if (!process.env.STRIPE_SECRET_KEY) {
    process.env.STRIPE_SECRET_KEY = "sk_test_unit_mock_key_000000000000";
  }
  const [webhooks, stripeMod] = await Promise.all([
    import("@/lib/stalls/webhooks"),
    import("@/lib/stripe"),
  ]);
  return { ...webhooks, stripe: stripeMod.stripe };
}

test("Multi-currency all-in pricing and Buyer Protection work across GBP, USD, and EUR", () => {
  assert.equal(currencyForCountry("GB"), "GBP");
  assert.equal(currencyForCountry("US"), "USD");
  assert.equal(currencyForCountry("DE"), "EUR");
  assert.equal(currencyForCountry("PL"), "EUR");

  const usdHeadline = stallHeadlinePrice(40, "USD");
  assert.equal(usdHeadline.buyerProtectionPence, 250); // 5% of $40 ($2.00) + $0.50
  assert.equal(usdHeadline.allInPence, 4250);
  assert.equal(usdHeadline.formattedAllIn, "$42.50");
  assert.equal(buyerProtectionFormulaLabel("USD"), "5% + $0.50 per order");
  assert.equal(stallPostageLabel(5.5, false, "USD"), "$5.50 postage");

  const eurHeadline = stallHeadlinePrice(24, "EUR");
  assert.equal(eurHeadline.buyerProtectionPence, 170); // 5% of €24 (€1.20) + €0.50
  assert.equal(eurHeadline.allInPence, 2570);
  assert.equal(eurHeadline.formattedAllIn, "€25.70");
  assert.equal(buyerProtectionFormulaLabel("EUR"), "5% + €0.50 per order");

  // Sale was-price all-in in USD
  const wasUsd = stallHeadlinePrice(50, "USD");
  assert.equal(formatStallMoney(wasUsd.allInPence, "USD"), "$53.00");

  // Bundle totals in EUR: 0% seller fee
  const bundle = calculateStallOrderTotals(
    [
      { pricePence: 2000, quantity: 1 },
      { pricePence: 1000, quantity: 2 },
    ],
    499,
    "EUR"
  );
  assert.equal(bundle.itemSubtotalPence, 4000);
  assert.equal(bundle.buyerProtectionPence, 250);
  assert.equal(bundle.sellerReceivesPence, 4499);
  assert.equal(bundle.totalPence, 4749);
});

test("Launch countries include UK, US, and all 27 EU countries; CA and AU are flagged off", () => {
  const prev = process.env.STALL_ENABLE_CA_AU;
  delete process.env.STALL_ENABLE_CA_AU;
  try {
    const launch = getLaunchCountries();
    assert.equal(launch.length, 29); // GB + US + 27 EU
    assert.equal(isLaunchCountryEnabled("GB"), true);
    assert.equal(isLaunchCountryEnabled("US"), true);
    assert.equal(isLaunchCountryEnabled("FR"), true);
    assert.equal(isEuCountry("FR"), true);
    assert.equal(isEuCountry("GB"), false);
    assert.equal(isLaunchCountryEnabled("CA"), false);
    assert.equal(isLaunchCountryEnabled("AU"), false);
    assert.equal(getCountryCarriers("CA"), null);
    assert.ok(getCountryCarriers("US")?.carriers.some((c) => c.name === "USPS"));
    assert.ok(getCountryCarriers("GB")?.carriers.some((c) => c.name === "Royal Mail"));

    process.env.STALL_ENABLE_CA_AU = "true";
    assert.equal(isLaunchCountryEnabled("CA"), true);
    assert.equal(isLaunchCountryEnabled("AU"), true);
  } finally {
    if (prev !== undefined) process.env.STALL_ENABLE_CA_AU = prev;
    else delete process.env.STALL_ENABLE_CA_AU;
  }
});

test("Shipping validation enforces domestic-only, soft warning, hard cap 2x, admin overrides, and free-over", () => {
  assert.equal(isDomesticShippingAllowed("GB", "GB"), true);
  assert.equal(isDomesticShippingAllowed("GB", "FR"), false);
  assert.equal(isDomesticShippingAllowed("US", "US"), true);

  // Royal Mail Tracked 48: priceMax = £4.70 (470p), hard cap = £9.40 (940p)
  const okNormal = validateSellerShippingOption("GB", {
    carrierName: "Royal Mail",
    serviceName: "Tracked 48",
    speed: "Standard",
    priceMinor: 420,
  });
  assert.equal(okNormal.ok, true);
  assert.equal(okNormal.warning, undefined);

  const softWarn = validateSellerShippingOption("GB", {
    carrierName: "Royal Mail",
    serviceName: "Tracked 48",
    speed: "Standard",
    priceMinor: 600,
  });
  assert.equal(softWarn.ok, true);
  assert.ok(softWarn.warning?.includes("Higher than usual"));

  const hardBlock = validateSellerShippingOption("GB", {
    carrierName: "Royal Mail",
    serviceName: "Tracked 48",
    speed: "Standard",
    priceMinor: 1000,
  });
  assert.equal(hardBlock.ok, false);
  assert.ok(hardBlock.error?.includes("maximum cap"));

  // Admin override raises hard cap to £12.00
  const withOverride = validateSellerShippingOption(
    "GB",
    {
      carrierName: "Royal Mail",
      serviceName: "Tracked 48",
      speed: "Standard",
      priceMinor: 1000,
    },
    [
      {
        countryCode: "GB",
        carrierName: "Royal Mail",
        serviceName: "Tracked 48",
        softCapMinor: 800,
        hardCapMinor: 1200,
      },
    ]
  );
  assert.equal(withOverride.ok, true);

  // Full config parse with "Other courier"
  const parsed = parseStallShippingConfig({
    countryCode: "US",
    freeOverMinor: 5000,
    services: [
      {
        carrierName: "Local Bike",
        serviceName: "Same-city drop",
        speed: "Standard",
        tracked: false,
        priceMinor: 500,
        isOther: true,
      },
    ],
  });
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.config.currency, "USD");
    const postage = (subtotalMinor: number) =>
      stallPostageMinor({ lines: [{ postageMinor: 0 }], service: parsed.config.services[0], subtotalMinor, freeOverMinor: 5000 });
    assert.equal(postage(6000), 0);
    assert.equal(postage(3000), 500);
  }
});

test("Payout release windows and EU 14-day Trader withdrawal eligibility", () => {
  const base = new Date("2026-12-20T12:00:00.000Z");

  // Tracked & untracked release = dispatch + expected max delivery days + 7 days (no seller-declared delivery)
  assert.equal(parseMaxDeliveryDays("2–3 working days", "Standard"), 3);
  assert.equal(parseMaxDeliveryDays("1 working day", "Express"), 1);
  assert.equal(parseMaxDeliveryDays(null, "Standard"), 5);

  const trackedRelease = computeStallReleaseAt({
    isDigitalOnly: false,
    tracked: true,
    shippedAt: base,
    expectedMaxDeliveryDays: 3,
  });
  assert.equal(
    trackedRelease?.toISOString(),
    new Date(base.getTime() + (3 + TRACKED_AUTO_RELEASE_DAYS) * 86400_000).toISOString()
  );

  const untrackedRelease = computeStallReleaseAt({
    isDigitalOnly: false,
    tracked: false,
    shippedAt: base,
    expectedMaxDeliveryDays: 3,
  });
  assert.equal(
    untrackedRelease?.toISOString(),
    new Date(base.getTime() + (3 + UNTRACKED_AUTO_RELEASE_DAYS) * 86400_000).toISOString()
  );

  const digitalRelease = computeStallReleaseAt({
    isDigitalOnly: true,
    tracked: false,
    paidAt: base,
  });
  assert.equal(
    digitalRelease?.toISOString(),
    new Date(base.getTime() + 7 * 86400_000).toISOString()
  );

  // EU Trader within 14 days -> eligible
  assert.equal(
    isEuWithdrawalEligible({
      sellerType: "trader",
      buyerCountry: "DE",
      isDigitalOnly: false,
      digitalWaiverAcceptedAt: null,
      deliveredAt: "2026-12-10T12:00:00.000Z",
      status: "paid",
      withdrawalStatus: null,
      now: base,
    }),
    true
  );

  // Private seller -> not eligible
  assert.equal(
    isEuWithdrawalEligible({
      sellerType: "private",
      buyerCountry: "DE",
      isDigitalOnly: false,
      digitalWaiverAcceptedAt: null,
      deliveredAt: "2026-12-10T12:00:00.000Z",
      status: "paid",
      withdrawalStatus: null,
      now: base,
    }),
    false
  );

  // Past 14 days -> not eligible
  assert.equal(
    isEuWithdrawalEligible({
      sellerType: "trader",
      buyerCountry: "FR",
      isDigitalOnly: false,
      digitalWaiverAcceptedAt: null,
      deliveredAt: "2026-12-01T12:00:00.000Z",
      status: "paid",
      withdrawalStatus: null,
      now: base,
    }),
    false
  );

  // Digital with waiver -> not eligible
  assert.equal(
    isEuWithdrawalEligible({
      sellerType: "trader",
      buyerCountry: "FR",
      isDigitalOnly: true,
      digitalWaiverAcceptedAt: "2026-12-19T12:00:00.000Z",
      deliveredAt: "2026-12-19T12:00:00.000Z",
      status: "paid",
      withdrawalStatus: null,
      now: base,
    }),
    false
  );
  // Should-Fix (i): Unpaid order -> not eligible for EU withdrawal
  assert.equal(
    isEuWithdrawalEligible({
      sellerType: "trader",
      buyerCountry: "DE",
      isDigitalOnly: false,
      digitalWaiverAcceptedAt: null,
      deliveredAt: null,
      status: "pending",
      paymentStatus: "pending",
      withdrawalStatus: null,
      now: base,
    }),
    false
  );
});

test("isStallBlocked and isStorePayoutsFrozen detect admin moderation flags", () => {
  assert.equal(isStallBlocked(null), false);
  assert.equal(isStallBlocked({ stall_paused: false, stall_closed_at: null }), false);
  assert.equal(isStallBlocked({ stall_paused: true, stall_closed_at: null }), true);
  assert.equal(isStallBlocked({ stall_paused: false, stall_closed_at: "2026-12-19T20:00:00Z" }), true);
  assert.equal(isStorePayoutsFrozen(null), false);
  assert.equal(isStorePayoutsFrozen({ payouts_frozen: false }), false);
  assert.equal(isStorePayoutsFrozen({ payouts_frozen: true }), true);
});

test("Should-Fix (j): Stripe price env resolver fails when USD or EUR price ID is missing and never falls back to GBP", () => {
  const savedPlusUsd = process.env.STRIPE_STALL_PLUS_MONTHLY_USD;
  const savedPlusGbp = process.env.STRIPE_STALL_PLUS_MONTHLY;
  const savedThemeEur = process.env.STRIPE_STALL_THEME_299_EUR;
  try {
    process.env.STRIPE_STALL_PLUS_MONTHLY = "price_test_gbp";
    delete process.env.STRIPE_STALL_PLUS_MONTHLY_USD;
    const missingUsd = getStallPlanStripePriceId("plus", "USD");
    assert.equal(missingUsd.priceId, null);
    assert.ok(missingUsd.error?.includes("STRIPE_STALL_PLUS_MONTHLY_USD"));

    process.env.STRIPE_STALL_PLUS_MONTHLY_USD = "price_test_usd";
    const exact = getStallPlanStripePriceId("plus", "USD");
    assert.equal(exact.priceId, "price_test_usd");
    assert.equal(exact.error, undefined);

    delete process.env.STRIPE_STALL_THEME_299_EUR;
    const missing = getStallThemeStripePriceId("299", "EUR");
    assert.equal(missing.priceId, null);
    assert.equal(missing.envVar, "STRIPE_STALL_THEME_299_EUR");
    assert.ok(missing.error);
  } finally {
    if (savedPlusUsd !== undefined) process.env.STRIPE_STALL_PLUS_MONTHLY_USD = savedPlusUsd;
    else delete process.env.STRIPE_STALL_PLUS_MONTHLY_USD;
    if (savedPlusGbp !== undefined) process.env.STRIPE_STALL_PLUS_MONTHLY = savedPlusGbp;
    else delete process.env.STRIPE_STALL_PLUS_MONTHLY;
    if (savedThemeEur !== undefined) process.env.STRIPE_STALL_THEME_299_EUR = savedThemeEur;
    else delete process.env.STRIPE_STALL_THEME_299_EUR;
  }
});

test("resolveOfferLinePricing caps at min(offer, current item price) and forces quantity 1", () => {
  assert.deepEqual(resolveOfferLinePricing(2400, 1800), { unitMinor: 1800, quantity: 1 });
  assert.deepEqual(resolveOfferLinePricing(1500, 2000), { unitMinor: 1500, quantity: 1 });
  assert.deepEqual(resolveOfferLinePricing(2400, 2400), { unitMinor: 2400, quantity: 1 });
});

test("shipping validation allows below-range prices freely, warns 'Higher than usual' above priceMax, and blocks above cap", () => {
  const below = validateSellerShippingOption("GB", {
    carrierName: "Royal Mail",
    serviceName: "Tracked 48",
    speed: "Standard",
    priceMinor: 100,
  });
  assert.equal(below.ok, true);
  assert.equal(below.warning, undefined);

  const free = validateSellerShippingOption("GB", {
    carrierName: "Royal Mail",
    serviceName: "Tracked 48",
    speed: "Standard",
    priceMinor: 0,
  });
  assert.equal(free.ok, true);

  const softWarn = validateSellerShippingOption("GB", {
    carrierName: "Royal Mail",
    serviceName: "Tracked 48",
    speed: "Standard",
    priceMinor: below.softCapMinor + 50,
  });
  assert.equal(softWarn.ok, true);
  assert.ok(softWarn.warning?.includes("Higher than usual"));

  const blocked = validateSellerShippingOption("GB", {
    carrierName: "Royal Mail",
    serviceName: "Tracked 48",
    speed: "Standard",
    priceMinor: below.hardCapMinor + 1,
  });
  assert.equal(blocked.ok, false);
  assert.ok(blocked.error);
});

test("Must-Fix 1: Buyer access token hashing and timingSafeEqual verification", () => {
  const raw = "tok_live_secret_buyer_link_123456";
  const hash = hashBuyerAccessToken(raw);
  assert.equal(hash.length, 64);
  assert.equal(verifyBuyerAccessTokenHash(raw, hash), true);
  assert.equal(verifyBuyerAccessTokenHash("tok_wrong_secret_buyer_link_12345", hash), false);
  assert.equal(verifyBuyerAccessTokenHash(raw, "not-a-hex-hash"), false);
});

test("Must-Fix 5: Digital file path validation enforces stall-digital bucket, store prefix, and rejects traversal", () => {
  const storeId = "11111111-1111-4111-8111-111111111111";
  const good = validateStallDigitalFilePath(storeId, `${storeId}/zines/issue-1.pdf`);
  assert.equal(good.ok, true);
  if (good.ok) {
    assert.equal(good.bucket, STALL_DIGITAL_BUCKET);
    assert.equal(good.objectPath, `${storeId}/zines/issue-1.pdf`);
  }

  assert.equal(validateStallDigitalFilePath(storeId, `${storeId}/../other/secret.pdf`).ok, false);
  assert.equal(validateStallDigitalFilePath(storeId, `/${storeId}/file.pdf`).ok, false);
  assert.equal(
    validateStallDigitalFilePath(storeId, "22222222-2222-4222-8222-222222222222/file.pdf").ok,
    false
  );
  assert.equal(validateStallDigitalFilePath(storeId, `${storeId}\\file.pdf`).ok, false);
});

test("Must-Fix 6: aggregateCheckoutQuantities merges duplicate productId lines before stock check", () => {
  const agg = aggregateCheckoutQuantities([
    { productId: "prod-a", quantity: 1 },
    { productId: "prod-b", quantity: 2 },
    { productId: "prod-a", quantity: 2 },
  ]);
  assert.equal(agg.get("prod-a"), 3);
  assert.equal(agg.get("prod-b"), 2);
});

test("Should-Fix (h): EU buyer total charged equals headline total (VAT inclusive on Buyer Protection)", () => {
  assert.equal(STALL_STRIPE_TAX_BEHAVIOR, "inclusive");
  const eurCurrency = currencyForCountry("DE");
  assert.equal(eurCurrency, "EUR");
  const headline = stallHeadlinePrice(24, eurCurrency); // €24.00 + €1.20 + €0.50 = €25.70 (2570 cents)
  const postage = 490;
  const orderTotals = calculateStallOrderTotals([{ pricePence: 2400, quantity: 1 }], postage, eurCurrency);
  // With tax_behavior='inclusive' on Buyer Protection and item/postage lines, total charged equals headline + postage (no extra VAT added at checkout).
  assert.equal(orderTotals.totalPence, headline.allInPence + postage);
  assert.equal(orderTotals.totalPence, 3060);
});

test("Should-Fix (b): checkStallRateLimit fails closed in production on RPC error and fails open in dev/test", async () => {
  const prevEnv = process.env.NODE_ENV;
  const failingClient = {
    rpc: async () => ({ data: null, error: { message: "db down" } }),
  } as unknown as SupabaseClient;

  try {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    const prodAllowed = await checkStallRateLimit(failingClient, "checkout:1.2.3.4:demo", 20, 300, {
      failClosedInProd: true,
    });
    assert.equal(prodAllowed, false);

    (process.env as Record<string, string | undefined>).NODE_ENV = "test";
    const devAllowed = await checkStallRateLimit(failingClient, "checkout:1.2.3.4:demo", 20, 300, {
      failClosedInProd: true,
    });
    assert.equal(devAllowed, true);
  } finally {
    (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
  }
});

test("Must-Fix 1 & Should-Fix (c): oversell restores stock atomically, freezes on failed auto-refund, and retry re-runs refund without re-restoring stock", async () => {
  const { AUTO_REFUND_FAILED_PREFIX, handleStallCheckoutCompleted, stripe } = await loadWebhookDeps();
  const rpcCalls: Array<{ fn: string; args: Record<string, unknown> }> = [];
  let orderState: Record<string, unknown> = {
    id: "ord-oversell-1",
    store_id: "store-1",
    is_stall_order: true,
    total: 25.0,
    status: "pending",
    payment_status: "pending",
    payout_status: "pending",
    problem_reason: null,
    stripe_payment_intent_id: "pi_test_123",
    stripe_transfer_id: null,
    stripe_transfer_reversal_id: null,
    buyer_country: "GB",
    buyer_state: null,
    offer_id: null,
    products: [
      { product_id: "prod-1", quantity: 1 },
      { product_id: "prod-2", quantity: 1 },
    ],
  };

  const evalClause = (row: Record<string, unknown>, raw: string): boolean => {
    const clause = raw.trim();
    if (clause.startsWith("and(") && clause.endsWith(")")) {
      return clause
        .slice(4, -1)
        .split(",")
        .every((part) => evalClause(row, part));
    }
    const [col, op, ...rest] = clause.split(".");
    const val = rest.join(".");
    if (op === "eq") return String(row[col]) === val;
    if (op === "neq") return String(row[col]) !== val;
    if (op === "is" && val === "null") return row[col] === null || row[col] === undefined;
    throw new Error(`Unsupported .or() clause in mock: ${clause}`);
  };

  const splitTopLevelOr = (expr: string): string[] => {
    const parts: string[] = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < expr.length; i += 1) {
      if (expr[i] === "(") depth += 1;
      else if (expr[i] === ")") depth -= 1;
      else if (expr[i] === "," && depth === 0) {
        parts.push(expr.slice(start, i));
        start = i + 1;
      }
    }
    parts.push(expr.slice(start));
    return parts;
  };

  const makeQuery = () => {
    let pendingPatch: Record<string, unknown> | null = null;
    const filters: Array<(row: Record<string, unknown>) => boolean> = [];
    const chain = {
      select: () => chain,
      update: (patch: Record<string, unknown>) => {
        pendingPatch = patch;
        return chain;
      },
      eq: (col: string, val: unknown) => {
        filters.push((row) => row[col] === val);
        return chain;
      },
      neq: (col: string, val: unknown) => {
        filters.push((row) => row[col] !== val);
        return chain;
      },
      or: (expr: string) => {
        const branches = splitTopLevelOr(expr);
        filters.push((row) => branches.some((b) => evalClause(row, b)));
        return chain;
      },
      maybeSingle: async () => {
        const matches = filters.every((fn) => fn(orderState));
        if (!matches) return { data: null, error: null };
        if (pendingPatch) {
          orderState = { ...orderState, ...pendingPatch };
        }
        return { data: { ...orderState }, error: null };
      },
      then: (resolve: (val: { data: null; error: null }) => void) => {
        const matches = filters.every((fn) => fn(orderState));
        if (matches && pendingPatch) {
          orderState = { ...orderState, ...pendingPatch };
        }
        resolve({ data: null, error: null });
      },
    };
    return chain;
  };

  const mockSupabase = {
    from: () => makeQuery(),
    rpc: async (fn: string, args: Record<string, unknown>) => {
      rpcCalls.push({ fn, args });
      if (fn === "decrement_product_stock_atomic") {
        // First product succeeds, second is oversold.
        return { data: args.p_product_id === "prod-1", error: null };
      }
      return { data: true, error: null };
    },
  } as unknown as SupabaseClient;

  const session = {
    payment_status: "paid",
    payment_intent: "pi_test_123",
    amount_total: 2500,
    total_details: { amount_tax: 0 },
    customer_details: { address: { country: "GB" }, email: "buyer@example.com", name: "Buyer" },
    metadata: {
      is_stall_order: "true",
      order_id: "ord-oversell-1",
      is_digital_only: "false",
      buyer_country: "GB",
    },
  } as unknown as Stripe.Checkout.Session;

  const origCreateRefund = stripe.refunds.create.bind(stripe.refunds);
  const origListDisputes = stripe.disputes.list.bind(stripe.disputes);
  (stripe.disputes as unknown as { list: () => Promise<unknown> }).list = async () => ({ data: [] });
  let refundAttempts = 0;
  (stripe.refunds as unknown as { create: (...a: unknown[]) => Promise<unknown> }).create = async () => {
    refundAttempts += 1;
    if (refundAttempts === 1) {
      throw new Error("Stripe 503 temporary outage");
    }
    return { id: "re_test_ok" };
  };

  try {
    // 1st delivery: claims paid, decrements prod-1, fails on prod-2, atomically increments prod-1,
    // refund throws -> order frozen in admin queue with 'auto-refund failed' prefix.
    await handleStallCheckoutCompleted(mockSupabase, session);
    assert.equal(orderState.payout_status, "frozen");
    assert.ok(String(orderState.problem_reason).startsWith(AUTO_REFUND_FAILED_PREFIX));
    assert.equal(
      rpcCalls.filter((c) => c.fn === "increment_product_stock_atomic").length,
      1
    );

    // 2nd delivery (Stripe retry): !claimed, sees paid+frozen+'auto-refund failed',
    // re-runs idempotent refund -> refunded, and does NOT repeat stock restore.
    await handleStallCheckoutCompleted(mockSupabase, session);
    assert.equal(refundAttempts, 2);
    assert.equal(orderState.payout_status, "refunded");
    assert.equal(
      rpcCalls.filter((c) => c.fn === "increment_product_stock_atomic").length,
      1
    );
  } finally {
    (stripe.disputes as unknown as { list: unknown }).list = origListDisputes;
    (stripe.refunds as unknown as { create: typeof origCreateRefund }).create = origCreateRefund;
  }
});

test("Should-Fix (d): dispute closed 'won' restores 'held' only when no transfer/reversal exists, else freezes for admin", async () => {
  const { handleStallChargeDisputeClosed, stripe } = await loadWebhookDeps();
  // The handler re-reads the dispute; answer without the network.
  (stripe.disputes as unknown as { retrieve: unknown }).retrieve = async () => ({ status: "won" });
  (stripe.disputes as unknown as { list: unknown }).list = async () => ({ data: [] });
  const runCase = async (row: Record<string, unknown>) => {
    let updated: Record<string, unknown> | null = null;
    const mock = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: row, error: null }),
            }),
          }),
        }),
        update: (patch: Record<string, unknown>) => {
          updated = patch;
          return { eq: () => ({ neq: async () => ({ error: null }) }) };
        },
      }),
    } as unknown as SupabaseClient;

    await handleStallChargeDisputeClosed(mock, {
      id: "dp_1",
      payment_intent: "pi_1",
      status: "won",
    } as unknown as Stripe.Dispute);
    return updated as Record<string, unknown> | null;
  };

  const noTransfer = await runCase({
    id: "ord-1",
    is_stall_order: true,
    payout_status: "disputed",
    stripe_transfer_id: null,
    stripe_transfer_reversal_id: null,
    dispute_prior_state: { payout_status: "held", problem_reported_at: null, problem_reason: null },
  });
  assert.equal(noTransfer?.payout_status, "held");

  const hadTransfer = await runCase({
    id: "ord-2",
    is_stall_order: true,
    payout_status: "disputed",
    stripe_transfer_id: "tr_old",
    stripe_transfer_reversal_id: "trr_old",
  });
  assert.equal(hadTransfer?.payout_status, "frozen");
  assert.ok(String(hadTransfer?.problem_reason).includes("needs-admin"));
});

test("Should-Fix (i): charge.refunded handles partial refunds without marking whole order refunded", async () => {
  const { handleStallChargeRefunded } = await loadWebhookDeps();
  const runRefund = async (charge: Partial<Stripe.Charge>) => {
    let updated: Record<string, unknown> | null = null;
    const mock = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { id: "ord-r1", is_stall_order: true, total: 50, payout_status: "held" },
                error: null,
              }),
            }),
          }),
        }),
        update: (patch: Record<string, unknown>) => {
          updated = patch;
          return { eq: async () => ({ error: null }) };
        },
      }),
    } as unknown as SupabaseClient;

    await handleStallChargeRefunded(mock, {
      payment_intent: "pi_r1",
      ...charge,
    } as Stripe.Charge);
    return updated as Record<string, unknown> | null;
  };

  const partial = await runRefund({ amount: 5000, amount_refunded: 1500, refunded: false });
  assert.equal(partial?.refund_status, "partial");
  assert.equal(partial?.refunded_amount, 15);
  assert.equal(partial?.payout_status, "frozen");
  assert.equal(partial?.payment_status, undefined);
  assert.equal(partial?.status, undefined);

  const full = await runRefund({ amount: 5000, amount_refunded: 5000, refunded: true });
  assert.equal(full?.refund_status, "refunded");
  assert.equal(full?.payout_status, "refunded");
  assert.equal(full?.payment_status, "refunded");
  assert.equal(full?.status, "refunded");
});

test("Tidy (c) & (d): partial refund does not overwrite 'released' payout_status, and reconcileStallOrderStock marks stock_decremented", async () => {
  const { handleStallChargeRefunded, hasPendingStockDecrement, reconcileStallOrderStock } =
    await loadWebhookDeps();

  // Tidy (c): partial refund on already-released payout preserves payout_status and flags admin
  let releasedPatch: Record<string, unknown> | null = null;
  const releasedMock = {
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: { id: "ord-rel", is_stall_order: true, total: 40, payout_status: "released" },
              error: null,
            }),
          }),
        }),
      }),
      update: (patch: Record<string, unknown>) => {
        releasedPatch = patch;
        return { eq: async () => ({ error: null }) };
      },
    }),
  } as unknown as SupabaseClient;

  await handleStallChargeRefunded(releasedMock, {
    payment_intent: "pi_rel",
    amount: 4000,
    amount_refunded: 1000,
    refunded: false,
  } as Stripe.Charge);
  assert.equal((releasedPatch as Record<string, unknown> | null)?.refund_status, "partial");
  assert.equal((releasedPatch as Record<string, unknown> | null)?.payout_status, undefined);
  assert.ok(String((releasedPatch as Record<string, unknown> | null)?.problem_reason).includes("released"));

  // Tidy (d): reconcileStallOrderStock decrements unmarked items and sets stock_decremented: true
  const products = [{ product_id: "p-1", quantity: 2 }];
  assert.equal(hasPendingStockDecrement(products), true);
  let savedProducts: unknown = null;
  let decrementCalls = 0;
  const stockMock = {
    rpc: async (fn: string) => {
      if (fn === "decrement_product_stock_atomic") decrementCalls += 1;
      return { data: true, error: null };
    },
    from: () => ({
      update: (patch: Record<string, unknown>) => {
        savedProducts = patch.products;
        return { eq: async () => ({ error: null }) };
      },
    }),
  } as unknown as SupabaseClient;

  const res1 = await reconcileStallOrderStock(stockMock, {
    id: "ord-stock",
    store_id: "store-1",
    products,
  });
  assert.equal(res1.ok, true);
  assert.equal(decrementCalls, 1);
  assert.equal(hasPendingStockDecrement(savedProducts), false);

  // Calling again with marked products is a no-op
  const res2 = await reconcileStallOrderStock(stockMock, {
    id: "ord-stock",
    store_id: "store-1",
    products: savedProducts,
  });
  assert.equal(res2.alreadyDone, true);
  assert.equal(decrementCalls, 1);
});
