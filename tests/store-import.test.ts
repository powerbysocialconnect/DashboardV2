import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { parseStoreImportCsv, resolveWixImageUrl } from "../lib/imports/parsers";
import { sanitizeImportHtml, stripCsvFormulaInjection } from "../lib/imports/csv";
import {
  assertSafePublicUrl,
  normalizeShopifyProductsJson,
  normalizeWooStoreApiProducts,
} from "../lib/imports/linkFetcher";
import { buildPlanCapCheck, undoStoreImport } from "../lib/imports/importRunner";
import type { SupabaseClient } from "@supabase/supabase-js";

const FIXTURES_DIR = path.join(process.cwd(), "tests", "fixtures", "imports");

test("Shopify CSV fixture: auto-detects, groups multi-row variants, strips formula & XSS, logs broken row", () => {
  const csv = fs.readFileSync(path.join(FIXTURES_DIR, "shopify-sample.csv"), "utf8");
  const bundle = parseStoreImportCsv(csv);

  assert.equal(bundle.source, "shopify");
  assert.equal(bundle.products.length, 2);
  assert.equal(bundle.warnings.length, 1);

  const serum = bundle.products[0];
  assert.equal(serum.name, "SUM(A1) Rose Glow Serum");
  assert.equal(serum.description.includes("<script>"), false);
  assert.equal(serum.options.length, 2);
  assert.equal(serum.variants.length, 2);
  assert.equal(serum.variants[0].price, 28);
  assert.equal(serum.variants[0].compareAtPrice, 34);
  assert.equal(serum.variants[1].price, 42);
  assert.equal(serum.imageUrls.length, 2);
  assert.deepEqual(serum.oldPaths, ["/products/rose-glow-serum"]);
});

test("WooCommerce CSV fixture: auto-detects, links variable + variations, preserves category hierarchy", () => {
  const csv = fs.readFileSync(path.join(FIXTURES_DIR, "woocommerce-sample.csv"), "utf8");
  const bundle = parseStoreImportCsv(csv);

  assert.equal(bundle.source, "woocommerce");
  assert.equal(bundle.products.length, 2);

  const tee = bundle.products[0];
  assert.equal(tee.name, "Organic Cotton Tee");
  assert.deepEqual(tee.categories, ["Clothing > T-Shirts", "New In"]);
  assert.equal(tee.variants.length, 2);
  assert.equal(tee.variants[0].price, 24);
  assert.equal(tee.variants[0].compareAtPrice, 29);

  const cap = bundle.products[1];
  assert.equal(cap.name, "Formula Cap");
  assert.equal(cap.price, 14);
  assert.equal(cap.compareAtPrice, 18);
});

test("Wix CSV fixture: auto-detects, maps wix:image:// and bare ~mv2 filenames, calculates discounts", () => {
  const csv = fs.readFileSync(path.join(FIXTURES_DIR, "wix-sample.csv"), "utf8");
  const bundle = parseStoreImportCsv(csv);

  assert.equal(bundle.source, "wix");
  assert.equal(bundle.products.length, 2);

  const candle = bundle.products[0];
  assert.equal(candle.name, "Cedarwood Candle");
  assert.equal(candle.price, 21.6); // 10% off 24.00
  assert.equal(candle.compareAtPrice, 24);
  assert.deepEqual(candle.imageUrls, [
    "https://static.wixstatic.com/media/abc123~mv2.jpg",
    "https://static.wixstatic.com/media/def456~mv2.png",
  ]);
  assert.equal(candle.variants.length, 2);

  const diffuser = bundle.products[1];
  assert.equal(diffuser.price, 27); // 32 - 5
  assert.equal(diffuser.compareAtPrice, 32);

  assert.equal(
    resolveWixImageUrl("wix:image://v1/xyz~mv2.webp/photo.webp"),
    "https://static.wixstatic.com/media/xyz~mv2.webp"
  );
});

test("CSV security helpers strip formula prefixes and dangerous HTML", () => {
  assert.equal(stripCsvFormulaInjection("=CMD|' /C calc'!A0"), "CMD|' /C calc'!A0");
  assert.equal(stripCsvFormulaInjection("@HYPERLINK(1)"), "HYPERLINK(1)");
  assert.equal(stripCsvFormulaInjection("-5.00"), "-5.00");
  assert.equal(
    sanitizeImportHtml('<p onclick="evil()">Hi</p><iframe src="x"></iframe>'),
    "<p>Hi</p>"
  );
});

