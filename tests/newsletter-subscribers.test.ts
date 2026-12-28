import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  SUBSCRIBER_LIMITS,
  escapeCsvCell,
  escapeLikePattern,
  formatSubscribersCsv,
  getSubscriberLimitForPlan,
  getSubscriberUsageState,
} from "../lib/newsletter/limits";
import {
  NEWSLETTER_FULL_MESSAGE,
  NEWSLETTER_SUCCESS_MESSAGE,
  processNewsletterSubscribe,
  resetNewsletterRateLimitsForTest,
} from "../lib/newsletter/subscribe";
import type { CanonicalPlanSlug } from "../lib/billing/resolveStorePlan";

test("SUBSCRIBER_LIMITS matches founder/Diuse limits and SQL newsletter_subscriber_limit", () => {
  const expected: Record<CanonicalPlanSlug, number | null> = {
    "launch-store": 100,
    "starter-site": 100,
    "stall-basic": 100,
    "starter-store": 500,
    "basic-site": 500,
    "stall-plus": 500,
    "growth-store": 2000,
    "growth-site": 2000,
    "stall-pro": 2000,
    "maintain-store": 2000,
    "maintain-site": 2000,
    "premium-store": 10000,
    "premium-site": 10000,
    "pro-store": null,
    "pro-site": null,
    "website-blog": null,
    "website-store-blog": null,
    "website-bookings-blog": null,
    "custom-store": null,
    "custom-site": null,
  };
  assert.deepEqual(SUBSCRIBER_LIMITS, expected);
  assert.equal(getSubscriberLimitForPlan("Entry Online Store"), 500);
  assert.equal(getSubscriberLimitForPlan("Entry Website"), 500);
  assert.equal(getSubscriberLimitForPlan("Stall Basic"), 100);
  assert.equal(getSubscriberLimitForPlan("Pro Store"), null);
  assert.equal(getSubscriberLimitForPlan(null), 100);
  assert.equal(getSubscriberLimitForPlan(""), 100);

  // Verify SQL migration function matches SUBSCRIBER_LIMITS for every slug.
  const migrationSql = readFileSync(
    path.resolve(process.cwd(), "supabase/migrations/20261228120000_newsletter_subscribers.sql"),
    "utf8"
  );
  for (const [slug, limit] of Object.entries(SUBSCRIBER_LIMITS)) {
    const pattern =
      limit === null
        ? new RegExp(`WHEN '${slug}' THEN NULL`)
        : new RegExp(`WHEN '${slug}' THEN ${limit}\\b`);
    assert.match(migrationSql, pattern, `SQL limit mismatch for ${slug}`);
  }
});

test("getSubscriberUsageState computes 80% warning, full, unlimited, and downgrade over-limit", () => {
  const below = getSubscriberUsageState(79, 100);
  assert.equal(below.isNearLimit, false);
  assert.equal(below.isFull, false);

  const at80 = getSubscriberUsageState(80, 100);
  assert.equal(at80.isNearLimit, true);
  assert.equal(at80.isFull, false);
  assert.equal(at80.remaining, 20);

  const full = getSubscriberUsageState(500, 500);
  assert.equal(full.isFull, true);
  assert.equal(full.isNearLimit, false);

  const downgraded = getSubscriberUsageState(501, 100);
  assert.equal(downgraded.isFull, true);
  assert.equal(downgraded.remaining, 0);

  const unlimited = getSubscriberUsageState(12500, null);
  assert.equal(unlimited.isFull, false);
  assert.equal(unlimited.isNearLimit, false);
  assert.equal(unlimited.limit, null);
});

