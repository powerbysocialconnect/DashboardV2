import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { parseBuyerTheme } from "@/components/stalls/buyer/buyerTheme";
import type { OrderActionProduct, OrderForActions } from "@/components/stalls/buyer/orderActions";
import { receiptTotals } from "@/components/stalls/buyer/receiptTotals";

const prevRootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN;
process.env.NEXT_PUBLIC_ROOT_DOMAIN = "pixeocommerce.com";
after(() => {
  if (prevRootDomain === undefined) delete process.env.NEXT_PUBLIC_ROOT_DOMAIN;
  else process.env.NEXT_PUBLIC_ROOT_DOMAIN = prevRootDomain;
});

const {
  buildDateRangeOptions,
  buildOrderCardButtons,
  buildRecentOrderCards,
  canBuyAgain,
  deriveOrderRowActions,
  filterOrders,
} = await import("@/components/stalls/buyer/orderActions");

const POLICY = {
  trader_return_days: 14,
  store_return_days: 14,
  delivery_allowance_days: 14,
  problem_window_days: 30,
  max_age_days: 90,
  evidence_retention_days: 180,
  max_photos: 5,
};
const NO_HOLD_STALL = "9b5469b4-ddaf-4f41-b3de-b7ace2b74e54";
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

function makeOrder(overrides: Partial<OrderForActions> = {}): OrderForActions {
  return {
    id: "12345678-1111-2222-3333-444455556666",
    store_id: "store-1",
    created_at: daysAgo(12),
    total: 42.5,
    currency: "GBP",
    products: [{ product_id: "prod-1", name: "Waxed Canvas Tote", quantity: 1 }],
    is_stall_order: true,
    payment_status: "paid",
    fulfillment_status: "delivered",
    payout_status: "held",
    problem_reported_at: null,
    withdrawal_status: null,
    tracking_number: "RM123456789GB",
    shipping_carrier: "Royal Mail",
    fulfilled_at: daysAgo(11),
    delivered_at: daysAgo(8),
    refunded_amount: 0,
    ...overrides,
  };
}

function makeProduct(overrides: Partial<OrderActionProduct> = {}): OrderActionProduct {
  return {
    id: "prod-1",
    store_id: "store-1",
    handle: "waxed-canvas-tote",
    status: "active",
    stock: 4,
    one_of_one: false,
    item_type: "physical",
    ...overrides,
  };
}

test("parseBuyerTheme defaults to light and only accepts dark", () => {
  assert.equal(parseBuyerTheme(undefined), "light");
  assert.equal(parseBuyerTheme(null), "light");
  assert.equal(parseBuyerTheme("system"), "light");
  assert.equal(parseBuyerTheme("light"), "light");
  assert.equal(parseBuyerTheme("dark"), "dark");
});

test("canBuyAgain blocks inactive, sold-out, and sold one-of-one items", () => {
  assert.equal(canBuyAgain(makeProduct()), true);
  assert.equal(canBuyAgain(makeProduct({ item_type: "digital", stock: 0 })), true);
  assert.equal(canBuyAgain(makeProduct({ status: "draft" })), false);
  assert.equal(canBuyAgain(makeProduct({ stock: 0 })), false);
  assert.equal(canBuyAgain(makeProduct({ one_of_one: true, stock: 0 })), false);
  assert.equal(canBuyAgain(makeProduct({ one_of_one: true, stock: 1 })), true);
  assert.equal(canBuyAgain(null), false);
});

test("deriveOrderRowActions computes order number, tracking, message, problem, confirm, and buy-again", () => {
  const actions = deriveOrderRowActions({
    policy: POLICY,
    order: makeOrder(),
    store: { name: "After Hours", subdomain: "after-hours" },
    threadId: "thread-9",
    product: makeProduct(),
  });
  assert.equal(actions.orderNumber, "12345678");
  assert.equal(actions.status, "Delivered");
  assert.equal(actions.group, "way");
  assert.equal(actions.canConfirm, true);
  assert.ok(actions.trackUrl);
  assert.equal(actions.messageHref, "/buying/messages/thread-9");
  assert.equal(actions.problemAction, "report");
  assert.equal(actions.problemHref, "/buying/orders/12345678-1111-2222-3333-444455556666#issues");
  assert.equal(actions.buyAgainHref, "https://after-hours.pixeocommerce.com/product/waxed-canvas-tote");
});

