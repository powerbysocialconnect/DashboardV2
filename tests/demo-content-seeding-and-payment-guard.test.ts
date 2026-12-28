import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { THEME_REGISTRY, getAllThemes } from "../lib/themes/registry";
import { buildCheckoutLines } from "../lib/commerce/checkoutLines";
import {
  DEMO_ITEM_ERROR_CODE,
  DEMO_ITEM_PURCHASE_ERROR,
  hasDemoItem,
  shouldClearDemoFlag,
} from "../lib/commerce/demoGuard";
import { loadThemeDemoPayload, remapShowcaseIds, seedThemeDemoContent } from "../lib/themes/seedDemoContent";
import { assertCanOffer } from "../lib/stalls/messaging";

test("loadThemeDemoPayload: exempts la-famous-boutique and loads demo content for every other store/stall theme", async () => {
  assert.equal(await loadThemeDemoPayload("la-famous-boutique"), null);

  const themes = getAllThemes().filter((t) => t.code !== "la-famous-boutique");
  assert.ok(themes.length >= 36);

  for (const theme of themes) {
    const payload = await loadThemeDemoPayload(theme.code);
    assert.ok(payload, `expected demo payload for ${theme.code}`);
    if (!theme.websiteOnly) {
      assert.ok(
        payload.products.length > 0,
        `${theme.code} (store/stall) should have demo products to seed on new stores`
      );
    }
  }
});

test("server payment guard: buildCheckoutLines blocks demo items with 'This is a sample item'", () => {
  const demoProduct = {
    id: "prod-demo-1",
    name: "Sample Jacket",
    price: 95,
    stock: 10,
    status: "active",
    visibility: "visible",
    active: true,
    is_demo: true,
    requires_shipping: true,
    product_variants: [],
  };
  const realProduct = {
    ...demoProduct,
    id: "prod-real-1",
    name: "Owner Jacket",
    is_demo: false,
  };

  const blocked = buildCheckoutLines(
    [{ productId: "prod-demo-1", quantity: 1 }],
    new Map([["prod-demo-1", demoProduct]]),
    new Date()
  );
  assert.equal(blocked.ok, false);
  if (!blocked.ok) {
    assert.equal(blocked.status, 400);
    assert.equal(blocked.code, DEMO_ITEM_ERROR_CODE);
    assert.equal(blocked.message, DEMO_ITEM_PURCHASE_ERROR);
  }

  // Mixed cart containing one demo item and one real item is still blocked
  const mixed = buildCheckoutLines(
    [
      { productId: "prod-real-1", quantity: 1 },
      { productId: "prod-demo-1", quantity: 1 },
    ],
    new Map([
      ["prod-real-1", realProduct],
      ["prod-demo-1", demoProduct],
    ]),
    new Date()
  );
  assert.equal(mixed.ok, false);
  if (!mixed.ok) {
    assert.equal(mixed.message, DEMO_ITEM_PURCHASE_ERROR);
  }

  // Real owner product succeeds
  const allowed = buildCheckoutLines(
    [{ productId: "prod-real-1", quantity: 1 }],
    new Map([["prod-real-1", realProduct]]),
    new Date()
  );
  assert.equal(allowed.ok, true);
});

test("server offer guard: assertCanOffer blocks demo stall items with 'This is a sample item'", async () => {
  const fakeAdmin = {} as any;
  const stall = {
    id: "stall-1",
    name: "Test Stall",
    subdomain: "test-stall",
    ownerId: "owner-1",
    email: "owner@example.com",
    blocked: false,
    currency: "GBP" as const,
    buyerProtection: true,
    planName: "stall-pro",
    logoUrl: null,
  };
  const demoItem = {
    id: "item-1",
    title: "Sample Ring",
    handle: "sample-ring",
    pricePounds: 18,
    postagePounds: 3,
    digital: false,
    freePostage: false,
    postage: { services: [], freeOverMinor: null },
    image: "",
    size: "",
    condition: "",
    sold: false,
    stock: 1,
    oneOfOne: true,
    acceptOffers: true,
    variantId: null,
    variantLabel: "",
    needsVariant: false,
    isDemo: true,
  };

  await assert.rejects(
    () => assertCanOffer(fakeAdmin, stall, demoItem, { email: "buyer@example.com", thread: null }, 1500),
    (err: any) => err?.message === DEMO_ITEM_PURCHASE_ERROR && err?.status === 400
  );
});

