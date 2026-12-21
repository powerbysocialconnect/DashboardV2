import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getStallPlanLimits, STALL_PLAN_LIMITS } from "../lib/stalls/plans";
import { toStallItem } from "../lib/stalls/item";
import { parseStallItemInput, stallItemColumns } from "../lib/stalls/itemInput";
import {
  chooseStallService,
  stallBagPostage,
  stallCardPostageMajor,
  stallItemFreePostage,
  stallOfferPostageMajor,
  stallPhysicalSpendMinor,
  stallPostageMinor,
  type SellerShippingService,
} from "../lib/stalls/shipping";

const standard: SellerShippingService = { id: "std", carrierName: "Royal Mail", serviceName: "Tracked 48", speed: "Standard", tracked: true, priceMinor: 395 };
const express: SellerShippingService = { id: "exp", carrierName: "DPD", serviceName: "Next day", speed: "Express", tracked: true, priceMinor: 895 };
const services = [standard, express];
const item = (pricePounds: number, extra: object = {}) => ({ pricePounds, postagePounds: 4, quantity: 1, ...extra });
const bag = (items: ReturnType<typeof item>[], rules: object = {}, discountMinor = 0) =>
  stallBagPostage(items, { services, freeOverMinor: 5000, ...rules }, discountMinor, "GBP");

describe("free postage over a spend", () => {
  it("starts exactly at the owner's amount", () => {
    const under = bag([item(49.99)]);
    assert.deepEqual([under.postageMinor, under.note], [395, "Spend £0.01 more for free postage"]);
    for (const price of [50, 50.01]) {
      const over = bag([item(price)]);
      assert.deepEqual([over.postageMinor, over.note], [0, "You've got free postage"]);
    }
  });

  it("counts every item and quantity, after the discount code", () => {
    assert.equal(bag([item(20, { quantity: 2 }), item(10)]).postageMinor, 0);
    const discounted = bag([item(60)], {}, 1500);
    assert.deepEqual([discounted.postageMinor, discounted.note], [395, "Spend £5.00 more for free postage"]);
    assert.equal(bag([item(60)], {}, 1000).postageMinor, 0);
  });

  it("keeps the price of Express and says how to get the offer", () => {
    const picked = bag([item(80)], { selectedId: "exp" });
    assert.deepEqual([picked.postageMinor, picked.priceOf(standard), picked.note], [895, 0, "Choose Standard for free postage"]);
  });

  it("starts on Standard once it is free, even when the seller listed Express first", () => {
    const rules = { services: [express, standard] };
    assert.equal(bag([item(20)], rules).service?.id, "exp");
    assert.deepEqual([bag([item(80)], rules).service?.id, bag([item(80)], rules).postageMinor], ["std", 0]);
    const order = { lines: [{ postageMinor: 0 }], services: [express, standard], subtotalMinor: 8000, freeOverMinor: 5000 };
    assert.equal(chooseStallService(order, "made-up")?.id, "std");
    assert.equal(chooseStallService(order, "exp")?.id, "exp");
  });

  it("promises nothing when there is no offer, only Express, or Standard already costs nothing", () => {
    assert.equal(bag([item(20)], { freeOverMinor: null }).note, "");
    assert.equal(bag([item(80)], { services: [express] }).note, "");
    assert.equal(bag([item(80)], { services: [express] }).postageMinor, 895);
    assert.equal(bag([item(20)], { services: [{ ...standard, priceMinor: 0 }] }).note, "");
  });

  it("writes the amount in the stall's own currency", () => {
    assert.match(stallBagPostage([item(38)], { services, freeOverMinor: 5000 }, 0, "EUR").note, /^Spend (€12\.00|12,00\s€) more for free postage$/);
  });
});

