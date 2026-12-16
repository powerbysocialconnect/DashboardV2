import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  addPickerId,
  addPickerIdsBulk,
  applyCategoryPickToTile,
  CATEGORY_EMPTY_WARNING,
  CATEGORY_HIDDEN_WARNING,
  CATEGORY_REMOVED_WARNING,
  PICK_CATEGORY_LABEL,
  PICK_PRODUCT_LABEL,
  PRODUCT_HIDDEN_WARNING,
  PRODUCT_REMOVED_WARNING,
  removePickerId,
  reorderPickerIds,
  resolveCategoryList,
  resolveCategoryTile,
  resolveCategoryTiles,
  resolvePickedProduct,
  resolvePickedProducts,
  selectCategoryGridItems,
  type PickerCategory,
  type PickerProductLike,
} from "../../lib/themes/catalogPicker";
import { reorderProductIds } from "../../lib/themes/productPickerOrder";
import { validateThemeConfig } from "../../lib/themes/validateThemeConfig";
import { buildDefaultThemeConfig } from "../../lib/themes/resolveThemeConfig";
import {
  createCategoryGridSection,
  createCategoryTileItemFields,
  createFeaturedProductsSection,
  createPromoTilesSection,
} from "../../lib/themes/sectionBuilders";
import { filterSectionFields } from "../../lib/themes/fieldFiltering";
import { circleItems } from "../../themes/beauty-klub/categoryCircles";
import {
  createPickerCategory,
  createPickerProduct,
  isValidPickerImageUrl,
  MAX_PICKER_IMAGE_URL_LENGTH,
  slugifyCategoryName,
} from "../../lib/themes/pickerCreate";
import { lookupPickerProducts } from "../../lib/themes/productPickerSearch";
import {
  countAllStorefrontCategoryProducts,
  prepareStorefrontCategories,
  tallyCategoryProductCounts,
} from "../../lib/storefront/categoryProductCounts";
import type { ThemeDefinition } from "../../lib/themes/types";

const CAT_ACTIVE: PickerCategory = {
  id: "cat-1",
  name: "Outerwear",
  slug: "outerwear",
  image_url: "https://cdn.example.com/outerwear.jpg",
  active: true,
  product_count: 5,
};

const CAT_NO_PHOTO: PickerCategory = {
  id: "cat-2",
  name: "Accessories",
  slug: "accessories",
  image_url: null,
  active: true,
  product_count: 2,
};

const CAT_DRAFT: PickerCategory = {
  id: "cat-draft",
  name: "Hidden Drop",
  slug: "hidden-drop",
  image_url: "https://cdn.example.com/draft.jpg",
  active: false,
  product_count: 3,
};

const CAT_EMPTY: PickerCategory = {
  id: "cat-empty",
  name: "Coming Soon",
  slug: "coming-soon",
  image_url: "https://cdn.example.com/soon.jpg",
  active: true,
  product_count: 0,
};

const CATEGORIES = [CAT_ACTIVE, CAT_NO_PHOTO, CAT_DRAFT, CAT_EMPTY];

const PROD_LIVE: PickerProductLike = {
  id: "prod-1",
  name: "Wool Coat",
  slug: "wool-coat",
  category_id: "cat-1",
  price: 120,
  image_urls: ["https://cdn.example.com/coat.jpg"],
  active: true,
  status: "active",
  stock: 8,
};

const PROD_ACC: PickerProductLike = {
  id: "prod-2",
  name: "Leather Belt",
  handle: "leather-belt",
  category_id: "cat-2",
  price: 45,
  image_urls: ["https://cdn.example.com/belt.jpg"],
  active: true,
  status: "active",
  stock: 4,
};

const PROD_SOLDOUT: PickerProductLike = {
  id: "prod-soldout",
  name: "Sold Out Scarf",
  category_id: "cat-2",
  price: 35,
  image_urls: [],
  active: true,
  status: "active",
  stock: 0,
};