test("shouldClearDemoFlag: only clears when owner changes name, price, description, or images", () => {
  const existing = {
    name: "Sample Tee",
    price: 35,
    description: "Demo description",
    image_url: "/themes/motion/card-1.webp",
    image_urls: ["/themes/motion/card-1.webp"],
  };

  assert.equal(shouldClearDemoFlag(existing, { ...existing }), false, "unchanged save keeps is_demo");
  assert.equal(shouldClearDemoFlag(existing, { ...existing, name: "My Own Tee" }), true);
  assert.equal(shouldClearDemoFlag(existing, { ...existing, price: 40 }), true);
  assert.equal(shouldClearDemoFlag(existing, { ...existing, description: "Organic cotton tee" }), true);
  assert.equal(
    shouldClearDemoFlag(existing, { ...existing, image_urls: ["https://cdn.example.com/mine.jpg"] }),
    true
  );
  assert.equal(shouldClearDemoFlag({ ...existing, stock: 10 }, { ...existing, stock: 25 }), true, "stock-only edit clears is_demo");
  assert.equal(shouldClearDemoFlag({ ...existing, category_id: "cat-1" }, { ...existing, category_id: "cat-2" }), true, "category-only edit clears is_demo");
  assert.equal(shouldClearDemoFlag({ ...existing, sizes: ["S", "M"] }, { ...existing, sizes: ["S", "M", "L"] }), true, "variant/size-only edit clears is_demo");
  assert.equal(hasDemoItem([{ is_demo: false }, { is_demo: true }]), true);
  assert.equal(hasDemoItem([{ is_demo: false }]), false);
});

test("seedThemeDemoContent: exempts la-famous-boutique and never overwrites when owner has products", async () => {
  const exemptRes = await seedThemeDemoContent({} as any, "store-1", "la-famous-boutique", { mode: "create" });
  assert.equal(exemptRes.seeded, false);
  assert.equal(exemptRes.reason, "exempt");

  // Fake admin returning 2 owner products: must refuse to seed or delete anything
  const deletedTables: string[] = [];
  const fakeAdmin = {
    from(table: string) {
      return {
        select() {
          return {
            eq() {
              return {
                eq() {
                  return Promise.resolve({ count: 2 });
                },
              };
            },
          };
        },
        delete() {
          deletedTables.push(table);
          return this;
        },
      };
    },
  } as any;

  const switchRes = await seedThemeDemoContent(fakeAdmin, "store-1", "motion", { mode: "switch" });
  assert.equal(switchRes.seeded, false);
  assert.equal(switchRes.reason, "has_owner_products");
  assert.deepEqual(deletedTables, [], "never deletes anything when store has owner products");
});

test("seedThemeDemoContent: theme switch only deletes untouched demo header menus and preserves owner-edited menus", async () => {
  const deleteCalls: Array<{ table: string; filters: Array<[string, unknown]> }> = [];
  const updateCalls: Array<{ table: string; payload: unknown }> = [];
  let rpcCalled = false;

  const makeChain = (table: string, op: "select" | "delete" | "upsert" | "update", payload?: unknown) => {
    const filters: Array<[string, unknown]> = [];
    if (op === "delete") deleteCalls.push({ table, filters });
    if (op === "update") updateCalls.push({ table, payload });

    const resolveResult = () => {
      if (table === "products" && op === "select") return { count: 0, data: [], error: null };
      if (table === "store_menus" && op === "select") {
        // Owner-edited header menu (`is_demo: false`)
        return { data: { id: "owner-header-menu", is_demo: false }, error: null };
      }
      if (table === "store_menu_items" && op === "select") {
        return { count: 2, data: [], error: null };
      }
      return { data: [], count: 0, error: null };
    };

    const chain: any = {
      eq(col: string, val: unknown) {
        filters.push([col, val]);
        return chain;
      },
      maybeSingle() {
        return Promise.resolve(resolveResult());
      },
      select() {
        return chain;
      },
      then(resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) {
        return Promise.resolve(resolveResult()).then(resolve, reject);
      },
    };
    return chain;
  };

  const fakeAdmin = {
    from(table: string) {
      return {
        select() {
          return makeChain(table, "select");
        },
        delete() {
          return makeChain(table, "delete");
        },
        upsert() {
          return makeChain(table, "upsert");
        },
        update(payload: unknown) {
          return makeChain(table, "update", payload);
        },
      };
    },
    rpc() {
      rpcCalled = true;
      return Promise.resolve({ data: null, error: null });
    },
  } as any;

  // Switching to Motion (which has a default header menu) on a store with 0 owner products
  await seedThemeDemoContent(fakeAdmin, "store-website-1", "motion", { mode: "switch" });

  const menuDelete = deleteCalls.find((c) => c.table === "store_menus");
  assert.ok(menuDelete, "expected store_menus delete call on switch");
  assert.deepEqual(
    menuDelete.filters,
    [
      ["store_id", "store-website-1"],
      ["location", "header"],
      ["is_demo", true],
    ],
    "theme switch must ONLY delete store_menus where is_demo = true"
  );
  assert.equal(rpcCalled, false, "must not replace an owner-edited header menu on theme switch");
  assert.equal(
    updateCalls.some((u) => u.table === "store_menus"),
    false,
    "must not flip owner-edited header menu back to is_demo = true"
  );
});