test("CSV export escapes formula-injection cells starting with = + - @", () => {
  assert.equal(escapeCsvCell("=CMD()"), "'=CMD()");
  assert.equal(escapeCsvCell("+1+2"), "'+1+2");
  assert.equal(escapeCsvCell("-1+2"), "'-1+2");
  assert.equal(escapeCsvCell("@SUM(A1:A2)"), "'@SUM(A1:A2)");
  const csv = formatSubscribersCsv([
    {
      email: "user@example.com",
      consented_at: "2026-12-28T12:00:00Z",
      source_page: "/about",
      consent_text: "=EVIL()",
    },
  ]);
  assert.match(csv, /^Email,Date joined,Source page,Consent text\r\nuser@example\.com,2026-12-28T12:00:00Z,\/about,'=EVIL\(\)$/);
});

test("processNewsletterSubscribe: bot trap, validation, duplicate, full, and no email logging", async () => {
  resetNewsletterRateLimitsForTest();

  const fakeAdmin = (rpcStatus: "subscribed" | "duplicate" | "full") =>
    ({
      from() {
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle: async () => ({
                    data: {
                      id: "store-1",
                      subdomain: "demo",
                      current_plan_name: "starter-store",
                      public_status: "published",
                      billing_status: "active",
                      is_disabled: false,
                      access_mode: "public",
                    },
                    error: null,
                  }),
                };
              },
            };
          },
        };
      },
      async rpc(fn: string) {
        if (fn === "check_stall_rate_limit") return { data: true, error: null };
        return {
          data: [{ status: rpcStatus, current_subscribers: 1, max_subscribers: 500 }],
          error: null,
        };
      },
    }) as any;

  // Bot trap silently succeeds without calling DB.
  const bot = await processNewsletterSubscribe(fakeAdmin("subscribed"), {
    storeId: "store-1",
    email: "bot@example.com",
    honeypot: "http://spam.example",
  });
  assert.deepEqual(bot, { ok: true, status: "ignored", message: NEWSLETTER_SUCCESS_MESSAGE });

  // Invalid email fails honestly.
  const bad = await processNewsletterSubscribe(fakeAdmin("subscribed"), {
    storeId: "store-1",
    email: "not-an-email",
  });
  assert.equal(bad.ok, false);

  // New and duplicate return identical message (do not reveal duplicate).
  const created = await processNewsletterSubscribe(fakeAdmin("subscribed"), {
    storeId: "store-1",
    email: "visitor@example.com",
  });
  const dup = await processNewsletterSubscribe(fakeAdmin("duplicate"), {
    storeId: "store-1",
    email: "visitor@example.com",
  });
  assert.equal(created.ok && created.message, NEWSLETTER_SUCCESS_MESSAGE);
  assert.equal(dup.ok && dup.message, NEWSLETTER_SUCCESS_MESSAGE);

  // Full list returns honest error.
  const full = await processNewsletterSubscribe(fakeAdmin("full"), {
    storeId: "store-1",
    email: "late@example.com",
  });
  assert.deepEqual(full, {
    ok: false,
    statusCode: 409,
    error: NEWSLETTER_FULL_MESSAGE,
    full: true,
  });

  // Never log email addresses in lib/newsletter/subscribe.ts or app/api/storefront/newsletter/route.ts.
  const subSrc = readFileSync(path.resolve(process.cwd(), "lib/newsletter/subscribe.ts"), "utf8");
  const routeSrc = readFileSync(
    path.resolve(process.cwd(), "app/api/storefront/newsletter/route.ts"),
    "utf8"
  );
  assert.doesNotMatch(subSrc, /console\.(log|info|warn|error)/);
  assert.doesNotMatch(routeSrc, /console\.(log|info|warn|error)/);
});

test("processNewsletterSubscribe: concurrent sign-ups at limit-1 allow only one (via pglite)", async () => {
  const { openMigratedDb } = await import("../scripts/pglite-db.mjs");
  const db = await openMigratedDb("supabase/migrations/20261228120000_newsletter_subscribers.sql");
  try {
    const ownerId = "11111111-1111-4111-8111-111111111111";
    const storeId = "22222222-2222-4222-8222-222222222222";
    await db.exec(`
      SELECT set_config('request.jwt.claim.role', 'service_role', true);
      INSERT INTO auth.users (id, email) VALUES ('${ownerId}', 'conc@example.test');
      INSERT INTO public.stores (id, owner_id, subdomain, name, current_plan_name)
        VALUES ('${storeId}', '${ownerId}', 'conc-test', 'Conc Test', 'launch-store');
      INSERT INTO public.newsletter_subscribers (store_id, email)
      SELECT '${storeId}', 'pre' || g || '@example.test' FROM generate_series(1, 99) AS g;
    `);

    const [r1, r2] = await Promise.all([
      db.query(
        `SELECT * FROM public.subscribe_newsletter_visitor($1::uuid, $2, 'agree', '/')`,
        [storeId, "first@example.test"]
      ),
      db.query(
        `SELECT * FROM public.subscribe_newsletter_visitor($1::uuid, $2, 'agree', '/')`,
        [storeId, "second@example.test"]
      ),
    ]);
    const statuses = [
      (r1.rows[0] as { status: string }).status,
      (r2.rows[0] as { status: string }).status,
    ].sort();
    assert.deepEqual(statuses, ["full", "subscribed"]);

    const countRes = await db.query(
      `SELECT COUNT(*)::int AS c FROM public.newsletter_subscribers WHERE store_id = $1::uuid`,
      [storeId]
    );
    assert.equal((countRes.rows[0] as { c: number }).c, 100);
  } finally {
    await db.close();
  }
});

test("search wildcards % and _ are escaped", () => {
  assert.equal(escapeLikePattern("100%"), "100\\%");
  assert.equal(escapeLikePattern("a_b"), "a\\_b");
  assert.equal(escapeLikePattern("a\\b"), "a\\\\b");
  assert.equal(escapeLikePattern("plain@x.com"), "plain@x.com");
});

