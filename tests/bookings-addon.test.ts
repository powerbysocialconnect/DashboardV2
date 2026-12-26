/**
 * The Bookings add-on against a fake Stripe and a real (local, throwaway) Postgres with the real migration,
 * so the rules in sync_bookings_addon and in the trigger are the ones that are tested.
 */
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import {
  BookingsAddonError,
  cancelBookingsAddon,
  confirmBookingsAddonCheckout,
  handleBookingsAddonCheckout,
  handleBookingsAddonCheckoutExpired,
  handleBookingsAddonSubscription,
  keepBookingsAddon,
  loadAddonStore,
  readBookingsAddonState,
  resumeBookingsAddon,
  startBookingsAddonCheckout,
  stopBookingsAddon,
  sweepBookingsAddons,
  syncBookingsAddon,
} from "@/lib/billing/bookingsAddon";
import { BOOKINGS_ADDON_PRICING, formatBookingsAddonPrice, storeHasBookingsAddon } from "@/lib/bookings/addon";

const SITE = "11111111-1111-4111-8111-111111111111";
const OWNER = "22222222-2222-4222-8222-222222222222";
const user = { id: OWNER, email: "owner@example.test" };
const DAY = 86_400;
let pg: PGlite;

/** The few Supabase calls that the add-on uses, on PGlite. */
const db: any = {
  from(table: string) {
    const where: string[] = [];
    const args: unknown[] = [];
    let set: Record<string, unknown> | null = null;
    let insert: Record<string, unknown> | null = null;
    let columns = "*";
    const arg = (v: unknown) => `$${args.push(v)}`;
    const run = async () => {
      try {
        if (insert) {
          const keys = Object.keys(insert);
          await pg.query(
            `INSERT INTO ${table} (${keys}) VALUES (${keys.map((k) => arg(insert![k]))})`,
            args
          );
          return { data: null, error: null };
        }
        const setSql = set ? Object.entries(set).map(([k, v]) => `${k} = ${arg(v)}`).join(", ") : "";
        const filter = where.map((w) => w.replace(/\?(\d+)/, (_, n) => arg(filters[Number(n)]))).join(" AND ") || "true";
        const sql = set
          ? `UPDATE ${table} SET ${setSql} WHERE ${filter} RETURNING ${columns}`
          : `SELECT ${columns} FROM ${table} WHERE ${filter}`;
        const { rows } = await pg.query<Record<string, unknown>>(sql, args);
        for (const row of rows) for (const [k, v] of Object.entries(row)) if (v instanceof Date) row[k] = v.toISOString();
        return { data: rows, error: null };
      } catch (error) {
        const { message, code } = error as { message: string; code?: string };
        return { data: null, error: { message, code } };
      }
    };
    const filters: unknown[] = [];
    const q: any = {
      select: (c: string) => ((columns = c), q),
      update: (v: Record<string, unknown>) => ((set = v), q),
      insert: (v: Record<string, unknown>) => ((insert = v), q),
      eq: (c: string, v: unknown) => (where.push(`${c} = ?${filters.push(v) - 1}`), q),
      neq: (c: string, v: unknown) => (where.push(`${c} <> ?${filters.push(v) - 1}`), q),
      is: (c: string) => (where.push(`${c} IS NULL`), q),
      not: (c: string) => (where.push(`${c} IS NOT NULL`), q),
      limit: () => q,
      maybeSingle: async () => {
        const { data, error } = await run();
        return { data: (data as unknown[] | null)?.[0] ?? null, error };
      },
      then: (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => run().then(ok, bad),
    };
    return q;
  },
  async rpc(name: string, params: Record<string, unknown>) {
    const keys = Object.keys(params);
    try {
      const { rows } = await pg.query<{ out: unknown }>(
        `SELECT public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`)}) AS out`,
        Object.values(params)
      );
      return { data: rows[0].out, error: null };
    } catch (error) {
      return { data: null, error: { message: (error as Error).message } };
    }
  },
};

type Sub = Record<string, any>;
let subs: Map<string, Sub>;
let sessions: Map<string, Record<string, any>>;
let refunds: Map<string, Record<string, any>>;
let prices: Map<string, Record<string, any>>;
let calls: string[];
let down: boolean;
const missing = () => Object.assign(new Error("No such object"), { code: "resource_missing" });
const get = <T>(map: Map<string, T>, id: string): T => {
  if (down) throw new Error("Stripe is down");
  const found = map.get(id);
  if (!found) throw missing();
  return structuredClone(found);
};
const stripe: any = {
  subscriptions: {
    retrieve: async (id: string) => get(subs, id),
    update: async (id: string, patch: Sub) => {
      const sub = get(subs, id);
      const metadata = { ...sub.metadata, ...patch.metadata };
      for (const key of Object.keys(metadata)) if (metadata[key] === "") delete metadata[key];
      subs.set(id, { ...sub, ...patch, metadata });
      calls.push(`update ${id} ${patch.cancel_at_period_end}`);
      return get(subs, id);
    },
    cancel: async (id: string) => {
      subs.set(id, { ...get(subs, id), status: "canceled" });
      calls.push(`cancel ${id}`);
      return get(subs, id);
    },
  },
  checkout: {
    sessions: {
      create: async (params: Record<string, any>) => {
        const id = `cs_${sessions.size + 1}`;
        sessions.set(id, { id, status: "open", url: `https://stripe.test/${id}`, subscription: null, ...params });
        return get(sessions, id);
      },
      retrieve: async (id: string) => get(sessions, id),
      expire: async (id: string) => {
        const session = get(sessions, id);
        if (session.status !== "open") throw new Error("not open");
        sessions.set(id, { ...session, status: "expired" });
        calls.push(`expire ${id}`);
        if (expiredArrivesAtOnce) await handleBookingsAddonCheckoutExpired(db, get(sessions, id) as any);
      },
    },
  },
  invoices: {
    retrieve: async (id: string) => {
      const sub = [...subs.values()].find((s) => s.latest_invoice === id)!;
      const paid = sub.status !== "past_due";
      return { id, status: paid ? "paid" : "open", amount_paid: paid ? 1 : 0, payment_intent: `pi_${sub.id}`, hosted_invoice_url: `https://stripe.test/${id}` };
    },
  },
  refunds: {
    create: async (params: Record<string, any>, options: { idempotencyKey: string }) => {
      refunds.set(options.idempotencyKey, params);
    },
  },
  prices: {
    retrieve: async (id: string) => get(prices, id),
  },
};

