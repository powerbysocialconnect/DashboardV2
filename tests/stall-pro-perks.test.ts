import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  STALL_PLAN_LIMITS,
  stallCoOwnerSeatLimit,
  stallHasFeature,
} from "../lib/stalls/plans";
import { calculateStallOrderTotals } from "../lib/stalls/pricing";
import {
  allocateDiscountToStripeLines,
  computeStallDiscountMinor,
  evaluateStallDiscount,
  parseStallDiscountInput,
  resolveStallSaleUnitMinor,
  type StallDiscountRow,
  type StallSaleRow,
} from "../lib/stalls/discounts";
import {
  publicStallDiscountFailure,
  STALL_DISCOUNT_GENERIC_ERROR,
  stripeMinimumChargeMinor,
} from "../lib/stalls/discounts";
import { renderableStallThemeConfig } from "../lib/stalls/downgrade";
import { stallAnnouncementBarRefusal } from "../lib/themes/themeConfigService";

const BASE_DISCOUNT: StallDiscountRow = {
  id: "11111111-1111-4111-8111-111111111111",
  store_id: "22222222-2222-4222-8222-222222222222",
  code: "WELCOME10",
  description: "10% off",
  type: "percentage",
  value: 10,
  min_order_amount: 20,
  max_uses: 5,
  uses_count: 2,
  starts_at: "2026-01-01T00:00:00.000Z",
  expires_at: "2099-01-01T00:00:00.000Z",
  is_active: true,
};

describe("Stall Pro entitlements (plans.ts)", () => {
  it("gates discountCodes, stallSales, and announcementBar to Pro only", () => {
    assert.equal(stallHasFeature("stall-basic", "discountCodes"), false);
    assert.equal(stallHasFeature("stall-plus", "discountCodes"), false);
    assert.equal(stallHasFeature("stall-pro", "discountCodes"), true);

    assert.equal(stallHasFeature("stall-basic", "stallSales"), false);
    assert.equal(stallHasFeature("stall-plus", "stallSales"), false);
    assert.equal(stallHasFeature("stall-pro", "stallSales"), true);

    assert.equal(stallHasFeature("stall-basic", "announcementBar"), false);
    assert.equal(stallHasFeature("stall-plus", "announcementBar"), false);
    assert.equal(stallHasFeature("stall-pro", "announcementBar"), true);
  });

  it("sets locked co-owner seat limits per tier (Basic 0, Plus 1, Pro 3)", () => {
    assert.equal(stallCoOwnerSeatLimit("stall-basic"), 0);
    assert.equal(stallCoOwnerSeatLimit("stall-plus"), 1);
    assert.equal(stallCoOwnerSeatLimit("stall-pro"), 3);
    assert.equal(STALL_PLAN_LIMITS.plus.allowSalePrice, true);
  });
});

describe("Stall discount validation & parsing", () => {
  it("parses valid percentage and fixed inputs and rejects invalid values", () => {
    const ok = parseStallDiscountInput({
      code: " save20 ",
      type: "percentage",
      value: 20,
      min_order_amount: 15,
      max_uses: 10,
    });
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.data.code, "SAVE20");
      assert.equal(ok.data.value, 20);
      assert.equal(ok.data.is_active, true);
    }

    const over100 = parseStallDiscountInput({ code: "BAD", type: "percentage", value: 120 });
    assert.equal(over100.ok, false);

    const badDates = parseStallDiscountInput({
      code: "DATES",
      type: "fixed",
      value: 5,
      starts_at: "2026-12-25T00:00:00Z",
      expires_at: "2026-12-20T00:00:00Z",
    });
    assert.equal(badDates.ok, false);
  });

  it("enforces Pro plan, expiry, start time, usage limit, reservations, and minimum spend", () => {
    const now = new Date("2026-12-21T12:00:00.000Z");

    const basicRes = evaluateStallDiscount({
      planName: "stall-basic",
      discount: BASE_DISCOUNT,
      itemSubtotalMinor: 5000,
      now,
    });
    assert.equal(basicRes.valid, false);
    if (!basicRes.valid) assert.equal(basicRes.reason, "PRO_REQUIRED");

    const plusRes = evaluateStallDiscount({
      planName: "stall-plus",
      discount: BASE_DISCOUNT,
      itemSubtotalMinor: 5000,
      now,
    });
    assert.equal(plusRes.valid, false);
    if (!plusRes.valid) assert.equal(plusRes.reason, "PRO_REQUIRED");

    const expired = evaluateStallDiscount({
      planName: "stall-pro",
      discount: { ...BASE_DISCOUNT, expires_at: "2026-12-20T00:00:00.000Z" },
      itemSubtotalMinor: 5000,
      now,
    });
    assert.equal(expired.valid, false);
    if (!expired.valid) assert.equal(expired.reason, "EXPIRED");

    const usedUp = evaluateStallDiscount({
      planName: "stall-pro",
      discount: { ...BASE_DISCOUNT, uses_count: 5, max_uses: 5 },
      itemSubtotalMinor: 5000,
      now,
    });
    assert.equal(usedUp.valid, false);
    if (!usedUp.valid) assert.equal(usedUp.reason, "LIMIT_REACHED");

    const reservedFull = evaluateStallDiscount({
      planName: "stall-pro",
      discount: { ...BASE_DISCOUNT, uses_count: 3, max_uses: 5 },
      itemSubtotalMinor: 5000,
      activeReservedCount: 2,
      now,
    });
    assert.equal(reservedFull.valid, false);
    if (!reservedFull.valid) assert.equal(reservedFull.reason, "LIMIT_REACHED");

    const belowMin = evaluateStallDiscount({
      planName: "stall-pro",
      discount: BASE_DISCOUNT,
      itemSubtotalMinor: 1999,
      now,
    });
    assert.equal(belowMin.valid, false);
    if (!belowMin.valid) assert.equal(belowMin.reason, "MIN_SPEND_NOT_MET");

    const valid = evaluateStallDiscount({
      planName: "stall-pro",
      discount: BASE_DISCOUNT,
      itemSubtotalMinor: 5000,
      now,
    });
    assert.equal(valid.valid, true);
    if (valid.valid) assert.equal(valid.discountMinor, 500);
  });
});

