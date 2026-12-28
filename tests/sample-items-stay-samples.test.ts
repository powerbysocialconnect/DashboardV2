/**
 * A sample stays a sample when it is opened and saved without a change, and becomes the owner's own with any real
 * edit. Uses the rows the seeder really writes and what the real forms really send, for every theme.
 */
import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { getAllThemes } from "../lib/themes/registry";
import { claimSampleProduct, SAMPLE_CLAIM_QUOTA_MESSAGE, shouldClearDemoFlag } from "../lib/commerce/demoGuard";
import { stallItemFormFromSaved, stallItemPayload, type StallItemFormValues } from "../lib/stalls/itemForm";
import { buildStallCategoryTree } from "../lib/stalls/categories";
import { getStallPlanLimits } from "../lib/stalls/plans";
import { importUpdateForRow } from "../lib/imports/importRunner";
import { loadVariantsState } from "../components/dashboard/products/variantsData";
import { EMPTY_PRODUCT_TABS } from "../components/dashboard/products/productTabsData";
import { validateProductFields } from "../components/dashboard/products/ProductFieldsCards";
import { validateProductShipping } from "../components/dashboard/products/ProductFieldsCards";
import {
  NOTHING_RELATED,
  productColumnsFromForm,
  productFormFromRow,
  productImageUrl,
  productWasChanged,
  relatedToProduct,
} from "../components/dashboard/products/productRelated";
import { seededStore, SEED_STORE } from "./helpers-seed-db";

type Row = Record<string, any>;
let access: Row = {};
mock.module("@/lib/themes/themeEditorAccess", { namedExports: { assertStoreOwnerOrAdmin: async () => access } });
mock.module("@/lib/custom-storefront/server", {
  namedExports: {
    assertContentAccess: async () => ({ ok: true, admin: access.admin, schema: { key: "test" } }),
    loadGlobalContent: async () => ({}),
    validationContext: () => ({}),
  },
});
mock.module("@/lib/custom-storefront/validate", { namedExports: { validateContent: (_s: unknown, _l: unknown, content: unknown) => ({ ok: true, content }) } });
const stallItems = await import("../app/api/dashboard/stores/[id]/stall-items/route");
const customContent = await import("../app/api/dashboard/stores/[id]/products/[productId]/custom-content/route");

const themes = getAllThemes().filter((t) => t.code !== "la-famous-boutique" && t.code !== "shop-base");
const stallThemes = themes.filter((t: any) => t.stallSample);
const PLANS = ["stall-basic", "stall-plus", "stall-pro"];

async function openStall(code: string, plan: string) {
  const db = await seededStore(code, {
    stores: [{ id: SEED_STORE, owner_id: "owner", name: "My stall", subdomain: "mine", lane: "stall", branding: { kind: "stall" }, current_plan_name: plan }],
  });
  access = { admin: db.admin, user: { id: "owner" }, memberRole: "owner", setupRequest: null, logSaved: (r: Response) => r };
  const categories = db.tables.categories ?? [];
  const context = { limits: getStallPlanLimits(plan), categoryTree: buildStallCategoryTree(categories as any), categories: categories.map((c) => c.name) };
  return { db, context };
}
const saveStallItem = async (body: unknown) => {
  const res = await stallItems.PATCH(
    new NextRequest("http://localhost/api", { method: "PATCH", body: JSON.stringify(body) }),
    { params: Promise.resolve({ id: SEED_STORE }) }
  );
  return { status: res!.status, body: (await res!.json()) as Row };
};
const withoutDates = ({ updated_at: _u, ...row }: Row) => row;

