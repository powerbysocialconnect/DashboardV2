import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { parseStoreImportCsv, resolveWixImageUrl } from "../lib/imports/parsers";
import { extractCsvHeaders, guessGenericMapping } from "../lib/imports/columnMatcher";
import { sanitizeImportHtml, stripCsvFormulaInjection } from "../lib/imports/csv";
import {
  assertSafePublicUrl,
  isPrivateOrReservedIp,
  normalizeShopifyProductsJson,
  normalizeWooStoreApiProducts,
  readResponseBufferWithLimit,
} from "../lib/imports/linkFetcher";
import {
  buildImportProductInsertFields,
  buildImportProductUpdateFields,
  buildPlanCapCheck,
  readFailedPhotosFromSummary,
  runStoreImportStep,
  undoStoreImport,
} from "../lib/imports/importRunner";
import { isSafeStoreRedirectTarget, lookupStoreRedirect } from "../lib/imports/resolveStoreRedirect";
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
  assert.equal(candle.variants[0].price, 21.6); // 10% off 24.00
  assert.equal(candle.variants[0].compareAtPrice, 24);
  assert.equal(candle.variants[0].salePrice, 21.6);
  assert.equal(candle.variants[1].price, 32.4); // 10% off 36.00
  assert.equal(candle.variants[1].compareAtPrice, 36);
  assert.equal(candle.variants[1].salePrice, 32.4);

  const diffuser = bundle.products[1];
  assert.equal(diffuser.price, 27); // 32 - 5
  assert.equal(diffuser.compareAtPrice, 32);

  assert.equal(
    resolveWixImageUrl("wix:image://v1/xyz~mv2.webp/photo.webp"),
    "https://static.wixstatic.com/media/xyz~mv2.webp"
  );
});

test("Wix CSV applies PERCENT and AMOUNT discounts to variants both with and without surcharge", () => {
  const csv = [
    "handleId,fieldType,name,price,surcharge,discountMode,discountValue,inventory,productOptionName1,productOptionDescription1",
    "pct-01,Product,Linen Throw,20.00,,PERCENT,10,In Stock,Size,Standard;King",
    "pct-01,Variant,,,0, , ,5,,Standard",
    "pct-01,Variant,,,10.00, , ,3,,King",
    "amt-01,Product,Ceramic Vase,30.00,,AMOUNT,5,In Stock,Size,Small;Tall",
    "amt-01,Variant,,,0, , ,8,,Small",
    "amt-01,Variant,,,12.00, , ,4,,Tall",
    "amt-02,Product,Pocket Soap,4.00,,AMOUNT,10,In Stock,Size,Single",
    "amt-02,Variant,,,0, , ,2,,Single",
  ].join("\n");

  const bundle = parseStoreImportCsv(csv, { forceSource: "wix" });
  assert.equal(bundle.products.length, 3);

  const pctProd = bundle.products[0];
  assert.equal(pctProd.price, 18);
  assert.equal(pctProd.compareAtPrice, 20);
  assert.equal(pctProd.variants[0].price, 18);
  assert.equal(pctProd.variants[0].compareAtPrice, 20);
  assert.equal(pctProd.variants[0].salePrice, 18);
  assert.equal(pctProd.variants[1].price, 27); // (20 + 10) * 0.9
  assert.equal(pctProd.variants[1].compareAtPrice, 30);
  assert.equal(pctProd.variants[1].salePrice, 27);

  const amtProd = bundle.products[1];
  assert.equal(amtProd.price, 25);
  assert.equal(amtProd.compareAtPrice, 30);
  assert.equal(amtProd.variants[0].price, 25); // 30 + 0 - 5
  assert.equal(amtProd.variants[0].compareAtPrice, 30);
  assert.equal(amtProd.variants[0].salePrice, 25);
  assert.equal(amtProd.variants[1].price, 37); // (30 + 12) - 5
  assert.equal(amtProd.variants[1].compareAtPrice, 42);
  assert.equal(amtProd.variants[1].salePrice, 37);

  const clamped = bundle.products[2];
  assert.equal(clamped.price, 0);
  assert.equal(clamped.compareAtPrice, 4);
  assert.equal(clamped.variants[0].price, 0);
  assert.equal(clamped.variants[0].compareAtPrice, 4);
});

test("Spreadsheet column matcher extracts headers, guesses columns, and respects custom mapping", () => {
  const csv = [
    "Item Title,Cost,Markdown,Photo,Dept",
    "Velvet Cushion,45.00,35.00,https://example.com/cushion.jpg,Living",
  ].join("\n");

  const headers = extractCsvHeaders(csv);
  assert.deepEqual(headers, ["Item Title", "Cost", "Markdown", "Photo", "Dept"]);

  const guessed = guessGenericMapping(headers);
  assert.equal(guessed.imageUrl, "Photo");
  assert.equal(guessed.name, undefined);

  const bundle = parseStoreImportCsv(csv, {
    forceSource: "csv",
    columnMapping: {
      name: "Item Title",
      price: "Cost",
      salePrice: "Markdown",
      imageUrl: "Photo",
      category: "Dept",
    },
  });
  assert.equal(bundle.products.length, 1);
  assert.equal(bundle.products[0].name, "Velvet Cushion");
  assert.equal(bundle.products[0].price, 35);
  assert.equal(bundle.products[0].compareAtPrice, 45);
  assert.deepEqual(bundle.products[0].categories, ["Living"]);
});

