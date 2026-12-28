import test from "node:test";
import assert from "node:assert/strict";
import { siteWords, storeWording } from "@/lib/stalls/siteWords";
import { readStallUpgrade } from "@/lib/stalls/plans";
import { stallPostageProfiles } from "@/lib/stalls/upgradedPostage";

test("storeWording changes our lines and leaves names, links and tags alone", () => {
  const out = storeWording(
    '<p class="stall">Open your stall dashboard for Jo\'s Stall: <a href="https://x.test/dashboard/stall">stall</a></p> https://x.test/stall-order/1',
    ["Jo's Stall"]
  );
  assert.equal(
    out,
    '<p class="stall">Open your store dashboard for Jo\'s Stall: <a href="https://x.test/dashboard/stall">store</a></p> https://x.test/stall-order/1'
  );
  assert.equal(storeWording("Hi from Stall & Co's stall", ["Stall & Co"]), "Hi from Stall & Co's store");
});

test("siteWords keeps a real stall as it is", () => {
  assert.equal(siteWords(false)("My stall"), "My stall");
  assert.equal(siteWords(true)("Stall channels"), "Store channels");
});

test("the stall postage mark is read only when it is true", () => {
  const base = { plan: "stall-plus", theme: "core", at: "2026-12-28T00:00:00Z" };
  assert.equal(readStallUpgrade({ stall_upgrade: { ...base, stallPostage: true } })?.stallPostage, true);
  assert.equal(readStallUpgrade({ stall_upgrade: base })?.stallPostage, undefined);
});

function admin(store: Record<string, unknown>, products: Record<string, unknown>[]) {
  return {
    from(table: string) {
      const data = table === "stores" ? store : table === "products" ? products : [];
      const chain: any = {
        select: () => chain,
        eq: () => chain,
        in: () => chain,
        maybeSingle: async () => ({ data, error: null }),
        then: (resolve: (v: unknown) => unknown) => resolve({ data, error: null }),
      };
      return chain;
    },
  } as any;
}

test("a bag pays the dearest item's postage until the owner sets store rates", async () => {
  const store = {
    country: "GB",
    lane: "store",
    stall_shipping_config: null,
    stall_upgrade: { plan: "stall-basic", theme: "core", at: "2026-12-28T00:00:00Z", stallPostage: true },
  };
  const products = [
    { id: "a", postage_price: 2, item_type: "physical", free_postage: false },
    { id: "b", postage_price: 9, item_type: "physical", free_postage: false },
  ];
  const line = (productId: string) => ({ productId, quantity: 1, unitAmount: 1000 });
  const cheap = await stallPostageProfiles(admin(store, [products[0]]), "s", [line("a")], 1000);
  assert.equal(cheap?.[0]?.zones[0]?.rates[0]?.amount, 2);
  const both = await stallPostageProfiles(admin(store, products), "s", [line("a"), line("b")], 2000);
  assert.equal(both?.[0]?.zones[0]?.rates[0]?.amount, 9);
  const own = await stallPostageProfiles(
    admin({ ...store, stall_upgrade: { ...store.stall_upgrade, stallPostage: undefined } }, products),
    "s",
    [line("a")],
    1000
  );
  assert.equal(own, null);
});
