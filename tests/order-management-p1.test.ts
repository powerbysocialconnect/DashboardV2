import test from "node:test";
import assert from "node:assert/strict";
import type Stripe from "stripe";
import { resolveStoreFromStripeEvent } from "../lib/commerce/resolveStore";
import {
  validateFulfillmentTransition,
  canCancelOrder,
  derivePaymentStatus,
} from "../lib/commerce/orderTransitions";
import { buildTrackingUrl } from "../lib/commerce/carriers";
import { handleRefundEvent } from "../lib/commerce/refund";
import { processOrderRefund, processOrderCancel } from "../lib/commerce/refundHandler";
import {
  renderOrderConfirmation,
  renderShipped,
  renderTrackingUpdated,
  renderDelivered,
  renderCancelled,
  renderRefunded,
} from "../lib/email/render";
import { loadOrderStatusByToken, maskShippingAddress } from "../lib/storefront/loadOrderStatus";

type Row = Record<string, any>;

function createMockSupabase(initialTables: Record<string, Row[]>) {
  const tables: Record<string, Row[]> = {
    stores: [...(initialTables.stores || [])],
    orders: [...(initialTables.orders || [])],
    products: [...(initialTables.products || [])],
    product_variants: [...(initialTables.product_variants || [])],
    store_events: [...(initialTables.store_events || [])],
  };

  function makeQuery(table: string) {
    let filters: Array<(row: Row) => boolean> = [];
    let updatePatch: Row | null = null;
    let insertPayload: Row | Row[] | null = null;
    let limitCount: number | null = null;

    const execute = async (): Promise<{ data: any; error: any }> => {
      const rows = tables[table] || [];
      if (insertPayload !== null) {
        const items = Array.isArray(insertPayload) ? insertPayload : [insertPayload];
        for (const item of items) {
          rows.push({ id: `${table}_${rows.length + 1}`, ...item });
        }
        tables[table] = rows;
        return { data: items, error: null };
      }

      const matched = rows.filter((r) => filters.every((fn) => fn(r)));

      if (updatePatch !== null) {
        for (const row of matched) {
          Object.assign(row, updatePatch);
        }
        return { data: matched, error: null };
      }

      const sliced = limitCount !== null ? matched.slice(0, limitCount) : matched;
      return { data: sliced, error: null };
    };

    const builder: any = {
      select() {
        return builder;
      },
      eq(col: string, val: any) {
        filters.push((r) => r[col] === val);
        return builder;
      },
      contains(col: string, val: Record<string, any>) {
        filters.push((r) => {
          const obj = r[col];
          if (!obj || typeof obj !== "object") return false;
          return Object.entries(val).every(([k, v]) => obj[k] === v);
        });
        return builder;
      },
      order() {
        return builder;
      },
      limit(n: number) {
        limitCount = n;
        return builder;
      },
      update(patch: Row) {
        updatePatch = patch;
        return builder;
      },
      insert(payload: Row | Row[]) {
        insertPayload = payload;
        return builder;
      },
      async maybeSingle() {
        const res = await execute();
        return { data: res.data[0] ?? null, error: res.error };
      },
      then(onFulfilled: any, onRejected: any) {
        return execute().then(onFulfilled, onRejected);
      },
    };

    return builder;
  }

  return {
    tables,
    client: {
      from(table: string) {
        return makeQuery(table);
      },
    } as any,
  };
}

test("resolveStoreFromStripeEvent resolves Connect charge.refunded via event.account + payment_intent", async () => {
  const { client } = createMockSupabase({
    stores: [{ id: "store_1", stripe_account_id: "acct_connect_123" }],
    orders: [
      {
        id: "order_99",
        store_id: "store_1",
        stripe_payment_intent_id: "pi_abc",
        stripe_session_id: "cs_abc",
      },
    ],
  });

  const event = {
    id: "evt_1",
    type: "charge.refunded",
    account: "acct_connect_123",
    data: {
      object: {
        id: "ch_1",
        payment_intent: "pi_abc",
        metadata: {},
      },
    },
  } as unknown as Stripe.Event;

  const resolved = await resolveStoreFromStripeEvent(client, event);
  assert.deepEqual(resolved, { storeId: "store_1", orderId: "order_99" });
});

