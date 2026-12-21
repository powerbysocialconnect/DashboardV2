import assert from "node:assert/strict";
import test from "node:test";
import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";

process.env.STRIPE_SECRET_KEY ||= "sk_test_dummy_for_unit_tests";

const { restoreStallOrderStock } = await import("../lib/stalls/money");
const { handleStallChargeRefunded } = await import("../lib/stalls/webhooks");

interface OrderState {
  id: string;
  store_id: string;
  is_stall_order: boolean;
  stripe_payment_intent_id?: string;
  fulfillment_status?: string | null;
  fulfilled_at?: string | null;
  delivered_at?: string | null;
  total: number;
  payout_status: string;
  issue_refunded_minor: number;
  updated_at: string;
  products: Array<Record<string, unknown>>;
}

function makeStatefulAdmin(
  initialOrder: OrderState,
  options?: { failRpcFor?: Set<string> }
) {
  let order = structuredClone(initialOrder);
  const rpcCalls: Array<{ fn: string; params: Record<string, unknown> }> = [];
  const updates: Array<Record<string, unknown>> = [];

  const client = {
    async rpc(fn: string, params: Record<string, unknown>) {
      rpcCalls.push({ fn, params });
      const key = params.p_variant_id
        ? `${params.p_product_id}|${params.p_variant_id}`
        : String(params.p_product_id);
      if (options?.failRpcFor?.has(key)) {
        return { data: false, error: { message: "simulated rpc failure" } };
      }
      return { data: true, error: null };
    },
    from(table: string) {
      let pendingUpdate: Record<string, unknown> | null = null;
      const filters: Array<[string, unknown]> = [];

      const execute = async () => {
        if (table !== "orders") {
          if (table === "stores") {
            return {
              data: {
                id: order.store_id,
                name: "La Famous",
                subdomain: "lafamous",
                owner_id: "owner-1",
                contact_email: null,
                logo_url: null,
              },
              error: null,
            };
          }
          return { data: null, error: null };
        }
        const matches = filters.every(
          ([k, v]) => (order as unknown as Record<string, unknown>)[k] === v
        );
        if (!matches) return { data: null, error: null };
        if (pendingUpdate) {
          updates.push(structuredClone(pendingUpdate));
          order = { ...order, ...pendingUpdate } as OrderState;
          return { data: { id: order.id }, error: null };
        }
        return { data: structuredClone(order), error: null };
      };

      const chain = {
        select: () => chain,
        eq: (col: string, val: unknown) => {
          filters.push([col, val]);
          return chain;
        },
        update: (payload: Record<string, unknown>) => {
          pendingUpdate = payload;
          return chain;
        },
        maybeSingle: execute,
        then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
          execute().then(resolve, reject),
      };
      return chain;
    },
    auth: {
      admin: {
        getUserById: async () => ({ data: { user: null }, error: null }),
      },
    },
  } as unknown as SupabaseClient;

  return {
    client,
    rpcCalls,
    updates,
    getOrder: () => order,
  };
}

test("full refund restores product and variant stock once and flips stock_decremented to false", async () => {
  const { client, rpcCalls, getOrder } = makeStatefulAdmin({
    id: "ord-1",
    store_id: "store-1",
    is_stall_order: true,
    total: 50,
    payout_status: "held",
    issue_refunded_minor: 0,
    updated_at: "2026-12-21T22:00:00.000Z",
    products: [
      { product_id: "prod-ssd", quantity: 1, stock_decremented: true },
      { product_id: "prod-tee", variant_id: "var-m", quantity: 2, stock_decremented: true },
    ],
  });

  const first = await restoreStallOrderStock(client, "ord-1");
  assert.deepEqual(first, { ok: true, restocked: 3 });
  assert.equal(rpcCalls.length, 2);
  assert.deepEqual(rpcCalls[0], {
    fn: "increment_product_stock_atomic",
    params: { p_product_id: "prod-ssd", p_qty: 1 },
  });
  assert.deepEqual(rpcCalls[1], {
    fn: "increment_variant_stock_atomic",
    params: { p_product_id: "prod-tee", p_variant_id: "var-m", p_qty: 2 },
  });

  for (const line of getOrder().products) {
    assert.equal(line.stock_decremented, false);
    assert.equal(typeof line.stock_restored_at, "string");
  }

  // Second call (e.g. charge.refunded webhook arriving after seller refund) must skip
  const second = await restoreStallOrderStock(client, "ord-1");
  assert.deepEqual(second, { ok: true, restocked: 0, skipped: true });
  assert.equal(rpcCalls.length, 2);
});

