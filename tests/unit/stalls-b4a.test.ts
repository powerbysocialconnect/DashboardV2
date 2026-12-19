import test from "node:test";
import assert from "node:assert/strict";
import {
  countWeightedDistinctReporters,
  isStallBlocked,
  isValidStallReportReason,
  STALL_REPORT_REASONS,
} from "@/lib/stalls/moderation";
import { storeHasReviews } from "@/lib/reviews/plan";
import { isGiftedStall } from "@/lib/stalls/plans";
import { canStoreAcceptCheckout, getEffectiveState } from "@/lib/stores/storeState";

test("STALL_REPORT_REASONS validates all 6 moderation reasons", () => {
  assert.equal(STALL_REPORT_REASONS.length, 6);
  for (const r of STALL_REPORT_REASONS) {
    assert.equal(isValidStallReportReason(r.value), true);
  }
  assert.equal(isValidStallReportReason("invalid_reason"), false);
  assert.equal(isValidStallReportReason(null), false);
});

test("storeHasReviews enables verified-buyer reviews on all Stall plans", () => {
  assert.equal(storeHasReviews({ lane: "stall", current_plan_name: "stall-basic" }), true);
  assert.equal(storeHasReviews({ lane: "stall", current_plan_name: "stall-plus" }), true);
  assert.equal(storeHasReviews({ lane: "stall", current_plan_name: "stall-pro" }), true);
  assert.equal(storeHasReviews({ current_plan_name: "basic-site" }), false);
});

test("isGiftedStall detects admin_gift plan_source", () => {
  assert.equal(isGiftedStall({ plan_source: "admin_gift" }), true);
  assert.equal(isGiftedStall({ plan_source: "stripe" }), false);
  assert.equal(isGiftedStall({ plan_source: "signup" }), false);
  assert.equal(isGiftedStall(null), false);
});

test("isStallBlocked gates storefront and checkout on stall_closed_at or stall_paused", () => {
  assert.equal(isStallBlocked({ stall_closed_at: null, stall_paused: false }), false);
  assert.equal(isStallBlocked({ stall_closed_at: "2026-12-19T00:00:00Z", stall_paused: false }), true);
  assert.equal(isStallBlocked({ stall_closed_at: null, stall_paused: true }), true);

  assert.equal(getEffectiveState({ public_status: "active", stall_closed_at: "2026-12-19T00:00:00Z" }), "paused_full");
  assert.equal(canStoreAcceptCheckout({ public_status: "active", stall_paused: true }).allowed, false);
  assert.equal(canStoreAcceptCheckout({ public_status: "active", stall_paused: false, stall_closed_at: null }).allowed, true);
});

test("countWeightedDistinctReporters deduplicates by IP/email and weights order-matched reports", () => {
  // Same IP submitting 3 anonymous reports counts as 1
  const sameIp = countWeightedDistinctReporters([
    { id: "1", reporter_ip: "1.2.3.4" },
    { id: "2", reporter_ip: "1.2.3.4" },
    { id: "3", reporter_ip: "1.2.3.4" },
  ]);
  assert.equal(sameIp, 1);

  // 3 distinct reporters reaches threshold 3
  const distinctThree = countWeightedDistinctReporters([
    { id: "1", reporter_ip: "1.2.3.4" },
    { id: "2", reporter_email: "a@example.com" },
    { id: "3", reporter_ip: "5.6.7.8" },
  ]);
  assert.equal(distinctThree, 3);

  // Order-matched report counts as 2, plus 1 distinct reporter = 3
  const orderMatched = countWeightedDistinctReporters([
    { id: "1", reporter_email: "buyer@example.com", order_id: "00000000-0000-4000-8000-000000000001" },
    { id: "2", reporter_ip: "9.8.7.6" },
  ]);
  assert.equal(orderMatched, 3);
});