const PROD_DRAFT: PickerProductLike = {
  id: "prod-draft",
  name: "Draft Jacket",
  category_id: "cat-1",
  price: 90,
  image_urls: [],
  active: false,
  status: "draft",
  stock: 5,
};

const PRODUCTS = [PROD_LIVE, PROD_ACC, PROD_SOLDOUT, PROD_DRAFT];

describe("picker list ordering & bulk helpers", () => {
  it("reorders ids by moving from -> to without mutating input", () => {
    const start = ["a", "b", "c", "d"];
    assert.deepEqual(reorderPickerIds(start, 3, 1), ["a", "d", "b", "c"]);
    assert.deepEqual(reorderPickerIds(start, 0, 2), ["b", "c", "a", "d"]);
    assert.deepEqual(reorderProductIds(start, 2, 0), ["c", "a", "b", "d"]);
    assert.deepEqual(start, ["a", "b", "c", "d"]);
  });

  it("enforces max cap on addPickerId and addPickerIdsBulk and dedupes", () => {
    assert.deepEqual(addPickerId(["a", "b"], "c", 2), ["a", "b"]);
    assert.deepEqual(addPickerId(["a"], "a", 5), ["a"]);
    assert.deepEqual(addPickerIdsBulk(["a"], ["a", "b", "c", "d"], 3), ["a", "b", "c"]);
    assert.deepEqual(removePickerId(["a", "b", "c"], "b"), ["a", "c"]);
  });
});