describe("free postage on an item", () => {
  const free = { freePostage: true };
  it("makes Standard free only when every physical item is free", () => {
    assert.equal(bag([item(10, free), item(5, free)], { freeOverMinor: null }).postageMinor, 0);
    assert.equal(bag([item(10, free), item(5, free)], { freeOverMinor: null, selectedId: "exp" }).postageMinor, 895);
    assert.equal(bag([item(10, free), item(5)], { freeOverMinor: null }).postageMinor, 395);
    assert.equal(bag([item(30, free), item(25)]).postageMinor, 0);
  });

  it("never counts a digital item as needing postage", () => {
    const digital = { digital: true };
    const onlyDigital = bag([item(80, digital)]);
    assert.deepEqual([onlyDigital.postageMinor, onlyDigital.service, onlyDigital.note], [0, null, ""]);
    assert.equal(bag([item(10, free), item(5, digital)], { freeOverMinor: null }).postageMinor, 0);
  });

  it("never counts a digital item towards the spend", () => {
    const digital = { digital: true };
    const mixed = bag([item(60, digital), item(10)]);
    assert.deepEqual([mixed.postageMinor, mixed.note], [395, "Spend £40.00 more for free postage"]);
    const reached = bag([item(60, digital), item(25, { quantity: 2 })]);
    assert.deepEqual([reached.postageMinor, reached.note], [0, "You've got free postage"]);
    // The discount comes off in proportion: 10 of 110 off leaves 45.45 of the 50 posted.
    const discounted = bag([item(60, digital), item(50)], {}, 1000);
    assert.deepEqual([discounted.postageMinor, discounted.note], [395, "Spend £4.55 more for free postage"]);
    assert.equal(stallPhysicalSpendMinor([{ digital: true, postageMinor: 0, priceMinor: 6000 }, { postageMinor: 400, priceMinor: 5000 }], 10000), 4545);
    assert.equal(stallPhysicalSpendMinor([{ postageMinor: 400 }], 1234), 1234);
  });

  it("skips free items when a stall has no saved services", () => {
    const rules = { services: [], freeOverMinor: null };
    const lines = [item(10, { ...free, postagePounds: 9 }), item(5, { postagePounds: 3 }), item(5, { postagePounds: 2 })];
    assert.equal(bag(lines, rules).postageMinor, 300);
    assert.equal(bag([lines[0]], rules).postageMinor, 0);
    assert.equal(bag(lines, { services: [], freeOverMinor: 2000 }).postageMinor, 0);
  });

  it("shows one price on the card, the item page, the bag and checkout", () => {
    for (const extra of [{}, free, { digital: true }]) {
      for (const price of [10, 49.99, 50, 80]) {
        for (const list of [[], [standard], services]) {
          const rules = { services: list, freeOverMinor: 5000 };
          const shown = bag([item(price, extra)], rules);
          const charged = stallPostageMinor({
            lines: [{ ...extra, postageMinor: 400 }], service: list[0] ?? null, subtotalMinor: Math.round(price * 100), freeOverMinor: 5000,
          });
          assert.equal(shown.postageMinor, charged);
          assert.equal(Math.round(stallCardPostageMajor(item(price, extra), rules) * 100), charged);
          assert.equal(stallItemFreePostage(item(price, extra), rules), charged === 0 && !("digital" in extra));
        }
      }
    }
  });

  it("follows the offered amount, not the item price", () => {
    const chatItem = { postagePounds: 4, postage: { services, freeOverMinor: 5000 } };
    assert.equal(stallOfferPostageMajor(chatItem, 4999), 3.95);
    assert.equal(stallOfferPostageMajor(chatItem, 5000), 0);
    assert.equal(stallOfferPostageMajor({ ...chatItem, freePostage: true }, 100), 0);
  });
});

describe("the plan decides", () => {
  it("is off on Basic and on for Plus and Pro", () => {
    assert.deepEqual([STALL_PLAN_LIMITS.basic, STALL_PLAN_LIMITS.plus, STALL_PLAN_LIMITS.pro].map((p) => p.freePostageRules), [false, true, true]);
    assert.equal(getStallPlanLimits(null).freePostageRules, false);
  });

  it("only shows a saved free item while the plan includes it", () => {
    const row = { id: "p1", name: "Mug", price: 10, stock: 1, postage_price: 4, free_postage: true } as unknown as Parameters<typeof toStallItem>[0];
    const read = (stall?: object, more: object = {}) =>
      toStallItem({ ...row, ...more }, new Map(), undefined, stall as Parameters<typeof toStallItem>[3]).freePostage === true;
    assert.equal(read({ freePostageRules: true }), true);
    assert.equal(read({ freePostageRules: false }), false);
    assert.equal(read(), false);
    assert.equal(read({ freePostageRules: true }, { item_type: "digital" }), false);
    assert.equal(read({ freePostageRules: true }, { free_postage: false }), false);
  });

  it("saves the switch only when it was sent, and never on a digital item", () => {
    const columns = (extra: object) => {
      const parsed = parseStallItemInput({ title: "Mug", price: 10, photos: ["/themes/item.jpg"], quantity: 1, ...extra });
      assert.equal(parsed.ok, true, JSON.stringify(parsed));
      return stallItemColumns((parsed as Extract<typeof parsed, { ok: true }>).item) as Record<string, unknown>;
    };
    assert.equal("free_postage" in columns({}), false);
    assert.equal(columns({ freePostage: true }).free_postage, true);
    assert.equal("free_postage" in columns({ freePostage: "yes" }), false);
    assert.equal(columns({ freePostage: true, itemType: "digital", status: "draft" }).free_postage, false);
  });
});
