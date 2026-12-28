import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { openMigratedDb } from "../scripts/pglite-db.mjs";

async function snapshotSite(db: any, storeId: string) {
  const [store, products, pages, theme, orders, customers, subs] = await Promise.all([
    db.query(
      `SELECT current_plan_name FROM public.stores WHERE id = $1::uuid`,
      [storeId]
    ),
    db.query(
      `SELECT id, name, price, image_url, image_urls FROM public.products WHERE store_id = $1::uuid ORDER BY id`,
      [storeId]
    ),
    db.query(
      `SELECT id, slug, title, show_in_header, show_in_footer, nav_order, footer_order FROM public.store_pages WHERE store_id = $1::uuid ORDER BY id`,
      [storeId]
    ),
    db.query(
      `SELECT theme_code, theme_settings, homepage_layout FROM public.store_theme_configs WHERE store_id = $1::uuid`,
      [storeId]
    ),
    db.query(
      `SELECT id, customer_id, total FROM public.orders WHERE store_id = $1::uuid ORDER BY id`,
      [storeId]
    ),
    db.query(
      `SELECT id, email FROM public.customers WHERE store_id = $1::uuid ORDER BY id`,
      [storeId]
    ),
    db.query(
      `SELECT id, email FROM public.newsletter_subscribers WHERE store_id = $1::uuid ORDER BY id`,
      [storeId]
    ),
  ]);

  return {
    plan: store.rows[0]?.current_plan_name ?? null,
    products: products.rows,
    pages: pages.rows,
    theme: theme.rows,
    orders: orders.rows,
    customers: customers.rows,
    subscribers: subs.rows,
  };
}

function assertSiteDataIdentical(before: any, after: any, label: string) {
  assert.deepEqual(after.products, before.products, `${label}: products & photos`);
  assert.deepEqual(after.pages, before.pages, `${label}: pages & menus`);
  assert.deepEqual(after.theme, before.theme, `${label}: theme and settings`);
  assert.deepEqual(after.orders, before.orders, `${label}: orders`);
  assert.deepEqual(after.customers, before.customers, `${label}: customers`);
  assert.deepEqual(after.subscribers, before.subscribers, `${label}: subscribers`);
}