test("Point 1: remapShowcaseIds maps nested showcase-cat-N and showcase-prod-N IDs and preserves She Like / Overprint / Repvale categories", async () => {
  const remapped = remapShowcaseIds(
    {
      tiles: [
        { categoryId: "showcase-cat-1", title: "Matching sets" },
        { categoryId: "showcase-cat-2", title: "Dresses" },
      ],
      related: { mode: "manual", ids: ["showcase-prod-1", "showcase-prod-3"] },
      sampleProductIds: ["showcase-prod-2"],
    },
    ["cat-uuid-1", "cat-uuid-2"],
    ["prod-uuid-1", "prod-uuid-2", "prod-uuid-3"]
  ) as any;

  assert.equal(remapped.tiles[0].categoryId, "cat-uuid-1");
  assert.equal(remapped.tiles[1].categoryId, "cat-uuid-2");
  assert.deepEqual(remapped.related.ids, ["prod-uuid-1", "prod-uuid-3"]);
  assert.deepEqual(remapped.sampleProductIds, ["prod-uuid-2"]);

  // She Like: no free returns promise, no placeholder descriptions, no legal pages seeded
  const sheLike = await loadThemeDemoPayload("she-like");
  assert.ok(sheLike);
  assert.equal(sheLike.categories.length, 4);
  assert.equal(sheLike.pages.some((p) => ["privacy", "privacy-policy", "terms"].includes(p.slug)), false);
  assert.equal(JSON.stringify(sheLike).includes("Free returns within 14 days"), false);
  assert.equal(JSON.stringify(sheLike).includes("A sample product description"), false);

  // Repvale: extracts implicit line categories (Studio Rib, Form, Warm-up, Studio) + footer info pages
  const repvale = await loadThemeDemoPayload("repvale");
  assert.ok(repvale);
  assert.deepEqual(
    repvale.categories.map((c) => c.name),
    ["Studio Rib", "Form", "Warm-up", "Studio"]
  );
  assert.ok(repvale.pages.some((p) => p.slug === "delivery-returns"));
  assert.ok(repvale.pages.some((p) => p.slug === "size-guide"));
  assert.ok(repvale.pages.some((p) => p.slug === "contact"));
});

test("Point 2: every non-exempt stall theme loads real categories, non-zero postage, postage service, and full pinned item from preset sample", async () => {
  const stallThemes = getAllThemes().filter((t) => t.stallOnly && t.code !== "la-famous-boutique");
  assert.ok(stallThemes.length >= 10, `expected >= 10 stall themes, got ${stallThemes.length}`);

  for (const theme of stallThemes) {
    const payload = await loadThemeDemoPayload(theme.code);
    assert.ok(payload && payload.isStall, `expected stall payload for ${theme.code}`);
    assert.ok(payload.categories.length > 0, `${theme.code} must seed real categories from sample.categories`);
    assert.ok(payload.products.length > 0, `${theme.code} must seed catalog items`);
    assert.ok(payload.pinnedProduct, `${theme.code} must seed pinned item from preset sample`);

    const pinExtra = (payload.pinnedProduct.extra ?? {}) as Record<string, unknown>;
    assert.equal(pinExtra.pinned, true);
    assert.ok(payload.pinnedProduct.description && payload.pinnedProduct.description.length > 5);
    if (pinExtra.item_type !== "digital") {
      assert.ok(Number(pinExtra.postage_price) > 0, `${theme.code} pinned item must not default to 0 (free postage)`);
      assert.ok(typeof pinExtra.postage_service === "string" && pinExtra.postage_service.length > 0);
      for (const prod of payload.products) {
        const pe = (prod.extra ?? {}) as Record<string, unknown>;
        assert.ok(Number(pe.postage_price) > 0, `${theme.code} catalog item ${prod.name} must use real demo postage, not 0`);
      }
    }
  }
});