test("deriveOrderRowActions switches problem action to view and hides buy-again for sold one-of-one", () => {
  const actions = deriveOrderRowActions({
    policy: POLICY,
    order: makeOrder({ problem_reported_at: "2026-12-15T10:00:00.000Z", payout_status: "frozen" }),
    store: { name: "After Hours", subdomain: "after-hours" },
    product: makeProduct({ one_of_one: true, stock: 0 }),
  });
  assert.equal(actions.status, "Problem open");
  assert.equal(actions.group, "problem");
  assert.equal(actions.canConfirm, false);
  assert.equal(actions.problemAction, "view");
  assert.equal(actions.buyAgainHref, null);
});

test("deriveOrderRowActions formats refund milestone cleanly", () => {
  const actions = deriveOrderRowActions({
    policy: POLICY,
    order: makeOrder({ payment_status: "refunded", refunded_amount: 12.5 }),
    store: { name: "After Hours", subdomain: "after-hours" },
  });
  assert.equal(actions.status, "Refunded");
  assert.equal(actions.group, "finished");
  assert.equal(actions.milestone, "£12.50 refunded");
  assert.equal(actions.problemAction, null);
});

test("filterOrders filters by tab, search query, and date range", () => {
  const now = new Date("2026-12-22T00:00:00.000Z");
  const sample = [
    {
      id: "aaaa1111-0000-0000-0000-000000000001",
      orderNumber: "AAAA1111",
      title: "Celadon Mug",
      sellerName: "Still Kiln",
      group: "way" as const,
      createdAt: "2026-12-15T00:00:00.000Z",
    },
    {
      id: "bbbb2222-0000-0000-0000-000000000002",
      orderNumber: "BBBB2222",
      title: "Indigo Cap",
      sellerName: "After Hours",
      group: "finished" as const,
      createdAt: "2026-10-10T00:00:00.000Z",
    },
    {
      id: "cccc3333-0000-0000-0000-000000000003",
      orderNumber: "CCCC3333",
      title: "Wool Scarf",
      sellerName: "Still Kiln",
      group: "problem" as const,
      createdAt: "2025-11-05T00:00:00.000Z",
    },
  ];

  assert.equal(buildDateRangeOptions(now).some((o) => o.value === "year:2026"), true);
  assert.equal(filterOrders(sample, { group: "all", range: "30d", query: "", now }).length, 1);
  assert.equal(filterOrders(sample, { group: "all", range: "90d", query: "", now }).length, 2);
  assert.equal(filterOrders(sample, { group: "all", range: "year:2026", query: "", now }).length, 2);
  assert.equal(filterOrders(sample, { group: "all", range: "all", query: "still kiln", now }).length, 2);
  assert.equal(filterOrders(sample, { group: "all", range: "all", query: "#bbbb2222", now }).length, 1);
  assert.equal(filterOrders(sample, { group: "problem", range: "all", query: "", now }).length, 1);
});

test("buyer v2 enforces data-theme, receipt ownership check, and no fake account tiles", () => {
  const css = fs.readFileSync(path.join(process.cwd(), "components/stalls/buyer/buyer.css"), "utf8");
  assert.equal(css.includes("@media (prefers-color-scheme: dark)"), false);
  assert.equal(css.includes('.pc-buy[data-theme="dark"]'), true);

  const hub = fs.readFileSync(path.join(process.cwd(), "app/buying/(account)/account/page.tsx"), "utf8");
  assert.equal(/Saved addresses|Addresses/i.test(hub), false);
  assert.equal(/Payment methods/i.test(hub), false);
  assert.equal(hub.includes("pc-buy-hub-icon"), false);
  assert.equal(hub.includes("AccountHubIllustration"), true);

  const illu = fs.readFileSync(path.join(process.cwd(), "components/stalls/buyer/AccountHubIllustration.tsx"), "utf8");
  assert.equal(illu.includes("prefers-color-scheme"), false);
  assert.equal(css.includes(".pc-buy-hub-icon"), false);
  assert.equal(css.includes(".pc-buy[data-theme=\"dark\"] .pc-buy-illu-dark"), true);

  const receipt = fs.readFileSync(
    path.join(process.cwd(), "app/buying/(account)/orders/[orderId]/receipt/page.tsx"),
    "utf8"
  );
  assert.equal(receipt.includes("requireBuyer("), true);
  assert.equal(receipt.includes("isUuid(orderId)"), true);
  assert.equal(receipt.includes('.eq("buyer_user_id", buyer.userId)'), true);
});