test("CSV export pages past the 1,000-row cap and keeps every row once, in stable order", async () => {
  const { fetchAllSubscribersForCsv } = await import("../lib/newsletter/export");
  const all = Array.from({ length: 2345 }, (_, i) => ({
    email: `u${i}@example.test`,
    consented_at: "2026-12-28T00:00:00Z",
    source_page: "/",
    consent_text: "agree",
  }));
  const calls: number[] = [];
  const fake: any = {
    from() {
      const q: any = {
        select: () => q,
        eq: () => q,
        order: () => q,
        range: async (from: number, to: number) => {
          calls.push(from);
          // Like Supabase: never more than 1,000 rows per request.
          return { data: all.slice(from, Math.min(to, from + 999) + 1), error: null };
        },
      };
      return q;
    },
  };
  const res: any = await fetchAllSubscribersForCsv(fake, "s1");
  assert.equal(res.rows.length, 2345);
  assert.equal(new Set(res.rows.map((r: any) => r.email)).size, 2345);
  assert.deepEqual(calls, [0, 1000, 2000]);
  const csv = formatSubscribersCsv(res.rows);
  assert.equal(csv.split("\r\n").length, 2346);
});

test("newsletter functions are not callable by anon or authenticated, and an empty plan gets 100", async () => {
  const { openMigratedDb } = await import("../scripts/pglite-db.mjs");
  const db = await openMigratedDb("supabase/migrations/20261228120000_newsletter_subscribers.sql");
  try {
    const fns = [
      "public.newsletter_subscriber_limit(text)",
      "public.get_store_newsletter_entitlements(uuid)",
      "public.subscribe_newsletter_visitor(uuid, text, text, text)",
    ];
    for (const fn of fns) {
      for (const role of ["anon", "authenticated"]) {
        const r: any = await db.query(`SELECT has_function_privilege('${role}', '${fn}', 'EXECUTE') AS ok`);
        assert.equal(r.rows[0].ok, false, `${role} must not execute ${fn}`);
      }
      const r: any = await db.query(`SELECT has_function_privilege('service_role', '${fn}', 'EXECUTE') AS ok`);
      assert.equal(r.rows[0].ok, true, `service_role must execute ${fn}`);
    }

    const owner = "33333333-3333-4333-8333-333333333333";
    const store = "44444444-4444-4444-8444-444444444444";
    await db.exec(`
      INSERT INTO auth.users (id, email) VALUES ('${owner}', 'empty@example.test');
      INSERT INTO public.stores (id, owner_id, subdomain, name, current_plan_name)
        VALUES ('${store}', '${owner}', 'empty-plan', 'Empty Plan', NULL);
    `);
    const ent: any = await db.query(`SELECT * FROM public.get_store_newsletter_entitlements($1::uuid)`, [store]);
    assert.equal(ent.rows[0].max_subscribers, 100);
    const sub: any = await db.query(
      `SELECT * FROM public.subscribe_newsletter_visitor($1::uuid, 'a@example.test', 'agree', '/')`,
      [store]
    );
    assert.equal(sub.rows[0].status, "subscribed");
  } finally {
    await db.close();
  }
});

test("a full list answers the same for an address already on it and a new one (via pglite)", async () => {
  const { openMigratedDb } = await import("../scripts/pglite-db.mjs");
  const db = await openMigratedDb("supabase/migrations/20261228120000_newsletter_subscribers.sql");
  try {
    const owner = "55555555-5555-4555-8555-555555555555";
    const store = "66666666-6666-4666-8666-666666666666";
    await db.exec(`
      INSERT INTO auth.users (id, email) VALUES ('${owner}', 'full@example.test');
      INSERT INTO public.stores (id, owner_id, subdomain, name, current_plan_name)
        VALUES ('${store}', '${owner}', 'full-test', 'Full Test', 'launch-store');
      INSERT INTO public.newsletter_subscribers (store_id, email)
        SELECT '${store}', 'person' || g || '@example.test' FROM generate_series(1, 100) AS g;
    `);
    const existing: any = await db.query(
      `SELECT * FROM public.subscribe_newsletter_visitor($1::uuid, 'person7@example.test', 'x', '/')`,
      [store]
    );
    const fresh: any = await db.query(
      `SELECT * FROM public.subscribe_newsletter_visitor($1::uuid, 'brand-new@example.test', 'x', '/')`,
      [store]
    );
    assert.equal(existing.rows[0].status, "full");
    assert.equal(fresh.rows[0].status, "full");
    assert.deepEqual(existing.rows[0], fresh.rows[0]);
    const c: any = await db.query(`SELECT COUNT(*)::int AS c FROM public.newsletter_subscribers`);
    assert.equal(c.rows[0].c, 100);
  } finally {
    await db.close();
  }
});