test("Generic CSV rejects missing name or price column on the server", () => {
  const unguessableCsv = [
    "Thing,What it costs,Blurb,Shelf,Picture",
    "Stone Mug,18.00,Handmade stoneware,Kitchen,https://example.com/mug.jpg",
  ].join("\n");

  assert.throws(
    () => parseStoreImportCsv(unguessableCsv, { forceSource: "csv" }),
    /Choose which column has the product name/
  );

  assert.throws(
    () =>
      parseStoreImportCsv(unguessableCsv, {
        forceSource: "csv",
        columnMapping: { name: "Thing" },
      }),
    /Choose which column has the price/
  );

  assert.throws(
    () =>
      parseStoreImportCsv("Name,Price\nStone Mug,18.00", {
        forceSource: "csv",
        columnMapping: { name: "Name", price: "" },
      }),
    /Choose which column has the price/
  );

  const mapped = parseStoreImportCsv(unguessableCsv, {
    forceSource: "csv",
    columnMapping: { name: "Thing", price: "What it costs", category: "Shelf" },
  });
  assert.equal(mapped.products.length, 1);
  assert.equal(mapped.products[0].name, "Stone Mug");
  assert.equal(mapped.products[0].price, 18);
});

test("readFailedPhotosFromSummary extracts persisted photo failure counts and product names", () => {
  assert.deepEqual(readFailedPhotosFromSummary(null), { failedPhotoCount: 0, failedPhotos: [] });
  const parsed = readFailedPhotosFromSummary({
    failedPhotoCount: 3,
    failedPhotos: [
      { productName: "Cedarwood Candle", count: 1 },
      { productName: "Linen Diffuser", count: 2 },
    ],
  });
  assert.equal(parsed.failedPhotoCount, 3);
  assert.equal(parsed.failedPhotos.length, 2);
  assert.equal(parsed.failedPhotos[0].productName, "Cedarwood Candle");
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

test("SSRF guard blocks localhost, private ranges, benchmarking/multicast IPs, and custom ports", async () => {
  await assert.rejects(() => assertSafePublicUrl("http://localhost:3000"));
  await assert.rejects(() => assertSafePublicUrl("http://127.0.0.1/products.json"));
  await assert.rejects(() => assertSafePublicUrl("http://169.254.169.254/latest/meta-data"));
  await assert.rejects(() => assertSafePublicUrl("http://192.168.1.10/"));
  await assert.rejects(() => assertSafePublicUrl("http://10.0.0.5/"));
  await assert.rejects(() => assertSafePublicUrl("http://198.18.0.1/"));
  await assert.rejects(() => assertSafePublicUrl("http://192.0.0.1/"));
  await assert.rejects(() => assertSafePublicUrl("http://224.0.0.1/"));
  await assert.rejects(() => assertSafePublicUrl("https://example.com:8443/products.json"));
  assert.equal(isPrivateOrReservedIp("198.19.255.1"), true);
  assert.equal(isPrivateOrReservedIp("240.0.0.1"), true);
  assert.equal(isPrivateOrReservedIp("93.184.216.34"), false);
});

test("readResponseBufferWithLimit aborts oversized streams even without Content-Length", async () => {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(60));
      controller.enqueue(new Uint8Array(60));
      controller.close();
    },
  });
  const res = new Response(stream);
  await assert.rejects(() => readResponseBufferWithLimit(res, 100), /exceeded maximum allowed size/);
});

