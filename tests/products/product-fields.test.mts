import test from "node:test";
import assert from "node:assert/strict";
import {
  PRODUCT_FIELD_DEFAULTS,
  buildSeoSnippet,
  isValidGtin,
  marginPercent,
  productFieldsSchema,
  toProductColumns,
} from "../../lib/products/productFields.ts";

const base = { ...PRODUCT_FIELD_DEFAULTS, price: 20 };

function issues(values: Record<string, unknown>) {
  const r = productFieldsSchema.safeParse({ ...base, ...values });
  return r.success ? [] : r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
}

test("GTIN check digits", () => {
  assert.equal(isValidGtin("5012345678900"), true); // EAN-13
  assert.equal(isValidGtin("5012345678901"), false);
  assert.equal(isValidGtin("96385074"), true); // EAN-8
  assert.equal(isValidGtin("036000291452"), true); // UPC-A
  assert.equal(isValidGtin("12345"), false);
  assert.equal(isValidGtin("50123456789OO"), false);
});

test("defaults are valid and reproduce today's behaviour", () => {
  assert.deepEqual(issues({}), []);
  assert.equal(PRODUCT_FIELD_DEFAULTS.status, "active");
  assert.equal(PRODUCT_FIELD_DEFAULTS.visibility, "visible");
  assert.equal(PRODUCT_FIELD_DEFAULTS.product_type, "physical");
  assert.equal(PRODUCT_FIELD_DEFAULTS.inventory_policy, "deny");
});

test("sale price must be below the price", () => {
  assert.match(issues({ sale_price: 25 }).join(), /sale_price/);
  assert.match(issues({ sale_price: 20 }).join(), /sale_price/);
  assert.deepEqual(issues({ sale_price: 15 }), []);
});

test("sale end must be after start", () => {
  assert.match(
    issues({ sale_price: 10, sale_starts_at: "2026-12-20T00:00", sale_ends_at: "2026-12-10T00:00" }).join(),
    /sale_ends_at/
  );
});

test("a sale schedule needs a sale price", () => {
  assert.match(issues({ sale_starts_at: "2026-12-10T00:00" }).join(), /sale_price/);
});

test("invalid barcode is rejected, blank is fine", () => {
  assert.match(issues({ barcode: "5012345678901" }).join(), /barcode/);
  assert.deepEqual(issues({ barcode: "" }), []);
});

test("handle is normalised; unusable handle rejected", () => {
  const r = productFieldsSchema.parse({ ...base, handle: " Petal Milk Serum " });
  assert.equal(r.handle, "petal-milk-serum");
  assert.match(issues({ handle: "---" }).join(), /handle/);
});

test("tags are trimmed, de-duplicated, empty dropped", () => {
  const r = productFieldsSchema.parse({ ...base, tags: [" Serum", "serum", "", "Gift "] });
  assert.deepEqual(r.tags, ["Serum", "Gift"]);
});

test("negative low-stock threshold or cost rejected", () => {
  assert.match(issues({ low_stock_threshold: -1 }).join(), /low_stock_threshold/);
  assert.match(issues({ cost_per_item: -1 }).join(), /cost_per_item/);
});

test("toProductColumns: digital products never require shipping; cost is not a product column", () => {
  const cols = toProductColumns(productFieldsSchema.parse({ ...base, product_type: "digital", cost_per_item: 5 }));
  assert.equal(cols.requires_shipping, false);
  assert.equal("cost_per_item" in cols, false);
  assert.equal(cols.status, "active");
  assert.equal(cols.active, true);
});

test("toProductColumns: empty strings become null and datetimes are ISO", () => {
  const cols = toProductColumns(
    productFieldsSchema.parse({ ...base, sku: "", brand: " ", sale_price: 10, sale_starts_at: "2026-12-10T09:00:00Z" })
  );
  assert.equal(cols.sku, null);
  assert.equal(cols.brand, null);
  assert.equal(cols.sale_starts_at, "2026-12-10T09:00:00.000Z");
});

test("margin", () => {
  assert.equal(marginPercent(40, 10), 75);
  assert.equal(marginPercent(0, 10), null);
  assert.equal(marginPercent(40, null), null);
});

test("SEO snippet falls back to name and description, flags long text", () => {
  const s = buildSeoSnippet({ name: "Petal Milk Serum", storeOrigin: "https://rose.pixeocommerce.com", handle: "petal-milk-serum" });
  assert.equal(s.title, "Petal Milk Serum");
  assert.equal(s.url, "https://rose.pixeocommerce.com/product/petal-milk-serum");
  assert.equal(s.titleTooLong, false);

  const long = buildSeoSnippet({
    name: "X",
    description: "<p>" + "word ".repeat(60) + "</p>",
    storeOrigin: "https://a.b",
    handle: "x",
  });
  assert.equal(long.description.length <= 160, true);
  assert.equal(long.description.includes("<"), false);
  assert.equal(long.descriptionTooLong, true);

  const custom = buildSeoSnippet({ name: "X", metaTitle: "T".repeat(61), storeOrigin: "https://a.b", handle: "x" });
  assert.equal(custom.titleTooLong, true);
});

test("fromProductRow round-trips through the schema", async () => {
  const { fromProductRow } = await import("../../lib/products/productFields.ts");
  const row = { price: 40, status: "draft", visibility: "catalog_hidden", sale_price: 30, sale_starts_at: "2026-12-10T09:30:00.000Z", sale_ends_at: null, tags: ["a"], track_inventory: true };
  const parsed = productFieldsSchema.parse(fromProductRow(row, 12));
  assert.equal(parsed.sale_starts_at, "2026-12-10T09:30:00.000Z");
  assert.equal(parsed.cost_per_item, 12);
  assert.equal(parsed.status, "draft");
});
