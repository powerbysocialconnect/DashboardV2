import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";

process.env.STRIPE_SECRET_KEY ||= "sk_test_dummy_for_unit_tests";

const { handleStallCheckoutCompleted } = await import("../lib/stalls/webhooks");

const baseSession = {
  id: "cs_test_1",
  payment_status: "paid",
  payment_intent: "pi_test_1",
  amount_total: 30,
  total_details: { amount_tax: 0 },
  metadata: {
    is_stall_order: "true",
    order_id: "ord-1",
    is_digital_only: "false",
    buyer_country: "GB",
  },
  customer_details: {
    email: "buyer@example.com",
    name: "Test Buyer",
    address: { country: "GB" },
  },
} as unknown as Stripe.Checkout.Session;

test("handleStallCheckoutCompleted throws when order select fails so Stripe retries", async () => {
  const client = {
    from() {
      const chain = {
        select: () => chain,
        eq: () => chain,
        maybeSingle: async () => ({
          data: null,
          error: { message: "connection reset" },
        }),
      };
      return chain;
    },
  } as unknown as SupabaseClient;

  await assert.rejects(
    () => handleStallCheckoutCompleted(client, baseSession),
    /Failed to load stall order ord-1: connection reset/
  );
});

test("handleStallCheckoutCompleted throws when atomic paid claim update fails so Stripe retries", async () => {
  const client = {
    from() {
      let isUpdate = false;
      const chain = {
        select: () => chain,
        eq: () => chain,
        or: () => chain,
        update: () => {
          isUpdate = true;
          return chain;
        },
        maybeSingle: async () => {
          if (isUpdate) {
            return { data: null, error: { message: "lock timeout" } };
          }
          return {
            data: {
              id: "ord-1",
              store_id: "store-1",
              status: "pending",
              payment_status: "pending",
              payout_status: "pending",
              problem_reason: null,
              products: [],
              buyer_country: "GB",
              buyer_state: null,
              offer_id: null,
              stall_discount_id: null,
            },
            error: null,
          };
        },
      };
      return chain;
    },
  } as unknown as SupabaseClient;

  await assert.rejects(
    () => handleStallCheckoutCompleted(client, baseSession),
    /Failed to claim stall order ord-1 as paid: lock timeout/
  );
});

test("stripe webhook route reads STRIPE_PLATFORM_WEBHOOK_SECRET and namespaces dedup keys", () => {
  const routePath = path.join(process.cwd(), "app/api/webhooks/stripe/route.ts");
  const src = fs.readFileSync(routePath, "utf8");
  assert.match(src, /process\.env\.STRIPE_PLATFORM_WEBHOOK_SECRET/);
  assert.match(src, /const DEDUP_KEY_PREFIX = "dashboard:"/);
  assert.match(src, /const dedupKey = `\$\{DEDUP_KEY_PREFIX\}\$\{event\.id\}`/);
  assert.doesNotMatch(src, /\bevent_id:\s*event\.id\b/);
  assert.doesNotMatch(src, /\.eq\("event_id",\s*event\.id\)/);
});

test("handleStallCheckoutCompleted does not use .or() with nested and() on order claim update", () => {
  const webhooksPath = path.join(process.cwd(), "lib/stalls/webhooks.ts");
  const src = fs.readFileSync(webhooksPath, "utf8");
  assert.doesNotMatch(src, /\.or\("payment_status\.eq\.pending,and\(/);
});