/** Stripe's "expired" message can arrive before our own code goes on. */
let expiredArrivesAtOnce = false;

/** The client pays: the subscription exists in Stripe, and no message has arrived yet. */
function pay(sessionId: string, subId: string): Record<string, any> {
  const session = sessions.get(sessionId)!;
  assert.equal(session.status, "open", "an expired checkout cannot be paid");
  const yearly = session.line_items[0].price === "price_yearly";
  subs.set(subId, {
    id: subId,
    status: "active",
    customer: "cus_addon",
    cancel_at_period_end: false,
    latest_invoice: `in_${subId}`,
    metadata: { ...session.subscription_data.metadata },
    items: { data: [{ price: { recurring: { interval: yearly ? "year" : "month" } }, current_period_end: Math.floor(Date.now() / 1000) + (yearly ? 365 : 30) * DAY }] },
  });
  Object.assign(session, { status: "complete", subscription: subId, amount_total: 1 });
  return session;
}
const patchSub = (id: string, patch: Sub) => subs.set(id, { ...subs.get(id)!, ...patch });
const event = (id: string) => handleBookingsAddonSubscription(db, stripe, structuredClone(subs.get(id)) as any);
const row = async () => (await loadAddonStore(db, SITE))!;
const isOn = async () => storeHasBookingsAddon(await row());
const start = (interval: "monthly" | "yearly" = "monthly") =>
  startBookingsAddonCheckout(db, stripe, { storeId: SITE, user, interval, origin: "http://localhost" });
const setSite = (sql: string) => pg.exec(`UPDATE public.stores SET ${sql} WHERE id = '${SITE}'`);
const refused = (code: string) => (error: unknown) => error instanceof BookingsAddonError && error.code === code;
async function buy(subId = "sub_1", interval: "monthly" | "yearly" = "monthly") {
  const { url } = await start(interval);
  const session = pay(url.split("/").pop()!, subId);
  assert.equal(await handleBookingsAddonCheckout(db, stripe, session as any), true);
  return session;
}