test("every stall theme, every plan: opening and saving a sample changes nothing about it", async () => {
  let saved = 0;
  const wrong: string[] = [];
  for (const theme of stallThemes) {
    for (const plan of PLANS) {
      const { db, context } = await openStall(theme.code, plan);
      for (const row of db.products()) {
        const before = structuredClone(row);
        const form = stallItemFormFromSaved(row as any, context.categoryTree);
        const result = await saveStallItem(stallItemPayload(form, "active", { item: row as any, ...context }));
        const after = db.products().find((p) => p.id === row.id)!;
        saved++;
        if (result.status !== 200) wrong.push(`${theme.code} ${plan} ${row.name}: ${result.body.error}`);
        // A plan without pins takes the pin off. That is where an item shows, not what it is.
        else try {
          assert.deepEqual(withoutDates({ ...after, pinned: before.pinned }), withoutDates(before));
        } catch {
          wrong.push(`${theme.code} ${plan} ${row.name}: changed`);
        }
      }
    }
  }
  assert.ok(stallThemes.length >= 10 && saved >= 60 * PLANS.length, `${stallThemes.length} themes, ${saved} saves`);
  assert.deepEqual(wrong, []);
});

/** One thing changed in the form, as a seller would. */
const STALL_EDITS: Record<string, (f: StallItemFormValues) => Partial<StallItemFormValues> | null> = {
  title: (f) => ({ title: `${f.title} 2` }),
  price: (f) => ({ price: String(Number(f.price) + 1) }),
  "compare-at price": (f) => ({ was: String(Number(f.price) + 9), now: f.price }),
  description: () => ({ description: "My own words" }),
  "care notes": () => ({ careNotes: "Hand wash only" }),
  facts: (f) => ({ facts: { ...f.facts, Brand: "My brand" } }),
  offers: (f) => ({ acceptOffers: !f.acceptOffers }),
  condition: (f) => ({ condition: f.condition === "Good" ? "Very good" : "Good" }),
  size: (f) => (f.multi ? null : { size: "XXL tall" }),
  postage: (f) => ({ postage: String(Number(f.postage) + 1) }),
  "postage service": () => ({ postageService: "My courier" }),
  "free postage": (f) => ({ freePostage: !f.freePostage }),
  quantity: (f) => (f.multi ? null : { oneOfOne: false, quantity: String(Number(f.quantity) + 3) }),
  photos: (f) => ({ photos: f.photos.length > 1 ? [...f.photos].reverse() : ["/themes/my-photo.webp"] }),
  category: () => ({ category: "__new__", newCategory: "My own shelf" }),
  "variant stock": (f) => (f.multi ? { variants: { ...f.variants, rows: f.variants.rows.map((r, i) => (i ? r : { ...r, stock: Number(r.stock ?? 0) + 2 })) } } : null),
  "variant price": (f) => (f.multi ? { variants: { ...f.variants, rows: f.variants.rows.map((r, i) => ({ ...r, stock: r.stock ?? 1, price: i ? r.price : 77 })) } } : null),
  "options removed": (f) => (f.multi ? { multi: false } : null),
};

test("every stall theme: any one edit makes a sample the seller's own", async () => {
  const wrong: string[] = [];
  const done: Record<string, number> = {};
  for (const theme of stallThemes) {
    const { db, context } = await openStall(theme.code, "stall-pro");
    const start = structuredClone(db.tables);
    for (const { id } of db.products()) {
      for (const [name, edit] of Object.entries(STALL_EDITS)) {
        for (const table of Object.keys(db.tables)) db.tables[table].splice(0, Infinity, ...structuredClone(start[table] ?? []));
        const row = db.products().find((p) => p.id === id)!;
        const form = stallItemFormFromSaved(row as any, context.categoryTree);
        const change = edit(form);
        if (!change) continue;
        const next = { ...form, ...change };
        // A sample without a condition asks for one as soon as it is edited.
        if (!next.condition) next.condition = "Good";
        // Old size lists have no stock until the seller types it.
        next.variants = { ...next.variants, rows: next.variants.rows.map((r) => ({ ...r, stock: change.variants ? r.stock ?? 1 : r.stock })) };
        const result = await saveStallItem(stallItemPayload(next, "active", { item: row as any, ...context }));
        const after = db.tables.products.find((p) => p.id === id)!;
        if (result.status !== 200 || after.is_demo !== false || after.demo_seed_key !== null) {
          wrong.push(`${theme.code} ${row.name}, ${name}: ${result.body.error ?? "still a sample"}`);
        }
        done[name] = (done[name] ?? 0) + 1;
      }
    }
  }
  assert.deepEqual(wrong, []);
  assert.deepEqual(Object.keys(STALL_EDITS).filter((name) => !done[name]), [], "every edit was tried");
});

