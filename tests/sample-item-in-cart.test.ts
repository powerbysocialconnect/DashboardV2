/** A bag that holds a sample item says so before payment, on stores and on stalls. */
import { after, test, mock } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { DEMO_ITEM_ERROR_CODE, DEMO_ITEM_PURCHASE_ERROR } from "../lib/commerce/demoGuard";
import { stallCheckoutBlock, stallSampleItemNote } from "../lib/stalls/cartBlock";

const prev = { chat: process.env.STALL_CHAT_SECRET, stripe: process.env.STRIPE_SECRET_KEY };
process.env.STALL_CHAT_SECRET ||= "unit-test-secret-unit-test-secret-1234";
process.env.STRIPE_SECRET_KEY ||= "sk_test_mock_not_real";
after(() => {
  if (prev.chat === undefined) delete process.env.STALL_CHAT_SECRET;
  if (prev.stripe === undefined) delete process.env.STRIPE_SECRET_KEY;
});

const SAMPLE = "44444444-4444-4444-8444-444444444444";
const OWN = "44444444-4444-4444-8444-444444444445";
const seller = { stripe_account_id: null as string | null, seller_type: "private", trader_verified_at: null as string | null };

mock.module("@/lib/supabase/server", {
  namedExports: {
    createServerSupabaseClient: async () => ({ auth: { getUser: async () => ({ data: { user: null }, error: null }) } }),
    createAdminClient: () => ({
      rpc: async () => ({ data: true, error: null }),
      from(table: string) {
        let ids: string[] = [];
        let demoOnly = false;
        const store = {
          id: "11111111-1111-4111-8111-111111111111", owner_id: "owner", subdomain: "linen", lane: "stall", branding: { kind: "stall" },
          current_plan_name: "stall-pro", public_status: "published", country: "GB", currency: "GBP", stall_open: true,
          stripe_payouts_enabled: Boolean(seller.stripe_account_id), stripe_charges_enabled: Boolean(seller.stripe_account_id), ...seller,
        };
        const one = async () => ({ data: table === "stores" ? store : null, error: null });
        const q: any = {
          eq: (col: string, v: unknown) => ((demoOnly ||= col === "is_demo" && v === true), q),
          in: (_c: string, list: string[]) => ((ids = list), q),
          maybeSingle: one, single: one,
          then: (r: (v: unknown) => void) =>
            r({ data: table === "products" ? [{ id: SAMPLE, is_demo: true }, { id: OWN, is_demo: false }].filter((p) => ids.includes(p.id) && (!demoOnly || p.is_demo)) : [], error: null }),
        };
        for (const k of ["select", "neq", "gt", "lt", "gte", "is", "order", "limit", "delete", "update"]) q[k] = () => q;
        return q;
      },
    }),
  },
});
const noStripe = { checkout: { sessions: { create: async () => assert.fail("a sample item reached Stripe") } } };
mock.module("@/lib/stripe", { namedExports: { stripe: noStripe } });
mock.module("stripe", { defaultExport: class { checkout = noStripe.checkout; } });

const LINE = { id: "l1", product_id: SAMPLE, name: "Sample dress", price: 20, quantity: 1, image: "", variant_id: null };
const nothing = () => {};
const ui = await import("@/packages/pixeo-theme-sdk/src/hooks/useUI");
const cartHooks = await import("@/packages/pixeo-theme-sdk/src/hooks/useCart");
mock.module("@/packages/pixeo-theme-sdk/src/hooks/useUI", { namedExports: { ...ui, useUI: () => ({ isCartOpen: true, closeCart: nothing, openCart: nothing }) } });
mock.module("@/packages/pixeo-theme-sdk/src/hooks/useCart", {
  namedExports: {
    ...cartHooks,
    useCart: () => ({
      items: [LINE], subtotal: 20, total: 20, itemCount: 1, discount: null, discountApplies: false, orderNote: "", pricesConfirmed: true, priceStatus: "ready",
      priceNotices: [], lineProblems: {}, priceError: null, discountNotice: null, discountIssue: null, isHydrated: true,
      addItem: nothing, updateQuantity: nothing, removeItem: nothing, setOrderNote: nothing, applyDiscount: nothing, removeDiscount: nothing, applyServerPrices: nothing,
    }),
    usePriceCheckOnOpen: nothing,
  },
});
mock.module("@/lib/shipping/useShippingQuote", {
  namedExports: {
    // What the shipping quote answers for a bag with a sample item (see checkoutLines.ts).
    useShippingQuote: () => ({ loading: false, options: [], freeShipping: null, countries: [], postcodeCountries: [], destCountry: "GB", error: DEMO_ITEM_PURCHASE_ERROR, nothingToShip: false, settled: true }),
  },
});

