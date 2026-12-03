import test from "node:test";
import assert from "node:assert/strict";
import { normalizeHeadlessVariants, pruneOptionGroups } from "../../lib/headless/variants.ts";
import { buildHeadlessCorsHeaders, slugifyProductName } from "../../lib/headless/utils.ts";
import { createPixeoClient } from "../../packages/pixeo-theme-sdk/src/client/index.ts";

test("A1: normalizeHeadlessVariants populates option_values.colour for Black/Brown variants", () => {
  const optionGroups = [
    {
      id: "group-colour",
      name: "Colour",
      position: 0,
      product_option_values: [
        { id: "val-black", value: "Black" },
        { id: "val-brown", value: "Brown" },
        { id: "val-unused", value: "Green" },
      ],
    },
  ];

  const rawVariants = [
    {
      id: "var-black",
      sku: "BODY-BLK",
      price: 45,
      compare_at_price: null,
      stock: 5,
      image_url: "https://example.com/black.jpg",
      active: true,
      is_default: true,
      product_variant_options: [
        {
          option_value_id: "val-black",
          product_option_values: {
            id: "val-black",
            value: "Black",
            option_group_id: "group-colour",
          },
        },
      ],
    },
    {
      id: "var-brown",
      sku: "BODY-BRN",
      price: 45,
      compare_at_price: null,
      stock: 0,
      image_url: "https://example.com/brown.jpg",
      active: true,
      is_default: false,
      product_variant_options: [
        {
          option_value_id: "val-brown",
          product_option_values: {
            id: "val-brown",
            value: "Brown",
            option_group_id: "group-colour",
          },
        },
      ],
    },
  ];

  const variants = normalizeHeadlessVariants(rawVariants, optionGroups, 45, null);
  assert.equal(variants.length, 2);
  assert.equal(variants[0].option_values.colour, "Black");
  assert.equal(variants[0].option_values.Colour, "Black");
  assert.equal(variants[0].stock, 5);
  assert.equal(variants[1].option_values.colour, "Brown");
  assert.equal(variants[1].stock, 0);

  const pruned = pruneOptionGroups(optionGroups, rawVariants);
  assert.equal(pruned.length, 1);
  assert.deepEqual(
    pruned[0].product_option_values?.map((v) => v.value),
    ["Black", "Brown"]
  );
});

test("A2: slugifyProductName produces clean URL slugs", () => {
  assert.equal(slugifyProductName("Test Bodysuit"), "test-bodysuit");
  assert.equal(slugifyProductName("  Silk & Lace Dress! "), "silk-lace-dress");
});

test("A5: buildHeadlessCorsHeaders allows only store custom_storefront_url, never *", () => {
  const allowedReq = new Request("https://api.example.com", {
    headers: { origin: "https://shop.customdomain.com" },
  });
  const allowedHeaders = buildHeadlessCorsHeaders(allowedReq, "https://shop.customdomain.com/path");
  assert.equal(allowedHeaders["Access-Control-Allow-Origin"], "https://shop.customdomain.com");
  assert.notEqual(allowedHeaders["Access-Control-Allow-Origin"], "*");

  const evilReq = new Request("https://api.example.com", {
    headers: { origin: "https://evil.com" },
  });
  const evilHeaders = buildHeadlessCorsHeaders(evilReq, "https://shop.customdomain.com");
  assert.equal(evilHeaders["Access-Control-Allow-Origin"], undefined);

  const noStoreUrlHeaders = buildHeadlessCorsHeaders(allowedReq, null);
  assert.equal(noStoreUrlHeaders["Access-Control-Allow-Origin"], undefined);
});

test("A4: createPixeoClient calls expected headless endpoints", async () => {
  const calls: Array<{ url: string; method: string }> = [];
  const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), method: init?.method || "GET" });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }) as typeof fetch;

  const client = createPixeoClient({
    apiUrl: "https://shopi.example.com/",
    storeId: "store-123",
    fetch: mockFetch,
  });

  await client.getStore();
  await client.getProducts({ includeVariants: true, sort: "price_asc", page: 2, limit: 10 });
  await client.getProduct("test-bodysuit");
  await client.getCategories();
  await client.getPages();
  await client.getShippingMethods();
  await client.validateDiscount("SAVE10");
  await client.createCheckout({
    items: [{ productId: "p1", variantId: "v1", quantity: 1 }],
  });

  assert.deepEqual(calls, [
    { url: "https://shopi.example.com/api/headless/stores/store-123", method: "GET" },
    {
      url: "https://shopi.example.com/api/headless/stores/store-123/products?sort=price_asc&page=2&limit=10&include=variants",
      method: "GET",
    },
    {
      url: "https://shopi.example.com/api/headless/stores/store-123/products/test-bodysuit",
      method: "GET",
    },
    { url: "https://shopi.example.com/api/headless/stores/store-123/categories", method: "GET" },
    { url: "https://shopi.example.com/api/headless/stores/store-123/pages", method: "GET" },
    {
      url: "https://shopi.example.com/api/headless/stores/store-123/shipping-methods",
      method: "GET",
    },
    {
      url: "https://shopi.example.com/api/headless/stores/store-123/discounts/validate?code=SAVE10",
      method: "GET",
    },
    { url: "https://shopi.example.com/api/headless/stores/store-123/checkout", method: "POST" },
  ]);
});