test("concurrent restoreStallOrderStock calls only restock once", async () => {
  const { client, rpcCalls } = makeStatefulAdmin({
    id: "ord-race",
    store_id: "store-1",
    is_stall_order: true,
    total: 10,
    payout_status: "refunded",
    issue_refunded_minor: 0,
    updated_at: "2026-12-21T22:00:00.000Z",
    products: [{ product_id: "prod-ssd", quantity: 1, stock_decremented: true }],
  });

  const [a, b] = await Promise.all([
    restoreStallOrderStock(client, "ord-race"),
    restoreStallOrderStock(client, "ord-race"),
  ]);

  const totalRestocked = a.restocked + b.restocked;
  assert.equal(totalRestocked, 1);
  assert.equal(rpcCalls.length, 1);
});

test("oversell auto-refund (stock_decremented not true) does not restock twice", async () => {
  const { client, rpcCalls } = makeStatefulAdmin({
    id: "ord-oversell",
    store_id: "store-1",
    is_stall_order: true,
    total: 10,
    payout_status: "held",
    issue_refunded_minor: 0,
    updated_at: "2026-12-21T22:00:00.000Z",
    products: [{ product_id: "prod-ssd", quantity: 1 }],
  });

  const res = await restoreStallOrderStock(client, "ord-oversell");
  assert.deepEqual(res, { ok: true, restocked: 0, skipped: true });
  assert.equal(rpcCalls.length, 0);
});

test("partial refund webhook does NOT restock", async () => {
  const { client, rpcCalls, getOrder } = makeStatefulAdmin({
    id: "ord-partial",
    store_id: "store-1",
    is_stall_order: true,
    stripe_payment_intent_id: "pi_partial",
    total: 50,
    payout_status: "held",
    issue_refunded_minor: 0,
    updated_at: "2026-12-21T22:00:00.000Z",
    products: [{ product_id: "prod-ssd", quantity: 1, stock_decremented: true }],
  });

  const partialCharge = {
    id: "ch_partial",
    payment_intent: "pi_partial",
    amount: 5000,
    amount_refunded: 1500,
    refunded: false,
  } as unknown as Stripe.Charge;

  const handled = await handleStallChargeRefunded(client, partialCharge);
  assert.equal(handled, true);
  assert.equal(rpcCalls.length, 0);
  assert.equal(getOrder().products[0].stock_decremented, true);
});

test("full refund webhook restores stock once and skips on repeat delivery", async () => {
  const { client, rpcCalls } = makeStatefulAdmin({
    id: "ord-wh",
    store_id: "store-1",
    is_stall_order: true,
    stripe_payment_intent_id: "pi_full",
    total: 30,
    payout_status: "held",
    issue_refunded_minor: 0,
    updated_at: "2026-12-21T22:00:00.000Z",
    products: [{ product_id: "prod-ssd", quantity: 1, stock_decremented: true }],
  });

  const fullCharge = {
    id: "ch_full",
    payment_intent: "pi_full",
    amount: 3000,
    amount_refunded: 3000,
    refunded: true,
    refunds: { data: [{ id: "re_full" }] },
  } as unknown as Stripe.Charge;

  const emailDeps = {
    getBuyerToken: async () => "tok_1",
    getStallOrigin: async () => "https://lafamous.pixeocommerce.com",
    retryDelaysMs: [0, 0],
    sendEmail: async () => ({ ok: true, id: "msg-1" }),
  };

  await handleStallChargeRefunded(client, fullCharge, {
    checkIsIssueRefund: async () => false,
    emailDeps,
  });
  await handleStallChargeRefunded(client, fullCharge, {
    checkIsIssueRefund: async () => false,
    emailDeps,
  });

  assert.equal(rpcCalls.length, 1);
});

test("failed RPC reverts only the failed line back to stock_decremented=true for retry", async () => {
  const { client, getOrder } = makeStatefulAdmin(
    {
      id: "ord-fail",
      store_id: "store-1",
      is_stall_order: true,
      total: 40,
      payout_status: "refunded",
      issue_refunded_minor: 0,
      updated_at: "2026-12-21T22:00:00.000Z",
      products: [
        { product_id: "prod-ok", quantity: 1, stock_decremented: true },
        { product_id: "prod-fail", quantity: 1, stock_decremented: true },
      ],
    },
    { failRpcFor: new Set(["prod-fail"]) }
  );

  const res = await restoreStallOrderStock(client, "ord-fail");
  assert.equal(res.ok, false);
  assert.equal(res.restocked, 1);
  assert.deepEqual(res.failedKeys, ["prod-fail"]);

  const products = getOrder().products;
  assert.equal(products[0].stock_decremented, false);
  assert.equal(products[1].stock_decremented, true);
  assert.equal("stock_restored_at" in products[1], false);
});