const { AppRouterContext } = await import("next/dist/shared/lib/app-router-context.shared-runtime");
const { ThemeFrame } = await import("../components/themes/shared/ThemeFrame");
const STORE_CARTS: Array<[string, () => Promise<any>]> = [
  ["core", async () => (await import("../components/themes/shared/CartDrawer")).CartDrawer],
  ["it-girl", async () => (await import("../themes/it-girl/CartDrawer")).default],
  ["beauty-klub", async () => (await import("../themes/beauty-klub/CartDrawer")).default],
  ["overprint", async () => (await import("../components/themes/overprint-kit/CartDrawer")).default],
  ["lacelle", async () => (await import("../components/themes/lacelle-kit/CartDrawer")).default],
  ["onyx-row", async () => (await import("../themes/onyx-row/Bag")).default],
  ["fresh-and-fit", async () => (await import("../themes/fresh-and-fit/Bag")).default],
  ["pegandgable", async () => (await import("../components/themes/pegandgable-kit/Bag")).default],
  ["repvale", async () => (await import("../components/themes/repvale-kit/Bag")).default],
  ["kerbline", async () => (await import("../components/themes/streetwear-kit/CartDrawer")).default],
  ["lucintric", async () => (await import("../components/themes/lucintric-kit/Bag")).default],
  ["she-like", async () => (await import("../components/themes/shelike-kit/CartPage")).default],
];
for (const [code, load] of STORE_CARTS) {
  for (const checkoutPageActive of [false, true]) {
    test(`${code}: the bag says a sample item cannot be bought${checkoutPageActive ? ", also when the store has a checkout page" : ""}`, async () => {
      const html = renderToStaticMarkup(
        React.createElement(ThemeFrame, { themeCode: code, store: { id: "s1", name: "Mine" }, subdomain: "mine", products: [], categories: [], settings: { checkoutPageActive } } as never,
          React.createElement(AppRouterContext.Provider, { value: { push: nothing } as never }, React.createElement(await load()))));
      assert.ok(html.includes(DEMO_ITEM_PURCHASE_ERROR), code);
    });
  }
}

test("a sample item comes before verification and payouts; the owner's own items do not mention it", () => {
  const sample = [{ isDemo: true }, { isDemo: false }];
  for (const stall of [{}, { checkoutReady: true }, { trader: true, traderVerified: false }]) {
    assert.equal(stallCheckoutBlock(sample, stall), DEMO_ITEM_PURCHASE_ERROR);
  }
  assert.equal(stallSampleItemNote([{ isDemo: false }, {}]), "");
  assert.match(stallCheckoutBlock([{}], {}), /payouts/);
  assert.match(stallCheckoutBlock([{}], { trader: true }), /verification/);
  assert.equal(stallCheckoutBlock([{}], { checkoutReady: true }), "");
});

test("both stall carts, shared by every stall theme, show the sample message and not payouts", async () => {
  const { StallProvider } = await import("../components/themes/stall-kit/StallContext");
  const { StallCartDrawer } = await import("../components/themes/stall-kit/StallCartDrawer");
  const { FoilCart } = await import("../themes/foil-pop/FoilCart");
  const { resolveStallLook } = await import("../lib/stalls/look");
  const { getThemeByCode, getAllThemes } = await import("../lib/themes/registry");
  const { FOIL_POP_PRESET } = await import("../themes/foil-pop/definition");
  const text = new Proxy({ ...(FOIL_POP_PRESET as any).cart }, { get: (t, k) => (k in t ? (t as any)[k] : "x") });
  const stall = { currency: "GBP", buyerProtection: true, acceptsOffers: false, subdomain: "mine", shipping: { services: [], freeOverMinor: null }, checkoutReady: false, socials: { items: [], shape: "round" } };
  const stallThemes = getAllThemes().filter((t) => t.stallSample);
  assert.ok(stallThemes.length >= 10);
  for (const theme of stallThemes) {
    for (const isDemo of [true, false]) {
      const item = { id: SAMPLE, name: "Sample", image: "", pricePounds: 10, postagePounds: 3, quantity: 1, isDemo };
      const value = {
        storeId: "s1", look: resolveStallLook(getThemeByCode(theme.code) as any, {}), stall, name: "Mine", location: "", avatar: "", homeHref: "/",
        isPreview: false, isSample: false, isDemo: false, hideBranding: false, reportLabel: "Report", sectionStyle: () => undefined,
        lookbook: theme.code === "editorial-lookbook", postage: { services: [], freeOverMinor: null, selectedId: "", select: nothing },
        cart: { items: [item], open: true, setOpen: nothing, add: nothing, setQuantity: nothing, remove: nothing },
      };
      const cart = theme.code === "foil-pop" ? React.createElement(FoilCart, { text } as any) : React.createElement(StallCartDrawer);
      const html = renderToStaticMarkup(
        React.createElement(ThemeFrame, { themeCode: theme.code, store: { id: "s1", name: "Mine" }, products: [], categories: [] } as never,
          React.createElement(StallProvider, { value: value as never }, cart)));
      assert.equal(html.includes(DEMO_ITEM_PURCHASE_ERROR), isDemo, `${theme.code} ${isDemo}`);
      assert.doesNotMatch(html, /payouts yet/, theme.code);
    }
  }
});

test("stall checkout names the sample item even when payouts or verification are not ready", async () => {
  const { POST } = await import("../app/api/stalls/[subdomain]/checkout/route");
  const pay = async (...ids: string[]) => {
    const res = await POST(
      new NextRequest("http://localhost:3000/api/stalls/linen/checkout", { method: "POST", body: JSON.stringify({ items: ids.map((productId) => ({ productId, quantity: 1 })) }) }),
      { params: Promise.resolve({ subdomain: "linen" }) });
    return { status: res.status, body: await res.json() };
  };
  const refused = { status: 400, body: { error: DEMO_ITEM_PURCHASE_ERROR, code: DEMO_ITEM_ERROR_CODE } };
  assert.deepEqual(await pay(OWN, SAMPLE), refused);
  assert.match((await pay(OWN)).body.error, /payouts/);
  Object.assign(seller, { stripe_account_id: "acct_test", seller_type: "trader" });
  assert.deepEqual(await pay(SAMPLE), refused);
  assert.match((await pay(OWN)).body.error, /verification/);
});