test("whole-site seamless upgrades and downgrade preserve all data while updating limits", async () => {
  const db = await openMigratedDb("supabase/migrations/20261228120000_newsletter_subscribers.sql");
  try {
    const seedPath = path.resolve(process.cwd(), "supabase/seed.sql");
    if (existsSync(seedPath)) {
      await db.exec(readFileSync(seedPath, "utf8"));
    }
    const ownerId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const storeId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const siteId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    const stallId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

    await db.exec(`
      SELECT set_config('request.jwt.claim.role', 'service_role', false);
      INSERT INTO auth.users (id, email) VALUES ('${ownerId}', 'seamless@example.test');
    `);

    const seedSite = async (
      id: string,
      sub: string,
      plan: string,
      themeCode: string,
      withProduct = true
    ) => {
      const prodId = id.replace(/^./, "1");
      await db.exec(`
        INSERT INTO public.stores (id, owner_id, subdomain, name, current_plan_name)
        VALUES ('${id}', '${ownerId}', '${sub}', '${sub}', '${plan}');
        ${
          withProduct
            ? `INSERT INTO public.products (id, store_id, name, price, image_url, image_urls)
               VALUES ('${prodId}', '${id}', 'Item 1', 19.99, 'https://cdn.example.test/p1.jpg', ARRAY['https://cdn.example.test/p1.jpg']);`
            : ""
        }
        INSERT INTO public.store_pages (store_id, slug, title, is_published, show_in_header, nav_order)
        VALUES ('${id}', 'about', 'About', true, true, 1);
        INSERT INTO public.store_theme_configs (store_id, theme_code, theme_settings, homepage_layout)
        VALUES ('${id}', '${themeCode}', '{"accent":"#111111"}'::jsonb, '[{"id":"newsletter","type":"newsletter"}]'::jsonb);
        INSERT INTO public.customers (id, store_id, email) VALUES ('${prodId}', '${id}', 'buyer@example.test');
        INSERT INTO public.orders (store_id, customer_id, total) VALUES ('${id}', '${prodId}', 19.99);
        INSERT INTO public.newsletter_subscribers (store_id, email, consent_text, source_page)
        VALUES ('${id}', 'sub1@example.test', 'I agree', '/');
      `);
    };

    await seedSite(storeId, "seamless-store", "starter-store", "core", true);
    await seedSite(siteId, "seamless-site", "basic-site", "groundwork", false);
    await seedSite(stallId, "seamless-stall", "stall-basic", "noir-editorial", true);

    // 1. Store: £10 Entry -> Growth -> Premium -> Pro
    for (const [nextPlan, expectedLimit] of [
      ["growth-store", 2000],
      ["premium-store", 10000],
      ["pro-store", null],
    ] as const) {
      const before = await snapshotSite(db, storeId);
      await db.query(`UPDATE public.stores SET current_plan_name = $1 WHERE id = $2::uuid`, [
        nextPlan,
        storeId,
      ]);
      const after = await snapshotSite(db, storeId);
      assertSiteDataIdentical(before, after, `store -> ${nextPlan}`);
      const ent: any = await db.query(
        `SELECT max_subscribers FROM public.get_store_newsletter_entitlements($1::uuid)`,
        [storeId]
      );
      assert.equal(ent.rows[0].max_subscribers, expectedLimit);
    }

    // 2. Website: Entry Website -> Growth Website
    {
      const before = await snapshotSite(db, siteId);
      await db.query(`UPDATE public.stores SET current_plan_name = 'growth-site' WHERE id = $1::uuid`, [
        siteId,
      ]);
      const after = await snapshotSite(db, siteId);
      assertSiteDataIdentical(before, after, "site -> growth-site");
      const ent: any = await db.query(
        `SELECT max_subscribers FROM public.get_store_newsletter_entitlements($1::uuid)`,
        [siteId]
      );
      assert.equal(ent.rows[0].max_subscribers, 2000);
    }

    // 3. Stall: Basic -> Plus -> Pro -> Entry store
    for (const [nextPlan, expectedLimit] of [
      ["stall-plus", 500],
      ["stall-pro", 2000],
      ["starter-store", 500],
    ] as const) {
      const before = await snapshotSite(db, stallId);
      await db.query(`UPDATE public.stores SET current_plan_name = $1 WHERE id = $2::uuid`, [
        nextPlan,
        stallId,
      ]);
      const after = await snapshotSite(db, stallId);
      assertSiteDataIdentical(before, after, `stall -> ${nextPlan}`);
      const ent: any = await db.query(
        `SELECT max_subscribers FROM public.get_store_newsletter_entitlements($1::uuid)`,
        [stallId]
      );
      assert.equal(ent.rows[0].max_subscribers, expectedLimit);
    }

    // 4. Downgrade: store with 105 subscribers downgraded to launch-store (100 limit)
    await db.exec(`
      INSERT INTO public.newsletter_subscribers (store_id, email)
      SELECT '${storeId}', 'extra' || g || '@example.test' FROM generate_series(1, 104) AS g;
    `);
    const beforeDown = await snapshotSite(db, storeId);
    await db.query(`UPDATE public.stores SET current_plan_name = 'launch-store' WHERE id = $1::uuid`, [
      storeId,
    ]);
    const afterDown = await snapshotSite(db, storeId);
    assertSiteDataIdentical(beforeDown, afterDown, "downgrade -> launch-store");
    assert.equal(afterDown.subscribers.length, 105);

    const blocked: any = await db.query(
      `SELECT * FROM public.subscribe_newsletter_visitor($1::uuid, 'new@example.test', 'agree', '/')`,
      [storeId]
    );
    assert.equal(blocked.rows[0].status, "full");
  } finally {
    await db.close();
  }
});
