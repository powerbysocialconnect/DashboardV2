import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { deliveryChoiceFromMetadata, deliveryDisplayFromEvents, recordDeliveryChoice } from "../lib/commerce/deliveryChoice";

const read = (rel: string) => readFileSync(path.join(process.cwd(), rel), "utf8").replace(/\r\n/g, "\n");

function fakeDb() {
  const rows: any[] = [];
  const db: any = {
    from: () => ({
      select: () => ({ eq: () => ({ eq: () => ({ limit: async () => ({ data: rows.filter((r) => r.event_type === "order.delivery_chosen").slice(0, 1) }) }) }) }),
      insert: async (r: any) => { rows.push(r); return { error: null }; },
    }),
  };
  return { db, rows };
}

test("a shipping choice is read from the session", () => {
  const c = deliveryChoiceFromMetadata({ delivery_kind: "shipping", delivery_name: "Express", shipping_method: "Express", delivery_estimate: "Next day", shipping_rate_id: "r1" });
  assert.equal(c?.kind, "shipping");
  assert.equal(c?.name, "Express");
  assert.equal(c?.estimate, "Next day");
});

test("collection comes from the rate type, not from the words in the name", () => {
  const pick = deliveryChoiceFromMetadata({ delivery_kind: "pickup", delivery_name: "Our shop", shipping_method: "Our shop: Main St — 1 High St, Leeds" });
  assert.equal(pick?.kind, "pickup");
  assert.equal(pick?.pickupPlace, "Main St — 1 High St, Leeds");
  const named = deliveryChoiceFromMetadata({ delivery_kind: "shipping", delivery_name: "Collect in store express", shipping_method: "Collect in store express" });
  assert.equal(named?.kind, "shipping");
});

test("old sessions without the new keys save nothing and old orders look as before", async () => {
  assert.equal(deliveryChoiceFromMetadata({ shipping_method: "Express" }), null);
  assert.equal(deliveryChoiceFromMetadata({}), null);
  const { db, rows } = fakeDb();
  assert.equal(await recordDeliveryChoice(db, { storeId: "s", orderId: "o", metadata: { shipping_method: "Express" } }), "none");
  assert.equal(rows.length, 0);
  assert.equal(deliveryDisplayFromEvents([{ event_type: "order.created", payload: {} }]), null);
  assert.equal(deliveryDisplayFromEvents([]), null);
});

test("the choice is saved once even when the webhook is sent again", async () => {
  const { db, rows } = fakeDb();
  const md = { delivery_kind: "shipping", delivery_name: "Express", shipping_method: "Express" };
  assert.equal(await recordDeliveryChoice(db, { storeId: "s", orderId: "o", metadata: md }), "saved");
  assert.equal(await recordDeliveryChoice(db, { storeId: "s", orderId: "o", metadata: md }), "exists");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].event_type, "order.delivery_chosen");
  assert.equal(rows[0].payload.method, "Express");
});

test("the order page labels", () => {
  const ship = deliveryDisplayFromEvents([{ event_type: "order.delivery_chosen", payload: { method: "Express", kind: "shipping" } }]);
  assert.equal(ship?.costLabel, "Shipping (Express)");
  assert.equal(ship?.isPickup, false);
  const pick = deliveryDisplayFromEvents([{ event_type: "order.delivery_chosen", payload: { method: "Our shop", kind: "pickup", pickup_place: "Main St" } }]);
  assert.equal(pick?.costLabel, "Collect in store");
  assert.equal(pick?.isPickup, true);
  assert.equal(pick?.pickupPlace, "Main St");
});

test("wiring: checkout saves kind and name, webhook records it, page shows it, free-delivery code reads as such", () => {
  const route = read("app/api/headless/stores/[id]/checkout/route.ts");
  assert.match(route, /delivery_kind: shipping\.option\.kind === "pickup"/);
  assert.match(read("app/api/webhooks/stripe/route.ts"), /recordDeliveryChoice\(supabase/);
  const page = read("components/commerce/OrderDetailClient.tsx");
  assert.match(page, /deliveryDisplayFromEvents\(events\)/);
  assert.match(page, /Billing address/);
  const drawer = read("components/themes/shared/CartDrawer.tsx");
  assert.match(drawer, /Number\(discount\.value\) <= 0/);
  assert.match(drawer, /t\.freeDelivery/);
  const bk = read("themes/beauty-klub/CartDrawer.tsx");
  assert.match(bk, /Number\(discount\.value\) <= 0\s*\? "Free delivery"/);
  assert.match(bk, /discount && Number\(discount\.value\) > 0 && grandTotal !== subtotal/);
});
