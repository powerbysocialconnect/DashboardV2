import test from "node:test";
import assert from "node:assert/strict";
import { isShowcaseOnlyRequest, sanitizePreviewParams } from "@/lib/themes/previewAccess";

test("isShowcaseOnlyRequest rejects ?showcase=1&store=x", () => {
  assert.equal(isShowcaseOnlyRequest({ showcase: "1" }), true);
  assert.equal(isShowcaseOnlyRequest({ showcase: "1", store: "" }), true);
  assert.equal(isShowcaseOnlyRequest({ showcase: "1", store: "x" }), false);
  assert.equal(isShowcaseOnlyRequest({}), false);
});

test("sanitizePreviewParams strips all URL overrides for non-admins", () => {
  const b64 = Buffer.from(JSON.stringify({ ctaHref: "javascript:alert(1)" })).toString("base64");
  const result = sanitizePreviewParams(
    { allowed: true, isAdmin: false },
    {
      tokens: b64,
      sections: b64,
      page: "product",
      products: "99",
      categories: "25",
      currency: "USD",
      logo: "1",
      product: "prod-1",
      siteMode: "1",
    }
  );

  assert.deepEqual(result, {
    productCount: 12,
    categoryCount: 4,
    currency: "GBP",
    showLogo: false,
    page: "home",
    tokenOverrides: {},
    urlSectionOverrides: {},
    productId: undefined,
    isSiteModePreview: false,
  });
});

test("sanitizePreviewParams preserves URL overrides for admins", () => {
  const b64 = Buffer.from(JSON.stringify({ hero: { heading: "Admin" } })).toString("base64");
  const result = sanitizePreviewParams(
    { allowed: true, isAdmin: true },
    {
      tokens: b64,
      sections: b64,
      page: "product",
      products: "6",
      categories: "2",
      currency: "USD",
      logo: "1",
      product: "prod-1",
      siteMode: "1",
    }
  );

  assert.equal(result.page, "product");
  assert.equal(result.productCount, 6);
  assert.equal(result.categoryCount, 2);
  assert.equal(result.currency, "USD");
  assert.equal(result.showLogo, true);
  assert.equal(result.productId, "prod-1");
  assert.equal(result.isSiteModePreview, true);
  assert.deepEqual(result.tokenOverrides, { hero: { heading: "Admin" } });
  assert.deepEqual(result.urlSectionOverrides, { hero: { heading: "Admin" } });
});
