import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getCardPrice, pickDefaultVariant, quickAddLine, resolvePrice, resolveCompareAtPrice } from "@/lib/commerce/productUtils";
import { getEffectivePrice } from "@/lib/commerce/pricing";

const read = (p: string) => readFileSync(p, "utf8");
const NOW = new Date("2026-06-15T12:00:00Z");
const running = { sale_price: 8, sale_starts_at: "2026-06-01T00:00:00Z", sale_ends_at: "2026-06-30T00:00:00Z" };

test("a running scheduled sale shows the sale price with the old price struck, like the checkout", () => {
  const p = { price: 10, compare_at_price: null, ...running };
  const card = getCardPrice(p, NOW);
  assert.deepEqual({ price: card.price, was: card.wasPrice, onSale: card.onSale }, { price: 8, was: 10, onSale: true });
  assert.equal(card.price, getEffectivePrice({ price: 10, ...running }, NOW).price);
});

test("after the sale ends the card shows the normal price (and the compare-at price if any)", () => {
  const after = new Date("2026-07-01T00:00:00Z");
  assert.deepEqual(getCardPrice({ price: 10, ...running }, after), { price: 10, wasPrice: null, onSale: false });
  const withCompare = getCardPrice({ price: 10, compare_at_price: 14, ...running }, after);
  assert.deepEqual({ price: withCompare.price, was: withCompare.wasPrice }, { price: 10, was: 14 });
  const before = new Date("2026-05-01T00:00:00Z");
  assert.equal(getCardPrice({ price: 10, ...running }, before).price, 10);
});

test("a plain compare-at sale (no schedule) still shows price with old price struck", () => {
  const card = getCardPrice({ price: 10, compare_at_price: 15 }, NOW);
  assert.deepEqual({ price: card.price, was: card.wasPrice }, { price: 10, was: 15 });
});

test("variant products price the same variant the product page opens on, including a variant sale price", () => {
  const product = {
    price: 20,
    sale_starts_at: running.sale_starts_at,
    sale_ends_at: running.sale_ends_at,
    product_variants: [
      { id: "a", active: true, is_default: false, stock: 5, price: 30, sale_price: null },
      { id: "b", active: true, is_default: true, stock: 5, price: 25, sale_price: 19 },
      { id: "c", active: false, is_default: false, stock: 5, price: 1 },
    ],
  };
  assert.equal(pickDefaultVariant(product).id, "b");
  const card = getCardPrice(product, NOW);
  assert.deepEqual({ price: card.price, was: card.wasPrice }, { price: 19, was: 25 });
  assert.equal(resolvePrice(product, pickDefaultVariant(product), NOW), card.price);
  assert.equal(resolveCompareAtPrice(product, pickDefaultVariant(product), NOW), card.wasPrice);
});

test("default variant rule: default in stock, any in stock, default, first", () => {
  const v = (id: string, extra: object) => ({ id, active: true, stock: 0, price: 1, ...extra });
  assert.equal(pickDefaultVariant({ product_variants: [v("a", { stock: 3 }), v("b", { is_default: true, stock: 1 })] }).id, "b");
  assert.equal(pickDefaultVariant({ product_variants: [v("a", {}), v("b", { stock: 2 })] }).id, "b");
  // a sold-out default never hides an option that is in stock
  assert.equal(pickDefaultVariant({ product_variants: [v("a", { is_default: true }), v("b", { stock: 2 })] }).id, "b");
  assert.equal(pickDefaultVariant({ product_variants: [v("a", { is_default: true }), v("b", {})] }).id, "a");
  assert.equal(pickDefaultVariant({ product_variants: [v("a", {}), v("b", {})] }).id, "a");
  assert.equal(pickDefaultVariant({ product_variants: [] }), null);
});

test("every product list shows the effective price, not the raw one", () => {
  const files = [
    "app/store/[subdomain]/collections/[collection]/page.tsx",
    "components/themes/shared/SearchOverlay.tsx",
    "themes/northform/sections/featured_products-editorial.tsx",
    "themes/beauty-klub/ProductCard.tsx",
    "themes/beauty-klub/SearchPanel.tsx",
    "components/themes/shared/CartDrawer.tsx",
    "app/store/[subdomain]/product/[id]/ProductDetailView.tsx",
  ];
  for (const f of files) {
    const src = read(f);
    assert.ok(src.includes("getCardPrice"), `${f} uses getCardPrice`);
    assert.ok(!/(formatPrice|formatCurrency)\((product|rel|upsell)\.price\b/.test(src), `${f} must not print the raw price`);
  }
  assert.ok(!/resolvePrice\(product\)/.test(read("themes/beauty-klub/ProductCard.tsx")));
  // the catalogue reads carry the variant sale price and default flag the rule needs
  for (const f of ["app/store/[subdomain]/collections/[collection]/page.tsx", "lib/storefront/resolveStoreConfig.ts"]) {
    assert.ok(/product_variants\(id, stock, active, is_default, price, compare_at_price, sale_price\)/.test(read(f)), f);
  }
});

test("quick add and the cart upsell send the variant the card shows, with its effective price", () => {
  const product = {
    id: "p1",
    name: "Serum",
    price: 20,
    sale_starts_at: running.sale_starts_at,
    sale_ends_at: running.sale_ends_at,
    product_variants: [
      { id: "v-small", sku: "S", active: true, is_default: true, stock: 5, price: 25, sale_price: 19 },
      { id: "v-large", sku: "L", active: true, stock: 5, price: 30 },
    ],
  };
  const line = quickAddLine(product, "img.png", NOW);
  assert.equal(line.variant_id, "v-small");
  assert.equal(line.id, "v-small");
  assert.equal(line.product_id, "p1");
  assert.equal(line.variant_name, "S");
  assert.equal(line.price, 19);
  // a product with no variants adds the product itself
  const plain = quickAddLine({ id: "p2", name: "Soap", price: 12 }, "", NOW);
  assert.deepEqual({ id: plain.id, v: plain.variant_id, price: plain.price }, { id: "p2", v: null, price: 12 });
  // every quick add goes through the helper; none builds a variant-less line by hand
  for (const f of ["themes/northform/sections/featured_products-editorial.tsx", "components/themes/shared/CartDrawer.tsx"]) {
    assert.ok(read(f).includes("quickAddLine("), f);
  }
  assert.ok(/getCardPrice\(pair\)/.test(read("themes/beauty-klub/CartDrawer.tsx")));
});

test("live search reads the variant id and default flag so it prices the same variant", () => {
  assert.ok(/product_variants\(id, price, stock, active, is_default, compare_at_price, sale_price, image_url/.test(read("lib/storefront/searchProducts.ts")));
  for (const f of ["app/store/[subdomain]/product/[id]/ProductDetailView.tsx", "themes/beauty-klub/ProductPage.tsx"]) {
    assert.ok(read(f).includes("pickDefaultVariant(product)"), `${f} opens on the shared pick`);
  }
});