test("buildOrderCardButtons caps at 3 in priority order with no View order fallback", () => {
  const full = buildOrderCardButtons({
    id: "ord-1",
    status: "Delivered",
    canConfirm: true,
    trackUrl: "https://track.example/123",
    messageHref: "/buying/messages/t1",
    problemAction: "report",
    problemHref: "/buying/orders/ord-1#issues",
    buyAgainHref: "https://stall.pixeocommerce.com/product/mug",
  });
  assert.deepEqual(
    full.map((b) => b.label),
    ["Confirm it arrived", "Message seller", "Report a problem"]
  );
  assert.equal(full[0]?.primary, true);

  const refunded = buildOrderCardButtons({
    id: "ord-2",
    status: "Refunded",
    canConfirm: false,
    trackUrl: "https://track.example/456",
    messageHref: "/buying/messages/t2",
    problemAction: null,
    problemHref: null,
    buyAgainHref: "https://stall.pixeocommerce.com/product/dress",
  });
  assert.deepEqual(
    refunded.map((b) => b.label),
    ["View refund", "Message seller", "Buy again"]
  );

  const empty = buildOrderCardButtons({
    id: "ord-3",
    status: "Completed",
    canConfirm: false,
    trackUrl: null,
    messageHref: null,
    problemAction: null,
    problemHref: null,
    buyAgainHref: null,
  });
  assert.equal(empty.length, 0);
});

test("buildRecentOrderCards sorts newest first and keeps each card paired to its own order", () => {
  const cards = buildRecentOrderCards([
    {
      id: "ord-delivered",
      created_at: "2026-12-19T10:00:00.000Z",
      products: [{ name: "Pine Court Low", image_url: "/pine.jpg", digital: false }],
      payment_status: "paid",
      fulfillment_status: "delivered",
      payout_status: "held",
      withdrawal_status: null,
      store_id: "store-1",
      is_stall_order: true,
      buyer_confirmed_at: null,
    },
    {
      id: "ord-refunded",
      created_at: "2026-12-21T10:00:00.000Z",
      products: [{ name: "Quiet Forms Card Set", image_url: "/cards.jpg", digital: false }],
      payment_status: "refunded",
      fulfillment_status: null,
      payout_status: "refunded",
      withdrawal_status: null,
      store_id: "store-1",
      is_stall_order: true,
      buyer_confirmed_at: null,
    },
    {
      id: "ord-posted",
      created_at: "2026-12-20T10:00:00.000Z",
      products: [{ name: "Indigo Six-Panel Cap", image_url: "/cap.jpg", digital: false }],
      payment_status: "paid",
      fulfillment_status: "shipped",
      payout_status: "held",
      withdrawal_status: null,
      store_id: "store-1",
      is_stall_order: true,
      buyer_confirmed_at: null,
    },
  ]);

  assert.equal(cards.length, 3);
  assert.deepEqual(
    cards.map((c) => [c.id, c.title, c.imageUrl, c.statusLabel, c.dateLabel]),
    [
      ["ord-refunded", "Quiet Forms Card Set", "/cards.jpg", "Refunded", "21 Dec 2026"],
      ["ord-posted", "Indigo Six-Panel Cap", "/cap.jpg", "Posted", "20 Dec 2026"],
      ["ord-delivered", "Pine Court Low", "/pine.jpg", "Delivered", "19 Dec 2026"],
    ]
  );
});

