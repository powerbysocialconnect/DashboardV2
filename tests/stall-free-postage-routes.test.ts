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
const FREE = "44444444-4444-4444-8444-444444444444";
const MUG = "44444444-4444-4444-8444-444444444445";
const FILE = "44444444-4444-4444-8444-444444444446";
const THREAD = "66666666-6666-4666-8666-666666666666";
const OFFER = "77777777-7777-4777-8777-777777777777";

const base = {
  compare_at_price: null, category_id: null, status: "active", item_type: "physical", one_of_one: false, stock: 20,
  postage_price: 4, postage_service: null, free_postage: false, image_url: "https://img.test/item.jpg", digital_file_path: null,
  product_option_groups: [], product_variants: [],
};
const PRODUCTS = [
  { ...base, id: FREE, name: "Card set", price: 10, free_postage: true, postage_price: 9 },
  { ...base, id: MUG, name: "Mug", price: 10 },
  { ...base, id: FILE, name: "Pattern", price: 60, item_type: "digital", digital_file_path: "f/pattern.pdf" },
];
const SHIPPING = {
  countryCode: "GB",
  freeOverMinor: 5000,
  services: [
    { id: "std", carrierName: "Royal Mail", serviceName: "Tracked 48", speed: "Standard", tracked: true, priceMinor: 395 },
    { id: "exp", carrierName: "Royal Mail", serviceName: "Special Delivery", speed: "Express", tracked: true, priceMinor: 895 },
  ],
};

const start = {
  plan: "stall-plus",
  shipping: SHIPPING as object | null,
  discount: null as Record<string, unknown> | null,
  offer: null as Record<string, unknown> | null,
  order: null as Record<string, any> | null,
  stripe: null as Record<string, any> | null,
  patches: {} as Record<string, Record<string, unknown>>,
};
const state = { ...start };

