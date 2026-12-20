import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  adminDomainAction,
  domainOrderView,
  handleStallDomainCheckout,
  listAdminDomainOrders,
  startDomainPurchase,
  type DomainOrderRow,
  type PurchaseDeps,
} from "@/lib/stalls/domainPurchase";
import { domainLaneOf, laneDomainPath, laneOrStall } from "@/lib/stalls/domainLane";
import { domainPurchaseOn, stallDomainPurchaseOn, storeDomainGate } from "@/lib/stalls/domains";
import { adminOrderJson } from "@/lib/stalls/domainAdminShape";
import { emailAdminDomainAlert, emailDomainLive, emailDomainRenewalReminder } from "@/lib/stalls/domainEmail";
import { renderStallEmail } from "@/lib/email/render";
import { stallDomainTablePriceMinor } from "@/lib/stalls/domainPricing";
import { fakeDb } from "./helpers-fake-db";

const contact = {
  firstName: "Ada", lastName: "Lovelace", email: "ada@example.com", phone: "+44 7700 900123",
  address1: "1 High Street", city: "Leeds", state: "West Yorkshire", zip: "LS1 1AA", country: "gb",
};

function setup() {
  const db = fakeDb({ stall_domain_orders: [], store_domains: [], stores: [{ id: "s1", name: "Ada Makes", subdomain: "ada" }] }, { users: { u1: "ada@example.com" } });
  const sessions: any[] = [];
  const stripe: any = {
    checkout: { sessions: { create: async (p: any) => (sessions.push(p), { id: "cs_1", url: "https://stripe.test/1" }), expire: async () => {} } },
    subscriptions: { retrieve: async (id: string) => ({ id, status: "active", metadata: { kind: "stall_domain" }, latest_invoice: "in_1", items: { data: [] } }) },
    invoices: { retrieve: async () => ({ id: "in_1", payment_intent: "pi_1" }) },
    refunds: { create: async () => ({ id: "re_1" }) },
  };
  const alerts: any[] = [];
  const deps: PurchaseDeps = {
    stripe,
    connect: async () => {},
    alertAdmin: async (kind, order) => void alerts.push({ kind, lane: order.lane }),
  };
  return { db, sessions, stripe, deps, alerts };
}

const buy = (t: ReturnType<typeof setup>, lane: any, domain = "ada.com") =>
  startDomainPurchase(
    { stripe: t.stripe, admin: t.db.admin, origin: "http://localhost:3000", probe: async () => "available" as const },
    { store: { id: "s1", country: "GB" }, lane, userId: "u1", customer: { email: "ada@example.com" }, domain, expectedPriceMinor: stallDomainTablePriceMinor("com")!, contact, acceptTerms: true } as any
  );

test("lane detection: stall, website (plan with no products) and store", () => {
  assert.equal(domainLaneOf({ lane: "stall" } as any), "stall");
  assert.equal(domainLaneOf({ current_plan_name: "Stall Plus" } as any), "stall");
  assert.equal(domainLaneOf({ current_plan_name: "basic-site" } as any), "website");
  assert.equal(domainLaneOf({ current_plan_name: "Starter Store" } as any), "store");
  // Starter Site is the both-lane trial: it follows the site's own mode, never the product cap.
  assert.equal(domainLaneOf({ current_plan_name: "starter-site", branding: { kind: "site" } } as any), "website");
  assert.equal(domainLaneOf({ current_plan_name: "starter-site" } as any), "store");
  assert.equal(domainLaneOf({ current_plan_name: "starter-site", lane: "website" } as any), "website");
  assert.equal(domainLaneOf({ current_plan_name: "premium-store", lane: "store" } as any), "store");
  assert.equal(laneOrStall(null), "stall");
  assert.equal(laneOrStall("website"), "website");
  assert.equal(laneOrStall("nonsense"), "stall");
});

test("an order stores its lane and checkout returns to that lane's own domain page", async () => {
  for (const [lane, path] of [["stall", "/dashboard/stall/domain"], ["store", "/dashboard/domain"], ["website", "/dashboard/domain"]] as const) {
    const t = setup();
    const out = await buy(t, lane);
    assert.equal((t.db.tables.stall_domain_orders[0] as any).lane, lane);
    assert.equal(laneDomainPath(lane), path);
    assert.ok(t.sessions[0].success_url.startsWith(`http://localhost:3000${path}?order=${out.orderId}`), lane);
    assert.ok(t.sessions[0].cancel_url.includes(path));
    // Internal Stripe kind stays one value so the webhook handles every lane.
    assert.equal(t.sessions[0].metadata.kind, "stall_domain");
  }
});

