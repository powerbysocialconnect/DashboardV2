import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { THEME_REGISTRY, getAllThemes, getThemeByCode } from "../lib/themes/registry";
import { buildDefaultThemeConfig } from "../lib/themes/resolveThemeConfig";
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
  blog_posts: ["title", "slug", "summary", "body_html", "cover_url", "cover_alt", "tags", "status", "published_at", "author_name", "is_demo"],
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

test("Fresh and Fit's FAQ & Contact menu link opens a real page", async () => {
  const payload = await loadThemeDemoPayload("fresh-and-fit");
  assert.ok(payload?.headerPages.some((p) => p.href === "/faq"));
  assert.ok(payload?.pages.some((p) => p.slug === "faq" && p.contentJson.length > 0));
});

/** Runs the seeder against a recording client. `reads` answers a table's reads. */
async function recordSeed(code: string, mode: "create" | "switch" = "create", reads: Record<string, any[]> = {}) {
  const writes: Array<{ table: string; op: string; row?: any; filters: Record<string, unknown> }> = [];
  const admin: any = {
    from(table: string) {
      let head = false;
      let op = "";
      const filters: Record<string, unknown> = {};
      const q: any = {
        select: (_: string, o?: any) => { head = Boolean(o?.head); return q; },
        eq: (k: string, v: unknown) => { filters[k] = v; return q; },
        delete: () => { op = "delete"; writes.push({ table, op, filters }); return q; },
        update: () => q,
        insert: () => q,
        upsert: (list: any[]) => { for (const row of list) writes.push({ table, op: "upsert", row, filters }); return q; },
        single: async () => ({ data: { id: "row-1" }, error: null }),
        maybeSingle: async () => ({ data: null, error: null }),
        then: (done: any) => {
          const rows = op ? [] : (reads[head ? `${table}:count` : table] ?? []).filter((r) => !head || Object.entries(filters).every(([k, v]) => !(k in r) || r[k] === v));
          return done({ data: rows, count: rows.length, error: null });
        },
      };
      return q;
    },
    rpc: async () => ({ data: null, error: null }),
  };
  await seedThemeDemoContent(admin, "s1", code, { mode });
  return writes;
}

test("footer help pages: marked for the footer only in the themes whose demo footer lists pages", async () => {
  const footerOf = async (code: string) =>
    (await recordSeed(code)).filter((w) => w.table === "store_pages" && w.row.show_in_footer).sort((a, b) => a.row.footer_order - b.row.footer_order).map((w) => w.row.slug);
  assert.deepEqual(await footerOf("core"), ["about", "faq", "contact"]);
  for (const code of ["morrowfen", "sableacre", "velune"]) {
    assert.deepEqual(await footerOf(code), ["about", "faq", "contact", "delivery-returns"], code);
  }
  assert.deepEqual(await footerOf("beauty-klub"), [], "Beauty Klub keeps its three footer columns");
});

test("Beauty Klub's sample footer links open the pages it was seeded with", async () => {
  const { liveLinkTarget } = await import("../themes/beauty-klub/homeAnchors");
  const pages = (await recordSeed("beauty-klub")).filter((w) => w.table === "store_pages").map((w) => ({ title: w.row.slug.replace(/-/g, " "), slug: w.row.slug }));
  for (const label of ["Delivery", "Return Policy", "Gift Card", "Loyalty Program", "About Us", "Reviews", "Contacts", "Stores"]) {
    assert.ok(liveLinkTarget({ label, url: "/#footer" }, { anchors: null, pages, hasSale: null }), label);
  }
  assert.equal(liveLinkTarget({ label: "Privacy Policy", url: "/#footer" }, { anchors: null, pages, hasSale: null }), null);
});

test("pinned stall item: photos and price are the ones on the demo's item page", async () => {
  for (const theme of getAllThemes()) {
    const payload = theme.code === "la-famous-boutique" ? null : await loadThemeDemoPayload(theme.code);
    if (!payload?.pinnedProduct) continue;
    const sample = theme.stallSample as any;
    const photos = sample.pinnedGallery?.length ? sample.pinnedGallery : [sample.pinnedImage];
    assert.deepEqual([payload.pinnedProduct.image, ...(payload.pinnedProduct.gallery ?? [])], photos, theme.code);
    assert.equal(payload.pinnedProduct.price, sample.pinnedPrice, theme.code);
    assert.ok(!payload.pinnedProduct.gallery?.includes(payload.pinnedProduct.image), theme.code);
  }
});

