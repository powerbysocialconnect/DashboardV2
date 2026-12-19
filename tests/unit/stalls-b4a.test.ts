import test from "node:test";
import assert from "node:assert/strict";
import { isValidStallReportReason, STALL_REPORT_REASONS } from "@/lib/stalls/moderation";
import { storeHasReviews } from "@/lib/reviews/plan";
import { isGiftedStall } from "@/lib/stalls/plans";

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
