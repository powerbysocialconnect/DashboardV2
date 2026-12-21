import test from "node:test";
import assert from "node:assert/strict";
import {
  getNewArrivalIds,
  resolveNewArrivalCards,
  sortNewestFirst,
} from "@/themes/la-famous-boutique/hypeAndLooks";
import laFamousTheme from "@/themes/la-famous-boutique/definition";

const makeItems = (n: number) =>
  Array.from({ length: n }, (_, i) => {
    const idx = i + 1;
    const day = String(idx).padStart(2, "0");
    return { id: `item-${idx}`, createdAt: `2026-12-${day}T12:00:00Z` };
  });

test("empty picks return newest items automatically", () => {
  const newestFirst = sortNewestFirst(makeItems(12));
  const res = resolveNewArrivalCards(newestFirst, [], 4);
  assert.equal(res.isAutomatic, true);
  assert.equal(res.overflowCount, 0);
  assert.deepEqual(
    res.cards.map((c) => c.id),
    ["item-12", "item-11", "item-10", "item-9"]
  );
});

test("2 picks show first in owner order, newest fill remaining spaces (4, 8, 12)", () => {
  const newestFirst = sortNewestFirst(makeItems(14));
  const r4 = resolveNewArrivalCards(newestFirst, ["item-2", "item-5"], 4);
  assert.equal(r4.isAutomatic, false);
  assert.equal(r4.overflowCount, 0);
  assert.deepEqual(
    r4.cards.map((c) => c.id),
    ["item-2", "item-5", "item-14", "item-13"]
  );

  const r8 = resolveNewArrivalCards(newestFirst, ["item-2", "item-5"], 8);
  assert.equal(r8.cards.length, 8);
  assert.deepEqual(r8.cards.slice(0, 2).map((c) => c.id), ["item-2", "item-5"]);
  assert.deepEqual(r8.cards.slice(2, 4).map((c) => c.id), ["item-14", "item-13"]);

  const r12 = resolveNewArrivalCards(newestFirst, ["item-2", "item-5"], 12);
  assert.equal(r12.cards.length, 12);
  assert.deepEqual(r12.cards.slice(0, 2).map((c) => c.id), ["item-2", "item-5"]);
});

test("more picks than Items shown truncates to count and reports overflow", () => {
  const newestFirst = sortNewestFirst(makeItems(10));
  const res = resolveNewArrivalCards(
    newestFirst,
    ["item-1", "item-2", "item-3", "item-4", "item-5", "item-6"],
    4
  );
  assert.equal(res.isAutomatic, false);
  assert.equal(res.overflowCount, 2);
  assert.deepEqual(
    res.cards.map((c) => c.id),
    ["item-1", "item-2", "item-3", "item-4"]
  );
});

test("deleted or hidden pick is skipped and space is filled by newest", () => {
  const newestFirst = sortNewestFirst(makeItems(10));
  const res = resolveNewArrivalCards(newestFirst, ["item-2", "deleted-id", "item-3"], 4);
  assert.deepEqual(
    res.cards.map((c) => c.id),
    ["item-2", "item-3", "item-10", "item-9"]
  );
});

test("duplicate picks are deduplicated case-insensitively and never repeat in fill", () => {
  const newestFirst = sortNewestFirst(makeItems(6));
  const res = resolveNewArrivalCards(newestFirst, ["item-6", "ITEM-6", "item-2", "item-2"], 4);
  assert.deepEqual(
    res.cards.map((c) => c.id),
    ["item-6", "item-2", "item-5", "item-4"]
  );
});

test("getNewArrivalIds stays newest-only so older picked items do not get NEW tag", () => {
  const items = makeItems(8);
  const newIds = getNewArrivalIds(items, 4);
  assert.equal(newIds.has("item-8"), true);
  assert.equal(newIds.has("item-5"), true);
  assert.equal(newIds.has("item-1"), false);
  assert.equal(newIds.has("item-2"), false);
});

test("La Famous catalog section defines optional product_multi picker and hides showCategoryTabs", () => {
  const catalog = laFamousTheme.editableSections?.find((s) => s.id === "catalog");
  assert.ok(catalog);
  assert.equal(catalog.helpTip?.text, "Shows your newest items automatically, or choose your own.");
  assert.equal(
    catalog.fields.some((f) => f.key === "showCategoryTabs"),
    false
  );
  const picker = catalog.fields.find((f) => f.key === "productIds");
  assert.ok(picker);
  assert.equal(picker.type, "product_multi");
  assert.equal(picker.label, "Choose items (optional)");
  assert.equal(picker.max, 12);
  assert.deepEqual(picker.defaultValue, []);

  const sizeGuide = catalog.fields.find((f) => f.key === "sizeGuideText");
  const makeOffer = catalog.fields.find((f) => f.key === "makeOfferLabel");
  assert.match(String(sizeGuide?.label), /^Item page:/);
  assert.match(String(makeOffer?.label), /^Item page:/);
});
