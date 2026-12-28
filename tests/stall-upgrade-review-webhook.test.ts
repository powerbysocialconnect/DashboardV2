/** A store order with a download in it, paid from outside the UK, is refunded and nothing is delivered. */
import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { fakeSupabase, type FakeDb } from "./helpers/fakeSupabase";

process.env.STRIPE_SECRET_KEY = "sk_test_dummy_for_unit_tests";
process.env.STRIPE_WEBHOOK_SECRET = "whsec_dummy_for_unit_tests";

let db: FakeDb = {};
let country = "GB";
const refunds: unknown[] = [];
const emails: unknown[] = [];

const line = (id: string, digital: boolean) => ({
  id,
  quantity: 1,
  amount_total: 1000,
  price: {
    id: `price_${id}`,
    unit_amount: 1000,
    product: { id: `prod_${id}`, name: id, images: [], metadata: { supabase_product_id: id, ...(digital ? { digital: "true" } : {}) } },
  },
});

class FakeStripe {
  webhooks = { constructEvent: (body: Buffer) => JSON.parse(body.toString()) };
  refunds = { create: async (params: unknown) => (refunds.push(params), { id: "re_1" }) };
  checkout = {
    sessions: {
      retrieve: async () => ({
        id: "cs_1",
        payment_status: "paid",
        payment_intent: "pi_1",
        amount_total: 2000,
        amount_subtotal: 2000,
        currency: "gbp",
        customer_details: { email: "buyer@example.test", address: { country } },
        metadata: { type: "store_order", customer_id: "c1", digital_waiver_at: "2026-12-28T10:00:00.000Z" },
        line_items: { data: [line("mug", false), line("pattern", true)] },
      }),
    },
  };
}

const next = await import("next/server");
mock.module("next/server", {
  namedExports: { NextRequest: next.NextRequest, NextResponse: next.NextResponse, after: () => emails.push(1) },
});
mock.module("stripe", { defaultExport: FakeStripe });
mock.module("@/lib/stripe", { namedExports: { stripe: new FakeStripe() } });
mock.module("@/lib/supabase/server", {
  namedExports: {
    createAdminClient: () => fakeSupabase(db),
    createServerSupabaseClient: async () => fakeSupabase(db),
  },
});
mock.module("@/lib/commerce/resolveStore", {
  namedExports: { resolveStoreFromStripeEvent: async () => ({ storeId: "s1" }) },
});

const webhook = await import("../app/api/webhooks/stripe/route");

async function deliver() {
  const res = await webhook.POST(
    new next.NextRequest("http://localhost/api/webhooks/stripe", {
      method: "POST",
      headers: { "stripe-signature": "t=1,v1=fake" },
      body: JSON.stringify({ id: "evt_1", type: "checkout.session.completed", account: "acct_1", data: { object: { id: "cs_1", metadata: { type: "store_order" } } } }),
    })
  );
  assert.equal(res.status, 200, await res.clone().text());
}

beforeEach(() => {
  db = { stores: [{ id: "s1" }], orders: [] };
  refunds.length = 0;
  emails.length = 0;
});

test("a mixed bag paid from abroad is refunded in full, with no download and no emails", async () => {
  country = "IE";
  await deliver();
  assert.deepEqual(refunds, [{ payment_intent: "pi_1" }]);
  assert.equal(db.orders[0].digital_waiver_accepted_at, undefined);
  assert.equal(emails.length, 0);
});

test("the same bag paid from the UK is delivered", async () => {
  country = "GB";
  await deliver();
  assert.equal(refunds.length, 0);
  assert.equal(db.orders[0].digital_waiver_accepted_at, "2026-12-28T10:00:00.000Z");
});