test("no lane given means stall (older callers and rows)", async () => {
  const t = setup();
  await buy(t, undefined);
  assert.equal((t.db.tables.stall_domain_orders[0] as any).lane, "stall");
});

test("owner wording follows the lane and never mixes", async () => {
  const t = setup();
  for (const lane of ["stall", "store", "website"] as const) {
    const base = { id: "o", store_id: "s1", user_id: "u1", domain: "ada.com", status: "purchased", price_minor: 1500, currency: "GBP", auto_renew: true, created_at: new Date().toISOString(), expires_at: null, lane } as unknown as DomainOrderRow;
    const connecting = await domainOrderView(t.db.admin, base);
    assert.match(connecting.message, new RegExp(`your ${lane}\\.`));
    const others = ["stall", "store", "website"].filter((l) => l !== lane);
    for (const o of others) assert.doesNotMatch(connecting.message, new RegExp(`\\b${o}\\b`));
    const live = await domainOrderView(t.db.admin, { ...base, status: "active" } as DomainOrderRow);
    assert.match(live.message, new RegExp(`live on your ${lane}\\.`));
  }
});

test("unsupported ending message names the lane", async () => {
  const t = setup();
  await assert.rejects(buy(t, "website", "ada.xyz"), /connect it to your website\./);
});

test("admin queue rows carry the lane (old rows read as stall) and the new-order alert says which", async () => {
  const t = setup();
  for (const lane of ["store", "website"] as const) {
    const { orderId } = await buy(t, lane, `ada${lane}.com`);
    await handleStallDomainCheckout(t.db.admin, { id: "cs_1", payment_status: "paid", subscription: "sub_1", metadata: { kind: "stall_domain", orderId, storeId: "s1", domain: `ada${lane}.com` } } as any, t.deps);
  }
  assert.deepEqual(t.alerts.map((a) => a.lane), ["store", "website"]);
  t.db.tables.stall_domain_orders.push({ id: "old", store_id: "s1", user_id: "u1", domain: "old.com", tld: "com", years: 1, status: "domain_upgrade_needed", price_minor: 1500, currency: "GBP", availability: "available", contact: null, created_at: new Date().toISOString(), paid_at: null, auto_renew: true, registrar: "manual" });
  const rows = await listAdminDomainOrders(t.db.admin, {});
  const byDomain = Object.fromEntries(rows.map((r) => [r.domain, adminOrderJson(r).lane]));
  assert.deepEqual(byDomain, { "adastore.com": "store", "adawebsite.com": "website", "old.com": "stall" });
});

test("emails: wording, owner links and footer follow the lane", async () => {
  const sent: any[] = [];
  const realFetch = globalThis.fetch;
  process.env.RESEND_API_KEY = "re_test";
  globalThis.fetch = (async (_u: any, init: any) => (sent.push(JSON.parse(init.body)), new Response(JSON.stringify({ id: "x" }), { status: 200 }))) as any;
  try {
    for (const lane of ["stall", "store", "website"] as const) {
      sent.length = 0;
      await emailDomainLive({ id: `o-${lane}`, domain: "ada.com", lane }, "ada@example.com", "Ada Makes");
      const mail = sent[0];
      assert.ok(mail, `${lane}: sent`);
      assert.match(mail.subject, new RegExp(`live on your ${lane}$`));
      assert.ok(mail.html.includes(laneDomainPath(lane)), `${lane}: link`);
      for (const other of ["stall", "store", "website"].filter((l) => l !== lane)) {
        assert.doesNotMatch(mail.text, new RegExp(`\\b${other}\\b`, "i"), `${lane}: no "${other}"`);
      }
    }
    sent.length = 0;
    await emailDomainRenewalReminder({ id: "r", domain: "ada.com", expires_at: "2027-01-10T00:00:00Z", lane: "website" }, "ada@example.com", "Ada");
    assert.doesNotMatch(sent[0].text, /\bstall\b/i);
    assert.match(sent[0].text, /Manage your domain/);
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.RESEND_API_KEY;
  }
});