test("pinned stall item: the demo's own line shows only while the item is an untouched sample", async () => {
  const { toStallItem, isSamplePinned } = await import("../lib/stalls/item");
  const sample = { pinnedTitle: "Zip Set", pinnedSize: "S", pinnedCondition: "New in" };
  const row = { id: "1", name: "Zip Set", price: 46, size_label: "S", condition: "New in", is_demo: true };
  assert.equal(isSamplePinned(toStallItem(row), sample), true);
  assert.equal(isSamplePinned(toStallItem({ ...row, is_demo: false }), sample), false);
  assert.equal(isSamplePinned(toStallItem({ ...row, size_label: "M" }), sample), false);
  assert.equal(isSamplePinned(undefined, sample), false);
});

test("pinned stall item is not listed twice, and only untouched samples follow the demo list", async () => {
  const { withoutPinned, sampleRowIndex } = await import("../lib/stalls/item");
  const items = [{ id: "a" }, { id: "b" }];
  assert.deepEqual(withoutPinned(items, "b"), [{ id: "a" }]);
  assert.deepEqual(withoutPinned(items, null), items);
  assert.deepEqual(withoutPinned([{ id: "b" }], "b"), [{ id: "b" }], "a pinned only item stays in the list");
  const rows = [{ title: "One" }, { title: "Two" }];
  assert.equal(sampleRowIndex({ isDemo: true, title: "Two" }, rows), 1);
  assert.equal(sampleRowIndex({ isDemo: false, title: "Two" }, rows), -1);
  assert.equal(sampleRowIndex({ isDemo: true, title: "Mine" }, rows), -1);
});

test("theme spacing rules reach a section in the demo page's marker too", async () => {
  const { readFileSync } = await import("node:fs");
  for (const code of ["morrowfen", "motion", "sableacre"]) {
    const css = readFileSync(`themes/${code}/theme.css`, "utf8");
    assert.doesNotMatch(css, /"\] \[data-pc-section="[a-z_]+"\] > section/, code);
  }
});

test("sample card photos show only while the product is an untouched sample", async () => {
  const { withDemoImages } = await import("../lib/products/demoImages");
  const rows = (await recordSeed("kerbline")).filter((w) => w.table === "products").map((w) => w.row);
  const shown = withDemoImages(rows[0]) as any;
  assert.ok(shown.card_image);
  assert.equal((withDemoImages({ ...rows[0], is_demo: false }) as any).card_image, undefined);
  const plain = { id: "x", is_demo: true, custom_content: {} };
  assert.equal(withDemoImages(plain), plain);
});

test("sample posts keep the demo's dates and categories, never a future date or the demo's brand as author", async () => {
  const cats = [{ id: "c1", name: "Guides", slug: "guides" }];
  const rows = (await recordSeed("lacelle", "create", { blog_categories: cats })).filter((w) => w.table === "blog_posts").map((w) => w.row);
  assert.ok(rows.length > 0);
  assert.ok(rows.some((r) => r.category_id === "c1"));
  for (const r of rows) assert.ok(Date.parse(r.published_at) <= Date.now());
  for (const w of await recordSeed("onyx-row")) if (w.table === "blog_posts") assert.equal(w.row.author_name, "");
});

test("theme switch removes only the last demo's own empty blog categories", async () => {
  const writes = await recordSeed("core", "switch", {
    blog_posts: [{ demo_seed_key: "lacelle:post:x" }],
    blog_categories: [
      { id: "demo", name: "Guides", slug: "guides" },
      { id: "renamed", name: "My care tips", slug: "care" },
      { id: "in-use", name: "Notes", slug: "notes" },
      { id: "own", name: "News", slug: "news" },
    ],
    "blog_posts:count": [{ category_id: "in-use" }],
  });
  assert.deepEqual(writes.filter((w) => w.table === "blog_categories" && w.op === "delete").map((w) => w.filters.id), ["demo"]);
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
  assert.match(read("app/dashboard/products/page.tsx"), /Remove sample products/);
  assert.match(read("app/store/[subdomain]/product/[id]/page.tsx"), /index:\s*false/);
});

/** A small in-memory database: enough for the seeder to save rows and read them back. */
function memoryAdmin(themeSettings: Record<string, unknown>) {
  const tables: Record<string, Array<Record<string, any>>> = {
    // The database keeps JSON with its keys sorted, so the saved copy is never in the theme's own order.
    store_theme_configs: [{ id: "cfg", store_id: "s1", theme_settings: sortKeys(themeSettings) }],
    store_menus: [{ id: "menu", store_id: "s1", location: "header", is_demo: false }],
    store_menu_items: [{ id: "item", menu_id: "menu" }],
  };
  let nextId = 1;
  const from = (table: string) => {
    const rows = (tables[table] ??= []);
    const filters: Array<[string, unknown]> = [];
    let op = "select";
    let body: any;
    let written: any[] | null = null;
    const run = () => {
      const hit = rows.filter((r) => filters.every(([k, v]) => r[k] === v));
      if (op === "update") hit.forEach((r) => Object.assign(r, structuredClone(body)));
      if (op === "delete") hit.forEach((r) => rows.splice(rows.indexOf(r), 1));
      if (op === "insert" && !written) {
        written = [body].flat().map((r: any) => ({ id: `${table}-${nextId++}`, ...structuredClone(r) }));
        rows.push(...written);
      }
      const data = written ?? hit;
      return { data, count: data.length, error: null };
    };
    const chain: any = {
      select: () => chain,
      insert: (v: any) => ((op = "insert"), (body = v), chain),
      upsert: (v: any) => ((op = "insert"), (body = v), chain),
      update: (v: any) => ((op = "update"), (body = v), chain),
      delete: () => ((op = "delete"), chain),
      eq: (k: string, v: unknown) => (filters.push([k, v]), chain),
      single: async () => ({ ...run(), data: run().data[0] ?? null }),
      maybeSingle: async () => ({ ...run(), data: run().data[0] ?? null }),
      then: (ok: any, bad: any) => Promise.resolve(run()).then(ok, bad),
    };
    return chain;
  };
  return { admin: { from } as any, tables, sections: () => tables.store_theme_configs[0].theme_settings.sections };
}
function sortKeys(value: any): any {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.keys(value).sort().map((k) => [k, sortKeys(value[k])]));
}