test("a stall paid straight away stays confirmable and reportable after the payout", () => {
  const base = makeOrder({ store_id: NO_HOLD_STALL, payout_status: "released", payout_released_at: daysAgo(12) });
  const before = deriveOrderRowActions({ policy: POLICY, order: base, noHold: true });
  assert.equal(before.status, "Delivered");
  assert.equal(before.canConfirm, true);
  assert.match(before.milestone, /Awaiting confirmation/);
  assert.equal(before.problemAction, "report");

  const done = deriveOrderRowActions({ policy: POLICY, order: { ...base, buyer_confirmed_at: daysAgo(1) }, noHold: true });
  assert.equal(done.status, "Completed");
  assert.equal(done.canConfirm, false);

  const [recent] = buildRecentOrderCards([{ ...base, buyer_confirmed_at: null, withdrawal_status: null }]);
  assert.equal(recent!.statusLabel, "Delivered");
});

test("report a problem is offered only while the order page would still accept it", () => {
  const act = (o: Partial<OrderForActions>) => deriveOrderRowActions({ policy: POLICY, order: makeOrder(o) }).problemAction;
  assert.equal(act({ delivered_at: daysAgo(31), fulfilled_at: daysAgo(40), created_at: daysAgo(41) }), null);
  assert.equal(act({ is_stall_order: false, payout_status: null }), "report");
  assert.equal(act({ status: "cancelled" }), null);
  assert.equal(act({ payout_status: "disputed" }), null);
});

test("an open request puts a Store order under Problems, a settled one does not", () => {
  const order = makeOrder({ is_stall_order: false, payout_status: null });
  const open = deriveOrderRowActions({ policy: POLICY, order, issue: { id: "i", order_id: order.id, status: "requested" } });
  assert.equal(open.group, "problem");
  assert.equal(open.milestone, "Problem under review");
  assert.equal(open.problemAction, "view");
  const settled = deriveOrderRowActions({ policy: POLICY, order, issue: { id: "i", order_id: order.id, status: "rejected" } });
  assert.equal(settled.group, "way");
});

const RECEIPT = {
  is_stall_order: true,
  subtotal: 40,
  shipping_cost: 3.5,
  discount_amount: 0,
  discount_minor: 1000,
  buyer_protection_fee_minor: 150,
  tax_minor: 725,
  total: 45,
  refunded_amount: 0,
};
const rowsAddUp = (t: ReturnType<typeof receiptTotals>) =>
  t.items + t.postage - t.discount + t.buyerProtection + t.addedTax === t.total;

test("a discounted stall receipt takes the discount off once and shows tax as included", () => {
  const t = receiptTotals(RECEIPT, [{ price: 25, quantity: 2 }]);
  assert.equal(t.items, 5000);
  assert.equal(t.addedTax, 0);
  assert.equal(t.includedTax, 725);
  assert.ok(rowsAddUp(t));
  assert.ok(rowsAddUp(receiptTotals({ ...RECEIPT, subtotal: null }, [{ price: 25, quantity: 2 }])));
});

test("a store receipt keeps its subtotal and adds the tax on top", () => {
  const t = receiptTotals(
    { ...RECEIPT, is_stall_order: false, subtotal: 50, buyer_protection_fee_minor: 0, tax_minor: 800, total: 51.5 },
    [{ price: 25, quantity: 2 }]
  );
  assert.equal(t.items, 5000);
  assert.equal(t.includedTax, 0);
  assert.ok(rowsAddUp(t));
});

test("nothing links to a stall that is closed, and Buy again needs one that is selling", () => {
  const act = (flags: { open?: boolean; selling?: boolean }) =>
    deriveOrderRowActions({
      policy: POLICY,
      order: makeOrder(),
      product: makeProduct(),
      store: { name: "Pop", subdomain: "pop", ...flags },
    });
  assert.ok(act({ open: true, selling: true }).storeHref);
  assert.ok(act({ open: true, selling: true }).buyAgainHref);
  assert.equal(act({ open: false, selling: false }).storeHref, null);
  assert.equal(act({ open: false, selling: false }).buyAgainHref, null);
  assert.ok(act({ open: true, selling: false }).storeHref);
  assert.equal(act({ open: true, selling: false }).buyAgainHref, null);
});
