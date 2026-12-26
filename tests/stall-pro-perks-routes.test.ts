import { after, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";

const prevStripeKey = process.env.STRIPE_SECRET_KEY;
process.env.STRIPE_SECRET_KEY ||= "sk_test_mock_not_real";
after(() => {
  if (prevStripeKey === undefined) delete process.env.STRIPE_SECRET_KEY;
  else process.env.STRIPE_SECRET_KEY = prevStripeKey;
});

const STALL_ID = "11111111-1111-4111-8111-111111111111";
const OWNER_ID = "22222222-2222-4222-8222-222222222222";
const DISCOUNT_ID = "33333333-3333-4333-8333-333333333333";
const PRODUCT_ID = "44444444-4444-4444-8444-444444444444";
const ORDER_ID = "55555555-5555-4555-8555-555555555555";

const state = {
  planName: "stall-pro",
  discountRow: {
    id: DISCOUNT_ID,
    store_id: STALL_ID,
    code: "PRO10",
    description: "10% off",
    type: "percentage",
    value: 10,
    min_order_amount: 10,
    max_uses: 5,
    uses_count: 0,
    starts_at: null,
    expires_at: "2099-01-01T00:00:00.000Z",
    is_active: true,
  } as Record<string, unknown> | null,
  activeReservedCount: 0,
  reserveReturns: true,
  rpcCalls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
  stripeCreateCalls: 0,
  lastStripeSessionParams: null as Record<string, unknown> | null,
  downgradeUpdates: [] as Array<{ table: string; patch: Record<string, unknown> }>,
};

function evalOrClause(row: Record<string, unknown>, raw: string): boolean {
  const clause = raw.trim();
  if (clause.startsWith("and(") && clause.endsWith(")")) {
    return clause
      .slice(4, -1)
      .split(",")
      .every((part) => evalOrClause(row, part));
  }
  const [col, op, ...rest] = clause.split(".");
  const val = rest.join(".");
  if (op === "eq") return String(row[col]) === val;
  if (op === "neq") return String(row[col]) !== val;
  if (op === "is" && val === "null") return row[col] === null || row[col] === undefined;
  throw new Error(`Unsupported .or() clause in mock: ${clause}`);
}

function splitTopLevelOr(expr: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < expr.length; i += 1) {
    if (expr[i] === "(") depth += 1;
    else if (expr[i] === ")") depth -= 1;
    else if (expr[i] === "," && depth === 0) {
      parts.push(expr.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(expr.slice(start));
  return parts;
}

function makeAdminMock() {
  let orderRow: Record<string, unknown> = {
    id: ORDER_ID,
    store_id: STALL_ID,
    status: "pending",
    payment_status: "pending",
    payout_status: "pending",
    problem_reason: null,
    products: [{ product_id: PRODUCT_ID, quantity: 1 }],
    buyer_country: "GB",
    buyer_state: null,
    offer_id: null,
    stall_discount_id: DISCOUNT_ID,
  };
  return {
    async rpc(fn: string, args: Record<string, unknown>) {
      state.rpcCalls.push({ fn, args });
      if (fn === "check_stall_rate_limit") return { data: true, error: null };
      if (fn === "reserve_stall_discount_slot") return { data: state.reserveReturns, error: null };
      if (fn === "redeem_stall_discount_slot") return { data: true, error: null };
      if (fn === "release_stall_discount_slot") return { data: true, error: null };
      if (fn === "decrement_product_stock_atomic") return { data: true, error: null };
      return { data: true, error: null };
    },
    from(table: string) {
      let lastUpdate: Record<string, unknown> | null = null;
      const filters: Array<(row: Record<string, unknown>) => boolean> = [];
      const q: any = {
        select(_cols?: string, opts?: { count?: string; head?: boolean }) {
          if (table === "stall_discount_redemptions" && opts?.head) {
            return {
              eq() {
                return this;
              },
              gt() {
                return Promise.resolve({ count: state.activeReservedCount, error: null });
              },
            };
          }
          return q;
        },
        eq(col?: string, val?: unknown) {
          if (col !== undefined) filters.push((row) => row[col] === val);
          return q;
        },
        neq(col?: string, val?: unknown) {
          if (col !== undefined) filters.push((row) => row[col] !== val);
          return q;
        },
        or(expr: string) {
          const branches = splitTopLevelOr(expr);
          filters.push((row) => branches.some((b) => evalOrClause(row, b)));
          return q;
        },
        in() {
          if (table === "products") {
            return Promise.resolve({
              data: [
                {
                  id: PRODUCT_ID,
                  name: "Ceramic Vase",
                  price: 40,
                  compare_at_price: null,
                  category_id: null,
                  stock: 5,
                  status: "active",
                  item_type: "physical",
                  one_of_one: false,
                  postage_price: 4,
                  postage_service: null,
                  image_url: null,
                  digital_file_path: null,
                },
              ],
              error: null,
            });
          }
          return q;
        },
        gt() {
          return q;
        },
        order() {
          if (table === "stall_discounts") {
            return Promise.resolve({ data: state.discountRow ? [state.discountRow] : [], error: null });
          }
          if (table === "stall_sales") return Promise.resolve({ data: [], error: null });
          return Promise.resolve({ data: [], error: null });
        },
        insert(row: Record<string, unknown>) {
          return {
            select() {
              return {
                async single() {
                  if (table === "orders") return { data: { id: ORDER_ID }, error: null };
                  return { data: { id: DISCOUNT_ID, ...row }, error: null };
                },
              };
            },
            then(resolve: (v: unknown) => void) {
              resolve({ data: null, error: null });
            },
          };
        },
        upsert() {
          return Promise.resolve({ data: null, error: null });
        },
        update(patch: Record<string, unknown>) {
          lastUpdate = patch;
          if (table === "stall_discounts" || table === "stall_sales") {
            state.downgradeUpdates.push({ table, patch });
          }
          return q;
        },
        delete() {
          return q;
        },
        async maybeSingle() {
          if (table === "stores") {
            return {
              data: {
                id: STALL_ID,
                owner_id: OWNER_ID,
                subdomain: "pottery-stall",
                lane: "stall",
                branding: { kind: "stall" },
                current_plan_name: state.planName,
                public_status: "published",
                country: "GB",
                currency: "GBP",
                stall_open: true,
                stall_paused: false,
                stall_closed_at: null,
                stripe_account_id: "acct_test_123",
                stripe_payouts_enabled: true,
                stripe_charges_enabled: true,
                buyer_protection_enabled: true,
                seller_type: "private",
                stall_shipping_config: null,
                unlimited_items: false,
              },
              error: null,
            };
          }
          if (table === "profiles") {
            return { data: { is_admin: false, email: "owner@example.com" }, error: null };
          }
          if (table === "stall_discounts") {
            return { data: state.discountRow, error: null };
          }
          if (table === "orders") {
            const matches = filters.every((fn) => fn(orderRow));
            if (!matches) return { data: null, error: null };
            if (lastUpdate) {
              orderRow = { ...orderRow, ...lastUpdate };
            }
            return { data: { ...orderRow }, error: null };
          }
          return { data: null, error: null };
        },
        async single() {
          if (table === "stall_discounts") {
            return { data: { ...(state.discountRow ?? {}), ...(lastUpdate ?? {}) }, error: null };
          }
          return { data: { id: ORDER_ID }, error: null };
        },
        then(resolve: (v: unknown) => void) {
          if (table === "stall_sales" && !lastUpdate) return resolve({ data: [], error: null });
          if (table === "stall_shipping_cap_overrides") return resolve({ data: [], error: null });
          if (table === "products" && !lastUpdate) return resolve({ data: [], error: null });
          if ((table === "stall_discounts" || table === "stall_sales") && lastUpdate) {
            return resolve({ data: [{ id: "row-1" }], error: null });
          }
          resolve({ data: null, error: null });
        },
      };
      return q;
    },
  };
}

mock.module("@/lib/supabase/server", {
  namedExports: {
    createServerSupabaseClient: async () => ({
      auth: {
        getUser: async () => ({ data: { user: { id: OWNER_ID, email: "owner@example.com" } }, error: null }),
      },
    }),
    createAdminClient: () => makeAdminMock(),
  },
});

const mockStripeSessionCreate = async (params: Record<string, unknown>) => {
  state.stripeCreateCalls += 1;
  state.lastStripeSessionParams = params;
  return { id: "cs_test_123", url: "https://checkout.stripe.com/pay/cs_test_123" };
};
mock.module("@/lib/stripe", {
  namedExports: {
    stripe: {
      checkout: {
        sessions: {
          create: mockStripeSessionCreate,
        },
      },
    },
  },
});
mock.module("stripe", {
  defaultExport: class MockStripe {
    checkout = { sessions: { create: mockStripeSessionCreate } };
  },
});

const stallDiscountsRoute = await import("../app/api/dashboard/stores/[id]/stall-discounts/route");
const stallDiscountItemRoute = await import(
  "../app/api/dashboard/stores/[id]/stall-discounts/[discountId]/route"
);
const stallSalesRoute = await import("../app/api/dashboard/stores/[id]/stall-sales/route");
const checkoutRoute = await import("../app/api/stalls/[subdomain]/checkout/route");
const { handleStallCheckoutCompleted, handleStallCheckoutExpired } = await import(
  "../lib/stalls/webhooks"
);
const { applyPlanDowngrade } = await import("../lib/stalls/downgrade");

describe("Stall Pro perks API routes, checkout, webhook & downgrade", () => {
  it("refuses Basic and Plus stalls on stall-discounts and stall-sales POST/PATCH, allows Pro", async () => {
    for (const plan of ["stall-basic", "stall-plus"]) {
      state.planName = plan;
      const res = await stallDiscountsRoute.POST(
        new NextRequest("http://localhost:3000/api/dashboard/stores/x/stall-discounts", {
          method: "POST",
          body: JSON.stringify({ code: "TEST10", type: "percentage", value: 10 }),
        }),
        { params: Promise.resolve({ id: STALL_ID }) }
      );
      assert.ok(res);
      assert.equal(res.status, 403);
      const body = await res.json();
      assert.equal(body.code, "DISCOUNT_CODES_REQUIRES_PRO");

      const patchRes = await stallDiscountItemRoute.PATCH(
        new NextRequest("http://localhost:3000/api/dashboard/stores/x/stall-discounts/y", {
          method: "PATCH",
          body: JSON.stringify({ is_active: true }),
        }),
        { params: Promise.resolve({ id: STALL_ID, discountId: DISCOUNT_ID }) }
      );
      assert.ok(patchRes);
      assert.equal(patchRes.status, 403);

      const saleRes = await stallSalesRoute.POST(
        new NextRequest("http://localhost:3000/api/dashboard/stores/x/stall-sales", {
          method: "POST",
          body: JSON.stringify({ name: "Flash", percent_off: 20, scope: "all" }),
        }),
        { params: Promise.resolve({ id: STALL_ID }) }
      );
      assert.ok(saleRes);
      assert.equal(saleRes.status, 403);
      assert.equal((await saleRes.json()).code, "STALL_SALES_REQUIRES_PRO");
    }

    state.planName = "stall-pro";
    const okRes = await stallDiscountsRoute.POST(
      new NextRequest("http://localhost:3000/api/dashboard/stores/x/stall-discounts", {
        method: "POST",
        body: JSON.stringify({ code: "PRO10", type: "percentage", value: 10, max_uses: 5 }),
      }),
      { params: Promise.resolve({ id: STALL_ID }) }
    );
    assert.ok(okRes);
    assert.equal(okRes.status, 201);
  });

  it("refuses invalid, used-up, and offer-stacked discount codes at stall checkout", async () => {
    state.planName = "stall-pro";
    state.stripeCreateCalls = 0;

    // 1. Invalid code
    state.discountRow = null;
    const badRes = await checkoutRoute.POST(
      new NextRequest("http://localhost:3000/api/stalls/pottery-stall/checkout", {
        method: "POST",
        body: JSON.stringify({
          items: [{ productId: PRODUCT_ID, quantity: 1 }],
          discountCode: "NOPE",
        }),
      }),
      { params: Promise.resolve({ subdomain: "pottery-stall" }) }
    );
    assert.equal(badRes.status, 400);
    assert.equal(state.stripeCreateCalls, 0);

    // 2. Used-up code
    state.discountRow = {
      id: DISCOUNT_ID,
      store_id: STALL_ID,
      code: "USEDUP",
      description: null,
      type: "percentage",
      value: 10,
      min_order_amount: 0,
      max_uses: 2,
      uses_count: 2,
      starts_at: null,
      expires_at: null,
      is_active: true,
    };
    const usedRes = await checkoutRoute.POST(
      new NextRequest("http://localhost:3000/api/stalls/pottery-stall/checkout", {
        method: "POST",
        body: JSON.stringify({
          items: [{ productId: PRODUCT_ID, quantity: 1 }],
          discountCode: "USEDUP",
        }),
      }),
      { params: Promise.resolve({ subdomain: "pottery-stall" }) }
    );
    assert.equal(usedRes.status, 400);
    // Public routes collapse "can't be used" reasons so visitors can't probe which codes exist.
    const usedBody = await usedRes.json();
    assert.equal(usedBody.code, "INVALID_CODE");
    assert.equal(usedBody.error, "This discount code can't be used on this order.");
    assert.equal(state.stripeCreateCalls, 0);

    // 3. Offer + discount code (no stacking)
    state.discountRow.uses_count = 0;
    const stackRes = await checkoutRoute.POST(
      new NextRequest("http://localhost:3000/api/stalls/pottery-stall/checkout", {
        method: "POST",
        body: JSON.stringify({
          items: [{ productId: PRODUCT_ID, quantity: 1, offerToken: "tok_offer_123" }],
          discountCode: "USEDUP",
        }),
      }),
      { params: Promise.resolve({ subdomain: "pottery-stall" }) }
    );
    assert.equal(stackRes.status, 400);
    assert.equal((await stackRes.json()).code, "DISCOUNT_OFFER_NO_STACK");
    assert.equal(state.stripeCreateCalls, 0);
  });

  it("applies valid Pro code at checkout with exact post-discount Buyer Protection & Stripe line totals", async () => {
    state.planName = "stall-pro";
    state.stripeCreateCalls = 0;
    state.rpcCalls = [];
    state.reserveReturns = true;
    state.discountRow = {
      id: DISCOUNT_ID,
      store_id: STALL_ID,
      code: "PRO25",
      description: "25% off",
      type: "percentage",
      value: 25,
      min_order_amount: 10,
      max_uses: 5,
      uses_count: 1,
      starts_at: null,
      expires_at: "2099-01-01T00:00:00.000Z",
      is_active: true,
    };

    const res = await checkoutRoute.POST(
      new NextRequest("http://localhost:3000/api/stalls/pottery-stall/checkout", {
        method: "POST",
        body: JSON.stringify({
          items: [{ productId: PRODUCT_ID, quantity: 1 }],
          discountCode: "pro25",
        }),
      }),
      { params: Promise.resolve({ subdomain: "pottery-stall" }) }
    );
    assert.equal(res.status, 200);
    assert.equal(state.stripeCreateCalls, 1);

    // £40 item - 25% (£10) = £30 (3000p). Postage = £4 (400p).
    // Buyer Protection = 5% of £30 (£1.50) + 50p = £2.00 (200p).
    // Stripe line items must sum to 3000 + 400 + 200 = 3600p!
    const lineItems = (state.lastStripeSessionParams?.line_items ?? []) as Array<{
      quantity: number;
      price_data: { unit_amount: number };
    }>;
    const stripeTotal = lineItems.reduce(
      (sum, li) => sum + li.quantity * li.price_data.unit_amount,
      0
    );
    assert.equal(stripeTotal, 3600);
    assert.equal(
      state.rpcCalls.some((c) => c.fn === "reserve_stall_discount_slot"),
      true
    );
    assert.equal(
      state.rpcCalls.some((c) => c.fn === "redeem_stall_discount_slot"),
      false
    );
  });

  it("counts code use ONLY on paid webhook and releases reservation on expired checkout", async () => {
    const admin = makeAdminMock() as any;

    // 1. Expired checkout releases reservation without counting a use
    state.rpcCalls = [];
    await handleStallCheckoutExpired(admin, {
      id: "cs_exp",
      metadata: { is_stall_order: "true", order_id: ORDER_ID, stall_discount_id: DISCOUNT_ID },
    } as any);
    assert.equal(
      state.rpcCalls.some((c) => c.fn === "release_stall_discount_slot"),
      true
    );
    assert.equal(
      state.rpcCalls.some((c) => c.fn === "redeem_stall_discount_slot"),
      false
    );

    // 2. Paid webhook redeems and counts the use
    state.rpcCalls = [];
    await handleStallCheckoutCompleted(admin, {
      id: "cs_paid",
      payment_status: "paid",
      payment_intent: "pi_123",
      amount_total: 3600,
      metadata: {
        is_stall_order: "true",
        order_id: ORDER_ID,
        stall_discount_id: DISCOUNT_ID,
        buyer_country: "GB",
        is_digital_only: "false",
      },
      customer_details: { email: "buyer@example.com", name: "Buyer", address: { country: "GB" } },
    } as any);
    assert.equal(
      state.rpcCalls.some((c) => c.fn === "redeem_stall_discount_slot"),
      true
    );
  });

  it("switches off stall_discounts and stall_sales on downgrade from Pro without deleting them", async () => {
    const admin = makeAdminMock() as any;
    state.downgradeUpdates = [];
    const res = await applyPlanDowngrade(admin, STALL_ID, "plus");
    assert.equal(res.discountsDisabled, 1);
    assert.equal(res.salesDisabled, 1);
    assert.equal(
      state.downgradeUpdates.some((u) => u.table === "stall_discounts" && u.patch.is_active === false),
      true
    );
    assert.equal(
      state.downgradeUpdates.some((u) => u.table === "stall_sales" && u.patch.is_active === false),
      true
    );
  });
});