test("Link normalizers handle Shopify products.json and WooCommerce minor-unit prices", () => {
  const shopify = normalizeShopifyProductsJson([
    {
      id: 1,
      title: "Silk Mask",
      handle: "silk-mask",
      body_html: "<p>Soft silk</p>",
      vendor: "Atelier",
      product_type: "Sleep",
      tags: ["silk", "gift"],
      images: [{ src: "https://cdn.shopify.com/mask.jpg" }],
      options: [{ name: "Colour", values: ["Ivory"] }],
      variants: [{ sku: "SM-1", price: "35.00", compare_at_price: "45.00", available: true, option1: "Ivory" }],
    },
  ]);
  assert.equal(shopify.products.length, 1);
  assert.equal(shopify.products[0].trackInventory, false);
  assert.equal(shopify.products[0].price, 35);
  assert.equal(shopify.products[0].compareAtPrice, 45);

  const woo = normalizeWooStoreApiProducts([
    {
      id: 9,
      name: "Clay Mug",
      slug: "clay-mug",
      sku: "MUG-1",
      prices: {
        price: "1650",
        regular_price: "2000",
        sale_price: "1650",
        currency_code: "GBP",
        currency_minor_unit: 2,
      },
      is_in_stock: true,
    },
  ]);
  assert.equal(woo.products[0].price, 16.5);
  assert.equal(woo.products[0].compareAtPrice, 20);
  assert.equal(woo.sourceCurrency, "GBP");
});

test("SSRF guard blocks localhost, loopback, private RFC1918, and cloud metadata IPs", async () => {
  await assert.rejects(() => assertSafePublicUrl("http://localhost:3000"));
  await assert.rejects(() => assertSafePublicUrl("http://127.0.0.1/products.json"));
  await assert.rejects(() => assertSafePublicUrl("http://169.254.169.254/latest/meta-data"));
  await assert.rejects(() => assertSafePublicUrl("http://192.168.1.10/"));
  await assert.rejects(() => assertSafePublicUrl("http://10.0.0.5/"));
});

test("Check step plan cap reports remaining slots clearly", () => {
  const capped = buildPlanCapCheck({
    maxProducts: 50,
    currentProducts: 35,
    incomingProducts: 40,
  });
  assert.equal(capped.exceedsCap, true);
  assert.equal(capped.remainingSlots, 15);
  assert.match(capped.message || "", /Import the first 15/);

  const unlimited = buildPlanCapCheck({
    maxProducts: null,
    currentProducts: 500,
    incomingProducts: 200,
  });
  assert.equal(unlimited.exceedsCap, false);
  assert.equal(unlimited.message, null);
});

test("undoStoreImport deletes only import_id-tagged entities and uploaded storage images", async () => {
  const deletedTables: string[] = [];
  let removedStoragePaths: string[] = [];
  let updatedStatus = "";

  const mockAdmin = {
    from: (table: string) => {
      if (table === "store_imports") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: { id: "imp-1", status: "completed" }, error: null }),
              }),
            }),
          }),
          update: (patch: { status: string }) => ({
            eq: async () => {
              updatedStatus = patch.status;
              return { error: null };
            },
          }),
        };
      }
      return {
        delete: () => ({
          eq: () => ({
            eq: () => ({
              select: async () => {
                deletedTables.push(table);
                return { data: [{ id: `${table}-1` }], error: null };
              },
            }),
          }),
        }),
      };
    },
    storage: {
      from: () => ({
        list: async () => ({ data: [{ name: "abc.jpg" }], error: null }),
        remove: async (paths: string[]) => {
          removedStoragePaths = paths;
          return { error: null };
        },
      }),
    },
  } as unknown as SupabaseClient;

  const res = await undoStoreImport(mockAdmin, { storeId: "store-1", importId: "imp-1" });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.removedProducts, 1);
    assert.equal(res.removedCategories, 1);
    assert.equal(res.removedRedirects, 1);
    assert.equal(res.removedImages, 1);
  }
  assert.deepEqual(deletedTables, ["products", "categories", "store_redirects"]);
  assert.deepEqual(removedStoragePaths, ["stores/store-1/imports/imp-1/abc.jpg"]);
  assert.equal(updatedStatus, "undone");
});