describe("Discount + Buyer Protection maths & Stripe line allocation", () => {
  it("applies discount off item subtotal first, then Buyer Protection (5% + 50p) on discounted subtotal", () => {
    // £40.00 item subtotal, 25% off => £10.00 discount => £30.00 discounted subtotal
    // Buyer Protection = 5% of £30.00 (£1.50) + 50p = £2.00 (200p)
    // Postage = £3.50 (350p)
    // Total = £30.00 + £3.50 + £2.00 = £35.50 (3550p)
    // Seller receives = £30.00 + £3.50 = £33.50 (3350p)
    const discountMinor = computeStallDiscountMinor({ type: "percentage", value: 25 }, 4000);
    assert.equal(discountMinor, 1000);

    const totals = calculateStallOrderTotals(
      [{ pricePence: 4000, quantity: 1 }],
      350,
      "GBP",
      true,
      discountMinor
    );
    assert.equal(totals.itemSubtotalPence, 4000);
    assert.equal(totals.discountPence, 1000);
    assert.equal(totals.discountedSubtotalPence, 3000);
    assert.equal(totals.buyerProtectionPence, 200);
    assert.equal(totals.totalPence, 3550);
    assert.equal(totals.sellerReceivesPence, 3350);
  });

  it("clamps fixed discount to item subtotal and zeroes Buyer Protection at £0 subtotal", () => {
    const discountMinor = computeStallDiscountMinor({ type: "fixed", value: 50 }, 2000);
    assert.equal(discountMinor, 2000);

    const totals = calculateStallOrderTotals(
      [{ pricePence: 2000, quantity: 1 }],
      300,
      "GBP",
      true,
      discountMinor
    );
    assert.equal(totals.discountedSubtotalPence, 0);
    assert.equal(totals.buyerProtectionPence, 0);
    assert.equal(totals.totalPence, 300);
    assert.equal(totals.sellerReceivesPence, 300);
  });

  it("allocates odd-penny discounts across multi-item / multi-qty Stripe lines with exact penny parity", () => {
    const lines = [
      { productId: "a", name: "Mug", quantity: 3, unitMinor: 733, digital: false, meta: "" },
      { productId: "b", name: "Bowl", quantity: 1, unitMinor: 1199, digital: false, meta: "" },
    ];
    const subtotal = 3 * 733 + 1199; // 3398p
    const discountMinor = computeStallDiscountMinor({ type: "percentage", value: 15 }, subtotal); // 510p
    const allocated = allocateDiscountToStripeLines(lines, discountMinor);

    const stripeItemsSum = allocated.reduce(
      (sum, l) => sum + l.stripeUnitMinor * l.stripeQuantity,
      0
    );
    assert.equal(stripeItemsSum, subtotal - discountMinor);

    const totals = calculateStallOrderTotals(
      lines.map((l) => ({ pricePence: l.unitMinor, quantity: l.quantity })),
      400,
      "GBP",
      true,
      discountMinor
    );
    assert.equal(
      stripeItemsSum + totals.postagePence + totals.buyerProtectionPence,
      totals.totalPence
    );
  });
});