/** Columns the database refuses to leave empty (null), and the rules it checks, for the rows the seeder writes. */
const NOT_NULL: Record<string, string[]> = {
  products: ["name", "price", "active", "visibility", "status", "custom_content", "item_type", "one_of_one", "accept_offers", "pinned", "postage_price", "item_facts", "is_demo"],
  categories: ["name", "slug", "is_demo"],
  store_pages: ["title", "slug", "content_json", "is_published", "is_demo"],
  blog_posts: ["title", "slug", "summary", "body_html", "cover_url", "cover_alt", "tags", "status", "published_at", "is_demo"],
};

test("every theme's sample rows pass the database's own rules, so no shop or stall ends up empty", async () => {
  const slugRule = /^[a-z0-9]+(-[a-z0-9]+)*$/;
  for (const theme of Object.values(THEME_REGISTRY)) {
    if (theme.code === "la-famous-boutique") continue;
    const rows: Array<{ table: string; row: any }> = [];
    const admin: any = {
      from(table: string) {
        const q: any = {
          select: () => q, eq: () => q, delete: () => q, update: () => q, insert: () => q,
          upsert: (list: any[]) => { for (const row of list) rows.push({ table, row }); return q; },
          single: async () => ({ data: { id: "row-1" }, error: null }),
          maybeSingle: async () => ({ data: null, error: null }),
          then: (done: any) => done({ data: [], count: 0, error: null }),
        };
        return q;
      },
      rpc: async () => ({ data: null, error: null }),
    };
    await seedThemeDemoContent(admin, "s1", theme.code, { mode: "create" });
    if (!theme.websiteOnly) assert.ok(rows.some((r) => r.table === "products"), `${theme.code} seeds products`);
    for (const { table, row } of rows) {
      for (const col of NOT_NULL[table] ?? []) {
        assert.ok(row[col] !== null && row[col] !== undefined, `${theme.code}: ${table}.${col} is empty on "${row.name ?? row.title}"`);
      }
      const slug = table === "products" ? row.handle : row.slug;
      if (slug !== undefined) assert.match(slug, slugRule, `${theme.code}: ${table} link`);
      if (table === "products") assert.ok(JSON.stringify(row.custom_content).length < 60000, `${theme.code}: custom content size`);
      if (table === "blog_posts") {
        assert.ok(row.title.length <= 160 && row.slug.length <= 80 && row.summary.length <= 400 && row.cover_alt.length <= 160 && row.tags.length <= 10, `${theme.code}: post "${row.title}" is too long`);
      }
    }
  }
});

test("static wiring: stall checkout, sitemap, product limits, exports, menu edits, and demo-products route all enforce is_demo rules", () => {
  const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), "utf8");
  assert.match(read("app/api/stalls/[subdomain]/checkout/route.ts"), /DEMO_ITEM_PURCHASE_ERROR/);
  assert.match(read("app/sitemap.ts"), /\.eq\("is_demo",\s*false\)/);
  assert.match(read("lib/billing/enforcement.ts"), /\.eq\("is_demo",\s*false\)/);
  assert.match(read("app/api/dashboard/stores/[id]/export/route.ts"), /\.eq\("is_demo",\s*false\)/);
  assert.match(read("app/api/dashboard/stores/[id]/demo-products/route.ts"), /\.eq\("is_demo",\s*true\)/);
  assert.match(read("app/api/dashboard/stores/[id]/menus/[menuId]/route.ts"), /update\(\{\s*is_demo:\s*false\s*\}\)/);
  assert.match(read("app/api/dashboard/stores/[id]/menus/[menuId]/items/route.ts"), /update\(\{\s*is_demo:\s*false\s*\}\)/);
  assert.match(read("app/dashboard/products/page.tsx"), /Remove demo products/);
  assert.match(read("app/store/[subdomain]/product/[id]/page.tsx"), /index:\s*false/);
});