test("handleStallChargeRefunded throws when restoreStallOrderStock fails so Stripe retries", async () => {
  const { client } = makeStatefulAdmin(
    {
      id: "ord-wh-fail",
      store_id: "store-1",
      is_stall_order: true,
      stripe_payment_intent_id: "pi_wh_fail",
      total: 30,
      payout_status: "held",
      issue_refunded_minor: 0,
      updated_at: "2026-12-21T22:00:00.000Z",
      products: [{ product_id: "prod-fail", quantity: 1, stock_decremented: true }],
    },
    { failRpcFor: new Set(["prod-fail"]) }
  );

  const fullCharge = {
    id: "ch_wh_fail",
    payment_intent: "pi_wh_fail",
    amount: 3000,
    amount_refunded: 3000,
    refunded: true,
    refunds: { data: [{ id: "re_wh_fail" }] },
  } as unknown as Stripe.Charge;

  await assert.rejects(
    () =>
      handleStallChargeRefunded(client, fullCharge, {
        checkIsIssueRefund: async () => false,
      }),
    /Failed to restore stock for refunded order ord-wh-fail/
  );
});

test("posted/shipped order does NOT restock automatically on full refund", async () => {
  const { client, rpcCalls, getOrder } = makeStatefulAdmin({
    id: "ord-shipped",
    store_id: "store-1",
    is_stall_order: true,
    fulfillment_status: "shipped",
    fulfilled_at: "2026-12-21T22:10:00.000Z",
    total: 30,
    payout_status: "refunded",
    issue_refunded_minor: 0,
    updated_at: "2026-12-21T22:15:00.000Z",
    products: [{ product_id: "prod-ssd", quantity: 1, stock_decremented: true }],
  });

  const res = await restoreStallOrderStock(client, "ord-shipped");
  assert.deepEqual(res, { ok: true, restocked: 0, skipped: true });
  assert.equal(rpcCalls.length, 0);
  assert.equal(getOrder().products[0].stock_decremented, true);
});

test("delivered order does NOT restock automatically on full refund", async () => {
  const { client, rpcCalls, getOrder } = makeStatefulAdmin({
    id: "ord-delivered",
    store_id: "store-1",
    is_stall_order: true,
    fulfillment_status: "delivered",
    delivered_at: "2026-12-21T22:20:00.000Z",
    total: 30,
    payout_status: "refunded",
    issue_refunded_minor: 0,
    updated_at: "2026-12-21T22:25:00.000Z",
    products: [{ product_id: "prod-ssd", quantity: 1, stock_decremented: true }],
  });

  const res = await restoreStallOrderStock(client, "ord-delivered");
  assert.deepEqual(res, { ok: true, restocked: 0, skipped: true });
  assert.equal(rpcCalls.length, 0);
  assert.equal(getOrder().products[0].stock_decremented, true);
});

test("unfulfilled order with fulfilled_at set does NOT restock automatically", async () => {
  const { client, rpcCalls } = makeStatefulAdmin({
    id: "ord-fulfilled-at",
    store_id: "store-1",
    is_stall_order: true,
    fulfillment_status: "unfulfilled",
    fulfilled_at: "2026-12-21T22:10:00.000Z",
    total: 30,
    payout_status: "refunded",
    issue_refunded_minor: 0,
    updated_at: "2026-12-21T22:15:00.000Z",
    products: [{ product_id: "prod-ssd", quantity: 1, stock_decremented: true }],
  });

  const res = await restoreStallOrderStock(client, "ord-fulfilled-at");
  assert.deepEqual(res, { ok: true, restocked: 0, skipped: true });
  assert.equal(rpcCalls.length, 0);
});

test("unposted (unfulfilled, no fulfilled_at/delivered_at) order DOES restock", async () => {
  const { client, rpcCalls, getOrder } = makeStatefulAdmin({
    id: "ord-unposted",
    store_id: "store-1",
    is_stall_order: true,
    fulfillment_status: "unfulfilled",
    fulfilled_at: null,
    delivered_at: null,
    total: 30,
    payout_status: "refunded",
    issue_refunded_minor: 0,
    updated_at: "2026-12-21T22:00:00.000Z",
    products: [{ product_id: "prod-ssd", quantity: 1, stock_decremented: true }],
  });

  const res = await restoreStallOrderStock(client, "ord-unposted");
  assert.deepEqual(res, { ok: true, restocked: 1 });
  assert.equal(rpcCalls.length, 1);
  assert.equal(getOrder().products[0].stock_decremented, false);
});