const importRow = (row: Row, more: Row = {}) =>
  ({
    externalKey: row.handle, name: row.name, description: row.description, price: row.price, stock: row.stock, tags: [], trackInventory: true,
    imageUrls: [], categories: [], oldPaths: [], options: [], variants: [], ...more,
  }) as any;

test("every store theme, product editor: opening and saving keeps a sample, any one edit makes it the owner's own", async () => {
  const wrong: string[] = [];
  let opened = 0;
  const stores = themes.filter((t: any) => !t.stallSample && !t.websiteOnly);
  for (const theme of stores) {
    const { admin, products } = await seededStore(theme.code);
    for (const row of products()) {
      opened++;
      const variants = await loadVariantsState(admin, row.id);
      const categoryIds = row.category_id ? [row.category_id] : [];
      const related = { ...NOTHING_RELATED, variants, categoryIds, enabledTabKeys: ["description"], content: {} };
      const form = productFormFromRow(row, null, categoryIds) as Row;
      const changed = (values: Row = {}, next: Row = {}) => {
        const v = { ...form, ...values };
        const problems: string[] = [];
        const fields = validateProductFields(v, ((k: string) => problems.push(k)) as any);
        const shipping = validateProductShipping(v, ((k: string) => problems.push(k)) as any);
        assert.ok(fields && shipping, `${theme.code} ${row.name} cannot be saved: ${problems}`);
        for (const image of v.images) assert.ok(productImageUrl.safeParse(image.url).success, `${theme.code}: ${image.url}`);
        return productWasChanged(
          row,
          productColumnsFromForm(v, fields, shipping),
          relatedToProduct(related),
          relatedToProduct({ ...related, categoryIds: v.category_ids, cost: (fields as Row).cost_per_item ?? null, ...next } as any)
        );
      };
      const expect = (name: string, want: boolean, got: boolean) => got !== want && wrong.push(`${theme.code} ${row.name}: ${name}`);
      expect("unchanged", false, changed());
      expect("draft only", false, changed({ status: "draft" }));
      expect("compare-at", true, changed({ compare_at_price: row.price + 5 }));
      expect("sale price", true, changed({ sale_price: row.price / 2 }));
      expect("stock", true, changed({ stock_quantity: row.stock + 1 }));
      expect("brand", true, changed({ brand: "Mine" }));
      expect("weight", true, changed({ weight: "250" }));
      expect("shipping profile", true, changed({ shipping_profile_id: "p1" }));
      expect("cost", true, changed({ cost_per_item: 4 }));
      expect("categories", true, changed({ category_ids: [...categoryIds, "another"] }));
      expect("photos", true, changed({ images: [...form.images, { url: "https://files.test/mine.webp" }] }));
      expect("page content", true, changed({}, { content: { note: "Mine" } }));
      expect("tabs", true, changed({}, { tabs: { ...EMPTY_PRODUCT_TABS, customs: [{ key: "custom-1", title: "Fit", body: "<p>Roomy</p>" }] } }));
      const group = { key: "k", name: "Finish", attributeId: null, values: [{ value: "Matt", attributeValueId: null }] };
      expect("a new option", true, changed({}, { variants: { ...variants, groups: [...variants.groups, group] } }));
      if (variants.rows.length) {
        const rows = (more: Row) => ({ variants: { ...variants, rows: variants.rows.map((r, i) => (i ? r : { ...r, ...more })) } });
        expect("variant price", true, changed({}, rows({ price: 77 })));
        expect("variant compare-at", true, changed({}, rows({ compare_at_price: 99 })));
        expect("variant stock", true, changed({}, rows({ stock: 99 })));
        expect("variant off", true, changed({}, rows({ active: false })));
      }
      // The same rule for a spreadsheet that updates existing products.
      expect("import unchanged", false, importUpdateForRow(row, importRow(row)).claims);
      const imported = importUpdateForRow(row, importRow(row, { price: row.price + 1 }));
      expect("import price", true, imported.claims && (imported.fields as Row).is_demo === false && (imported.fields as Row).demo_seed_key === null);
      expect("import brand", true, importUpdateForRow(row, importRow(row, { brand: "Mine" })).claims);
      expect("import own product", false, "is_demo" in importUpdateForRow({ ...row, is_demo: false }, importRow(row, { price: 1 })).fields);
    }
  }
  assert.ok(stores.length >= 15 && opened >= 100, `${stores.length} themes, ${opened} products`);
  assert.deepEqual(wrong, []);
});