describe("resolveCategoryTile & resolveCategoryTiles", () => {
  const sample = {
    title: "Sample Outerwear",
    image: "/themes/demo/tile-1.jpg",
    link: "/collections/all",
  };

  it("fills title, photo and link from the picked live category", () => {
    const resolved = resolveCategoryTile({ categoryId: "cat-1" }, CATEGORIES, {
      isPreview: false,
      sample,
    });
    assert.ok(resolved);
    assert.equal(resolved.source, "category");
    assert.equal(resolved.title, "Outerwear");
    assert.equal(resolved.image, "https://cdn.example.com/outerwear.jpg");
    assert.equal(resolved.link, "/collections/outerwear");
    assert.equal(resolved.hasTitleOverride, false);
    assert.equal(resolved.hasImageOverride, false);
    assert.equal(resolved.editorNotice, null);
  });

  it("keeps custom title and photo as editable overrides", () => {
    const resolved = resolveCategoryTile(
      {
        categoryId: "cat-1",
        title: "Winter Coats",
        image: "https://cdn.example.com/custom.jpg",
      },
      CATEGORIES,
      { isPreview: false, sample }
    );
    assert.ok(resolved);
    assert.equal(resolved.title, "Winter Coats");
    assert.equal(resolved.image, "https://cdn.example.com/custom.jpg");
    assert.equal(resolved.link, "/collections/outerwear");
    assert.equal(resolved.hasTitleOverride, true);
    assert.equal(resolved.hasImageOverride, true);
  });

  it("falls back to first live product photo when the category has no photo", () => {
    const resolved = resolveCategoryTile({ categoryId: "cat-2" }, CATEGORIES, {
      isPreview: false,
      products: PRODUCTS,
    });
    assert.ok(resolved);
    assert.equal(resolved.image, "https://cdn.example.com/belt.jpg");
  });

  it("shows sample tile when nothing is picked, labelled 'Pick a category' in editor", () => {
    const live = resolveCategoryTile({ categoryId: "" }, CATEGORIES, {
      isPreview: false,
      sample,
    });
    assert.ok(live);
    assert.equal(live.source, "sample");
    assert.equal(live.title, "Sample Outerwear");
    assert.equal(live.editorNotice, null);

    const preview = resolveCategoryTile({ categoryId: "" }, CATEGORIES, {
      isPreview: true,
      sample,
    });
    assert.ok(preview);
    assert.equal(preview.source, "sample");
    assert.equal(preview.editorNotice, PICK_CATEGORY_LABEL);
  });

  it("keeps old saved URL tiles working with no data migration", () => {
    const legacy = resolveCategoryTile(
      {
        title: "Road Bikes",
        image: "https://cdn.example.com/bikes.jpg",
        link: "/collections/road-bikes",
      },
      CATEGORIES,
      { isPreview: false, sample }
    );
    assert.ok(legacy);
    assert.equal(legacy.source, "legacy");
    assert.equal(legacy.title, "Road Bikes");
    assert.equal(legacy.link, "/collections/road-bikes");
    assert.equal(legacy.editorNotice, null);
  });

  it("hides deleted, hidden, and empty picked categories on live store, and warns in editor", () => {
    // Deleted
    assert.equal(
      resolveCategoryTile({ categoryId: "cat-deleted" }, CATEGORIES, { isPreview: false, sample }),
      null
    );
    const deletedPreview = resolveCategoryTile({ categoryId: "cat-deleted" }, CATEGORIES, {
      isPreview: true,
      sample,
    });
    assert.ok(deletedPreview);
    assert.equal(deletedPreview.source, "missing");
    assert.equal(deletedPreview.editorNotice, CATEGORY_REMOVED_WARNING);

    // Hidden / draft
    assert.equal(
      resolveCategoryTile({ categoryId: "cat-draft" }, CATEGORIES, { isPreview: false, sample }),
      null
    );
    const draftPreview = resolveCategoryTile({ categoryId: "cat-draft" }, CATEGORIES, {
      isPreview: true,
      sample,
    });
    assert.equal(draftPreview?.editorNotice, CATEGORY_HIDDEN_WARNING);

    // Empty is hidden by default (without passing requireProducts)
    assert.equal(
      resolveCategoryTile({ categoryId: "cat-empty" }, CATEGORIES, {
        isPreview: false,
      }),
      null
    );
    const emptyPreview = resolveCategoryTile({ categoryId: "cat-empty" }, CATEGORIES, {
      isPreview: true,
    });
    assert.equal(emptyPreview?.editorNotice, CATEGORY_EMPTY_WARNING);

    // Explicit opt-out keeps empty category visible
    const optOut = resolveCategoryTile({ categoryId: "cat-empty" }, CATEGORIES, {
      isPreview: false,
      requireProducts: false,
    });
    assert.equal(optOut?.source, "category");
    assert.equal(optOut?.categoryId, "cat-empty");
  });

  it("filters removed tiles out of resolveCategoryTiles on live stores", () => {
    const liveList = resolveCategoryTiles(
      [{ categoryId: "cat-1" }, { categoryId: "cat-deleted" }, { categoryId: "cat-2" }],
      CATEGORIES,
      { isPreview: false, products: PRODUCTS }
    );
    assert.deepEqual(
      liveList.map((t) => t.categoryId),
      ["cat-1", "cat-2"]
    );
  });
});

