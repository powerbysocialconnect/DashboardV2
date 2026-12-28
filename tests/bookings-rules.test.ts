import test from "node:test";
import assert from "node:assert/strict";
import { storeHasBookingsAddon } from "@/lib/bookings/addon";
import { PLANS } from "@/lib/billing/plans";
import { calculateBookingPriceAndDeposit, evaluateClientCancellation, evaluateClientReschedule, shouldShowRefundOwedBanner } from "@/lib/bookings/rules";
import { deriveManageToken, hashManageToken, verifyManageTokenHash } from "@/lib/bookings/rules.server";

test("bookings is an add-on: no plan includes it, and only websites can have it", () => {
  const website = { lane: "website", branding: {}, bookings_addon_active: false, bookings_addon_admin_grant: false };
  for (const plan of ["pro-site", "website-blog", "website-bookings-blog", "Website + Bookings + Blog"]) {
    assert.equal(storeHasBookingsAddon({ ...website, current_plan_name: plan }), false, plan);
    assert.equal(storeHasBookingsAddon({ ...website, current_plan_name: plan, bookings_addon_active: true }), true, plan);
    assert.equal(storeHasBookingsAddon({ ...website, current_plan_name: plan, bookings_addon_admin_grant: true }), true, plan);
  }
  for (const other of [
    { lane: "store", current_plan_name: "pro" },
    { lane: "store", current_plan_name: "website-store-blog" },
    { lane: "stall", current_plan_name: "stall-pro" },
  ]) {
    assert.equal(
      storeHasBookingsAddon({ ...other, branding: {}, bookings_addon_active: true, bookings_addon_admin_grant: true }),
      false,
      other.current_plan_name
    );
  }
  assert.equal(storeHasBookingsAddon(null), false);
});

test("Website + Bookings + Blog stays unsellable and names no feature of its own", () => {
  assert.equal(PLANS["website-bookings-blog"].sellable, false);
  assert.equal(PLANS["website-bookings-blog"].comingSoon, true);
  for (const plan of Object.values(PLANS)) assert.equal("bookings" in plan.features, false, plan.name);
});

test("price and deposit calculation covers fixed, percent, full, free, staff override, and Stripe minimum", () => {
  const fixed = calculateBookingPriceAndDeposit({
    priceType: "fixed",
    basePriceMinor: 6500,
    addonsPriceMinor: [1500],
    depositType: "fixed",
    depositValue: 2000,
    currency: "GBP",
  });
  assert.equal(fixed.totalPriceMinor, 8000);
  assert.equal(fixed.depositAmountMinor, 2000);
  assert.equal(fixed.belowStripeMinimum, false);

  const percent = calculateBookingPriceAndDeposit({
    priceType: "from",
    basePriceMinor: 5000,
    staffPriceOverrideMinor: 7000,
    addonsPriceMinor: [1000],
    depositType: "percent",
    depositValue: 25,
    currency: "GBP",
  });
  assert.equal(percent.totalPriceMinor, 8000);
  assert.equal(percent.depositAmountMinor, 2000);

  const tiny = calculateBookingPriceAndDeposit({
    priceType: "fixed",
    basePriceMinor: 200,
    addonsPriceMinor: [],
    depositType: "percent",
    depositValue: 10, // 20p < 30p GBP Stripe minimum
    currency: "GBP",
  });
  assert.equal(tiny.depositAmountMinor, 20);
  assert.equal(tiny.belowStripeMinimum, true);

  const free = calculateBookingPriceAndDeposit({
    priceType: "free",
    basePriceMinor: 0,
    addonsPriceMinor: [],
    depositType: "full",
    depositValue: 0,
    currency: "GBP",
  });
  assert.equal(free.totalPriceMinor, 0);
  assert.equal(free.depositAmountMinor, 0);
});

