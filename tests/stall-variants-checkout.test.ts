import { after, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";

const prevChatSecret = process.env.STALL_CHAT_SECRET;
const prevStripeKey = process.env.STRIPE_SECRET_KEY;
process.env.STALL_CHAT_SECRET ||= "unit-test-secret-unit-test-secret-1234";
process.env.STRIPE_SECRET_KEY ||= "sk_test_mock_not_real";
after(() => {
  if (prevChatSecret === undefined) delete process.env.STALL_CHAT_SECRET;
  else process.env.STALL_CHAT_SECRET = prevChatSecret;
  if (prevStripeKey === undefined) delete process.env.STRIPE_SECRET_KEY;
  else process.env.STRIPE_SECRET_KEY = prevStripeKey;
});

const STALL = "11111111-1111-4111-8111-111111111111";
const DRESS = "44444444-4444-4444-8444-444444444444";
const OTHER = "44444444-4444-4444-8444-444444444445";
const PLAIN = "44444444-4444-4444-8444-444444444446";
const THREAD = "66666666-6666-4666-8666-666666666666";
const OFFER = "77777777-7777-4777-8777-777777777777";

const colours = (prefix: string, list: Array<{ value: string; price: number | null; stock: number; active?: boolean; image?: string }>) => ({
  product_option_groups: [
    { id: `${prefix}-g`, name: "Colour", position: 0, product_option_values: list.map((v, i) => ({ id: `${prefix}-${v.value}`, value: v.value, position: i })) },
  ],
  product_variants: list.map((v, i) => ({
    id: `${prefix}-v-${v.value}`,
    price: v.price,
    compare_at_price: null,
    stock: v.stock,
    image_url: v.image ?? null,
    active: v.active !== false,
    position: i,
    product_variant_options: [{ product_option_values: { id: `${prefix}-${v.value}`, value: v.value, option_group_id: `${prefix}-g` } }],
  })),
});
const base = {
  compare_at_price: null, category_id: null, status: "active", item_type: "physical", one_of_one: false,
  postage_price: 4, postage_service: null, image_url: "https://img.test/item.jpg", digital_file_path: null,
};
const PRODUCTS = [
  {
    ...base, id: DRESS, name: "Linen dress", price: 40, stock: 9,
    ...colours("dress", [
      { value: "Clay", price: 40, stock: 3, image: "https://img.test/clay.jpg" },
      { value: "Ink", price: 55, stock: 2 },
      { value: "Sage", price: null, stock: 0 },
      { value: "Old", price: 10, stock: 4, active: false },
    ]),
  },
  { ...base, id: OTHER, name: "Linen shirt", price: 30, stock: 5, ...colours("shirt", [{ value: "Clay", price: 5, stock: 5 }]) },
  { ...base, id: PLAIN, name: "Mug", price: 12, stock: 1 },
];

const state = {
  discount: null as Record<string, unknown> | null,
  offer: null as Record<string, unknown> | null,
  order: null as Record<string, any> | null,
  offerReserved: false,
  stripe: null as Record<string, any> | null,
};

function admin() {
  return {
    rpc: async () => ({ data: true, error: null }),
    from(table: string) {
      let patch: Record<string, unknown> | null = null;
      let ids: string[] | null = null;
      const rows = (): unknown => {
        if (table === "products") return PRODUCTS.filter((p) => !ids || ids.includes(p.id));
        if (table === "stall_offers" && patch?.status === "reserved") {
          state.offerReserved = true;
          return [{ id: OFFER }];
        }
        return [];
      };
      const one = (): unknown => {
        if (table === "stores") {
          return {
            id: STALL, owner_id: "owner", subdomain: "linen", lane: "stall", branding: { kind: "stall" },
            current_plan_name: "stall-pro", public_status: "published", country: "GB", currency: "GBP",
            stall_open: true, stall_paused: false, stall_closed_at: null, stripe_account_id: "acct_test",
            stripe_payouts_enabled: true, stripe_charges_enabled: true, buyer_protection_enabled: true,
            seller_type: "private", stall_shipping_config: null, unlimited_items: false,
          };
        }
        if (table === "stall_discounts") return state.discount;
        if (table === "stall_offers") return state.offer;
        return null;
      };
      const q: any = {
        select: () => q, eq: () => q, neq: () => q, gt: () => q, lt: () => q, order: () => q, limit: () => q, delete: () => q,
        in: (_c: string, list: string[]) => ((ids = list), q),
        update: (p: Record<string, unknown>) => ((patch = p), q),
        upsert: async () => ({ data: null, error: null }),
        insert(row: Record<string, unknown>) {
          if (table === "orders") state.order = row;
          return { select: () => ({ single: async () => ({ data: { id: "order-1" }, error: null }) }), then: (r: (v: unknown) => void) => r({ data: null, error: null }) };
        },
        maybeSingle: async () => ({ data: one(), error: null }),
        single: async () => ({ data: one(), error: null }),
        then: (r: (v: unknown) => void) => r({ data: rows(), error: null, count: 0 }),
      };
      return q;
    },
  };
}

mock.module("@/lib/supabase/server", {
  namedExports: {
    createServerSupabaseClient: async () => ({ auth: { getUser: async () => ({ data: { user: null }, error: null }) } }),
    createAdminClient: () => admin(),
  },
});
const mockStripeSessionCreate = async (p: Record<string, unknown>) => {
  state.stripe = p;
  return { id: "cs_test_1", url: "https://checkout.stripe.test/1" };
};
mock.module("@/lib/stripe", {
  namedExports: {
    stripe: { checkout: { sessions: { create: mockStripeSessionCreate } } },
  },
});
mock.module("stripe", {
  defaultExport: class MockStripe {
    checkout = { sessions: { create: mockStripeSessionCreate } };
  },
});

const checkout = await import("../app/api/stalls/[subdomain]/checkout/route");
const validate = await import("../app/api/stalls/[subdomain]/discounts/validate/route");
const { chatToken } = await import("../lib/stalls/chatToken");

const send = async (route: { POST: (r: NextRequest, p: { params: Promise<{ subdomain: string }> }) => Promise<Response> }, body: unknown) => {
  const res = await route.POST(
    new NextRequest("http://localhost:3000/api/stalls/linen/x", { method: "POST", body: JSON.stringify(body) }),
    { params: Promise.resolve({ subdomain: "linen" }) }
  );
  return { status: res.status, body: await res.json() };
};
const buy = (items: unknown[], extra: object = {}) => send(checkout, { items, ...extra });
const clay = { productId: DRESS, variantId: "dress-v-Clay", quantity: 1 };
const ink = { productId: DRESS, variantId: "dress-v-Ink", quantity: 1 };
const pro25 = {
  id: "disc", store_id: STALL, code: "PRO25", description: null, type: "percentage", value: 25, min_order_amount: 0,
  max_uses: 5, uses_count: 0, starts_at: null, expires_at: null, is_active: true,
};
const offerFor = (variantId: string | null, amount = 3000) => ({
  id: OFFER, amount_pence: amount, expires_at: new Date(Date.now() + 3_600_000).toISOString(), variant_id: variantId,
  stall_threads: { store_id: STALL, buyer_email: "b@example.com", buyer_name: "B", token_version: 0 }, thread_id: THREAD,
});
const stripeTotal = () =>
  (state.stripe!.line_items as Array<{ quantity: number; price_data: { unit_amount: number } }>).reduce((t, l) => t + l.quantity * l.price_data.unit_amount, 0);

beforeEach(() => Object.assign(state, { discount: null, offer: null, order: null, offerReserved: false, stripe: null }));

describe("stall checkout: price and stock of the picked variant", () => {
  it("charges each variant its own price and writes it on the order", async () => {
    const res = await buy([{ ...clay, quantity: 2, price: 1, pricePounds: 1 }, ink]);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const [a, b] = state.order!.products;
    assert.deepEqual([a.variant_id, a.variant_label, a.meta, a.price, a.quantity, a.image_url], ["dress-v-Clay", "Clay", "Clay", 40, 2, "https://img.test/clay.jpg"]);
    assert.deepEqual([b.variant_id, b.price, b.image_url], ["dress-v-Ink", 55, "https://img.test/item.jpg"]);
    assert.equal(state.order!.subtotal, 135);
    // 13500 items + 400 postage + Buyer Protection (5% of items + 50p = 725).
    assert.equal(state.order!.buyer_protection_fee_minor, 725);
    assert.equal(stripeTotal(), 14625);
    assert.equal(state.stripe!.line_items[0].price_data.product_data.description, "Clay");
  });

  it("checks the stock of that variant, not the item total", async () => {
    const tooMany = await buy([{ ...ink, quantity: 3 }]);
    assert.equal(tooMany.status, 400);
    assert.equal(tooMany.body.error, 'Only 2 left of "Linen dress (Ink)".');
    const gone = await buy([{ ...clay, variantId: "dress-v-Sage" }]);
    assert.equal(gone.status, 400);
    assert.equal(gone.body.error, '"Linen dress (Sage)" is sold out.');
    assert.equal(state.order, null);
  });

  it("adds duplicate lines of one variant together, and keeps variants apart", async () => {
    assert.equal((await buy([{ ...ink }, { ...ink, quantity: 2 }])).status, 400);
    assert.equal((await buy([{ ...ink, quantity: 2 }, { ...clay, quantity: 3 }])).status, 200);
  });

  it("refuses a missing, foreign, unknown or switched-off variant before anything is created", async () => {
    const code = async (item: object) => {
      const res = await buy([item]);
      return [res.status, res.body.code];
    };
    assert.deepEqual(await code({ productId: DRESS, quantity: 1 }), [400, "VARIANT_REQUIRED"]);
    assert.deepEqual(await code({ ...clay, variantId: "shirt-v-Clay" }), [400, "VARIANT_UNAVAILABLE"]);
    assert.deepEqual(await code({ ...clay, variantId: "nope" }), [400, "VARIANT_UNAVAILABLE"]);
    assert.deepEqual(await code({ ...clay, variantId: "dress-v-Old" }), [400, "VARIANT_UNAVAILABLE"]);
    assert.deepEqual(await code({ productId: PLAIN, variantId: "dress-v-Clay", quantity: 1 }), [400, "VARIANT_UNAVAILABLE"]);
    assert.equal(state.order, null);
    assert.equal(state.stripe, null);
  });

  it("leaves items without variants as they were", async () => {
    const res = await buy([{ productId: PLAIN, quantity: 1, size: "M", colour: "White" }]);
    assert.equal(res.status, 200);
    assert.equal(state.order!.products[0].meta, "Size M · White");
    assert.equal("variant_id" in state.order!.products[0], false);
    assert.equal((await buy([{ productId: PLAIN, quantity: 2 }])).status, 400);
  });
});

describe("discount codes on a variant", () => {
  it("takes the code off the variant price at checkout and in the cart check alike", async () => {
    state.discount = pro25;
    const res = await buy([ink], { discountCode: "pro25" });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(state.order!.discount_minor, 1375);
    assert.equal(state.order!.subtotal, 41.25);
    const check = await send(validate, { code: "PRO25", items: [ink], postageMinor: 400 });
    assert.equal(check.body.valid, true, JSON.stringify(check.body));
    assert.equal(check.body.discountMinor, 1375);
    const wrong = await send(validate, { code: "PRO25", items: [{ ...ink, variantId: "shirt-v-Clay" }] });
    assert.deepEqual([wrong.status, wrong.body.valid, wrong.body.reason], [400, false, "VARIANT_UNAVAILABLE"]);
  });
});

describe("accepted offers on a variant", () => {
  const withOffer = (line: object) => ({ ...line, offerToken: chatToken(THREAD) });

  it("prices the variant the offer was agreed for, once, and holds the offer", async () => {
    state.offer = offerFor("dress-v-Ink");
    const res = await buy([{ ...withOffer(ink), quantity: 2 }]);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.deepEqual([state.order!.products[0].price, state.order!.products[0].quantity, state.order!.offer_id], [30, 1, OFFER]);
    assert.equal(state.offerReserved, true);
  });

  it("never carries the offer over to another variant", async () => {
    for (const agreed of ["dress-v-Clay", null]) {
      state.offer = offerFor(agreed);
      const res = await buy([withOffer(ink)]);
      assert.equal(res.status, 200);
      assert.deepEqual([state.order!.products[0].price, state.order!.offer_id], [55, null]);
      assert.equal(state.offerReserved, false);
    }
  });

  it("still checks stock on an offer line, and takes one offer per order", async () => {
    state.offer = offerFor("dress-v-Sage");
    assert.equal((await buy([withOffer({ ...clay, variantId: "dress-v-Sage" })])).status, 400);
    state.offer = offerFor("dress-v-Ink");
    const twice = await buy([withOffer(ink), withOffer(ink)]);
    assert.deepEqual([twice.status, twice.body.code], [400, "ONE_OFFER_PER_ORDER"]);
    assert.equal(state.order, null);
  });
});