describe("resolveCategoryList, resolvePickedProduct & resolvePickedProducts", () => {
  it("preserves picked order and skips deleted/draft categories on live store", () => {
    const res = resolveCategoryList(["cat-2", "cat-deleted", "cat-draft", "cat-1"], CATEGORIES, {
      isPreview: false,
    });
    assert.deepEqual(
      res.items.map((c) => c.id),
      ["cat-2", "cat-1"]
    );
    assert.deepEqual(res.missingIds, ["cat-deleted", "cat-draft"]);
    assert.equal(res.editorNotice, null);

    const previewRes = resolveCategoryList(["cat-deleted"], CATEGORIES, { isPreview: true });
    assert.equal(previewRes.editorNotice, CATEGORY_REMOVED_WARNING);
  });

  it("handles product_pick empty, live, draft, deleted, and hideSoldOut", () => {
    const empty = resolvePickedProduct("", PRODUCTS, { isPreview: true });
    assert.equal(empty.isSample, true);
    assert.equal(empty.editorNotice, PICK_PRODUCT_LABEL);

    const live = resolvePickedProduct("prod-1", PRODUCTS, { isPreview: false });
    assert.equal(live.product?.id, "prod-1");
    assert.equal(live.isMissing, false);

    const deletedLive = resolvePickedProduct("prod-gone", PRODUCTS, { isPreview: false });
    assert.equal(deletedLive.product, null);
    assert.equal(deletedLive.isMissing, true);
    assert.equal(deletedLive.editorNotice, null);

    const deletedPreview = resolvePickedProduct("prod-gone", PRODUCTS, { isPreview: true });
    assert.equal(deletedPreview.editorNotice, PRODUCT_REMOVED_WARNING);

    const draftPreview = resolvePickedProduct("prod-draft", PRODUCTS, { isPreview: true });
    assert.equal(draftPreview.product, null);
    assert.equal(draftPreview.editorNotice, PRODUCT_HIDDEN_WARNING);

    const soldOutHidden = resolvePickedProduct("prod-soldout", PRODUCTS, {
      isPreview: false,
      hideSoldOut: true,
    });
    assert.equal(soldOutHidden.product, null);
  });

  it("filters sold-out and removed items in resolvePickedProducts", () => {
    const res = resolvePickedProducts(
      ["prod-2", "prod-soldout", "prod-draft", "prod-1"],
      PRODUCTS,
      { isPreview: false, hideSoldOut: true }
    );
    assert.deepEqual(
      res.items.map((p) => p.id),
      ["prod-2", "prod-1"]
    );
    assert.deepEqual(res.missingIds, ["prod-draft"]);
  });
});

describe("schema validation for new picker field types", () => {
  const miniTheme: ThemeDefinition = {
    code: "test-pickers",
    name: "Test Pickers",
    version: 1,
    editableSections: [
      {
        id: "collections",
        type: "category_tiles",
        label: "Collections",
        fields: [
          { key: "featuredCat", label: "Featured category", type: "category_pick" },
          { key: "catList", label: "Category list", type: "category_list", maxItems: 3 },
          { key: "heroProduct", label: "Hero product", type: "product_pick" },
          {
            key: "tiles",
            label: "Tiles",
            type: "repeater",
            itemFields: createCategoryTileItemFields(),
          },
        ],
      },
    ],
  };

  it("accepts valid category_pick, category_list (deduped & capped), product_pick, and tile repeaters", () => {
    const result = validateThemeConfig(miniTheme, {
      tokens: {},
      sections: {
        collections: {
          featuredCat: "cat-1",
          catList: ["cat-1", "cat-2", "cat-1", "cat-3", "cat-4"],
          heroProduct: "prod-1",
          tiles: [{ categoryId: "cat-1", title: "Coats", image: "", link: "" }],
        },
      },
    });
    assert.equal(result.valid, true);
    assert.deepEqual(result.sanitized.sections.collections.catList, ["cat-1", "cat-2", "cat-3"]);
    assert.equal(result.sanitized.sections.collections.featuredCat, "cat-1");
    assert.equal(result.sanitized.sections.collections.heroProduct, "prod-1");
  });

  it("rejects non-string category_pick / product_pick and non-array category_list", () => {
    const result = validateThemeConfig(miniTheme, {
      tokens: {},
      sections: {
        collections: {
          featuredCat: 123,
          catList: "not-an-array",
          heroProduct: ["bad"],
        },
      },
    });
    assert.equal(result.valid, false);
    assert.equal(result.errors.length, 3);
  });
});

