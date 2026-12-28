import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  SUBSCRIBER_LIMITS,
  escapeCsvCell,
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
  assert.equal(getSubscriberLimitForPlan(null), 0);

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
      async rpc() {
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
