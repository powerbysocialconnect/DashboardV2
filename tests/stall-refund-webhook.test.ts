import assert from "node:assert/strict";
import test from "node:test";
import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";

process.env.STRIPE_SECRET_KEY ||= "sk_test_dummy_for_unit_tests";

const { handleStallChargeRefunded } = await import("../lib/stalls/webhooks");

function makeRefundAdmin(order: Record<string, unknown>) {
  const updates: Array<{ table: string; payload: Record<string, unknown> }> = [];
  const client = {
    from(table: string) {
      const chain = {
        select: () => chain,
        eq: () => chain,
        update: (payload: Record<string, unknown>) => {
          updates.push({ table, payload });
          return chain;
        },
        maybeSingle: async () => {
          if (table === "orders") return { data: order, error: null };
          if (table === "stores") {
            return {
              data: {
                id: "store-1",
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
        },
      };
      return chain;
    },
    auth: {
      admin: {
        getUserById: async () => ({ data: { user: null }, error: null }),
      },
    },
  } as unknown as SupabaseClient;
  return { client, updates };
}

const baseCharge = {
  id: "ch_1",
  payment_intent: "pi_1",
  amount: 6642,
  amount_refunded: 6642,
  refunded: true,
  refunds: { data: [{ id: "re_1" }] },
} as unknown as Stripe.Charge;

test("seller full refund updates order, sends one email, and returns true to block general store email", async () => {
  const sent: string[] = [];
  const { client, updates } = makeRefundAdmin({
    id: "ord-seller",
    store_id: "store-1",
    is_stall_order: true,
    total: 66.42,
    currency: "GBP",
    payout_status: "held",
    issue_refunded_minor: 0,
    refunded_amount: 66.42,
    address: { email: "buyer@example.com" },
  });

  const handled = await handleStallChargeRefunded(client, baseCharge, {
    checkIsIssueRefund: async () => false,
    emailDeps: {
      getBuyerToken: async () => "tok_1",
      getStallOrigin: async () => "https://lafamous.pixeocommerce.com",
      retryDelaysMs: [0, 0],
      sendEmail: async (m) => {
        sent.push(m.idempotencyKey);
        return { ok: true, id: "msg-1" };
      },
    },
  });

  assert.equal(handled, true);
  assert.equal(updates.some((u) => u.payload.payout_status === "refunded"), true);
  assert.deepEqual(sent, ["stall-order-refunded/ord-seller/full"]);
});

test("full refund from a buyer refund request updates status to refunded and skips duplicate email", async () => {
  const sent: string[] = [];
  const { client, updates } = makeRefundAdmin({
    id: "ord-issue",
    store_id: "store-1",
    is_stall_order: true,
    total: 66.42,
    currency: "GBP",
    payout_status: "held",
    issue_refunded_minor: 6642,
    refunded_amount: 66.42,
    address: { email: "buyer@example.com" },
  });

  const handled = await handleStallChargeRefunded(client, baseCharge, {
    checkIsIssueRefund: async () => true,
    emailDeps: {
      sendEmail: async (m) => {
        sent.push(m.idempotencyKey);
        return { ok: true, id: "msg-should-not-send" };
      },
    },
  });

  assert.equal(handled, true);
  assert.equal(updates.some((u) => u.payload.payout_status === "refunded"), true);
  assert.equal(sent.length, 0);
});

test("isIssueRefund lookup error does not break webhook or status update", async () => {
  const { client, updates } = makeRefundAdmin({
    id: "ord-err",
    store_id: "store-1",
    is_stall_order: true,
    total: 66.42,
    currency: "GBP",
    payout_status: "held",
    issue_refunded_minor: 6642,
    refunded_amount: 66.42,
    address: { email: "buyer@example.com" },
  });

  const handled = await handleStallChargeRefunded(client, baseCharge, {
    checkIsIssueRefund: async () => {
      throw new Error("Stripe timeout");
    },
    emailDeps: {
      getBuyerToken: async () => "tok_err",
      getStallOrigin: async () => "https://lafamous.pixeocommerce.com",
      retryDelaysMs: [0, 0],
      sendEmail: async () => ({ ok: true, id: "msg-after-err" }),
    },
  });

  assert.equal(handled, true);
  assert.equal(updates.some((u) => u.payload.payout_status === "refunded"), true);
});
