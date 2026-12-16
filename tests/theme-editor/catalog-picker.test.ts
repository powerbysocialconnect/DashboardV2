import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  addPickerId,
  addPickerIdsBulk,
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
  type PickerCategory,
  type PickerProductLike,
} from "../../lib/themes/catalogPicker";
import { reorderProductIds } from "../../lib/themes/productPickerOrder";
import { validateThemeConfig } from "../../lib/themes/validateThemeConfig";
import { createCategoryTileItemFields } from "../../lib/themes/sectionBuilders";
import { createPickerCategory, createPickerProduct, slugifyCategoryName } from "../../lib/themes/pickerCreate";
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

    // Empty when requireProducts is set
    assert.equal(
      resolveCategoryTile({ categoryId: "cat-empty" }, CATEGORIES, {
        isPreview: false,
        requireProducts: true,
      }),
      null
    );
    const emptyPreview = resolveCategoryTile({ categoryId: "cat-empty" }, CATEGORIES, {
      isPreview: true,
      requireProducts: true,
    });
    assert.equal(emptyPreview?.editorNotice, CATEGORY_EMPTY_WARNING);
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
});