test("client cancellation prevents cancel-cutoff dodging via LEAST(original_starts_at, starts_at)", () => {
  const nowMs = Date.parse("2027-01-12T10:00:00Z");
  // Original start was 12 hours away (inside 24h cutoff), client rescheduled it to 5 days away:
  const dodged = evaluateClientCancellation({
    status: "confirmed",
    originalStartsAtMs: nowMs + 12 * 3600_000,
    startsAtMs: nowMs + 120 * 3600_000,
    nowMs,
    cancelCutoffHours: 24,
    paidAmountMinor: 2000,
    refundedAmountMinor: 0,
  });
  assert.equal(dodged.canClientCancel, true);
  assert.equal(dodged.refundEligible, false);
  assert.equal(dodged.refundAmountMinor, 0);

  // Within free window (>24h before both original and current start): full refund
  const freeCancel = evaluateClientCancellation({
    status: "confirmed",
    originalStartsAtMs: nowMs + 48 * 3600_000,
    startsAtMs: nowMs + 48 * 3600_000,
    nowMs,
    cancelCutoffHours: 24,
    paidAmountMinor: 2000,
    refundedAmountMinor: 0,
  });
  assert.equal(freeCancel.refundEligible, true);
  assert.equal(freeCancel.refundAmountMinor, 2000);

  // Pending approval always refunds in full even within 24h
  const pending = evaluateClientCancellation({
    status: "pending_approval",
    originalStartsAtMs: nowMs + 2 * 3600_000,
    startsAtMs: nowMs + 2 * 3600_000,
    nowMs,
    cancelCutoffHours: 24,
    paidAmountMinor: 2000,
    refundedAmountMinor: 0,
  });
  assert.equal(pending.refundEligible, true);
  assert.equal(pending.refundAmountMinor, 2000);
});

test("reschedule cutoff and derived HMAC manage tokens", () => {
  const nowMs = Date.parse("2027-01-12T10:00:00Z");
  assert.equal(
    evaluateClientReschedule({
      status: "confirmed",
      startsAtMs: nowMs + 30 * 3600_000,
      nowMs,
      rescheduleCutoffHours: 24,
    }).canReschedule,
    true
  );
  assert.equal(
    evaluateClientReschedule({
      status: "confirmed",
      startsAtMs: nowMs + 10 * 3600_000,
      nowMs,
      rescheduleCutoffHours: 24,
    }).canReschedule,
    false
  );

  const token = deriveManageToken("booking-123", 1, "test-secret");
  const hash = hashManageToken(token);
  assert.equal(verifyManageTokenHash(token, hash), true);
  assert.equal(verifyManageTokenHash("wrong-token", hash), false);
  assert.notEqual(deriveManageToken("booking-123", 2, "test-secret"), token);
});

test("Sage review: Refund owed banner only shows when refund_not_started was recorded (not on late cancel or no-refund owner cancel)", () => {
  // Refund was meant to happen but create_booking_refund_atomic failed -> show banner
  assert.equal(
    shouldShowRefundOwedBanner({
      paidAmountMinor: 2000,
      refundedAmountMinor: 0,
      refunds: [],
      events: [{ event_type: "cancelled" }, { event_type: "refund_not_started" }],
    }),
    true
  );

  // Client late non-refundable cancel: deposit kept, no refund_not_started event -> NEVER show banner
  assert.equal(
    shouldShowRefundOwedBanner({
      paidAmountMinor: 2000,
      refundedAmountMinor: 0,
      refunds: [],
      events: [{ event_type: "cancelled" }],
    }),
    false
  );

  // Owner cancel with refund_deposit=false: deposit kept, no refund_not_started event -> NEVER show banner
  assert.equal(
    shouldShowRefundOwedBanner({
      paidAmountMinor: 2000,
      refundedAmountMinor: 0,
      refunds: [],
      events: [{ event_type: "status_changed" }],
    }),
    false
  );

  // Retryable failed refund already exists (has its own Retry button) -> do not duplicate with Refund owed
  assert.equal(
    shouldShowRefundOwedBanner({
      paidAmountMinor: 2000,
      refundedAmountMinor: 0,
      refunds: [{ status: "failed", retryable: true }],
      events: [{ event_type: "refund_not_started" }],
    }),
    false
  );

  // Already refunded -> false
  assert.equal(
    shouldShowRefundOwedBanner({
      paidAmountMinor: 2000,
      refundedAmountMinor: 2000,
      refunds: [{ status: "succeeded", retryable: false }],
      events: [{ event_type: "refund_not_started" }],
    }),
    false
  );
});

test("lib/bookings/rules.ts stays free of node:crypto, so browser components can import it", async () => {
  const { readFileSync, readdirSync } = await import("node:fs");
  assert.doesNotMatch(readFileSync("lib/bookings/rules.ts", "utf8"), /node:crypto|from "crypto"/);
  assert.match(readFileSync("lib/bookings/rules.server.ts", "utf8"), /import crypto from "node:crypto"/);
  for (const file of readdirSync("components/bookings")) {
    if (!file.endsWith(".tsx")) continue;
    assert.doesNotMatch(readFileSync(`components/bookings/${file}`, "utf8"), /bookings\/rules\.server/, file);
  }
});
