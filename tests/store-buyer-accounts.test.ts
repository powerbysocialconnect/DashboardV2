import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { isPaidOrderStatus, PAID_ORDER_STATUS_OR, verifyStoreOrderToken } from "@/lib/stalls/buyerShop";
import { STRIPE_CHECKOUT_SESSION_RE } from "@/lib/storefront/loadOrderBySession";
import { resolveStoreContactPath } from "@/lib/storefront/contactPath";
import { orderStatus } from "@/components/stalls/buyer/orderStatus";
import {
  buildOrderCardButtons,
  buildRecentOrderCards,
  deriveOrderRowActions,
  type OrderForActions,
} from "@/components/stalls/buyer/orderActions";
import { receiptLineMinor, receiptTotals } from "@/components/stalls/buyer/receiptTotals";

const POLICY = {
  trader_return_days: 14,
  store_return_days: 14,
  delivery_allowance_days: 14,
  problem_window_days: 30,
  max_age_days: 90,
  evidence_retention_days: 180,
  max_photos: 5,
};

function makeStoreOrder(overrides: Partial<OrderForActions> = {}): OrderForActions {
  return {
    id: "aaaaaaaa-1111-2222-3333-444455556666",
    store_id: "store-99",
    created_at: new Date(Date.now() - 2 * 86_400_000).toISOString(),
    total: 48,
    currency: "GBP",
    products: [
      {
        product_id: "prod-1",
        name: "Linen Shirt",
        quantity: 2,
        image: "https://example.test/linen.jpg",
      },
    ],
    is_stall_order: false,
    payment_status: "paid",
    fulfillment_status: "unfulfilled",
    payout_status: null,
    problem_reported_at: null,
    withdrawal_status: null,
    status: "paid",
    ...overrides,
  };
}

test("isPaidOrderStatus accepts paid and refunded states and rejects pending, failed, unpaid, or empty", () => {
  assert.equal(isPaidOrderStatus("paid", "paid"), true);
  assert.equal(isPaidOrderStatus("refunded", "refunded"), true);
  assert.equal(isPaidOrderStatus("partially_refunded", "paid"), true);
  assert.equal(isPaidOrderStatus("paid", "cancelled"), true);
  assert.equal(isPaidOrderStatus("paid", null), true);
  assert.equal(isPaidOrderStatus("paid", undefined), true);

  assert.equal(isPaidOrderStatus("pending", "pending"), false);
  assert.equal(isPaidOrderStatus("failed", "failed"), false);
  assert.equal(isPaidOrderStatus("unpaid", "pending"), false);
  assert.equal(isPaidOrderStatus("unpaid", null), false);
  assert.equal(isPaidOrderStatus("paid", "pending"), false);
  assert.equal(isPaidOrderStatus("paid", "failed"), false);
  assert.equal(isPaidOrderStatus(null, "paid"), false);
  assert.equal(isPaidOrderStatus("", "paid"), false);
});

test("verifyStoreOrderToken enforces length bounds and exact constant-time equality", () => {
  const valid = "a".repeat(48);
  assert.equal(verifyStoreOrderToken(valid, valid), true);
  assert.equal(verifyStoreOrderToken(valid, ` ${valid} `), true);
  assert.equal(verifyStoreOrderToken(valid, `${"a".repeat(47)}b`), false);
  assert.equal(verifyStoreOrderToken(valid, "short"), false);
  assert.equal(verifyStoreOrderToken("short", "short"), false);
  assert.equal(verifyStoreOrderToken(valid, "a".repeat(201)), false);
  assert.equal(verifyStoreOrderToken(null, valid), false);
  assert.equal(verifyStoreOrderToken(valid, null), false);
});

test("STRIPE_CHECKOUT_SESSION_RE accepts real Stripe session ids and rejects guessable values", () => {
  assert.equal(STRIPE_CHECKOUT_SESSION_RE.test("cs_test_a1b2c3d4e5f6g7h8i9j0"), true);
  assert.equal(STRIPE_CHECKOUT_SESSION_RE.test("cs_live_a1b2c3d4e5f6g7h8i9j0"), true);
  assert.equal(STRIPE_CHECKOUT_SESSION_RE.test("12345678-1111-2222-3333-444455556666"), false);
  assert.equal(STRIPE_CHECKOUT_SESSION_RE.test("cs_test_short"), false);
  assert.equal(STRIPE_CHECKOUT_SESSION_RE.test("cs_fake_a1b2c3d4e5f6g7h8i9j0"), false);
});

test("resolveStoreContactPath picks published contact page, then homepage contact_form, else null", () => {
  assert.equal(
    resolveStoreContactPath(
      [
        { title: "About", slug: "about", is_published: true, content_json: [{ type: "text" }] },
        {
          title: "Get in touch",
          slug: "reach-us",
          is_published: true,
          content_json: [{ id: "c1", type: "contact_form", enabled: true }],
        },
      ],
      []
    ),
    "/reach-us"
  );

  // Unpublished contact page is ignored.
  assert.equal(
    resolveStoreContactPath(
      [{ title: "Contact Us", slug: "contact-us", is_published: false, content_json: [{ type: "contact_form" }] }],
      []
    ),
    null
  );

  // Label match fallback when page has no contact_form block.
  assert.equal(
    resolveStoreContactPath([{ title: "Contact Us", slug: "contact-us", is_published: true, content_json: [] }], []),
    "/contact-us"
  );

  // Homepage contact_form section when enabled.
  assert.equal(
    resolveStoreContactPath([], [{ id: "contact-home", type: "contact_form", enabled: true }]),
    "/#contact-home"
  );

  // Disabled homepage contact_form section is ignored -> null (no dead link).
  assert.equal(
    resolveStoreContactPath([], [{ id: "contact-home", type: "contact_form", enabled: false }]),
    null
  );
});

