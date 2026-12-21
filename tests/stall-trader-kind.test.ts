import { describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import {
  choiceToSellerPair,
  dac7SellerClassification,
  parseSellerPair,
  sellerKindLabel,
  sellerPairToChoice,
  stripeBusinessTypeForSeller,
} from "../lib/stalls/sellerKind";
import { parseBusinessContact } from "../lib/stalls/businessContact";

describe("stall seller kind helpers", () => {
  it("maps (seller_type, trader_kind) pairs to UI choices without silent defaults", () => {
    assert.equal(sellerPairToChoice("private", null), "private");
    assert.equal(sellerPairToChoice(null, null), "private");
    assert.equal(sellerPairToChoice("trader", "individual"), "individual");
    assert.equal(sellerPairToChoice("trader", "company"), "company");
    assert.equal(sellerPairToChoice("trader", null), null);
    assert.equal(sellerPairToChoice("trader", undefined), null);
  });

  it("maps UI choices to database pairs", () => {
    assert.deepEqual(choiceToSellerPair("private"), { seller_type: "private", trader_kind: null });
    assert.deepEqual(choiceToSellerPair("individual"), { seller_type: "trader", trader_kind: "individual" });
    assert.deepEqual(choiceToSellerPair("company"), { seller_type: "trader", trader_kind: "company" });
  });

  it("validates seller pairs strictly on the server", () => {
    assert.deepEqual(parseSellerPair("private", null), { ok: true, seller_type: "private", trader_kind: null });
    assert.deepEqual(parseSellerPair("private", undefined), { ok: true, seller_type: "private", trader_kind: null });
    assert.deepEqual(parseSellerPair("trader", "individual"), {
      ok: true,
      seller_type: "trader",
      trader_kind: "individual",
    });
    assert.deepEqual(parseSellerPair("trader", "company"), {
      ok: true,
      seller_type: "trader",
      trader_kind: "company",
    });

    assert.equal(parseSellerPair("private", "individual").ok, false);
    assert.equal(parseSellerPair("private", "company").ok, false);
    assert.equal(parseSellerPair("trader", null).ok, false);
    assert.equal(parseSellerPair("trader", undefined).ok, false);
    assert.equal(parseSellerPair("trader", "sole_trader").ok, false);
    assert.equal(parseSellerPair("other", null).ok, false);
  });

  it("maps all 4 pairs to Stripe Connect business_type", () => {
    assert.equal(stripeBusinessTypeForSeller("private", null), "individual");
    assert.equal(stripeBusinessTypeForSeller("trader", "individual"), "individual");
    assert.equal(stripeBusinessTypeForSeller("trader", "company"), "company");
    assert.equal(stripeBusinessTypeForSeller("trader", null), undefined);
  });

  it("returns admin labels and DAC7 classifications for all 4 pairs", () => {
    assert.equal(sellerKindLabel("private", null), "Private");
    assert.equal(sellerKindLabel("trader", "individual"), "Individual");
    assert.equal(sellerKindLabel("trader", "company"), "Business");
    assert.equal(sellerKindLabel("trader", null), "Business (unspecified)");

    assert.equal(dac7SellerClassification("private", null), "individual");
    assert.equal(dac7SellerClassification("trader", "individual"), "individual");
    assert.equal(dac7SellerClassification("trader", "company"), "entity");
    assert.equal(dac7SellerClassification("trader", null), "missing");
  });

  it("tailors business contact errors for individual sellers while keeping company copy", () => {
    const indErr = parseBusinessContact({ email: "a@b.com", address: "1 High Street" }, "individual");
    assert.equal(indErr.ok, false);
    if (!indErr.ok) assert.match(indErr.error, /Your name or trading name/i);

    const coErr = parseBusinessContact({ email: "a@b.com", address: "1 High Street" }, "company");
    assert.equal(coErr.ok, false);
    if (!coErr.ok) assert.match(coErr.error, /business name/i);
  });
});

describe("stall-connect POST business_type mapping", () => {
  const OWNER_ID = "owner-1111";
  const STORE_ID = "store-2222";

  it("sends the right business_type (or omits it) for all 4 (seller_type, trader_kind) pairs", async () => {
    const cases: Array<{
      seller_type: string | null;
      trader_kind: string | null;
      hasBusinessType: boolean;
      expected?: "individual" | "company";
    }> = [
      { seller_type: "private", trader_kind: null, hasBusinessType: true, expected: "individual" },
      { seller_type: "trader", trader_kind: "individual", hasBusinessType: true, expected: "individual" },
      { seller_type: "trader", trader_kind: "company", hasBusinessType: true, expected: "company" },
      { seller_type: "trader", trader_kind: null, hasBusinessType: false },
    ];

    let activeStore: Record<string, unknown> = {};
    let lastCreateParams: Record<string, unknown> | null = null;

    mock.module("@/lib/supabase/server", {
      namedExports: {
        createServerSupabaseClient: async () => ({
          auth: {
            getUser: async () => ({ data: { user: { id: OWNER_ID, email: "owner@example.com" } }, error: null }),
          },
        }),
        createAdminClient: () => ({
          from() {
            return {
              select() {
                return this;
              },
              eq() {
                return this;
              },
              async maybeSingle() {
                return { data: activeStore, error: null };
              },
              update() {
                return {
                  eq: async () => ({ error: null }),
                };
              },
            };
          },
        }),
      },
    });

    mock.module("@/lib/stripe", {
      namedExports: {
        stripe: {
          accounts: {
            create: async (params: Record<string, unknown>) => {
              lastCreateParams = params;
              return { id: "acct_test_123" };
            },
            retrieve: async () => ({}),
            createLoginLink: async () => ({ url: "https://connect.stripe.com/login" }),
          },
          accountLinks: {
            create: async () => ({ url: "https://connect.stripe.com/onboard" }),
          },
        },
      },
    });

    const { POST } = await import("../app/api/dashboard/stores/[id]/stall-connect/route");

    for (const c of cases) {
      lastCreateParams = null;
      activeStore = {
        id: STORE_ID,
        owner_id: OWNER_ID,
        name: "Test Stall",
        lane: "stall",
        current_plan_name: "stall-basic",
        country: "GB",
        currency: "GBP",
        seller_type: c.seller_type,
        trader_kind: c.trader_kind,
        stripe_account_id: null,
        stripe_connect_type: null,
        stripe_charges_enabled: false,
        stripe_payouts_enabled: false,
        stripe_details_submitted: false,
        trader_business_name: null,
        trader_business_address: null,
        trader_registration_number: null,
        trader_verified_at: null,
      };

      const req = new NextRequest(`http://localhost:3017/api/dashboard/stores/${STORE_ID}/stall-connect`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "onboard" }),
      });

      const res = await POST(req, { params: Promise.resolve({ id: STORE_ID }) });
      assert.ok(res);
      assert.equal(res.status, 200);
      assert.ok(lastCreateParams, `Expected stripe.accounts.create for ${c.seller_type}/${c.trader_kind}`);
      const captured = lastCreateParams as Record<string, unknown>;
      assert.equal(
        "business_type" in captured,
        c.hasBusinessType,
        `Expected hasBusinessType=${c.hasBusinessType} for ${c.seller_type}/${c.trader_kind}`
      );
      if (c.hasBusinessType) {
        assert.equal(captured.business_type, c.expected);
      }
    }
  });
});