test("SQL and TypeScript agree on the limit for every plan alias", async () => {
  const { openMigratedDb } = await import("../scripts/pglite-db.mjs");
  const { SLUG_ALIASES } = await import("../lib/billing/resolveStorePlan");
  const db = await openMigratedDb("supabase/migrations/20261228120000_newsletter_subscribers.sql");
  try {
    const names = [...Object.keys(SLUG_ALIASES), "Premium Website", "Pro Website", "Website and Blog", "Premuim Store", "unknown plan", ""];
    for (const name of names) {
      const r: any = await db.query(
        `SELECT public.newsletter_subscriber_limit(coalesce(public.normalize_entitlement_plan($1), '')) AS lim`,
        [name]
      );
      assert.equal(r.rows[0].lim, getSubscriberLimitForPlan(name), `SQL and TypeScript differ for "${name}"`);
    }
  } finally {
    await db.close();
  }
});

test("table rights: anon has none, authenticated only read and delete, service_role all", async () => {
  const { openMigratedDb } = await import("../scripts/pglite-db.mjs");
  const db = await openMigratedDb("supabase/migrations/20261228120000_newsletter_subscribers.sql");
  try {
    const has = async (role: string, priv: string) =>
      ((await db.query(`SELECT has_table_privilege('${role}', 'public.newsletter_subscribers', '${priv}') AS ok`)) as any).rows[0].ok;
    for (const priv of ["SELECT", "INSERT", "UPDATE", "DELETE"]) {
      assert.equal(await has("anon", priv), false, `anon ${priv}`);
      assert.equal(await has("service_role", priv), true, `service_role ${priv}`);
    }
    assert.equal(await has("authenticated", "SELECT"), true);
    assert.equal(await has("authenticated", "DELETE"), true);
    assert.equal(await has("authenticated", "INSERT"), false);
    assert.equal(await has("authenticated", "UPDATE"), false);
  } finally {
    await db.close();
  }
});

test("over-long email is refused, and the consent line comes from the site's saved settings", async () => {
  const seen: any[] = [];
  const admin: any = {
    from(table: string) {
      const q: any = {
        select: () => q,
        eq: () => q,
        then: (resolve: any) => resolve({ data: [], error: null }),
        maybeSingle: async () =>
          table === "store_theme_configs"
            ? { data: { theme_code: "core", theme_settings: { themeCode: "core", version: 2, tokens: {}, sections: { newsletter: { consentText: "Owner's own consent line" } } } }, error: null }
            : { data: { id: "store-1", subdomain: "demo", current_plan_name: "starter-store", public_status: "published", billing_status: "active", is_disabled: false, access_mode: "public" }, error: null },
      };
      return q;
    },
    async rpc(fn: string, args: any) {
      seen.push({ fn, args });
      if (fn === "check_stall_rate_limit") return { data: true, error: null };
      return { data: [{ status: "subscribed", current_subscribers: 1, max_subscribers: 500 }], error: null };
    },
  };
  const tooLong = await processNewsletterSubscribe(admin, { storeId: "store-1", email: `${"a".repeat(250)}@example.com` });
  assert.equal(tooLong.ok, false);
  assert.equal(seen.filter((c) => c.fn === "subscribe_newsletter_visitor").length, 0);

  const ok = await processNewsletterSubscribe(admin, {
    storeId: "store-1",
    email: "v@example.com",
    // @ts-expect-error the browser value is not part of the input any more
    consentText: "invented by the browser",
  });
  assert.equal(ok.ok, true);
  const call = seen.find((c) => c.fn === "subscribe_newsletter_visitor");
  assert.equal(call.args.p_consent_text, "Owner's own consent line");
});

test("the shared database limiter is used and never sees an email address", async () => {
  const keys: string[] = [];
  const admin: any = {
    from() {
      const q: any = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { id: "store-1", subdomain: "d", current_plan_name: "starter-store", public_status: "published", billing_status: "active", is_disabled: false, access_mode: "public" }, error: null }) };
      return q;
    },
    async rpc(fn: string, args: any) {
      if (fn === "check_stall_rate_limit") {
        keys.push(args.p_key);
        return { data: false, error: null };
      }
      throw new Error("must stop at the limiter");
    },
  };
  const res = await processNewsletterSubscribe(admin, { storeId: "store-1", email: "secret@example.com", clientIp: "203.0.113.9" });
  assert.equal(res.ok, false);
  assert.equal(!res.ok && res.statusCode, 429);
  assert.ok(keys.length >= 1);
  assert.ok(keys.every((k) => k.startsWith("newsletter:") && !k.includes("secret@")));
});