test("store orders show Contact store when enabled, hide it when absent, and never show Message seller", () => {
  const withContact = deriveOrderRowActions({
    policy: POLICY,
    order: makeStoreOrder(),
    store: { name: "North Store", subdomain: "north-store", custom_domain: "northstore.example", contactPath: "/contact-us" },
    threadId: "should-be-ignored-for-stores",
  });
  assert.equal(withContact.messageHref, null);
  assert.equal(withContact.contactHref, "https://northstore.example/contact-us");
  const buttonsWith = buildOrderCardButtons({ id: "ord-1", ...withContact });
  assert.equal(buttonsWith.some((b) => b.label === "Contact store" && b.href === "https://northstore.example/contact-us"), true);
  assert.equal(buttonsWith.some((b) => b.label === "Message seller"), false);

  const withoutContact = deriveOrderRowActions({
    policy: POLICY,
    order: makeStoreOrder(),
    store: { name: "Quiet Store", subdomain: "quiet-store", contactPath: null },
    threadId: "should-be-ignored-for-stores",
  });
  assert.equal(withoutContact.messageHref, null);
  assert.equal(withoutContact.contactHref, null);
  const buttonsWithout = buildOrderCardButtons({ id: "ord-2", ...withoutContact });
  assert.equal(buttonsWithout.some((b) => b.label === "Contact store"), false);
  assert.equal(buttonsWithout.some((b) => b.label === "Message seller"), false);
});

test("cancelled store orders show Cancelled in finished group and recent orders read store image field", () => {
  assert.deepEqual(
    orderStatus({
      paymentStatus: "paid",
      payoutStatus: null,
      fulfillmentStatus: "cancelled",
      orderStatus: "cancelled",
    }),
    { label: "Cancelled", group: "finished", tone: "" }
  );

  const actions = deriveOrderRowActions({
    policy: POLICY,
    order: makeStoreOrder({ fulfillment_status: "cancelled", status: "cancelled" }),
    store: { name: "North Store", subdomain: "north-store" },
  });
  assert.equal(actions.status, "Cancelled");
  assert.equal(actions.group, "finished");
  assert.equal(actions.milestone, "Order cancelled");

  const recent = buildRecentOrderCards([
    {
      id: "ord-store-1",
      created_at: new Date().toISOString(),
      products: [{ name: "Linen Shirt", image: "https://example.test/linen.jpg" }],
      payment_status: "paid",
      fulfillment_status: "shipped",
      payout_status: null,
      withdrawal_status: null,
      status: "paid",
      store_id: "store-99",
      is_stall_order: false,
      buyer_confirmed_at: null,
    },
  ]);
  assert.equal(recent[0]?.imageUrl, "https://example.test/linen.jpg");
  assert.equal(recent[0]?.statusLabel, "Posted");
});

test("receiptLineMinor does not double-multiply store webhook line totals", () => {
  // Store webhook saves price = lineTotal (20) alongside unit_price = 10 for qty 2.
  assert.equal(receiptLineMinor({ price: 20, unit_price: 10, quantity: 2 }), 2000);
  // Stall orders save price = unit price (10) without unit_price for qty 2.
  assert.equal(receiptLineMinor({ price: 10, quantity: 2 }), 2000);

  const totals = receiptTotals(
    {
      is_stall_order: false,
      subtotal: null,
      shipping_cost: 4,
      discount_amount: 0,
      discount_minor: null,
      buyer_protection_fee_minor: null,
      tax_minor: 0,
      total: 24,
      refunded_amount: 0,
    },
    [{ price: 20, unit_price: 10, quantity: 2 }]
  );
  assert.equal(totals.items, 2000);
  assert.equal(totals.total, 2400);
});

test("claim route enforces paid order, store binding, separate stall/store token verification, and atomic ownership", () => {
  const src = readFileSync("app/api/stalls/buyer/claim/route.ts", "utf8");
  assert.match(src, /sameOrigin\(request\)/);
  assert.match(src, /ipLimited\(admin, request, "buyer-claim", 10\)/);
  assert.match(src, /isPaidOrderStatus\(order\.payment_status, order\.status\)/);
  assert.match(src, /order\.is_stall_order\s*\?\s*await verifyOrderBuyerToken\(admin, orderId, token\)\s*:\s*verifyStoreOrderToken\(order\.status_token, token\)/);
  assert.match(src, /buyer_user_id\.is\.null,buyer_user_id\.eq\.\$\{buyer\.userId\}/);
});

test("buyer account order queries allow NULL orders.status while still excluding unpaid/pending/failed", () => {
  assert.equal(PAID_ORDER_STATUS_OR, "status.is.null,status.not.in.(pending,failed)");
  for (const file of [
    "app/buying/(account)/account/page.tsx",
    "app/buying/(account)/page.tsx",
    "app/buying/(account)/orders/[orderId]/page.tsx",
  ]) {
    const src = readFileSync(file, "utf8");
    assert.match(src, /\.not\("payment_status", "in", "\(pending,failed,unpaid\)"\)/, `${file} must exclude unpaid payment_status`);
    assert.match(src, /\.or\(PAID_ORDER_STATUS_OR\)/, `${file} must allow NULL status via PAID_ORDER_STATUS_OR`);
    assert.doesNotMatch(src, /\.not\("status", "in", "\(pending,failed\)"\)/, `${file} must not drop NULL status with NOT IN`);
  }
});