test("admin alert names the lane and the registrar of choice (Cloudflare)", async () => {
  const sent: any[] = [];
  const realFetch = globalThis.fetch;
  process.env.RESEND_API_KEY = "re_test";
  process.env.ADMIN_NOTIFICATION_EMAIL = "admin@example.com";
  globalThis.fetch = (async (_u: any, init: any) => (sent.push(JSON.parse(init.body)), new Response(JSON.stringify({ id: "x" }), { status: 200 }))) as any;
  try {
    await emailAdminDomainAlert("new_order", { id: "a", domain: "ada.com", expires_at: null, lane: "website" }, "Ada");
    assert.match(sent[0].subject, /\(website\)/);
    assert.match(sent[0].text, /A website paid for ada\.com/);
    assert.match(sent[0].text, /Cloudflare/);
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.RESEND_API_KEY;
    delete process.env.ADMIN_NOTIFICATION_EMAIL;
  }
});

test("store and website emails say website/store, not stall, in shared labels", () => {
  const html = (flags: any) => renderStallEmail({ brand: { name: "Ada", storefrontUrl: "https://ada.com", ...flags }, subject: "s", preheader: "p", headline: "h", intro: "i", cta: { label: "Go", url: "https://x.test" }, unsubscribeUrl: "https://x.test/u", unsubscribeLabel: "Manage your domain" });
  const site = html({ isWebsite: true });
  assert.match(site.text, /Manage your domain/);
  assert.doesNotMatch(site.text, /Turn off stall emails/);
  const dflt = renderStallEmail({ brand: { name: "A", isStall: true }, subject: "s", preheader: "p", headline: "h", intro: "i", cta: { label: "Go", url: "https://x.test" }, unsubscribeUrl: "https://x.test/u" });
  assert.match(dflt.text, /Turn off stall emails/);
});

test("plan gate: stores and websites follow the custom-domain rule, upgrade goes to billing", () => {
  assert.equal(storeDomainGate({ customDomainAllowed: true }, "store").allowed, true);
  const no = storeDomainGate({ customDomainAllowed: false }, "website");
  assert.equal(no.allowed, false);
  if (!no.allowed) {
    assert.equal(no.upgradeUrl, "/dashboard/billing");
    assert.match(no.message, /website plan/);
    assert.doesNotMatch(no.message, /\bstall\b/i);
  }
});

test("one switch serves every lane, off by default, needs Stripe, no auto-buy", () => {
  assert.equal(domainPurchaseOn({}), false);
  assert.equal(domainPurchaseOn({ DOMAIN_PURCHASE: "1" }), false);
  assert.equal(domainPurchaseOn({ DOMAIN_PURCHASE: "1", STRIPE_SECRET_KEY: "sk_test_x" }), true);
  assert.equal(domainPurchaseOn({ STALL_DOMAIN_PURCHASE: "1", STRIPE_SECRET_KEY: "sk_test_x" }), true);
  assert.equal(stallDomainPurchaseOn({ DOMAIN_PURCHASE: "1", STRIPE_SECRET_KEY: "sk_test_x" }), true);
  assert.equal(domainPurchaseOn({ DOMAIN_PURCHASE: "0", STRIPE_SECRET_KEY: "sk_test_x" }), false);
});

test("refund once and mark purchased work the same for a store order", async () => {
  const t = setup();
  const { orderId } = await buy(t, "store");
  await handleStallDomainCheckout(t.db.admin, { id: "cs_1", payment_status: "paid", subscription: "sub_1", metadata: { kind: "stall_domain", orderId, storeId: "s1", domain: "ada.com" } } as any, t.deps);
  const o = t.db.tables.stall_domain_orders[0] as any;
  assert.equal(o.status, "domain_upgrade_needed");
  const refunds: any[] = [];
  t.stripe.refunds.create = async (p: any, o: any) => (refunds.push(o?.idempotencyKey), { id: "re_1" });
  t.stripe.subscriptions.cancel = async () => {};
  const done = await adminDomainAction(t.db.admin, orderId, "cannot_register", t.deps, {});
  assert.equal(done.status, "failed_refunded");
  assert.equal(refunds.length, 1);
  assert.match(done.error_message ?? "", /refunded in full/);
  assert.doesNotMatch(done.error_message ?? "", /\bstall\b/i);
});

test("the migration adds the lane column with a stall default and a check", () => {
  const sql = readFileSync("supabase/migrations/20261220270000_domain_orders_lane.sql", "utf8");
  assert.match(sql, /ADD COLUMN IF NOT EXISTS lane text NOT NULL DEFAULT 'stall'/);
  assert.match(sql, /CHECK \(lane IN \('stall', 'store', 'website'\)\)/);
  assert.doesNotMatch(sql, /DROP|DELETE|TRUNCATE/i);
});
