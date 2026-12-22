import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { isPaidNonRefundedStallOrder, summarizeStallOrders } from "../lib/stalls/orderSummary";

test("summarizeStallOrders counts only paid, non-refunded orders and sums item quantities", () => {
  const summary = summarizeStallOrders([
    {
      status: "paid",
      payment_status: "paid",
      payout_status: "held",
      refund_status: null,
      fulfillment_status: "unfulfilled",
      products: [{ quantity: 2 }],
    },
    {
      status: "refunded",
      payment_status: "refunded",
      payout_status: "refunded",
      refund_status: "refunded",
      fulfillment_status: "unfulfilled",
      products: [{ quantity: 1 }],
    },
    {
      status: "paid",
      payment_status: "paid",
      payout_status: "refunded",
      refund_status: null,
      fulfillment_status: "unfulfilled",
      products: [{ quantity: 3 }],
    },
    {
      status: "paid",
      payment_status: "paid",
      payout_status: "held",
      refund_status: "refunded",
      fulfillment_status: "shipped",
      products: [{ quantity: 1 }],
    },
    {
      status: "pending",
      payment_status: "pending",
      payout_status: "pending",
      fulfillment_status: "unfulfilled",
      products: [{ quantity: 5 }],
    },
  ]);

  assert.deepEqual(summary, {
    paidOrderCount: 1,
    itemsSold: 2,
    toShipCount: 1,
    refundedOrderCount: 3,
    itemsRefunded: 5,
  });
  assert.equal(
    isPaidNonRefundedStallOrder({ payment_status: "paid", status: "paid", payout_status: "held" }),
    true
  );
  assert.equal(
    isPaidNonRefundedStallOrder({ payment_status: "paid", status: "paid", refund_status: "refunded" }),
    false
  );
});

test("Stall Overview page drops stale checkout copy and uses Items sold label", () => {
  const src = fs.readFileSync(path.join(process.cwd(), "app/dashboard/stall/page.tsx"), "utf8");
  assert.doesNotMatch(src, /Buyers cannot pay yet/i);
  assert.match(src, /Items sold/);
  assert.match(src, /summarizeStallOrders/);
  assert.match(src, /\/dashboard\/stall\/orders/);
});