describe("handleStallConnectAccountUpdated", () => {
  it("syncs stripe_connected=true and auto-verifies sole traders when charges and payouts are enabled", async () => {
    const updates: Array<Record<string, unknown>> = [];
    const fakeSupabase = {
      from() {
        return {
          select() {
            return this;
          },
          eq() {
            return this;
          },
          async maybeSingle() {
            return {
              data: {
                id: "store-sole-1",
                seller_type: "trader",
                trader_kind: "individual",
                trader_verified_at: null,
                trader_business_name: null,
                trader_business_address: null,
                business_contact: { businessName: "Alex Vintage", address: "London, UK" },
              },
              error: null,
            };
          },
          update(patch: Record<string, unknown>) {
            updates.push(patch);
            return { eq: async () => ({ error: null }) };
          },
        };
      },
    };

    const { handleStallConnectAccountUpdated } = await import("../lib/stalls/webhooks");
    const ok = await handleStallConnectAccountUpdated(fakeSupabase as never, {
      id: "acct_sole_1",
      charges_enabled: true,
      payouts_enabled: true,
      details_submitted: true,
    } as never);

    assert.equal(ok, true);
    assert.equal(updates.length, 1);
    assert.equal(updates[0].stripe_connected, true);
    assert.equal(updates[0].stripe_charges_enabled, true);
    assert.equal(updates[0].stripe_payouts_enabled, true);
    assert.equal(updates[0].stripe_details_submitted, true);
    assert.equal(typeof updates[0].trader_verified_at, "string");
    assert.equal(updates[0].trader_business_name, "Alex Vintage");
    assert.equal(updates[0].trader_business_address, "London, UK");
  });
});