const log = console.error;
before(async () => {
  console.error = () => {};
  pg = new PGlite();
  await pg.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ SELECT nullif(current_setting('test.role', true), '') $$;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT null::uuid $$;
    CREATE TABLE public.stores (id uuid PRIMARY KEY, owner_id uuid, lane text, current_plan_name text, branding jsonb DEFAULT '{}',
      public_status text DEFAULT 'active', billing_status text DEFAULT 'active');
    CREATE TABLE public.addon_purchases (id serial PRIMARY KEY, user_id uuid, store_id uuid, addon_slug text, stripe_session_id text UNIQUE,
      stripe_price_id text, amount_pence int, source text, status text, details jsonb);`);
  await pg.exec(fs.readFileSync(new URL("../supabase/migrations/20261225200000_bookings_addon.sql", import.meta.url), "utf8"));
});
after(async () => {
  console.error = log;
  await pg.close();
});
beforeEach(async () => {
  subs = new Map();
  sessions = new Map();
  refunds = new Map();
  prices = new Map([
    [
      "price_monthly",
      {
        id: "price_monthly",
        active: true,
        unit_amount: BOOKINGS_ADDON_PRICING.monthly.amountPence,
        currency: BOOKINGS_ADDON_PRICING.currency,
        recurring: { interval: BOOKINGS_ADDON_PRICING.monthly.stripeInterval, interval_count: 1 },
      },
    ],
    [
      "price_yearly",
      {
        id: "price_yearly",
        active: true,
        unit_amount: BOOKINGS_ADDON_PRICING.yearly.amountPence,
        currency: BOOKINGS_ADDON_PRICING.currency,
        recurring: { interval: BOOKINGS_ADDON_PRICING.yearly.stripeInterval, interval_count: 1 },
      },
    ],
  ]);
  calls = [];
  down = false;
  expiredArrivesAtOnce = false;
  process.env.STRIPE_ADDON_BOOKINGS_MONTHLY = "price_monthly";
  process.env.STRIPE_ADDON_BOOKINGS_YEARLY = "price_yearly";
  await pg.exec(`TRUNCATE public.stores, public.addon_purchases;
    INSERT INTO public.stores (id, owner_id, lane, current_plan_name) VALUES ('${SITE}', '${OWNER}', 'website', 'pro-site')`);
});

test("buying monthly and yearly switches it on, and never uses the main site's metadata names", async () => {
  for (const interval of ["monthly", "yearly"] as const) {
    const session = await buy(`sub_${interval}`, interval);
    const site = await row();
    assert.equal(await isOn(), true);
    assert.equal(site.bookings_addon_interval, interval);
    assert.equal(site.bookings_addon_checkout_session_id, null);
    assert.equal(session.line_items[0].price, `price_${interval}`);
    for (const metadata of [session.metadata, session.subscription_data.metadata]) {
      assert.equal("storeId" in metadata || "userId" in metadata, false);
    }
    patchSub(`sub_${interval}`, { status: "canceled" });
    await event(`sub_${interval}`);
    assert.equal(await isOn(), false);
  }
});

test("a price that is not set up cannot be bought", async () => {
  process.env.STRIPE_ADDON_BOOKINGS_YEARLY = " ";
  await assert.rejects(start("yearly"), refused("addon_price_missing"));
  assert.deepEqual((await readBookingsAddonState(stripe, await row(), true)).options, { monthly: true, yearly: false });
  assert.equal(sessions.size, 0);
});

test("stores, stalls, websites without a plan and closed websites cannot buy it", async () => {
  for (const sql of [
    "lane = 'store', current_plan_name = 'pro'",
    "lane = 'store', current_plan_name = 'website-store-blog'",
    "lane = 'stall', current_plan_name = 'stall-pro'",
    "lane = 'website', current_plan_name = NULL",
    "current_plan_name = 'pro-site', billing_status = 'suspended'",
    "billing_status = 'active', public_status = 'trashed'",
  ]) {
    await setSite(sql);
    await assert.rejects(start(), refused("not_eligible"), sql);
  }
  assert.equal(sessions.size, 0);
});

test("repeated messages change nothing and save one purchase", async () => {
  const session = await buy();
  await handleBookingsAddonCheckout(db, stripe, session as any);
  await event("sub_1");
  await event("sub_1");
  const { rows } = await pg.query("SELECT * FROM public.addon_purchases");
  assert.equal(rows.length, 1);
  assert.equal(await isOn(), true);
  assert.deepEqual(calls, []);
});

test("messages out of order: the live subscription decides, not the message", async () => {
  await buy();
  const old = structuredClone(subs.get("sub_1"));
  patchSub("sub_1", { status: "canceled" });
  await handleBookingsAddonSubscription(db, stripe, old as any);
  assert.equal(await isOn(), false);
  // An answer that was asked for before the last one, and arrives after it.
  await setSite("bookings_addon_status = 'active', bookings_addon_active = true, bookings_addon_checked_at = now() + interval '1 minute'");
  patchSub("sub_1", { status: "past_due" });
  assert.equal(await syncBookingsAddon(db, stripe, "sub_1"), "stale");
  assert.equal(await isOn(), true);
});

test("an old success link does not switch a cancelled add-on back on", async () => {
  const session = await buy();
  patchSub("sub_1", { status: "canceled" });
  await event("sub_1");
  await confirmBookingsAddonCheckout(db, stripe, SITE, session.id);
  assert.equal(await isOn(), false);
});

test("an old cancelled success link opened after re-buying keeps the new active subscription untouched", async () => {
  const oldSession = await buy("sub_1");
  patchSub("sub_1", { status: "canceled" });
  await event("sub_1");
  assert.equal(await isOn(), false);

  await buy("sub_2");
  assert.equal(await isOn(), true);
  assert.equal((await row()).bookings_addon_subscription_id, "sub_2");

  // Reopen the old cancelled session link: live subscription read sees canceled and leaves sub_2 intact.
  await confirmBookingsAddonCheckout(db, stripe, SITE, oldSession.id);
  assert.equal(await isOn(), true);
  assert.equal((await row()).bookings_addon_subscription_id, "sub_2");
});

test("a success link of another website does nothing", async () => {
  const { url } = await start();
  const session = pay(url.split("/").pop()!, "sub_1");
  await confirmBookingsAddonCheckout(db, stripe, "33333333-3333-4333-8333-333333333333", session.id);
  assert.equal(await isOn(), false);
});

test("a failed renewal switches it off, paying the invoice switches it back on", async () => {
  await buy();
  patchSub("sub_1", { status: "past_due" });
  await event("sub_1");
  assert.equal(await isOn(), false);
  assert.equal((await readBookingsAddonState(stripe, await row(), true)).payUrl, "https://stripe.test/in_sub_1");
  assert.equal((await readBookingsAddonState(stripe, await row(), false)).payUrl, null);
  await assert.rejects(start(), refused("payment_failed"));
  patchSub("sub_1", { status: "active" });
  await event("sub_1");
  assert.equal(await isOn(), true);
});

test("cancelling keeps it on until the paid time ends; keeping it undoes that", async () => {
  await buy();
  await cancelBookingsAddon(db, stripe, SITE);
  assert.equal((await row()).bookings_addon_cancel_at_period_end, true);
  assert.equal(await isOn(), true);
  await keepBookingsAddon(db, stripe, SITE);
  assert.equal((await row()).bookings_addon_cancel_at_period_end, false);
});

test("cancelling a failed payment ends it now, and it can be bought again", async () => {
  await buy();
  patchSub("sub_1", { status: "past_due" });
  await event("sub_1");
  await cancelBookingsAddon(db, stripe, SITE);
  assert.equal(subs.get("sub_1")!.status, "canceled");
  await buy("sub_2");
  assert.equal(sessions.get("cs_2")!.customer, "cus_addon");
  assert.equal((await row()).bookings_addon_subscription_id, "sub_2");
  assert.equal(await isOn(), true);
});

test("two checkouts at once: one can be paid, the other is closed", async () => {
  const results = await Promise.allSettled([start("monthly"), start("yearly")]);
  assert.deepEqual(results.map((r) => r.status).sort(), ["fulfilled", "rejected"]);
  assert.equal([...sessions.values()].filter((s) => s.status === "open").length, 1);
  // Asking again gives the same page, and another interval closes the first one.
  const open = [...sessions.values()].find((s) => s.status === "open")!;
  const interval = open.metadata.bookings_interval;
  assert.equal((await start(interval)).url, open.url);
  await start(interval === "monthly" ? "yearly" : "monthly");
  assert.equal(sessions.get(open.id)!.status, "expired");
});

test("changing from monthly to yearly works when Stripe's message about the closed checkout comes first", async () => {
  expiredArrivesAtOnce = true;
  await start("monthly");
  const { url } = await start("yearly");
  const open = [...sessions.values()].filter((s) => s.status === "open");
  assert.deepEqual(open.map((s) => s.url), [url]);
  assert.equal((await row()).bookings_addon_checkout_session_id, open[0].id);
});

test("a second paid subscription is refunded once and ended", async () => {
  await buy();
  subs.set("sub_2", { ...structuredClone(subs.get("sub_1")!), id: "sub_2", latest_invoice: "in_sub_2" });
  await event("sub_2");
  await event("sub_2");
  assert.equal(subs.get("sub_2")!.status, "canceled");
  assert.deepEqual([...refunds.values()], [{ payment_intent: "pi_sub_2", reason: "duplicate" }]);
  assert.equal((await row()).bookings_addon_subscription_id, "sub_1");
  assert.equal(await isOn(), true);
});

test("a paid second subscription replaces one that ended without a message", async () => {
  await buy();
  patchSub("sub_1", { status: "canceled" });
  subs.set("sub_2", { ...structuredClone(subs.get("sub_1")!), id: "sub_2", status: "active" });
  await event("sub_2");
  assert.equal((await row()).bookings_addon_subscription_id, "sub_2");
  assert.equal(refunds.size, 0);
});

test("a deleted website: the payment is refunded and the subscription ends", async () => {
  await buy();
  await pg.exec("DELETE FROM public.stores");
  await event("sub_1");
  assert.equal(subs.get("sub_1")!.status, "canceled");
  assert.equal(refunds.size, 1);
});

test("an admin grant works without Stripe, and no message changes it", async () => {
  await setSite("bookings_addon_admin_grant = true");
  assert.equal(await isOn(), true);
  await buy();
  patchSub("sub_1", { status: "canceled" });
  await event("sub_1");
  assert.equal((await row()).bookings_addon_active, false);
  assert.equal(await isOn(), true);
});

test("closing a website stops the renewal, and restoring turns it back on", async () => {
  await buy();
  assert.equal(await stopBookingsAddon(db, stripe, SITE, "trash"), "stopped");
  assert.equal(subs.get("sub_1")!.cancel_at_period_end, true);
  await setSite("public_status = 'trashed'");
  assert.equal(await resumeBookingsAddon(db, stripe, SITE), false);
  await setSite("public_status = 'active'");
  assert.equal(await resumeBookingsAddon(db, stripe, SITE), true);
  assert.equal(subs.get("sub_1")!.cancel_at_period_end, false);
});

test("restoring does not undo the owner's own cancellation", async () => {
  await buy();
  await cancelBookingsAddon(db, stripe, SITE);
  assert.equal(await stopBookingsAddon(db, stripe, SITE, "trash"), "none");
  assert.equal(await resumeBookingsAddon(db, stripe, SITE), false);
  assert.equal(subs.get("sub_1")!.cancel_at_period_end, true);
});

test("deleting a website ends the add-on now, and stops when Stripe is down", async () => {
  await buy();
  down = true;
  await assert.rejects(stopBookingsAddon(db, stripe, SITE, "delete"));
  down = false;
  assert.equal(await stopBookingsAddon(db, stripe, SITE, "delete"), "ended");
  assert.equal(subs.get("sub_1")!.status, "canceled");
});

test("a checkout that was open while the website closed does not keep renewing", async () => {
  const { url } = await start();
  const session = pay(url.split("/").pop()!, "sub_1");
  await setSite("billing_status = 'suspended'");
  await handleBookingsAddonCheckout(db, stripe, session as any);
  assert.equal(subs.get("sub_1")!.cancel_at_period_end, true);
});

test("the daily job follows a plan that ended or came back elsewhere, and a missed message", async () => {
  await buy();
  await setSite("billing_status = 'canceled'");
  assert.deepEqual(await sweepBookingsAddons(db, stripe), { stopped: 1, resumed: 0, failed: 0 });
  assert.equal(subs.get("sub_1")!.cancel_at_period_end, true);
  assert.deepEqual(await sweepBookingsAddons(db, stripe), { stopped: 0, resumed: 0, failed: 0 });
  await setSite("billing_status = 'active'");
  assert.deepEqual(await sweepBookingsAddons(db, stripe), { stopped: 0, resumed: 1, failed: 0 });
  patchSub("sub_1", { status: "canceled" });
  await setSite("bookings_addon_period_end = now() - interval '2 hours'");
  await sweepBookingsAddons(db, stripe);
  assert.equal(await isOn(), false);
});

test("an expired checkout frees the website for a new one", async () => {
  const { url } = await start();
  const id = url.split("/").pop()!;
  sessions.get(id)!.status = "expired";
  assert.equal(await handleBookingsAddonCheckoutExpired(db, sessions.get(id) as any), true);
  assert.equal((await row()).bookings_addon_checkout_session_id, null);
  await start();
});

test("messages about anything else are left alone", async () => {
  const other = { id: "sub_plan", metadata: { storeId: SITE } } as any;
  assert.equal(await handleBookingsAddonSubscription(db, stripe, other), false);
  assert.equal(await handleBookingsAddonCheckout(db, stripe, other), false);
  assert.equal(await handleBookingsAddonCheckoutExpired(db, other), false);
});

test("an owner cannot write the add-on columns", async () => {
  await pg.exec("SET test.role = 'authenticated'");
  try {
    await assert.rejects(setSite("bookings_addon_active = true"), /protected store column/);
    await assert.rejects(setSite("bookings_addon_admin_grant = true"), /protected store column/);
  } finally {
    await pg.exec("RESET test.role");
  }
  assert.equal(await isOn(), false);
});

test("single-source pricing labels match £12/month and £120/year", () => {
  assert.equal(BOOKINGS_ADDON_PRICING.currency, "gbp");
  assert.equal(BOOKINGS_ADDON_PRICING.monthly.amountPence, 1200);
  assert.equal(BOOKINGS_ADDON_PRICING.yearly.amountPence, 12000);
  assert.equal(formatBookingsAddonPrice("monthly"), "£12/month");
  assert.equal(formatBookingsAddonPrice("yearly"), "£120/year");
});

test("checkout refuses purchase when Stripe price mismatches amount, currency, interval, or active flag", async () => {
  // Wrong amount (1500 instead of 1200)
  prices.set("price_monthly", {
    id: "price_monthly",
    active: true,
    unit_amount: 1500,
    currency: "gbp",
    recurring: { interval: "month", interval_count: 1 },
  });
  await assert.rejects(start("monthly"), refused("addon_price_mismatch"));

  // Wrong currency (usd instead of gbp)
  prices.set("price_monthly", {
    id: "price_monthly",
    active: true,
    unit_amount: 1200,
    currency: "usd",
    recurring: { interval: "month", interval_count: 1 },
  });
  await assert.rejects(start("monthly"), refused("addon_price_mismatch"));

  // Wrong interval (year instead of month)
  prices.set("price_monthly", {
    id: "price_monthly",
    active: true,
    unit_amount: 1200,
    currency: "gbp",
    recurring: { interval: "year", interval_count: 1 },
  });
  await assert.rejects(start("monthly"), refused("addon_price_mismatch"));

  // Wrong interval_count (2 instead of 1)
  prices.set("price_yearly", {
    id: "price_yearly",
    active: true,
    unit_amount: 12000,
    currency: "gbp",
    recurring: { interval: "year", interval_count: 2 },
  });
  await assert.rejects(start("yearly"), refused("addon_price_mismatch"));

  // Inactive price
  prices.set("price_yearly", {
    id: "price_yearly",
    active: false,
    unit_amount: 12000,
    currency: "gbp",
    recurring: { interval: "year", interval_count: 1 },
  });
  await assert.rejects(start("yearly"), refused("addon_price_mismatch"));

  // No checkout session was created for any mismatch
  assert.equal(sessions.size, 0);
});