test("fulfilment transitions enforce state machine and cancel guard", () => {
  assert.equal(validateFulfillmentTransition("unfulfilled", "delivered").ok, false);
  assert.equal(validateFulfillmentTransition("unfulfilled", "processing").ok, true);
  assert.equal(validateFulfillmentTransition("processing", "shipped").ok, true);
  assert.equal(validateFulfillmentTransition("shipped", "delivered").ok, true);
  assert.equal(validateFulfillmentTransition("shipped", "cancelled").ok, false);
  assert.equal(validateFulfillmentTransition("delivered", "cancelled").ok, false);

  assert.equal(canCancelOrder("unfulfilled"), true);
  assert.equal(canCancelOrder("processing"), true);
  assert.equal(canCancelOrder("shipped"), false);
  assert.equal(canCancelOrder("delivered"), false);

  assert.equal(derivePaymentStatus({ payment_status: "paid" }), "paid");
  assert.equal(derivePaymentStatus({ refund_status: "partial" }), "partially_refunded");
  assert.equal(derivePaymentStatus({ status: "shipped" }), "paid");
});

test("buildTrackingUrl generates carrier URLs and preserves custom URLs", () => {
  assert.equal(
    buildTrackingUrl("Royal Mail", "RM 123 456"),
    "https://www.royalmail.com/track-your-item#/tracking-results/RM%20123%20456"
  );
  assert.equal(
    buildTrackingUrl("UPS", "1Z999AA10123456784"),
    "https://www.ups.com/track?tracknum=1Z999AA10123456784"
  );
  assert.equal(
    buildTrackingUrl("Other", "XYZ", "https://custom.track/XYZ"),
    "https://custom.track/XYZ"
  );
  assert.equal(buildTrackingUrl("Other", "XYZ"), null);
});

test("processOrderRefund enforces ownership, caps amount, passes idempotencyKey + stripeAccount, and restocks", async () => {
  const { client, tables } = createMockSupabase({
    orders: [
      {
        id: "ord_1",
        store_id: "store_1",
        total: 100,
        currency: "usd",
        status: "paid",
        payment_status: "paid",
        fulfillment_status: "unfulfilled",
        refund_status: "none",
        refunded_amount: 0,
        stripe_payment_intent_id: "pi_1",
        products: [{ product_id: "prod_1", quantity: 2 }],
      },
    ],
    products: [{ id: "prod_1", store_id: "store_1", stock: 5 }],
  });

  const stripeCalls: Array<{ params: any; options: any }> = [];
  const mockStripe = {
    refunds: {
      async create(params: any, options: any) {
        stripeCalls.push({ params, options });
        return { id: "re_test_1", amount: params.amount, status: "succeeded" };
      },
    },
  };

  const order = {
    ...(tables.orders[0] as any),
    stores: { owner_id: "owner_1", stripe_account_id: "acct_1" },
  };

  const forbidden = await processOrderRefund({
    supabase: client,
    stripeClient: mockStripe,
    order,
    ownerId: "wrong_owner",
    amount: 25,
    idempotencyKey: "idem_1",
  });
  assert.equal(forbidden.ok, false);
  if (!forbidden.ok) assert.equal(forbidden.status, 403);

  const overLimit = await processOrderRefund({
    supabase: client,
    stripeClient: mockStripe,
    order,
    ownerId: "owner_1",
    amount: 120,
    idempotencyKey: "idem_2",
  });
  assert.equal(overLimit.ok, false);
  if (!overLimit.ok) assert.equal(overLimit.status, 400);

  const res = await processOrderRefund({
    supabase: client,
    stripeClient: mockStripe,
    order,
    ownerId: "owner_1",
    amount: 40,
    reason: "requested_by_customer",
    restockItems: [{ productId: "prod_1", quantity: 2 }],
    idempotencyKey: "idem_partial_1",
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.refundId, "re_test_1");
    assert.equal(res.refundedAmount, 40);
    assert.equal(res.refundStatus, "partial");
    assert.equal(res.restockedUnits, 2);
  }
  assert.equal(stripeCalls[0].options.stripeAccount, "acct_1");
  assert.equal(stripeCalls[0].options.idempotencyKey, "idem_partial_1");
  assert.equal(tables.products[0].stock, 7);
  assert.equal(tables.orders[0].payment_status, "partially_refunded");

  // Duplicate webhook refund event is ignored
  const dup = await handleRefundEvent(client, {
    orderId: "ord_1",
    storeId: "store_1",
    refundedAmount: 40,
    orderTotal: 100,
    stripeRefundId: "re_test_1",
  });
  assert.equal(dup.duplicate, true);
});

