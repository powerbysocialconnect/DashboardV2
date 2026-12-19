import test from "node:test";
import assert from "node:assert/strict";
import { formatEventLabel, formatEventReason, formatEventSource } from "../lib/commerce/eventLabels";
import { logStoreEventOnce } from "../lib/commerce/logStoreEvent";

test("timeline never shows a stored event key", () => {
  assert.equal(formatEventLabel("order.created"), "Order placed");
  assert.equal(formatEventLabel("checkout.session.completed", "paid"), "Payment received");
  assert.equal(formatEventLabel("checkout.session.completed", "pending"), "Checkout completed");
  assert.equal(formatEventLabel("inventory.decremented"), "Stock updated");
  assert.equal(formatEventLabel("order.delivery_chosen"), "Delivery chosen");
  assert.equal(formatEventLabel("something.new_key"), "Order updated");
  assert.equal(formatEventSource("system"), "Automatic");
  assert.equal(formatEventReason("requested_by_customer"), "Requested by customer");
  assert.equal(formatEventReason("Wrong size, sent back."), "Wrong size, sent back.");
});

test("a resent webhook does not repeat a timeline row", async () => {
  const rows: Array<Record<string, unknown>> = [];
  const supabase = {
    from: () => {
      const filters: Record<string, unknown> = {};
      const query = {
        select: () => query,
        eq: (column: string, value: unknown) => { filters[column] = value; return query; },
        limit: async () => ({ data: rows.filter((r) => Object.entries(filters).every(([k, v]) => r[k] === v)) }),
        insert: async (row: Record<string, unknown>) => { rows.push(row); return { error: null }; },
      };
      return query;
    },
  } as never;
  const input = { store_id: "s", order_id: "o", source: "system" as const, event_type: "order.created" as const };
  await logStoreEventOnce(supabase, input);
  await logStoreEventOnce(supabase, input);
  await logStoreEventOnce(supabase, { ...input, order_id: "other" });
  assert.equal(rows.length, 2);
});
