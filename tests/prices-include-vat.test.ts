import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { planBrandUpdate, readPricesIncludeVat, vatNote } from "@/lib/stores/brandSettings";

const read = (p: string) => readFileSync(p, "utf8");
const store = { name: "Kai", branding: { accentColor: "#111111", faviconUrl: "/i.png" } };

test("VAT wording is off when the value is missing or not exactly true", () => {
  for (const branding of [undefined, null, {}, { pricesIncludeVat: false }, { pricesIncludeVat: "true" }, { pricesIncludeVat: 1 }, []]) {
    assert.equal(readPricesIncludeVat(branding), false);
    assert.equal(vatNote(branding, "cart"), null);
    assert.equal(vatNote(branding, "checkout"), null);
  }
});

test("VAT wording is on only for an explicit true", () => {
  assert.equal(vatNote({ pricesIncludeVat: true }, "cart"), "Including VAT");
  assert.equal(vatNote({ pricesIncludeVat: true }, "checkout"), "Inc. VAT");
});

test("saving the setting keeps every other branding key", () => {
  const on = planBrandUpdate(store, { pricesIncludeVat: true });
  assert.ok(on.ok);
  assert.deepEqual(on.update.branding, { accentColor: "#111111", faviconUrl: "/i.png", pricesIncludeVat: true });
  const off = planBrandUpdate({ ...store, branding: on.update.branding }, { pricesIncludeVat: false });
  assert.ok(off.ok);
  assert.deepEqual(off.update.branding, { accentColor: "#111111", faviconUrl: "/i.png" });
});

test("saving the setting with a new browser icon keeps both", () => {
  const r = planBrandUpdate(store, { pricesIncludeVat: true, faviconUrl: "/new.png" });
  assert.ok(r.ok);
  assert.deepEqual(r.update.branding, { accentColor: "#111111", faviconUrl: "/new.png", pricesIncludeVat: true });
});

test("only on or off is accepted", () => {
  for (const bad of ["true", 1, null, "yes"]) assert.equal(planBrandUpdate(store, { pricesIncludeVat: bad }).ok, false);
});

test("saving only the setting never touches other columns", () => {
  const r = planBrandUpdate({ ...store, branding: null }, { pricesIncludeVat: true });
  assert.ok(r.ok);
  assert.deepEqual(Object.keys(r.update), ["branding"]);
  assert.deepEqual(r.fields, ["pricesIncludeVat"]);
});

test("the server checks store ownership before saving", () => {
  const route = read("app/api/dashboard/stores/[id]/brand/route.ts");
  const put = route.slice(route.indexOf("export async function PUT"));
  assert.ok(put.indexOf("assertStoreOwnerOrAdmin") > -1 && put.indexOf("assertStoreOwnerOrAdmin") < put.indexOf(".update("));
});

test("cart, checkout and the product hint have no hard-coded VAT words", () => {
  const cart = read("app/store/[subdomain]/cart/CartPageClient.tsx");
  const drawers = read("components/themes/shared/CartDrawer.tsx") + read("themes/beauty-klub/CartDrawer.tsx");
  assert.ok(!/>\s*(Including VAT|Inc\. VAT)\s*</.test(cart + drawers));
  assert.ok(cart.includes('vatNote(store?.branding, "cart")'));
  assert.ok(drawers.includes('vatNote(ctx?.store?.branding, "cart")') && drawers.includes('vatNote(store?.branding, "cart")'));
  const fields = read("components/dashboard/products/ProductFieldsCards.tsx");
  assert.ok(fields.includes("pricesIncludeVat ?"));
  assert.ok(!/Stored for your records\. Prices are shown including VAT\./.test(fields));
});

test("the store page reads branding so the setting reaches the cart and checkout", () => {
  assert.ok(/\bbranding\b/.test(read("lib/stores/publicStoreFields.ts")));
});

test("the VAT lines use the readable theme text mix, not a fixed grey", () => {
  for (const [file, id] of [
    ["app/store/[subdomain]/cart/CartPageClient.tsx", "cart-vat-note"],
    ["components/themes/shared/CartDrawer.tsx", "drawer-vat-note"],
    ["themes/beauty-klub/CartDrawer.tsx", "drawer-vat-note"],
  ]) {
    const lines = read(file).split(/\r?\n/);
    const at = lines.findIndex((l) => l.includes(`data-testid="${id}"`));
    assert.ok(at >= 0, `${file} has ${id}`);
    const block = lines.slice(at, at + 4).join("\n");
    assert.ok(/color-mix\(in[_ ]srgb,\s*var\(--pc-text\)[_ ]78%,\s*transparent\)/.test(block), file);
    assert.ok(!/text-gray-\d+/.test(block), file);
  }
});