test("buildImportProductUpdateFields never touches status, active, visibility, images, or variants", () => {
  const sample = {
    externalKey: "k1",
    name: "Updated Name",
    description: "<p>Desc</p>",
    handle: "updated-name",
    price: 19.99,
    stock: 5,
    tags: ["sale"],
    trackInventory: true,
    imageUrls: ["https://cdn.example.com/a.jpg"],
    categories: ["Home"],
    oldPaths: ["/products/old"],
    options: [{ name: "Size", values: ["S"] }],
    variants: [{ options: { Size: "S" }, price: 19.99, stock: 5 }],
  };

  const upd = buildImportProductUpdateFields(sample) as Record<string, unknown>;
  assert.equal(upd.name, "Updated Name");
  assert.equal("status" in upd, false);
  assert.equal("active" in upd, false);
  assert.equal("visibility" in upd, false);
  assert.equal("category_id" in upd, false);
  assert.equal("image_url" in upd, false);
  assert.equal("image_urls" in upd, false);
  assert.equal("variants" in upd, false);

  const ins = buildImportProductInsertFields(sample, ["cat-1"], ["https://img/1.jpg"], false);
  assert.equal(ins.status, "draft");
  assert.equal(ins.active, false);
  assert.deepEqual(ins.image_urls, ["https://img/1.jpg"]);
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
      if (table === "products" || table === "categories") {
        return {
          select: () => ({
            eq: () => ({
              eq: async () => ({ data: [{ id: `${table}-1` }], error: null }),
            }),
          }),
          delete: () => ({
            eq: () => ({
              eq: () => ({
                eq: async () => {
                  deletedTables.push(table);
                  return { error: null };
                },
              }),
            }),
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
    assert.equal(res.fullyUndone, true);
    assert.equal(res.removedProducts, 1);
    assert.equal(res.keptProductsWithOrders, 0);
    assert.equal(res.removedCategories, 1);
    assert.equal(res.removedRedirects, 1);
    assert.equal(res.removedImages, 1);
  }
  assert.deepEqual(deletedTables, ["products", "categories", "store_redirects"]);
  assert.deepEqual(removedStoragePaths, ["stores/store-1/imports/imp-1/abc.jpg"]);
  assert.equal(updatedStatus, "undone");
});

test("undoStoreImport keeps products with orders (FK 23503), preserves their images, and does not mark undone", async () => {
  let updatedStatus = "";
  let storageListCalled = false;

  const mockAdmin = {
    from: (table: string) => {
      if (table === "store_imports") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: { id: "imp-2", status: "completed" }, error: null }),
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
      if (table === "products") {
        return {
          select: () => ({
            eq: () => ({
              eq: async () => ({
                data: [{ id: "p-free" }, { id: "p-ord-1" }, { id: "p-ord-2" }],
                error: null,
              }),
            }),
          }),
          delete: () => ({
            eq: (_col: string, id: string) => ({
              eq: () => ({
                eq: async () => {
                  if (id.startsWith("p-ord")) {
                    return { error: { code: "23503", message: "violates foreign key constraint" } };
                  }
                  return { error: null };
                },
              }),
            }),
          }),
        };
      }
      if (table === "categories") {
        return {
          select: () => ({
            eq: () => ({
              eq: async () => ({ data: [], error: null }),
            }),
          }),
        };
      }
      return {
        delete: () => ({
          eq: () => ({
            eq: () => ({
              select: async () => ({ data: [], error: null }),
            }),
          }),
        }),
      };
    },
    storage: {
      from: () => ({
        list: async () => {
          storageListCalled = true;
          return { data: [], error: null };
        },
      }),
    },
  } as unknown as SupabaseClient;

  const res = await undoStoreImport(mockAdmin, { storeId: "store-1", importId: "imp-2" });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.fullyUndone, false);
    assert.equal(res.removedProducts, 1);
    assert.equal(res.keptProductsWithOrders, 2);
    assert.match(res.message, /2 products have orders and were kept/);
  }
  assert.equal(storageListCalled, false);
  assert.equal(updatedStatus, "");
});

test("runStoreImportStep returns 409 when another tab holds the running lock", async () => {
  const mockAdmin = {
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                id: "imp-lock",
                status: "running",
                duplicate_mode: "skip",
                publish_immediately: false,
                started_at: new Date().toISOString(),
              },
              error: null,
            }),
          }),
        }),
      }),
      update: () => ({
        eq: () => ({
          eq: () => ({
            or: () => ({
              select: () => ({
                maybeSingle: async () => ({ data: null, error: null }),
              }),
            }),
          }),
        }),
      }),
    }),
  } as unknown as SupabaseClient;

  const res = await runStoreImportStep(mockAdmin, {
    storeId: "store-1",
    importId: "imp-lock",
    isAdmin: false,
  });
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.status, 409);
    assert.match(res.error, /already running/);
  }
});

test("lookupStoreRedirect rejects protocol-relative, external, and backslash open-redirect targets", async () => {
  assert.equal(isSafeStoreRedirectTarget("/product/rose-serum"), true);
  assert.equal(isSafeStoreRedirectTarget("//evil.com/phish"), false);
  assert.equal(isSafeStoreRedirectTarget("https://evil.com/phish"), false);
  assert.equal(isSafeStoreRedirectTarget("/\\evil.com"), false);
  assert.equal(isSafeStoreRedirectTarget("javascript:alert(1)"), false);

  const makeClient = (toPath: string) =>
    ({
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { to_path: toPath }, error: null }),
            }),
          }),
        }),
      }),
    }) as unknown as SupabaseClient;

  assert.equal(await lookupStoreRedirect(makeClient("//evil.com"), "s1", "/products/old"), null);
  assert.equal(
    await lookupStoreRedirect(makeClient("https://evil.com"), "s1", "/products/old"),
    null
  );
  assert.equal(
    await lookupStoreRedirect(makeClient("/product/new-slug"), "s1", "/products/old"),
    "/product/new-slug"
  );
});