function admin() {
  return {
    rpc: async () => ({ data: true, error: null }),
    from(table: string) {
      let patch: Record<string, unknown> | null = null;
      let ids: string[] | null = null;
      const one = (): unknown => {
        if (table === "stores") {
          return {
            id: STALL, owner_id: "owner", subdomain: "post", lane: "stall", branding: { kind: "stall" },
            current_plan_name: state.plan, public_status: "published", country: "GB", currency: "GBP",
            stall_open: true, stall_paused: false, stall_closed_at: null, stripe_account_id: "acct_test",
            stripe_payouts_enabled: true, stripe_charges_enabled: true, buyer_protection_enabled: true,
            seller_type: "private", stall_shipping_config: state.shipping, unlimited_items: false,
          };
        }
        if (table === "products") return PRODUCTS[0];
        if (table === "stall_discounts") return state.discount;
        if (table === "stall_offers") return state.offer;
        return null;
      };
      const rows = (): unknown => {
        if (table === "products") return PRODUCTS.filter((p) => !ids || ids.includes(p.id));
        if (table === "stall_offers" && patch?.status === "reserved") return [{ id: OFFER }];
        return [];
      };
      const q: any = {
        in: (_c: string, list: string[]) => ((ids = list), q),
        update(p: Record<string, unknown>) {
          patch = p;
          state.patches[table] = p;
          return q;
        },
        upsert: async () => ({ data: null, error: null }),
        insert(row: Record<string, unknown>) {
          if (table === "orders") state.order = row;
          return { select: () => ({ single: async () => ({ data: { id: "order-1" }, error: null }) }), then: (r: (v: unknown) => void) => r({ data: null, error: null }) };
        },
        maybeSingle: async () => ({ data: one(), error: null }),
        single: async () => ({ data: one(), error: null }),
        then: (r: (v: unknown) => void) => r({ data: rows(), error: null, count: 0 }),
      };
      for (const m of ["select", "eq", "neq", "gt", "lt", "is", "or", "not", "order", "limit", "delete"]) q[m] = () => q;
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
mock.module("@/lib/themes/themeEditorAccess", {
  namedExports: {
    assertStoreOwnerOrAdmin: async () => ({ admin: admin(), user: { id: "owner" }, isAdmin: false, logSaved: (r: Response) => r }),
  },
});

const checkout = await import("../app/api/stalls/[subdomain]/checkout/route");
const validate = await import("../app/api/stalls/[subdomain]/discounts/validate/route");
const shipping = await import("../app/api/dashboard/stores/[id]/stall-shipping/route");
const stallItems = await import("../app/api/dashboard/stores/[id]/stall-items/route");
const { chatToken } = await import("../lib/stalls/chatToken");

const post = async (route: { POST: (r: NextRequest, p: any) => Promise<Response> }, body: unknown) => {
  const res = await route.POST(new NextRequest("http://localhost/x", { method: "POST", body: JSON.stringify(body) }), {
    params: Promise.resolve({ subdomain: "post" }),
  });
  return { status: res.status, body: await res.json() };
};
/** Buys, and gives back the postage that was written on the order and asked for at Stripe. */
const postageOf = async (items: object[], extra: object = {}) => {
  state.order = state.stripe = null;
  const res = await post(checkout, { items, ...extra });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const order = state.order as unknown as Record<string, any>;
  const charged = (state.stripe as unknown as { line_items: Array<{ quantity: number; price_data: { unit_amount: number } }> }).line_items
    .reduce((t, l) => t + l.quantity * l.price_data.unit_amount, 0);
  const shown = Math.round(order.subtotal * 100) + Math.round(order.shipping_cost * 100) + order.buyer_protection_fee_minor;
  assert.equal(charged, shown, "Stripe asks for exactly what the order says");
  return Math.round(order.shipping_cost * 100);
};
const mug = (quantity: number, extra: object = {}) => ({ productId: MUG, quantity, ...extra });
const free = (quantity = 1, extra: object = {}) => ({ productId: FREE, quantity, ...extra });
const file = { productId: FILE, quantity: 1 };
const code = (percent: number) => ({
  id: "disc", store_id: STALL, code: "LESS", description: null, type: "percentage", value: percent, min_order_amount: 0,
  max_uses: 5, uses_count: 0, starts_at: null, expires_at: null, is_active: true,
});

beforeEach(() => Object.assign(state, start, { patches: {} }));

describe("checkout: free postage over the stall's amount", () => {
  it("charges postage under the amount and none at or over it", async () => {
    assert.equal(await postageOf([mug(4)]), 395);
    assert.equal(await postageOf([mug(5)]), 0);
    assert.equal(await postageOf([mug(6)]), 0);
  });

  it("compares the amount after the discount code, and the bag check agrees", async () => {
    state.plan = "stall-pro";
    state.discount = code(25);
    assert.equal(await postageOf([mug(6)], { discountCode: "LESS" }), 395);
    assert.equal(await postageOf([mug(7)], { discountCode: "LESS" }), 0);
    const check = async (quantity: number) => (await post(validate, { code: "LESS", items: [mug(quantity)], postageMinor: 1 })).body;
    const [under, over] = [await check(6), await check(7)];
    assert.deepEqual([under.valid, over.valid], [true, true], JSON.stringify([under, over]));
  });

  it("never counts a digital item towards the amount, at checkout or in the code check", async () => {
    state.plan = "stall-pro"; // digital items come with Pro
    const digital = { digitalWaiverAccepted: true };
    // A 60 pattern and a 10 mug: 70 in the bag, but only 10 is posted, so the 50 is not reached.
    assert.equal(await postageOf([file, mug(1)], digital), 395);
    assert.equal(await postageOf([file, mug(5)], digital), 0);
    state.discount = code(10);
    // 10% off 60 + 50 leaves 45 of mugs: under the amount, although the whole bag is 99.
    assert.equal(await postageOf([file, mug(5)], { ...digital, discountCode: "LESS" }), 395);
    assert.equal(await postageOf([file, mug(6)], { ...digital, discountCode: "LESS" }), 0);
    const check = async (items: object[]) =>
      (await post(validate, { code: "LESS", items, postageMinor: 0 })).body.totals.postagePence;
    assert.deepEqual([await check([file, mug(5)]), await check([file, mug(6)])], [395, 0]);
  });

  it("keeps the price of Express", async () => {
    assert.equal(await postageOf([mug(6)], { shippingServiceId: "exp" }), 895);
    assert.equal(await postageOf([free()], { shippingServiceId: "exp" }), 895);
  });
});

describe("checkout: free postage on an item", () => {
  it("is free when every posted item is free, and one Standard price when one is not", async () => {
    assert.equal(await postageOf([free(2)]), 0);
    assert.equal(await postageOf([free(), mug(2)]), 395);
  });

  it("leaves the free item out when the stall has no saved services", async () => {
    state.shipping = null;
    assert.equal(await postageOf([free(), mug(1)]), 400);
    assert.equal(await postageOf([free()]), 0);
  });

  it("takes the price and the free postage from the stall, never from the buyer", async () => {
    const lies = { price: 60, pricePounds: 60, postagePounds: 0, freePostage: true, free_postage: true };
    assert.equal(await postageOf([mug(1, lies)], { postageMinor: 0, freePostage: true, freeOverMinor: 1, subtotalMinor: 9999 }), 395);
    assert.equal(state.order!.subtotal, 10);
  });

  it("stays free on an accepted offer, and an offer price counts towards the amount", async () => {
    state.offer = {
      id: OFFER, amount_pence: 700, expires_at: new Date(Date.now() + 3_600_000).toISOString(), variant_id: null, thread_id: THREAD,
      product_id: FREE, stall_threads: { store_id: STALL, product_id: FREE, buyer_email: "b@example.com", buyer_name: "B", token_version: 0 },
    };
    assert.equal(await postageOf([free(1, { offerToken: chatToken(THREAD) })]), 0);
    assert.deepEqual([state.order!.offer_id, state.order!.subtotal], [OFFER, 7]);
    // 40 of mugs and an item of 10 reach the amount. With the offer it is 47, so they do not.
    assert.equal(await postageOf([mug(4), free()]), 0);
    assert.equal(await postageOf([mug(4), free(1, { offerToken: chatToken(THREAD) })]), 395);
  });
});

describe("a stall on Basic", () => {
  beforeEach(() => void (state.plan = "stall-basic"));

  it("charges normal postage although both offers are still saved", async () => {
    assert.equal(await postageOf([mug(6)]), 395);
    assert.equal(await postageOf([free()]), 395);
    state.shipping = null;
    assert.equal(await postageOf([free()]), 900);
  });

  const saveShipping = async (body: object) => {
    const res = await shipping.PATCH(new NextRequest("http://localhost/x", { method: "PATCH", body: JSON.stringify(body) }), { params: Promise.resolve({ id: STALL }) });
    assert.ok(res);
    assert.equal(res.status, 200, JSON.stringify(await res.clone().json()));
    return (state.patches.stores.stall_shipping_config as { freeOverMinor: number | null; services: unknown[] });
  };
  const oneService = { countryCode: "GB", services: [SHIPPING.services[0]] };

  it("saves other postage settings and leaves the saved amount as it was", async () => {
    for (const sent of [{}, { freeOverMinor: null }, { freeOverMinor: 100 }]) {
      const saved = await saveShipping({ ...oneService, ...sent });
      assert.deepEqual([saved.freeOverMinor, saved.services.length], [5000, 1]);
    }
    state.plan = "stall-plus";
    assert.equal((await saveShipping({ ...oneService, freeOverMinor: 2500 })).freeOverMinor, 2500);
    assert.equal((await saveShipping({ ...oneService, freeOverMinor: null })).freeOverMinor, null);
  });

  it("does not touch the saved switch on an item", async () => {
    const save = async (freePostage: boolean) => {
      const item = { itemId: FREE, title: "Card set", price: 10, quantity: 2, photos: ["/themes/item.jpg"], status: "active", freePostage };
      const res = await stallItems.PATCH(
        new NextRequest("http://localhost/x", { method: "PATCH", body: JSON.stringify({ ...item, item }) }),
        { params: Promise.resolve({ id: STALL }) }
      );
      assert.ok(res);
    assert.equal(res.status, 200, JSON.stringify(await res.clone().json()));
      return state.patches.products;
    };
    assert.equal("free_postage" in (await save(false)), false);
    assert.equal("free_postage" in (await save(true)), false);
    state.plan = "stall-pro";
    assert.equal((await save(false)).free_postage, false);
    assert.equal((await save(true)).free_postage, true);
  });
});
