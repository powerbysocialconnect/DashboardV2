/**
 * Stall to Store upgrade against a real database: the real upgrade code and SQL function.
 * Skipped unless STALL_UPGRADE_DB_TEST=1, and refuses every database but pixeocommerce-test.
 *   STALL_UPGRADE_DB_TEST=1 npm run test:unit
 * KEEP_UPGRADE_STALLS=1 leaves the test stalls behind (used for the before and after pictures).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const TEST_PROJECT = "cxxejzrxeqydygwxpalz";
const run = process.env.STALL_UPGRADE_DB_TEST === "1";
const keep = process.env.KEEP_UPGRADE_STALLS === "1";

const DAY = 86_400_000;
const POSTAGE = {
  countryCode: "GB",
  currency: "GBP",
  freeOverMinor: 5000,
  services: [
    { id: "rm-2nd", carrierName: "Royal Mail", serviceName: "Tracked 48", speed: "Standard", tracked: true, priceMinor: 395, days: "2 to 3 days" },
    { id: "rm-next", carrierName: "Royal Mail", serviceName: "Special Delivery", speed: "Express", tracked: true, priceMinor: 895, days: "1 day" },
  ],
};
const CASES = [
  { key: "basic", plan: "stall-basic", theme: "replay-rack", items: 10 },
  { key: "plus", plan: "stall-plus", theme: "velvet-blush", items: 12 },
  { key: "pro", plan: "stall-pro", theme: "rose-reverie", items: 75 },
] as const;

function ok<T>(res: { data: T; error: unknown }, label: string): T {
  if (res.error) throw new Error(`${label}: ${JSON.stringify(res.error)}`);
  return res.data;
}

async function makeStall(admin: SupabaseClient, c: (typeof CASES)[number]) {
  const tag = `axel-upg-${c.key}-${Date.now().toString(36)}`;
  const password = randomUUID();
  const created = await admin.auth.admin.createUser({ email: `${tag}@example.com`, email_confirm: true, password });
  assert.ifError(created.error);
  const user = created.data.user!;
  const store = ok(
    await admin
      .from("stores")
      .insert({
        owner_id: user.id,
        name: `Upgrade ${c.key}`,
        subdomain: tag,
        lane: "stall",
        current_plan_name: c.plan,
        plan_source: "stripe",
        branding: { kind: "stall", accent_note: "keep me" },
        country: "GB",
        currency: "GBP",
        status: "active",
        public_status: "active",
        seller_type: "private",
        stall_open: true,
        stall_bio: "My own words about my stall.",
        stall_location: "Leeds",
        stall_shipping_config: POSTAGE,
      })
      .select("*")
      .single(),
    "store"
  );
  const id = store.id as string;
  ok(
    await admin.from("store_theme_configs").upsert(
      {
        store_id: id,
        theme_code: c.theme,
        theme_settings: { themeCode: c.theme, version: 1, tokens: { accentColor: "#7a1f3d" }, sections: {} },
        homepage_layout: [],
      },
      { onConflict: "store_id" }
    ),
    "theme"
  );
  const category = ok(
    await admin.from("categories").insert({ store_id: id, name: "My own range", slug: "my-own-range" }).select("id").single(),
    "category"
  );
  ok(
    await admin.from("products").insert(
      Array.from({ length: c.items }, (_, i) => ({
        store_id: id,
        name: `Own item ${i + 1}`,
        description: `Owner text ${i + 1}`,
        price: 10 + i,
        image_url: `/themes/placeholder-${(i % 4) + 1}.jpg`,
        stock: 5,
        active: true,
        visibility: "public",
        status: "active",
        category_id: category!.id,
        pinned: c.plan !== "stall-basic" && i === 0,
        free_postage: i === 1,
        created_at: new Date(Date.now() - (c.items - i) * 1000).toISOString(),
      }))
    ),
    "products"
  );
  ok(
    await admin.from("stall_discounts").insert({
      store_id: id,
      code: "MYCODE",
      type: "percentage",
      value: 10,
      min_order_amount: 5,
      max_uses: 20,
      uses_count: 3,
      starts_at: new Date(Date.now() - DAY).toISOString(),
      expires_at: new Date(Date.now() + 30 * DAY).toISOString(),
    }),
    "discount"
  );
  if (c.plan === "stall-pro") {
    ok(
      await admin.from("stall_sales").insert({
        store_id: id,
        name: "Winter",
        percent_off: 20,
        scope: "all",
        starts_at: new Date(Date.now() - DAY).toISOString(),
        ends_at: new Date(Date.now() + 7 * DAY).toISOString(),
        is_active: true,
      }),
      "sale"
    );
  }
  return { id, userId: user.id, email: `${tag}@example.com`, password, subdomain: tag, store };
}

async function rows(admin: SupabaseClient, table: string, storeId: string) {
  return ok(await admin.from(table).select("*").eq("store_id", storeId).order("id"), table) as Record<string, unknown>[];
}

async function sideRows(admin: SupabaseClient, storeId: string) {
  const profiles = ok(
    await admin
      .from("shipping_profiles")
      .select("id, name, is_default, shipping_zones(countries, shipping_rates(name, kind, amount, free_over_amount, position))")
      .eq("store_id", storeId),
    "profiles"
  );
  const discounts = await rows(admin, "discounts", storeId);
  return { profiles, discounts };
}

test("stall to store keeps perks, design, postage and codes, once", { skip: !run, timeout: 300_000 }, async () => {
  process.loadEnvFile(".env.local");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  assert.ok(url.includes(TEST_PROJECT), "not the test database");
  const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

  const { loadPublicStall } = await import("@/lib/stalls/publicStall");
  const { upgradeStallToStore } = await import("@/lib/stalls/upgrade");
  const { isStallStore, readStallUpgrade } = await import("@/lib/stalls/plans");
  const { stallRulesFor } = await import("@/lib/stalls/upgraded");
  const { renderableStallThemeConfig } = await import("@/lib/stalls/downgrade");
  const { stallThemeGate } = await import("@/lib/stalls/themeGate");
  const { applyUpgradedStallLines } = await import("@/lib/stalls/upgradedCheckout");
  const { loadShippingConfig } = await import("@/lib/shipping/loadShippingConfig");
  const { quoteShipping } = await import("@/lib/shipping/quote");

  const made: Array<Awaited<ReturnType<typeof makeStall>>> = [];
  const cancelled: string[] = [];
  const stripe = { subscriptions: { update: async (subId: string) => void cancelled.push(subId) } };

  try {
    for (const c of CASES) {
      const stall = await makeStall(admin, c);
      made.push(stall);
      const id = stall.id;
      if (keep) {
        writeFileSync(
          process.env.UPGRADE_STALLS_FILE ?? "upgrade-stalls.json",
          JSON.stringify(made.map(({ id, userId, email, password, subdomain }) => ({ id, userId, email, password, subdomain })))
        );
        // Pictures are taken before and after, so the move is made by the second run.
        if (process.env.UPGRADE_STALLS_ONLY === "1") continue;
      }

      const before = (await loadPublicStall(admin, id))!;
      const itemsBefore = await rows(admin, "products", id);
      const themeBefore = ok(
        await admin.from("store_theme_configs").select("*").eq("store_id", id),
        "theme"
      ) as Array<{ theme_code: string; theme_settings: unknown; homepage_layout: unknown }>;
      const renderedBefore = renderableStallThemeConfig(themeBefore[0], c.plan);

      await upgradeStallToStore(admin, stripe, stall.store, "starter-store");

      // Point 2: it reads as a store, and only the kind changed in branding.
      const store = ok(await admin.from("stores").select("*").eq("id", id).single(), "after") as Record<string, any>;
      assert.equal(isStallStore(store), false, c.key);
      assert.equal(store.lane, null);
      assert.equal(store.current_plan_name, "starter-store");
      assert.deepEqual(store.branding, { kind: "store", accent_note: "keep me" });
      assert.equal(readStallUpgrade(store)?.plan, c.plan);

      // Point 1: the perks of the stall plan it had.
      const after = (await loadPublicStall(admin, id))!;
      assert.equal(after.maxPinned, before.maxPinned, `${c.key} pinned section`);
      assert.equal(after.canHideBranding, before.canHideBranding);
      assert.equal(after.freePostageRules, before.freePostageRules);
      assert.deepEqual(after.sales, before.sales);
      assert.equal(after.bio, before.bio);
      assert.equal(after.location, before.location);
      assert.deepEqual(after.storeCheckout, { storeId: id });

      // Points 3 and 4: the same design is drawn, can still be chosen, and nothing else opens.
      const rendered = renderableStallThemeConfig(themeBefore[0], stallRulesFor(store as any, c.theme).current_plan_name);
      assert.deepEqual(rendered, renderedBefore, `${c.key} design`);
      assert.equal(rendered!.theme_code, c.theme);
      assert.deepEqual(await stallThemeGate(admin, store as any, c.theme), { handled: true, allowed: true });
      if (c.key !== "pro") {
        assert.deepEqual(await stallThemeGate(admin, store as any, "rose-reverie"), { handled: false });
      }

      // Every item stays, unchanged and on show, even past the store plan's limit.
      const itemsAfter = await rows(admin, "products", id);
      assert.equal(itemsAfter.length, c.items);
      for (const [i, item] of itemsBefore.entries()) {
        const { shipping_profile_id: _a, updated_at: _b, ...was } = item;
        const { shipping_profile_id: _c, updated_at: _d, ...now } = itemsAfter[i];
        assert.deepEqual(now, was);
      }

      // Point 5: what store checkout charges for postage.
      const profiles = await loadShippingConfig(admin, id, "GB");
      const paidItem = itemsAfter.find((p) => p.name === "Own item 3")!;
      const freeItem = itemsAfter.find((p) => p.name === "Own item 2")!;
      const amounts = (item: Record<string, unknown>, unitPrice: number) => {
        const q = quoteShipping({
          lines: [
            {
              productId: item.id as string,
              qty: 1,
              unitPrice,
              weightKg: 0,
              requiresShipping: true,
              profileId: (item.shipping_profile_id as string | null) ?? null,
            },
          ],
          discountedSubtotal: unitPrice,
          dest: { country: "GB" },
          profiles,
          freeShippingCoupon: null,
        });
        assert.ok(q.ok, `${c.key} quote`);
        return q.options.map((o) => o.amount);
      };
      const cheap = amounts(paidItem, 12);
      assert.deepEqual([...cheap].sort((a, b) => a - b), [3.95, 8.95], `${c.key} postage`);
      assert.equal(amounts(paidItem, 60).includes(0), c.plan !== "stall-basic", `${c.key} free over`);
      assert.equal(amounts(freeItem, 11).includes(0), c.plan !== "stall-basic", `${c.key} free item`);
      assert.deepEqual(
        after.shipping.services.map((s) => [s.priceMinor, s.speed, s.tracked]),
        before.shipping.services.map((s) => [s.priceMinor, s.speed, s.tracked])
      );
      assert.equal(after.shipping.freeOverMinor, before.shipping.freeOverMinor);

      // Point 6: the code, with its value, limits, dates and used count.
      const [was] = await rows(admin, "stall_discounts", id);
      const side = await sideRows(admin, id);
      assert.equal(side.discounts.length, 1);
      const code = side.discounts[0];
      assert.equal(code.code, "MYCODE");
      assert.equal(code.type, "percentage");
      assert.equal(Number(code.value), 10);
      assert.equal(Number(code.percentage), 10);
      assert.equal(Number(code.min_order_amount), 5);
      assert.equal(code.max_uses, 20);
      assert.equal(code.usage_limit, 20);
      assert.equal(code.uses_count, 3);
      assert.equal(code.is_active, true);
      assert.equal(Date.parse(code.starts_at as string), Date.parse(was.starts_at as string));
      assert.equal(Date.parse(code.expires_at as string), Date.parse(was.expires_at as string));

      // A running stall sale is still the price charged.
      const priced = await applyUpgradedStallLines(admin, id, {
        lines: [{ productId: paidItem.id as string, name: "Own item 3", unitAmount: 12, quantity: 1 } as any],
        subtotal: 12,
      });
      assert.ok(priced.ok);
      assert.equal(priced.subtotal, c.plan === "stall-pro" ? 9.6 : 12);

      // Retry: the button again with a stale row, and the webhook again. Nothing is doubled.
      await upgradeStallToStore(admin, stripe, stall.store, "starter-store");
      assert.equal(ok(await admin.rpc("upgrade_stall_to_store", { p_store_id: id, p_plan: "starter-store" }), "retry"), false);
      const again = await sideRows(admin, id);
      assert.deepEqual(again, side, `${c.key} retry`);
    }

    // Two callers at the same moment: one moves it, the other does nothing.
    const racer = await makeStall(admin, { ...CASES[0], key: "basic" });
    made.push(racer);
    const results = await Promise.all(
      [1, 2].map(async () => ok(await admin.rpc("upgrade_stall_to_store", { p_store_id: racer.id, p_plan: "starter-store" }), "race"))
    );
    assert.deepEqual([...results].sort(), [false, true]);
    assert.equal((await sideRows(admin, racer.id)).discounts.length, 1);

    // All or nothing: a move that fails half way leaves the stall as it was.
    const broken = await makeStall(admin, { ...CASES[1], key: "plus" });
    made.push(broken);
    ok(
      await admin
        .from("stores")
        .update({ stall_shipping_config: { ...POSTAGE, services: [{ ...POSTAGE.services[0], priceMinor: 1e15 }] } })
        .eq("id", broken.id),
      "break"
    );
    const failed = await admin.rpc("upgrade_stall_to_store", { p_store_id: broken.id, p_plan: "starter-store" });
    assert.ok(failed.error, "the broken move fails");
    const still = ok(await admin.from("stores").select("lane, current_plan_name").eq("id", broken.id).single(), "still");
    assert.deepEqual(still, { lane: "stall", current_plan_name: "stall-plus" });
    const none = await sideRows(admin, broken.id);
    assert.deepEqual(none, { profiles: [], discounts: [] });
  } finally {
    if (!keep) {
      for (const s of made) {
        const del = await admin.from("stores").delete().eq("id", s.id);
        if (del.error) console.error("cleanup store", s.id, del.error.message);
        await admin.auth.admin.deleteUser(s.userId);
      }
    }
  }
});

test("a Pro stall keeps 75 products on the Entry plan, and nobody else does", { skip: !run, timeout: 300_000 }, async () => {
  process.loadEnvFile(".env.local");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  assert.ok(url.includes(TEST_PROJECT), "not the test database");
  const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const { getStoreEntitlements } = await import("@/lib/billing/enforcement");

  const made: Array<Awaited<ReturnType<typeof makeStall>>> = [];
  const directStores: string[] = [];
  const upgrade = async (id: string) =>
    assert.equal(ok(await admin.rpc("upgrade_stall_to_store", { p_store_id: id, p_plan: "starter-store" }), "upgrade"), true);
  const limit = async (id: string) =>
    ok(await admin.rpc("get_store_entitlements", { p_store_id: id }), "entitlements")[0].max_products as number | null;
  const set = async (id: string, values: Record<string, unknown>) =>
    ok(await admin.from("stores").update(values).eq("id", id), "set");
  const add = (id: string, n: number) =>
    admin.from("products").insert(
      Array.from({ length: n }, (_, i) => ({ store_id: id, name: `More ${i}-${randomUUID().slice(0, 8)}`, price: 1 }))
    );
  /** Fills to the limit one short, adds the last one, and checks the next is refused. */
  const fillsTo = async (id: string, max: number) => {
    const have = (await rows(admin, "products", id)).length;
    if (have >= max) {
      const [first] = await rows(admin, "products", id);
      ok(await admin.from("products").delete().eq("id", first.id as string), "delete one");
    } else if (max - 1 > have) {
      ok(await add(id, max - 1 - have), "fill");
    }
    ok(await add(id, 1), `product ${max}`);
    assert.match((await add(id, 1)).error?.message ?? "", /QUOTA_EXCEEDED/, `product ${max + 1}`);
  };
  const make = async (c: (typeof CASES)[number], values?: Record<string, unknown>) => {
    const stall = await makeStall(admin, c);
    made.push(stall);
    if (values) await set(stall.id, values);
    return stall;
  };

  try {
    const [basic, plus, pro] = CASES;
    const kept = await make(pro);
    await upgrade(kept.id);
    assert.equal(await limit(kept.id), 75);
    assert.equal((await getStoreEntitlements(admin, kept.id, "starter-store")).maxProducts, 75);
    await fillsTo(kept.id, 75);

    // A higher plan wins, and coming back down returns the 75. Plan syncs and webhooks only touch plan columns.
    await set(kept.id, { current_plan_name: "premium-store" });
    assert.equal(await limit(kept.id), null);
    await set(kept.id, { current_plan_name: null, plan_source: "signup" });
    assert.equal(await limit(kept.id), 0, "no plan, no products");
    await set(kept.id, { current_plan_name: "Entry Online Store", plan_source: "stripe", branding: { kind: "store" } });
    assert.equal(await limit(kept.id), 75);
    await set(kept.id, { unlimited_items: true });
    assert.equal(await limit(kept.id), null, "the admin grant keeps what it gives");

    // The owner cannot claim it, or change it.
    const claimed = await make(plus);
    const owner = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
    assert.ifError((await owner.auth.signInWithPassword({ email: claimed.email, password: claimed.password })).error);
    await owner.from("stores").update({ stall_upgrade: { plan: "stall-pro", keptItemLimit: 75 } }).eq("id", claimed.id);
    await upgrade(claimed.id);
    const forged = await owner
      .from("stores")
      .update({ stall_upgrade: { plan: "stall-pro", keptItemLimit: 75 } })
      .eq("id", claimed.id);
    assert.ok(forged.error, "owner write refused");
    assert.equal(await limit(claimed.id), 50);
    await fillsTo(claimed.id, 50);

    const free = await make(basic);
    await upgrade(free.id);
    assert.equal(await limit(free.id), 50);

    const gifted = await make(pro, { plan_source: "admin_gift", gifted_until: new Date(Date.now() + DAY).toISOString() });
    await upgrade(gifted.id);
    assert.equal(await limit(gifted.id), 75, "gift still running");

    const expired = await make(pro, { plan_source: "admin_gift", gifted_until: new Date(Date.now() - DAY).toISOString() });
    await upgrade(expired.id);
    assert.equal(await limit(expired.id), 50, "gift run out");

    const direct = ok(
      await admin
        .from("stores")
        .insert({ owner_id: free.userId, name: "Direct", subdomain: `axel-direct-${Date.now().toString(36)}`, current_plan_name: "starter-store" })
        .select("id")
        .single(),
      "direct store"
    )!.id as string;
    directStores.push(direct);
    assert.equal(await limit(direct), 50);
    await fillsTo(direct, 50);
  } finally {
    for (const id of [...directStores, ...made.map((s) => s.id)]) {
      const del = await admin.from("stores").delete().eq("id", id);
      if (del.error) console.error("cleanup store", id, del.error.message);
    }
    for (const s of made) await admin.auth.admin.deleteUser(s.userId);
  }
});
