import assert from "node:assert/strict";
import test from "node:test";
import {
  clearOrderMarkerKey,
  clearStallBagOnce,
  isOrderPaidForBagClear,
  stallBagStorageKeys,
  type BagStorageLike,
} from "../lib/stalls/clearBagAfterOrder";
import { resolveHostRouting, shouldBypassCanonicalRedirect } from "../lib/stores/routing";

function makeStorage(initial: Record<string, string> = {}): BagStorageLike & { map: Map<string, string> } {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k)! : null),
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

test("clears all stall bag, postage, discount and note keys once on paid=1 return", () => {
  const storage = makeStorage({
    "pixeo-stall-cart-lafamous": '[{"id":"a"}]',
    "pixeo-stall-postage-lafamous": '"tracked-48"',
    cart_lafamous: '[{"id":"a"}]',
    discount_lafamous: '"SAVE10"',
    cart_note_lafamous: "Leave at porch",
    "pixeo-stall-cart-other-stall": '[{"id":"keep-me"}]',
  });

  const cleared = clearStallBagOnce({
    storage,
    orderId: "order-123",
    subdomain: "lafamous",
    paidParam: "1",
    order: { status: "paid", paymentStatus: "paid" },
  });

  assert.equal(cleared, true);
  for (const key of stallBagStorageKeys("lafamous")) {
    assert.equal(storage.getItem(key), null, `${key} should be cleared`);
  }
  assert.equal(storage.getItem(clearOrderMarkerKey("order-123")), "1");
  assert.equal(storage.getItem("pixeo-stall-cart-other-stall"), '[{"id":"keep-me"}]');
});

test("reopening or refreshing the paid order link does not clear a newer bag", () => {
  const storage = makeStorage({
    "pixeo-stall-cart-lafamous": '[{"id":"old-item"}]',
  });

  assert.equal(
    clearStallBagOnce({
      storage,
      orderId: "order-123",
      subdomain: "lafamous",
      paidParam: "1",
      order: { status: "paid", paymentStatus: "paid" },
    }),
    true
  );

  // Buyer starts a new bag after paying
  storage.setItem("pixeo-stall-cart-lafamous", '[{"id":"new-item"}]');
  storage.setItem("discount_lafamous", '"NEW10"');

  // Buyer refreshes the old /stall-order/order-123?paid=1 URL
  const clearedAgain = clearStallBagOnce({
    storage,
    orderId: "order-123",
    subdomain: "lafamous",
    paidParam: "1",
    order: { status: "paid", paymentStatus: "paid" },
  });

  assert.equal(clearedAgain, false);
  assert.equal(storage.getItem("pixeo-stall-cart-lafamous"), '[{"id":"new-item"}]');
  assert.equal(storage.getItem("discount_lafamous"), '"NEW10"');
});

test("does not clear without paid=1 or for pending, cancelled, failed or refunded orders", () => {
  const cases: Array<{ paidParam: string | null; status: string; paymentStatus: string }> = [
    { paidParam: null, status: "paid", paymentStatus: "paid" },
    { paidParam: "0", status: "paid", paymentStatus: "paid" },
    { paidParam: "1", status: "pending", paymentStatus: "pending" },
    { paidParam: "1", status: "cancelled", paymentStatus: "failed" },
    { paidParam: "1", status: "failed", paymentStatus: "failed" },
    { paidParam: "1", status: "paid", paymentStatus: "refunded" },
  ];

  for (const c of cases) {
    const storage = makeStorage({ "pixeo-stall-cart-lafamous": '[{"id":"keep"}]' });
    const cleared = clearStallBagOnce({
      storage,
      orderId: "order-999",
      subdomain: "lafamous",
      paidParam: c.paidParam,
      order: { status: c.status, paymentStatus: c.paymentStatus },
    });
    assert.equal(cleared, false, `expected no clear for ${JSON.stringify(c)}`);
    assert.equal(storage.getItem("pixeo-stall-cart-lafamous"), '[{"id":"keep"}]');
  }
});

test("clears once a late webhook moves the order from pending to paid", () => {
  const storage = makeStorage({ "pixeo-stall-cart-lafamous": '[{"id":"delayed"}]' });
  assert.equal(isOrderPaidForBagClear({ status: "pending", paymentStatus: "pending" }), false);
  assert.equal(
    clearStallBagOnce({
      storage,
      orderId: "order-late",
      subdomain: "lafamous",
      paidParam: "1",
      order: { status: "pending", paymentStatus: "pending" },
    }),
    false
  );
  assert.equal(storage.getItem("pixeo-stall-cart-lafamous"), '[{"id":"delayed"}]');

  // Webhook lands
  assert.equal(
    clearStallBagOnce({
      storage,
      orderId: "order-late",
      subdomain: "lafamous",
      paidParam: "1",
      order: { status: "paid", paymentStatus: "paid" },
    }),
    true
  );
  assert.equal(storage.getItem("pixeo-stall-cart-lafamous"), null);
});

test("/stall-order bypasses store rewrite on stall subdomain and custom domain", () => {
  assert.equal(shouldBypassCanonicalRedirect("/stall-order/abc"), true);
  assert.equal(shouldBypassCanonicalRedirect("/stall-order"), true);

  const subDecision = resolveHostRouting({
    host: "lafamous.pixeocommerce.com",
    pathname: "/stall-order/abc",
    search: "?token=t&paid=1",
    rootDomain: "pixeocommerce.com",
    resolvedHost: {
      store_id: "s1",
      subdomain: "lafamous",
      public_status: "live",
      primary_domain: null,
    },
  });
  assert.equal(subDecision.action, "next");

  const customDecision = resolveHostRouting({
    host: "lafamous.co.uk",
    pathname: "/stall-order/abc",
    search: "?token=t&paid=1",
    rootDomain: "pixeocommerce.com",
    resolvedHost: {
      store_id: "s1",
      subdomain: "lafamous",
      public_status: "live",
      primary_domain: "lafamous.co.uk",
    },
  });
  assert.equal(customDecision.action, "next");
});