test("theme switch: words the owner edited in the editor survive, untouched ones get the demo's", async () => {
  for (const mode of ["switch", "create"] as const) {
    const theme = getThemeByCode("velune")!;
    const config = buildDefaultThemeConfig(theme);
    // What the editor publishes: the whole new theme, with one heading changed and one section turned off.
    config.sections.hero.heading = "Hair by Amara";
    config.sections.brand_statement.enabled = false;
    const db = memoryAdmin({ themeCode: "velune", sections: config.sections });
    await seedThemeDemoContent(db.admin, "s1", "velune", { mode });
    const { showcase } = await import("../themes/velune/showcase");
    const demo = showcase.sections!;
    assert.equal(db.sections().hero.heading, mode === "switch" ? "Hair by Amara" : demo.hero.heading);
    assert.equal(db.sections().hero.subheading, demo.hero.subheading, "untouched field gets the demo value");
    assert.equal(db.sections().brand_statement.heading, demo.brand_statement.heading);
    if (mode === "switch") {
      const wasOn = theme.editableSections.find((s) => s.id === "brand_statement")!.defaultEnabled !== false;
      assert.equal(db.sections().brand_statement.enabled, wasOn ? false : true);
    }
  }
});

test("theme switch: untouched sections of every theme end up as the demo's, with real ids", async () => {
  for (const theme of getAllThemes()) {
    const payload = await loadThemeDemoPayload(theme.code);
    if (!payload || Object.keys(payload.sectionOverrides).length === 0) continue;
    const start = () => ({ themeCode: theme.code, sections: buildDefaultThemeConfig(theme).sections });
    const switched = memoryAdmin(start());
    const created = memoryAdmin(start());
    await seedThemeDemoContent(switched.admin, "s1", theme.code, { mode: "switch" });
    await seedThemeDemoContent(created.admin, "s1", theme.code, { mode: "create" });
    // Beauty Klub works its sample end dates out at the moment it is asked, so those differ by a few ms.
    const steady = (v: unknown) => JSON.parse(JSON.stringify(v, (k, x) => (k === "endsAt" && x ? "date" : x)));
    assert.deepEqual(steady(switched.sections()), steady(created.sections()), theme.code);
    assert.doesNotMatch(JSON.stringify(switched.sections()), /showcase-(cat|prod)-\d/, theme.code);
  }
});

test("theme switch: She Like's category picks point at the new store's own categories", async () => {
  const theme = getThemeByCode("she-like")!;
  const config = buildDefaultThemeConfig(theme);
  config.sections.collection_2 = { ...config.sections.collection_2, source: "category", categoryId: "owner-category" };
  const db = memoryAdmin({ themeCode: "she-like", sections: config.sections });
  await seedThemeDemoContent(db.admin, "s1", "she-like", { mode: "switch" });
  const ids = db.tables.categories.map((c) => c.id);
  assert.equal(db.sections().collection_1.categoryId, ids[0]);
  assert.equal(db.sections().shelike_categories.tiles[3].categoryId, ids[3]);
  assert.equal(db.sections().collection_2.categoryId, "owner-category", "the owner's own pick stays");
});