describe("Stall-wide timed sales (Pro only, lower price wins)", () => {
  const sale: StallSaleRow = {
    id: "sale-1",
    store_id: "store-1",
    name: "Weekend 25% off",
    percent_off: 25,
    scope: "all",
    product_ids: [],
    category_ids: [],
    starts_at: "2026-12-20T00:00:00.000Z",
    ends_at: "2026-12-25T00:00:00.000Z",
    is_active: true,
  };
  const now = new Date("2026-12-21T12:00:00.000Z");

  it("ignores stall-wide sales on Basic and Plus", () => {
    const res = resolveStallSaleUnitMinor({
      planName: "stall-plus",
      productId: "p1",
      priceMinor: 2000,
      sales: [sale],
      now,
    });
    assert.equal(res.unitMinor, 2000);
    assert.equal(res.appliedSaleId, null);
  });

  it("picks the lower final price between item compare_at_price and Pro stall sale (no stacking)", () => {
    // Original £20, already reduced to £14 (30% off). Stall sale is 25% off (£15). Lower (£14) wins.
    const itemLower = resolveStallSaleUnitMinor({
      planName: "stall-pro",
      productId: "p1",
      priceMinor: 1400,
      compareAtMinor: 2000,
      sales: [sale],
      now,
    });
    assert.equal(itemLower.unitMinor, 1400);
    assert.equal(itemLower.appliedSaleId, null);

    // Original £20, already reduced to £18 (10% off). Stall sale is 25% off (£15). Lower (£15) wins.
    const saleLower = resolveStallSaleUnitMinor({
      planName: "stall-pro",
      productId: "p1",
      priceMinor: 1800,
      compareAtMinor: 2000,
      sales: [sale],
      now,
    });
    assert.equal(saleLower.unitMinor, 1500);
    assert.equal(saleLower.appliedSaleId, "sale-1");
  });
});

describe("Announcement bar Pro gate (render + save)", () => {
  it("hides announcement_bar on Basic and Plus stalls at render while keeping saved text", () => {
    const config = {
      theme_code: "replay-rack",
      theme_settings: {
        themeCode: "replay-rack",
        version: 1,
        tokens: {},
        sections: {
          announcement_bar: { enabled: true, text: "Free UK postage over £40" },
        },
      },
    };

    const basicRendered = renderableStallThemeConfig(config, "stall-basic");
    const basicBar = (basicRendered?.theme_settings as any).sections.announcement_bar;
    assert.equal(basicBar.enabled, false);
    assert.equal(basicBar.text, "Free UK postage over £40");

    const plusRendered = renderableStallThemeConfig(config, "stall-plus");
    const plusBar = (plusRendered?.theme_settings as any).sections.announcement_bar;
    assert.equal(plusBar.enabled, false);
    assert.equal(plusBar.text, "Free UK postage over £40");

    const proRendered = renderableStallThemeConfig(config, "stall-pro");
    const proBar = (proRendered?.theme_settings as any).sections.announcement_bar;
    assert.equal(proBar.enabled, true);
  });

  it("refuses enabling or editing announcement_bar on Basic/Plus save, allows Pro", () => {
    const basicStore = { lane: "stall", current_plan_name: "stall-basic" };
    const refused = stallAnnouncementBarRefusal(
      basicStore,
      { announcement_bar: { enabled: true, text: "Hello" } },
      { announcement_bar: { enabled: false, text: "" } }
    );
    assert.ok(refused);
    assert.equal(refused?.status, 403);

    // Unchanged announcement_bar while saving another section passes cleanly
    const unchanged = stallAnnouncementBarRefusal(
      basicStore,
      { announcement_bar: { enabled: false, text: "Saved on Pro" } },
      { announcement_bar: { enabled: false, text: "Saved on Pro" } }
    );
    assert.equal(unchanged, null);

    // Pro stall passes cleanly
    const proAllowed = stallAnnouncementBarRefusal(
      { lane: "stall", current_plan_name: "stall-pro" },
      { announcement_bar: { enabled: true, text: "Pro banner" } },
      { announcement_bar: { enabled: false, text: "" } }
    );
    assert.equal(proAllowed, null);
  });
});

describe("Sage should-fixes on f1b63868", () => {
  it("collapses public code failures to one message, keeping the min-spend hint", () => {
    for (const reason of ["PRO_REQUIRED", "INVALID_CODE", "INACTIVE", "NOT_YET_ACTIVE", "EXPIRED", "LIMIT_REACHED"] as const) {
      const out = publicStallDiscountFailure({ valid: false, reason, error: "internal detail" });
      assert.equal(out.reason, "INVALID_CODE");
      assert.equal(out.error, STALL_DISCOUNT_GENERIC_ERROR);
    }
    const minSpend = publicStallDiscountFailure({ valid: false, reason: "MIN_SPEND_NOT_MET", error: "Spend at least 20.00" });
    assert.equal(minSpend.reason, "MIN_SPEND_NOT_MET");
    assert.equal(minSpend.error, "Spend at least 20.00");
  });

  it("flags a 100% code with free postage and Buyer Protection off as below the Stripe minimum", () => {
    const totals = calculateStallOrderTotals([{ pricePence: 1000, quantity: 1 }], 0, "GBP", false, 1000);
    assert.equal(totals.totalPence, 0);
    assert.ok(totals.totalPence < stripeMinimumChargeMinor("GBP"));
    // Buyer Protection on a zero subtotal is also zero, so the same guard covers that case.
    const withBp = calculateStallOrderTotals([{ pricePence: 1000, quantity: 1 }], 0, "GBP", true, 1000);
    assert.ok(withBp.totalPence < stripeMinimumChargeMinor("GBP"));
    const halfOff = calculateStallOrderTotals([{ pricePence: 1000, quantity: 1 }], 0, "GBP", false, 500);
    assert.ok(halfOff.totalPence >= stripeMinimumChargeMinor("GBP"));
  });
});