describe("pickerCreate validation helpers", () => {
  it("slugifies category names cleanly", () => {
    assert.equal(slugifyCategoryName("Summer Dresses & Tops!"), "summer-dresses-tops");
    assert.equal(slugifyCategoryName("   "), "category");
  });

  it("validates category and product inputs before touching DB", async () => {
    const noopClient = {} as never;
    const badCat = await createPickerCategory(noopClient, "store-1", { name: "   " });
    assert.equal(badCat.ok, false);
    assert.equal(badCat.status, 400);

    const badUrl = await createPickerCategory(noopClient, "store-1", {
      name: "Hats",
      imageUrl: "javascript:alert(1)",
    });
    assert.equal(badUrl.ok, false);
    assert.equal(badUrl.status, 400);

    const badProd = await createPickerProduct(noopClient, "store-1", {
      name: "Hat",
      price: -5,
    });
    assert.equal(badProd.ok, false);
    assert.equal(badProd.status, 400);
  });

  it("enforces https-only image URLs with length limit", async () => {
    assert.equal(isValidPickerImageUrl("https://cdn.example.com/photo.jpg"), true);
    assert.equal(isValidPickerImageUrl("http://cdn.example.com/photo.jpg"), false);
    assert.equal(isValidPickerImageUrl("/uploads/photo.jpg"), false);
    assert.equal(isValidPickerImageUrl("//cdn.example.com/photo.jpg"), false);
    assert.equal(isValidPickerImageUrl("javascript:alert(1)"), false);
    assert.equal(isValidPickerImageUrl("https://cdn.example.com/has space.jpg"), false);
    const tooLong = `https://cdn.example.com/${"a".repeat(MAX_PICKER_IMAGE_URL_LENGTH)}`;
    assert.equal(isValidPickerImageUrl(tooLong), false);

    const noopClient = {} as never;
    const httpRes = await createPickerCategory(noopClient, "store-1", {
      name: "Hats",
      imageUrl: "http://cdn.example.com/hat.jpg",
    });
    assert.equal(httpRes.ok, false);
    assert.equal(httpRes.status, 400);

    const longRes = await createPickerProduct(noopClient, "store-1", {
      name: "Hat",
      price: 15,
      imageUrl: tooLong,
    });
    assert.equal(longRes.ok, false);
    assert.equal(longRes.status, 400);
  });

  it("creates quick-create products as Draft with stock 0", async () => {
    let insertedRow: Record<string, unknown> | null = null;
    const mockAdmin = {
      from(table: string) {
        if (table === "stores") {
          return {
            select() {
              return {
                eq() {
                  return {
                    maybeSingle: async () => ({ data: null, error: null }),
                  };
                },
              };
            },
          };
        }
        if (table === "products") {
          return {
            insert(row: Record<string, unknown>) {
              insertedRow = row;
              return {
                select() {
                  return {
                    single: async () => ({
                      data: { id: "prod-new", ...row },
                      error: null,
                    }),
                  };
                },
              };
            },
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    } as never;

    const res = await createPickerProduct(mockAdmin, "store-1", {
      name: "Linen Shirt",
      price: 49,
      active: true,
    });
    assert.equal(res.ok, true);
    assert.ok(insertedRow);
    assert.equal((insertedRow as Record<string, unknown>).active, false);
    assert.equal((insertedRow as Record<string, unknown>).status, "draft");
    assert.equal((insertedRow as Record<string, unknown>).stock, 0);
    if (res.ok) {
      assert.equal(res.product.active, false);
      assert.equal(res.product.status, "draft");
      assert.equal(res.product.stock, 0);
    }
  });
});

describe("storefront hidden/empty categories, >200 cap, and category_grid source", () => {
  it("drops hidden categories and attaches product_count in prepareStorefrontCategories", () => {
    const counts = new Map([
      ["cat-1", 3],
      ["cat-draft", 5],
    ]);
    const result = prepareStorefrontCategories(
      [
        { id: "cat-1", name: "Outerwear", slug: "outerwear", active: true },
        { id: "cat-draft", name: "Hidden", slug: "hidden", active: false },
        { id: "cat-empty", name: "Empty", slug: "empty", active: null },
      ],
      counts
    );
    assert.deepEqual(
      result.map((c) => ({ id: c.id, active: c.active, product_count: c.product_count })),
      [
        { id: "cat-1", active: true, product_count: 3 },
        { id: "cat-empty", active: true, product_count: 0 },
      ]
    );
  });

  it("counts products across multiple pages above the 200 storefront cap and dedupes links", async () => {
    // Page 1: 1000 rows in cat-1; Page 2: 1 row (product #1001) in cat-old via both primary and join table
    const page1 = Array.from({ length: 1000 }, (_, i) => ({
      id: `p-${i}`,
      category_id: "cat-1",
      product_categories: [{ category_id: "cat-1" }],
    }));
    const page2 = [
      {
        id: "p-1000",
        category_id: "cat-old",
        product_categories: [{ category_id: "cat-old" }, { category_id: "cat-multi" }],
      },
    ];

    const mockSupabase = {
      from() {
        return {
          select() {
            return {
              eq() {
                return this;
              },
              order() {
                return this;
              },
              range: async (from: number) => ({
                data: from === 0 ? page1 : page2,
                error: null,
              }),
            };
          },
        };
      },
    } as never;

    const counts = await countAllStorefrontCategoryProducts(mockSupabase, "store-1");
    assert.ok(counts);
    assert.equal(counts.get("cat-1"), 1000);
    assert.equal(counts.get("cat-old"), 1);
    assert.equal(counts.get("cat-multi"), 1);

    // Also verify tallyCategoryProductCounts dedupes primary + join table
    const direct = tallyCategoryProductCounts(page2);
    assert.equal(direct.get("cat-old"), 1);
    assert.equal(direct.get("cat-multi"), 1);
  });

  it("category_grid ignores leftover categoryIds when source is 'all' and hides hidden/empty on live store", () => {
    const allLive = selectCategoryGridItems(
      { source: "all", categoryIds: ["cat-1"] },
      CATEGORIES,
      { isPreview: false, products: PRODUCTS }
    );
    assert.deepEqual(
      allLive.map((c) => c.id),
      ["cat-1", "cat-2"]
    );

    const manualLive = selectCategoryGridItems(
      { source: "manual", categoryIds: ["cat-2", "cat-empty", "cat-draft", "cat-1"] },
      CATEGORIES,
      { isPreview: false, products: PRODUCTS }
    );
    assert.deepEqual(
      manualLive.map((c) => c.id),
      ["cat-2", "cat-1"]
    );
  });

  it("defaults category_list to [] in buildDefaultThemeConfig", () => {
    const gridSection = createCategoryGridSection();
    const catIdsField = gridSection.fields.find((f) => f.key === "categoryIds");
    assert.ok(catIdsField);
    assert.equal(catIdsField.type, "category_list");
    assert.deepEqual(catIdsField.visibleWhen, { field: "source", equals: "manual" });

    const theme: ThemeDefinition = {
      code: "test-defaults",
      name: "Test Defaults",
      version: 1,
      editableSections: [gridSection],
    };
    const defaults = buildDefaultThemeConfig(theme);
    assert.deepEqual(defaults.sections.category_grid.categoryIds, []);

    const whenAll = filterSectionFields(gridSection.fields, { source: "all" }, "simple");
    assert.equal(
      whenAll.visible.some((f) => f.key === "categoryIds"),
      false
    );
    const whenManual = filterSectionFields(gridSection.fields, { source: "manual" }, "simple");
    assert.equal(
      whenManual.visible.some((f) => f.key === "categoryIds"),
      true
    );

    const validated = validateThemeConfig(theme, {
      tokens: {},
      sections: {
        category_grid: { source: "manual", categoryIds: ["cat-2"] },
      },
    });
    assert.equal(validated.valid, true);
    assert.deepEqual(validated.sanitized.sections.category_grid.categoryIds, ["cat-2"]);

    // Manual picks limit the grid in both editor preview and live store
    const gridSettings = validated.sanitized.sections.category_grid as Record<string, unknown>;
    const previewManual = selectCategoryGridItems(
      { source: gridSettings.source, categoryIds: gridSettings.categoryIds },
      CATEGORIES,
      { isPreview: true, products: PRODUCTS }
    );
    assert.deepEqual(
      previewManual.map((c) => c.id),
      ["cat-2"]
    );
    const liveManual = selectCategoryGridItems(
      { source: gridSettings.source, categoryIds: gridSettings.categoryIds },
      CATEGORIES,
      { isPreview: false, products: PRODUCTS }
    );
    assert.deepEqual(
      liveManual.map((c) => c.id),
      ["cat-2"]
    );
  });

  it("lookupPickerProducts category filter finds products linked via product_categories", async () => {
    const targetCat = "11111111-1111-4111-8111-111111111111";
    const otherCat = "22222222-2222-4222-8222-222222222222";
    const primaryRow = {
      id: "p-primary",
      name: "Primary Coat",
      category_id: targetCat,
      created_at: "2026-12-10T00:00:00Z",
      product_categories: [{ category_id: targetCat }],
    };
    const multiCatRow = {
      id: "p-multi",
      name: "Multi-Cat Jacket",
      category_id: otherCat,
      created_at: "2026-12-12T00:00:00Z",
      product_categories: [{ category_id: targetCat }],
    };

    const mockAdmin = {
      from() {
        let isInnerJoin = false;
        const builder = {
          select(cols: string) {
            isInnerJoin = cols.includes("product_categories!inner");
            return builder;
          },
          eq() {
            return builder;
          },
          ilike() {
            return builder;
          },
          order() {
            return builder;
          },
          limit: async () => ({
            data: isInnerJoin ? [primaryRow, multiCatRow] : [primaryRow],
            error: null,
          }),
        };
        return builder;
      },
    } as never;

    const results = (await lookupPickerProducts(mockAdmin, "store-1", {
      categoryId: targetCat,
      includeDrafts: true,
    })) as Array<{ id: string }>;

    assert.deepEqual(
      results.map((r) => r.id),
      ["p-multi", "p-primary"]
    );
  });

  it("shared shop builders expose category_pick, hideSoldOut, and promo tile categoryId", () => {
    const featured = createFeaturedProductsSection();
    assert.equal(featured.fields.find((f) => f.key === "categoryId")?.type, "category_pick");
    assert.equal(featured.fields.find((f) => f.key === "hideSoldOut")?.type, "boolean");

    const promo = createPromoTilesSection();
    const tilesField = promo.fields.find((f) => f.key === "tiles");
    assert.equal(tilesField?.itemFields?.find((f) => f.key === "categoryId")?.type, "category_pick");
  });

  it("beauty-klub circleItems resolves picked categories and hides hidden/empty on live store", () => {
    const customResolved = circleItems(
      "custom",
      [
        { categoryId: "cat-1", label: "", image: "", url: "" },
        { categoryId: "cat-draft", label: "", image: "", url: "" },
        { categoryId: "cat-empty", label: "", image: "", url: "" },
        { label: "Legacy Circle", image: "https://cdn.example.com/c.jpg", url: "/collections/all" },
      ],
      CATEGORIES,
      PRODUCTS,
      false
    );
    assert.deepEqual(
      customResolved.map((c) => ({ label: c.label, url: c.url })),
      [
        { label: "Outerwear", url: "/collections/outerwear" },
        { label: "Legacy Circle", url: "/collections/all" },
      ]
    );
  });

  it("applyCategoryPickToTile replaces untouched sample title/photo/link, keeps custom edits, and restores sample on clear only when untouched", () => {
    const sample = {
      title: "Brighten",
      image: "/images/sample-brighten.jpg",
      url: "/#new",
      categoryId: "",
    };
    const untouched = applyCategoryPickToTile(sample, "categoryId", CAT_ACTIVE.id, {
      sampleItem: sample,
      nextCategory: CAT_ACTIVE,
    });
    assert.equal(untouched.categoryId, CAT_ACTIVE.id);
    assert.equal(untouched.title, "");
    assert.equal(untouched.image, "");
    assert.deepEqual(untouched.url, {
      type: "category",
      id: CAT_ACTIVE.id,
      url: "/collections/outerwear",
      label: "Outerwear",
    });

    const resolvedUntouched = resolveCategoryTile(untouched, CATEGORIES, {
      isPreview: true,
      sample: { title: "Brighten", image: "/images/sample-brighten.jpg" },
      products: PRODUCTS,
    });
    assert.equal(resolvedUntouched?.title, "Outerwear");
    assert.equal(resolvedUntouched?.image, "https://cdn.example.com/outerwear.jpg");

    // Clearing the category when all fields are still untouched restores the sample values
    const clearedUntouched = applyCategoryPickToTile(untouched, "categoryId", "", {
      sampleItem: sample,
      prevCategory: CAT_ACTIVE,
    });
    assert.equal(clearedUntouched.categoryId, "");
    assert.equal(clearedUntouched.title, "Brighten");
    assert.equal(clearedUntouched.image, "/images/sample-brighten.jpg");
    assert.equal(clearedUntouched.url, "/#new");

    // Custom owner title, photo, and link are preserved on pick
    const customized = applyCategoryPickToTile(
      {
        title: "My Winter Picks",
        image: "https://cdn.example.com/my-custom.jpg",
        url: "/pages/winter-guide",
        categoryId: "",
      },
      "categoryId",
      CAT_ACTIVE.id,
      { sampleItem: sample, nextCategory: CAT_ACTIVE }
    );
    assert.equal(customized.title, "My Winter Picks");
    assert.equal(customized.image, "https://cdn.example.com/my-custom.jpg");
    assert.equal(customized.url, "/pages/winter-guide");

    // Clearing when ANY field was customized does NOT overwrite with sample
    const clearedCustom = applyCategoryPickToTile(
      { ...untouched, url: "/pages/winter-guide" },
      "categoryId",
      "",
      { sampleItem: sample, prevCategory: CAT_ACTIVE }
    );
    assert.equal(clearedCustom.categoryId, "");
    assert.equal(clearedCustom.url, "/pages/winter-guide");
    assert.equal(clearedCustom.title, "");

    // After reordering or deleting tiles, sample matching still works against any default item
    const sampleTwo = {
      title: "Hydrate",
      image: "/images/sample-hydrate.jpg",
      url: "/#hydrate",
      categoryId: "",
    };
    const reorderedPick = applyCategoryPickToTile(sampleTwo, "categoryId", CAT_ACTIVE.id, {
      sampleItem: sample, // positional default is now tile 0 ("Brighten"), not tile 1 ("Hydrate")
      sampleItems: [sample, sampleTwo],
      nextCategory: CAT_ACTIVE,
    });
    assert.equal(reorderedPick.title, "");
    assert.equal(reorderedPick.image, "");
    assert.deepEqual(reorderedPick.url, {
      type: "category",
      id: CAT_ACTIVE.id,
      url: "/collections/outerwear",
      label: "Outerwear",
    });

    // Clearing the reordered tile restores an unused sample ("Hydrate") instead of duplicating tile 1 ("Brighten")
    const reorderedClear = applyCategoryPickToTile(reorderedPick, "categoryId", "", {
      sampleItem: sample,
      sampleItems: [sample, sampleTwo],
      existingItems: [reorderedPick, sample],
      itemIndex: 0,
      prevCategory: CAT_ACTIVE,
    });
    assert.equal(reorderedClear.title, "Hydrate");
    assert.equal(reorderedClear.image, "/images/sample-hydrate.jpg");
    assert.equal(reorderedClear.url, "/#hydrate");
  });

  it("northform featured_products-editorial honours hideSoldOut using isProductSoldOut", () => {
    const src = fs.readFileSync(
      path.join(process.cwd(), "themes/northform/sections/featured_products-editorial.tsx"),
      "utf8"
    );
    assert.match(src, /settings\.hideSoldOut\s*===\s*true/);
    assert.match(src, /!isProductSoldOut\(/);
  });
});