test("processOrderCancel blocks shipped orders and cancels + restocks unfulfilled orders", async () => {
  const { client, tables } = createMockSupabase({
    orders: [
      {
        id: "ord_shipped",
        store_id: "store_1",
        total: 50,
        currency: "usd",
        status: "shipped",
        payment_status: "paid",
        fulfillment_status: "shipped",
        refunded_amount: 0,
      },
      {
        id: "ord_open",
        store_id: "store_1",
        total: 50,
        currency: "usd",
        status: "paid",
        payment_status: "paid",
        fulfillment_status: "unfulfilled",
        refunded_amount: 0,
        stripe_payment_intent_id: "pi_open",
        products: [{ product_id: "prod_1", quantity: 3 }],
      },
    ],
    products: [{ id: "prod_1", store_id: "store_1", stock: 4 }],
  });

  const mockStripe = {
    refunds: {
      async create(params: any) {
        return { id: "re_cancel_1", amount: params.amount, status: "succeeded" };
      },
    },
  };

  const blocked = await processOrderCancel({
    supabase: client,
    stripeClient: mockStripe,
    order: { ...(tables.orders[0] as any), stores: { owner_id: "owner_1", stripe_account_id: "acct_1" } },
    ownerId: "owner_1",
    reason: "Too late",
  });
  assert.equal(blocked.ok, false);
  if (!blocked.ok) assert.equal(blocked.status, 400);

  const cancelled = await processOrderCancel({
    supabase: client,
    stripeClient: mockStripe,
    order: { ...(tables.orders[1] as any), stores: { owner_id: "owner_1", stripe_account_id: "acct_1" } },
    ownerId: "owner_1",
    reason: "Customer changed mind",
  });
  assert.equal(cancelled.ok, true);
  if (cancelled.ok) {
    assert.equal(cancelled.refundId, "re_cancel_1");
    assert.equal(cancelled.restockedUnits, 3);
  }
  assert.equal(tables.orders[1].fulfillment_status, "cancelled");
  assert.equal(tables.orders[1].payment_status, "refunded");
  assert.equal(tables.products[0].stock, 7);
});

test("email renderers produce subject & HTML with status links", () => {
  const brand = {
    name: "Acme Goods",
    accent: "#111111",
    storefrontUrl: "https://acme.pixeocommerce.com",
  };
  const conf = renderOrderConfirmation({
    brand,
    orderNumber: "#ORD-1234",
    orderedAt: "2026-12-06",
    items: [{ name: "Widget", quantity: 1, lineTotal: 25 }],
    subtotal: 25,
    total: 25,
    currency: "USD",
    statusUrl: "https://acme.pixeocommerce.com/orders/tok_1234567890abcdef",
  });
  assert.ok(conf.html.includes("View order status"));

  const shipped = renderShipped({
    brand,
    orderNumber: "#ORD-1234",
    currency: "USD",
    items: [{ name: "Widget", quantity: 1, lineTotal: 25 }],
    carrier: "UPS",
    trackingNumber: "1Z999",
    statusUrl: "https://acme.pixeocommerce.com/orders/tok_1234567890abcdef",
  });
  assert.ok(shipped.html.includes("View order status"));

  const trackingUpdated = renderTrackingUpdated({
    brand,
    orderNumber: "#ORD-1234",
    carrier: "DPD",
    trackingNumber: "DPD12345",
  });
  assert.ok(trackingUpdated.subject.includes("Tracking updated"));

  const delivered = renderDelivered({
    brand,
    orderNumber: "#ORD-1234",
    currency: "USD",
    items: [{ name: "Widget", quantity: 1, lineTotal: 25 }],
  });
  assert.ok(delivered.subject.includes("delivered"));

  const cancelled = renderCancelled({
    brand,
    orderNumber: "#ORD-1234",
    reason: "Out of stock",
    refundedAmount: 25,
    currency: "USD",
    items: [{ name: "Widget", quantity: 1, lineTotal: 25 }],
  });
  assert.ok(cancelled.html.includes("Out of stock"));

  const refunded = renderRefunded({
    brand,
    orderNumber: "#ORD-1234",
    refundAmount: 15,
    currency: "USD",
    isFullRefund: false,
  });
  assert.ok(refunded.html.includes("partial refund"));
});