test("page content saved from its own screen: unchanged keeps the sample and its pictures, an edit claims it", async () => {
  const id = "22222222-2222-4222-8222-222222222222";
  const content = { note: "Demo", demo_images: { card_image: "/themes/a.webp" } };
  const { seedDb } = await import("./helpers-seed-db");
  const db = seedDb({ products: [{ id, store_id: SEED_STORE, is_demo: true, demo_seed_key: "k", custom_content: content }] });
  access = { admin: db.admin };
  const put = (body: unknown) =>
    customContent.PUT(new NextRequest("http://localhost/api", { method: "PUT", body: JSON.stringify({ content: body }) }), {
      params: Promise.resolve({ id: SEED_STORE, productId: id }),
    });
  assert.equal((await put({ note: "Demo" })).status, 200);
  assert.deepEqual([db.tables.products[0].is_demo, db.tables.products[0].custom_content], [true, content]);
  assert.equal((await put({ note: "Mine" })).status, 200);
  assert.deepEqual([db.tables.products[0].is_demo, db.tables.products[0].custom_content], [false, { note: "Mine" }]);
});

test("add-ons: a sample is claimed first, an own product is left alone, and a full plan is explained", async () => {
  const { seedDb } = await import("./helpers-seed-db");
  const db = seedDb({ products: [{ id: "a", is_demo: true, demo_seed_key: "k" }, { id: "b", is_demo: false, name: "Mine" }] });
  assert.deepEqual(await claimSampleProduct(db.admin, "a"), { error: null, quota: false });
  await claimSampleProduct(db.admin, "b");
  assert.deepEqual(db.tables.products, [{ id: "a", is_demo: false, demo_seed_key: null }, { id: "b", is_demo: false, name: "Mine" }]);
  const full: any = { from: () => ({ update: () => ({ eq: () => ({ eq: async () => ({ error: { message: "QUOTA_EXCEEDED:products" } }) }) }) }) };
  assert.deepEqual(await claimSampleProduct(full, "a"), { error: SAMPLE_CLAIM_QUOTA_MESSAGE, quota: true });
});

test("empty means empty: null, a blank text, an empty list and an empty object are the same", () => {
  const empty = [null, undefined, "", [], {}];
  for (const a of empty) for (const b of empty) assert.equal(shouldClearDemoFlag({ sizes: a }, { sizes: b }), false);
  assert.equal(shouldClearDemoFlag({ care_notes: null }, { care_notes: "Dry clean" }), true);
  assert.equal(shouldClearDemoFlag({ care_notes: "Dry clean" }, { care_notes: null }), true);
});

test("seeding never overwrites a page that is already there, on a new store or on a theme switch", async () => {
  for (const mode of ["create", "switch"] as const) {
    const own = { id: "own", store_id: SEED_STORE, slug: "about", title: "Our story", content_json: ["mine"], is_demo: false };
    const { tables } = await seededStore("core", { store_pages: [own] }, mode);
    assert.deepEqual(tables.store_pages.filter((p) => p.slug === "about"), [own], mode);
    assert.ok(tables.store_pages.length > 1, "the other pages are still added");
  }
});