test("loadOrderStatusByToken requires valid token and masks street address", async () => {
  const { client } = createMockSupabase({
    orders: [
      {
        id: "ord_public_1",
        store_id: "store_1",
        status: "shipped",
        payment_status: "paid",
        fulfillment_status: "shipped",
        total: 42,
        subtotal: 42,
        shipping_cost: 0,
        discount_amount: 0,
        refunded_amount: 0,
        refund_status: "none",
        shipping_carrier: "UPS",
        tracking_number: "1Z123",
        tracking_url: "https://www.ups.com/track?tracknum=1Z123",
        fulfilled_at: "2026-12-06T00:00:00Z",
        delivered_at: null,
        cancelled_at: null,
        status_token: "valid_token_1234567890",
        products: [{ name: "Mug", quantity: 2, price: 21 }],
        address: {
          line1: "221B Baker Street",
          city: "London",
          state: "LDN",
          postal_code: "NW1 6XE",
          country: "GB",
        },
        currency: "GBP",
        created_at: "2026-12-06T00:00:00Z",
      },
    ],
  });

  const missing = await loadOrderStatusByToken(client, "store_1", "wrong_token_1234567890");
  assert.equal(missing, null);

  const loaded = await loadOrderStatusByToken(client, "store_1", "valid_token_1234567890");
  assert.ok(loaded);
  assert.equal(loaded.paymentStatus, "paid");
  assert.equal(loaded.fulfillmentStatus, "shipped");
  assert.deepEqual(maskShippingAddress({ line1: "221B Baker Street", city: "London", postal_code: "NW1 6XE", country: "GB" }), [
    "London",
    "NW1••• · GB",
  ]);
  assert.equal(loaded.maskedAddress.join(" ").includes("Baker"), false);
});

test("processOrderRefund rejects cross-store variants, arbitrary IDs, and caps restock quantity", async () => {
  const { client, tables } = createMockSupabase({
    orders: [
      {
        id: "ord_sec_1",
        store_id: "store_1",
        total: 100,
        currency: "usd",
        status: "paid",
        payment_status: "paid",
        fulfillment_status: "unfulfilled",
        refund_status: "none",
        refunded_amount: 0,
        stripe_payment_intent_id: "pi_sec_1",
        products: [{ product_id: "prod_1", variant_id: "var_1", quantity: 2 }],
      },
    ],
    products: [
      { id: "prod_1", store_id: "store_1", stock: 10 },
      { id: "prod_other_store", store_id: "store_OTHER", stock: 10 },
    ],
    product_variants: [
      { id: "var_1", product_id: "prod_1", stock: 5 },
      { id: "var_other_store", product_id: "prod_other_store", stock: 5 },
    ],
  });

  let refundSeq = 0;
  const mockStripe = {
    refunds: {
      async create(params: any) {
        refundSeq += 1;
        return { id: `re_sec_${refundSeq}`, amount: params.amount, status: "succeeded" };
      },
    },
  };

  const order = {
    ...(tables.orders[0] as any),
    stores: { owner_id: "owner_1", stripe_account_id: "acct_1" },
  };

  // Missing idempotencyKey returns 400
  const missingKey = await processOrderRefund({
    supabase: client,
    stripeClient: mockStripe,
    order,
    ownerId: "owner_1",
    amount: 10,
    idempotencyKey: "   ",
  });
  assert.equal(missingKey.ok, false);
  if (!missingKey.ok) assert.equal(missingKey.status, 400);

  // Supplying cross-store variant + arbitrary product + over-quantity only restocks var_1 up to purchased qty (2)
  const res = await processOrderRefund({
    supabase: client,
    stripeClient: mockStripe,
    order,
    ownerId: "owner_1",
    amount: 20,
    restockItems: [
      { productId: "prod_other_store", variantId: "var_other_store", quantity: 5 },
      { productId: "prod_1", variantId: "var_1", quantity: 99 },
    ],
    idempotencyKey: "uuid-key-1",
  });

  assert.equal(res.ok, true);
  if (res.ok) assert.equal(res.restockedUnits, 2);
  assert.equal(tables.product_variants[0].stock, 7);
  assert.equal(tables.product_variants[1].stock, 5);
});

test("processOrderRefund supports equal partial refunds with distinct keys and skips duplicate refund IDs", async () => {
  const { client, tables } = createMockSupabase({
    orders: [
      {
        id: "ord_eq_1",
        store_id: "store_1",
        total: 50,
        currency: "gbp",
        status: "paid",
        payment_status: "paid",
        fulfillment_status: "unfulfilled",
        refund_status: "none",
        refunded_amount: 0,
        stripe_payment_intent_id: "pi_eq_1",
        products: [{ product_id: "prod_1", quantity: 2 }],
      },
    ],
    products: [{ id: "prod_1", store_id: "store_1", stock: 10 }],
  });

  let call = 0;
  const mockStripe = {
    refunds: {
      async create(params: any) {
        call += 1;
        // Call 1 & 2 return distinct Stripe refund IDs for equal £5 refunds; call 3 simulates duplicate webhook/idempotent replay
        const id = call === 3 ? "re_eq_2" : `re_eq_${call}`;
        return { id, amount: params.amount, status: "succeeded" };
      },
    },
  };

  const baseStore = { owner_id: "owner_1", stripe_account_id: "acct_1" };

  const first = await processOrderRefund({
    supabase: client,
    stripeClient: mockStripe,
    order: { ...(tables.orders[0] as any), stores: baseStore },
    ownerId: "owner_1",
    amount: 5,
    idempotencyKey: "uuid-first-5",
  });
  assert.equal(first.ok, true);
  if (first.ok) assert.equal(first.totalRefunded, 5);

  const second = await processOrderRefund({
    supabase: client,
    stripeClient: mockStripe,
    order: { ...(tables.orders[0] as any), stores: baseStore },
    ownerId: "owner_1",
    amount: 5,
    idempotencyKey: "uuid-second-5",
  });
  assert.equal(second.ok, true);
  if (second.ok) assert.equal(second.totalRefunded, 10);
  assert.equal(tables.orders[0].refunded_amount, 10);

  // Replay returning same refund ID re_eq_2 must not double-count refunded_amount or restock
  const replay = await processOrderRefund({
    supabase: client,
    stripeClient: mockStripe,
    order: { ...(tables.orders[0] as any), stores: baseStore },
    ownerId: "owner_1",
    amount: 5,
    restockItems: [{ productId: "prod_1", quantity: 1 }],
    idempotencyKey: "uuid-second-5",
  });
  assert.equal(replay.ok, true);
  if (replay.ok) {
    assert.equal(replay.duplicate, true);
    assert.equal(replay.restockedUnits, 0);
  }
  assert.equal(tables.orders[0].refunded_amount, 10);
  assert.equal(tables.products[0].stock, 10);
});

test("processOrderCancel skips restock on pending orders, subtracts prior restocks, and is safe on retry", async () => {
  const { client, tables } = createMockSupabase({
    orders: [
      {
        id: "ord_pending",
        store_id: "store_1",
        total: 40,
        currency: "usd",
        status: "pending",
        payment_status: "pending",
        fulfillment_status: "unfulfilled",
        refunded_amount: 0,
        products: [{ product_id: "prod_1", quantity: 2 }],
      },
      {
        id: "ord_partial_restocked",
        store_id: "store_1",
        total: 60,
        currency: "usd",
        status: "paid",
        payment_status: "partially_refunded",
        fulfillment_status: "unfulfilled",
        refunded_amount: 20,
        stripe_payment_intent_id: "pi_part_1",
        products: [{ product_id: "prod_1", quantity: 3 }],
      },
    ],
    products: [{ id: "prod_1", store_id: "store_1", stock: 5 }],
    store_events: [
      {
        id: "ev_prev_restock",
        store_id: "store_1",
        order_id: "ord_partial_restocked",
        event_type: "order.restocked",
        payload: { items: [{ productId: "prod_1", quantity: 1 }] },
      },
    ],
  });

  const mockStripe = {
    refunds: {
      async create(params: any) {
        return { id: "re_cancel_rem", amount: params.amount, status: "succeeded" };
      },
    },
  };
  const baseStore = { owner_id: "owner_1", stripe_account_id: "acct_1" };

  // Pending order must NOT restock
  const pendingRes = await processOrderCancel({
    supabase: client,
    stripeClient: mockStripe,
    order: { ...(tables.orders[0] as any), stores: baseStore },
    ownerId: "owner_1",
    reason: "Never paid",
  });
  assert.equal(pendingRes.ok, true);
  if (pendingRes.ok) assert.equal(pendingRes.restockedUnits, 0);
  assert.equal(tables.products[0].stock, 5);

  // Partially refunded order (3 purchased, 1 already restocked) only restocks remaining 2
  const partRes = await processOrderCancel({
    supabase: client,
    stripeClient: mockStripe,
    order: { ...(tables.orders[1] as any), stores: baseStore },
    ownerId: "owner_1",
    reason: "Cancel remaining",
  });
  assert.equal(partRes.ok, true);
  if (partRes.ok) assert.equal(partRes.restockedUnits, 2);
  assert.equal(tables.products[0].stock, 7);

  // Retry on already-cancelled order (order.cancelled event present) must not re-restock
  // Simulate a retry where order.fulfillment_status wasn't refreshed in caller snapshot
  const retryRes = await processOrderCancel({
    supabase: client,
    stripeClient: mockStripe,
    order: {
      ...(tables.orders[1] as any),
      fulfillment_status: "unfulfilled",
      stores: baseStore,
    },
    ownerId: "owner_1",
    reason: "Retry",
  });
  assert.equal(retryRes.ok, true);
  if (retryRes.ok) assert.equal(retryRes.restockedUnits, 0);
  assert.equal(tables.products[0].stock, 7);
});
