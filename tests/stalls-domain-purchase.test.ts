import test from "node:test";
import assert from "node:assert/strict";
import {
  activateIfLive,
  adminDomainAction,
  domainOrderView,
  handleStallDomainCheckout,
  handleStallDomainCheckoutExpired,
  listAdminDomainOrders,
  listDomainOrderViews,
  resumeDomainOrder,
  runDomainRenewalReminders,
  searchDomains,
  startDomainPurchase,
  syncStallDomainSubscription,
  validateContact,
  type DomainOrderRow,
  type PurchaseDeps,
} from "@/lib/stalls/domainPurchase";
import { mockRegistrar, resetMockRegistrar } from "@/lib/stalls/domainRegistrar";
import { adminScreenStatus, parseAdminAction } from "@/lib/stalls/domainAdminShape";
import { parseDomainQuery, STALL_DOMAIN_COST_USD, stallDomainCostMinor, stallDomainPriceMinor, stallDomainTablePriceMinor } from "@/lib/stalls/domainPricing";
import { fakeDb } from "./helpers-fake-db";

const contact = {
  firstName: "Ada", lastName: "Lovelace", email: "ada@example.com", phone: "+44 7700 900123",
  address1: "1 High Street", city: "Leeds", state: "West Yorkshire", zip: "LS1 1AA", country: "gb",
};
const store = { id: "s1", country: "GB" };
const free = async () => "available" as const;

function fakeStripe() {
  const sessions: any[] = [];
  const refunds: any[] = [];
  const cancelled: string[] = [];
  const expired: string[] = [];
  const state = { refundFails: false };
  const stripe: any = {
    checkout: {
      sessions: {
        create: async (p: any, o: any) => (sessions.push({ ...p, key: o?.idempotencyKey }), { id: `cs_${sessions.length}`, url: `https://stripe.test/${sessions.length}` }),
        expire: async (id: string) => void expired.push(id),
      },
    },
    subscriptions: {
      retrieve: async (id: string) => ({ id, status: "active", cancel_at_period_end: false, metadata: { kind: "stall_domain" }, latest_invoice: "in_1", items: { data: [] } }),
      cancel: async (id: string) => void cancelled.push(id),
    },
    invoices: { retrieve: async () => ({ id: "in_1", payment_intent: "pi_1" }) },
    refunds: {
      create: async (p: any, o: any) => {
        if (state.refundFails) throw new Error("stripe down");
        refunds.push({ ...p, key: o?.idempotencyKey });
        return { id: "re_1" };
      },
    },
  };
  return { stripe, sessions, refunds, cancelled, expired, state };
}

function setup(rows: Record<string, any[]> = {}) {
  const db = fakeDb(
    { stall_domain_orders: [], store_domains: [], stores: [{ id: "s1", name: "Ada Makes", subdomain: "ada" }], ...rows },
    {
      users: { u1: "ada@example.com" },
      conflict: (table, row, others) =>
        table === "stall_domain_orders" &&
        ["domain_upgrade_needed", "registering", "purchased", "connected", "active"].includes(row.status) &&
        others.some((o) => o.domain === row.domain && ["domain_upgrade_needed", "registering", "purchased", "connected", "active"].includes(o.status)),
    }
  );
  const fs = fakeStripe();
  const connects: string[] = [];
  const verified: string[] = [];
  const notified: string[] = [];
  const deps: PurchaseDeps = {
    stripe: fs.stripe,
    connect: async (storeId, domain) => {
      connects.push(domain);
      db.tables.store_domains.push(
        { id: `d-${connects.length}a`, store_id: storeId, domain: `www.${domain}`, verification_status: "pending", ssl_status: "pending", redirect_target: null },
        { id: `d-${connects.length}b`, store_id: storeId, domain, verification_status: "pending", ssl_status: "pending", redirect_target: `www.${domain}` }
      );
    },
    verify: async (id) => {
      verified.push(id);
    },
    notifyActive: async (o) => void notified.push(o.domain),
  };
  return { db, fs, deps, connects, verified, notified };
}

async function buy(t: ReturnType<typeof setup>, domain = "ada.com", over: Record<string, unknown> = {}) {
  return startDomainPurchase(
    { stripe: t.fs.stripe, admin: t.db.admin, origin: "http://localhost:3000", probe: free },
    { store, userId: "u1", customer: { email: "ada@example.com" }, domain, expectedPriceMinor: stallDomainTablePriceMinor(domain.split(".").slice(1).join("."))!, contact, acceptTerms: true, ...over } as any
  );
}

const paidSession = (orderId: string, over: any = {}) =>
  ({ id: "cs_1", payment_status: "paid", subscription: "sub_1", metadata: { kind: "stall_domain", orderId, storeId: "s1", domain: "ada.com" }, ...over }) as any;

async function paid(t: ReturnType<typeof setup>, domain = "ada.com") {
  const { orderId } = await buy(t, domain);
  await handleStallDomainCheckout(t.db.admin, paidSession(orderId), t.deps);
  return orderId;
}
const row = (t: ReturnType<typeof setup>, id: string) => t.db.tables.stall_domain_orders.find((r) => r.id === id) as DomainOrderRow;

test("prices: GBP 15 floor, clean pound figures, premium refused, only listed endings", () => {
  assert.equal(stallDomainTablePriceMinor("co.uk"), 1500);
  assert.equal(stallDomainTablePriceMinor("uk"), 1500);
  assert.equal(stallDomainTablePriceMinor("com"), 2300);
  assert.equal(stallDomainTablePriceMinor("shop"), 5500);
  assert.equal(stallDomainTablePriceMinor("store"), 5000);
  assert.equal(stallDomainTablePriceMinor("zzz"), null);
  assert.equal(stallDomainPriceMinor(2400, 2400), null);
});

test("no ending sells below what it costs us (dearest registrar renewal + VAT + Stripe fees)", () => {
  for (const [tld, usd] of Object.entries(STALL_DOMAIN_COST_USD)) {
    const price = stallDomainTablePriceMinor(tld)!;
    assert.ok(price >= stallDomainCostMinor(usd), `${tld}: ${price} is below cost ${stallDomainCostMinor(usd)}`);
    assert.ok(price >= 1500 && price % 100 === 0, `${tld} is a clean figure of at least 15 pounds`);
  }
});

test("parseDomainQuery handles names, endings, co.uk and junk", () => {
  assert.deepEqual(parseDomainQuery("MyBrand"), { label: "mybrand", tld: null });
  assert.deepEqual(parseDomainQuery("https://www.mybrand.co.uk/"), { label: "mybrand", tld: "co.uk" });
  assert.equal(parseDomainQuery("a--b.com"), null);
  assert.equal(parseDomainQuery(""), null);
});

test("contact validation: normalises phone and country, reports each bad field", () => {
  const ok = validateContact(contact);
  assert.ok(ok.ok);
  if (ok.ok) {
    assert.equal(ok.contact.phone, "+447700900123");
    assert.equal(ok.contact.country, "GB");
  }
  const bad = validateContact({ ...contact, email: "nope", phone: "123", firstName: "" });
  assert.ok(!bad.ok);
  if (!bad.ok) assert.deepEqual(Object.keys(bad.fields).sort(), ["email", "firstName", "phone"]);
});

test("search: any listed ending, taken here and unconfirmed are marked, unsupported ending explained", async () => {
  const t = setup({ store_domains: [{ domain: "www.taken.com", store_id: "x" }] });
  const out = await searchDomains(t.db.admin, { probe: async (d) => (d.endsWith(".shop") ? "unconfirmed" : "available") }, "taken.co.uk");
  assert.equal(out.results[0].domain, "taken.co.uk");
  assert.ok(out.results.some((r) => r.domain === "taken.com" && !r.available && r.unavailableReason === "taken"));
  const shop = out.results.find((r) => r.tld === "shop")!;
  assert.ok(shop.available && !shop.availabilityConfirmed && shop.unavailableReason === "unconfirmed");
  const odd = await searchDomains(t.db.admin, { probe: free }, "mybrand.xyzzy");
  assert.equal(odd.unsupported.length, 1);
  assert.match(odd.unsupported[0].message, /for stalls/);
  assert.doesNotMatch(odd.unsupported[0].message, /connect/);
});

test("buy: needs terms, valid contact, a listed ending, the shown price, and a free name", async () => {
  const t = setup();
  await assert.rejects(buy(t, "ada.com", { acceptTerms: false }), { code: "TERMS_REQUIRED" });
  await assert.rejects(buy(t, "ada.com", { contact: { ...contact, email: "x" } }), { code: "CONTACT_INVALID" });
  await assert.rejects(buy(t, "ada.xyzzy", { expectedPriceMinor: 1500 }), { code: "UNSUPPORTED_TLD" });
  await assert.rejects(buy(t, "ada.com", { expectedPriceMinor: 999 }), { code: "PRICE_CHANGED" });
  await assert.rejects(
    startDomainPurchase({ stripe: t.fs.stripe, admin: t.db.admin, origin: "o", probe: async () => "taken" }, { store, userId: "u1", customer: {}, domain: "ada.com", expectedPriceMinor: 1500, contact, acceptTerms: true }),
    { code: "DOMAIN_UNAVAILABLE" }
  );
  assert.equal(t.fs.sessions.length, 0);
  assert.equal(t.db.tables.stall_domain_orders.length, 0);
});

test("buy: creates an order and a yearly GBP checkout with the right metadata; a .co.uk works", async () => {
  const t = setup();
  const out = await buy(t, "ada.co.uk");
  assert.match(out.checkoutUrl, /^https:\/\/stripe\.test/);
  const s = t.fs.sessions[0];
  assert.equal(s.mode, "subscription");
  assert.equal(s.line_items[0].price_data.currency, "gbp");
  assert.equal(s.line_items[0].price_data.unit_amount, 1500);
  assert.equal(s.line_items[0].price_data.recurring.interval, "year");
  assert.equal(s.metadata.kind, "stall_domain");
  assert.equal(s.metadata.orderId, out.orderId);
  assert.equal(s.key, `stall-domain-order-${out.orderId}`);
  assert.equal(row(t, out.orderId).status, "awaiting_payment");
  assert.equal(row(t, out.orderId).registrar, "manual");
});

test("buy: a second checkout for the same stall closes the first", async () => {
  const t = setup();
  const a = await buy(t, "ada.com");
  const b = await buy(t, "ada.shop");
  assert.equal(row(t, a.orderId).status, "cancelled");
  assert.equal(row(t, a.orderId).contact, null);
  assert.deepEqual(t.fs.expired, ["cs_1"]);
  assert.equal(row(t, b.orderId).status, "awaiting_payment");
});

test("payment: the order waits for an admin, nothing is registered or refunded", async () => {
  const t = setup();
  const id = await paid(t);
  assert.equal(row(t, id).status, "domain_upgrade_needed");
  assert.equal(row(t, id).stripe_subscription_id, "sub_1");
  assert.equal(t.fs.refunds.length, 0);
  assert.equal(t.connects.length, 0);
  const view = await domainOrderView(t.db.admin, row(t, id));
  assert.equal(view.state, "pending");
  assert.match(view.message, /registering/);
  assert.match(view.message, /full refund/);
});

test("payment webhook twice does the same as once", async () => {
  const t = setup();
  const { orderId } = await buy(t);
  await handleStallDomainCheckout(t.db.admin, paidSession(orderId), t.deps);
  await handleStallDomainCheckout(t.db.admin, paidSession(orderId), t.deps);
  assert.equal(row(t, orderId).status, "domain_upgrade_needed");
  assert.equal(t.fs.refunds.length, 0);
});

test("a payment for a cancelled order is refunded; other kinds of checkout are ignored; unpaid is waited for", async () => {
  const t = setup();
  const { orderId } = await buy(t);
  await handleStallDomainCheckoutExpired(t.db.admin, { metadata: { kind: "stall_domain", orderId } } as any);
  assert.equal(row(t, orderId).status, "cancelled");
  await handleStallDomainCheckout(t.db.admin, paidSession(orderId), t.deps);
  assert.equal(t.fs.refunds.length, 1);
  assert.equal(row(t, orderId).status, "cancelled");
  assert.equal(await handleStallDomainCheckout(t.db.admin, { metadata: { kind: "stall_plan" } } as any, t.deps), false);
  const u = await buy(t, "other.com");
  await handleStallDomainCheckout(t.db.admin, paidSession(u.orderId, { payment_status: "unpaid" }), t.deps);
  assert.equal(row(t, u.orderId).status, "awaiting_payment");
});

test("two stalls paying for one domain: the second is refunded in full", async () => {
  const t = setup({ stores: [{ id: "s1" }, { id: "s2" }] });
  const first = await paid(t, "dup.com");
  const second = await startDomainPurchase(
    { stripe: t.fs.stripe, admin: t.db.admin, origin: "o", probe: free },
    { store: { id: "s2", country: "GB" }, userId: "u2", customer: {}, domain: "dup.com", expectedPriceMinor: 1500, contact, acceptTerms: true }
  ).catch((e) => e);
  assert.equal(second.code, "DOMAIN_UNAVAILABLE"); // already caught at the search step
  // a race: the other order was awaiting payment when this one was created
  t.db.tables.stall_domain_orders.push({ id: "late", store_id: "s2", user_id: "u2", domain: "dup.com", status: "awaiting_payment", contact, years: 1, price_minor: 1500, currency: "GBP", attempts: 0, created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
  await handleStallDomainCheckout(t.db.admin, paidSession("late", { subscription: "sub_2", metadata: { kind: "stall_domain", orderId: "late", storeId: "s2", domain: "dup.com" } }), t.deps);
  assert.equal(row(t, "late").status, "failed_refunded");
  assert.equal(row(t, "late").contact, null);
  assert.equal(t.fs.refunds.length, 1);
  assert.equal(row(t, first).status, "domain_upgrade_needed");
});

test("admin queue lists paid orders with stall, owner, domain, amount and contact", async () => {
  const t = setup();
  await paid(t);
  const q = await listAdminDomainOrders(t.db.admin);
  assert.equal(q.length, 1);
  assert.equal(q[0].domain, "ada.com");
  assert.equal(q[0].amountMinor, 2300);
  assert.equal(q[0].stall.name, "Ada Makes");
  assert.equal(q[0].ownerEmail, "ada@example.com");
  assert.equal(q[0].contact?.firstName, "Ada");
  assert.equal(q[0].status, "domain_upgrade_needed");
});

test("admin flow: mark purchased, connect, not live yet, then live emails the owner once", async () => {
  const t = setup();
  const id = await paid(t);
  await assert.rejects(adminDomainAction(t.db.admin, id, "connect", t.deps), { code: "INVALID_TRANSITION" });
  let o = await adminDomainAction(t.db.admin, id, "mark_purchased", t.deps, { note: "bought at registrar" });
  assert.equal(o.status, "purchased");
  assert.ok(o.expires_at);
  await assert.rejects(adminDomainAction(t.db.admin, id, "mark_purchased", t.deps), { code: "INVALID_TRANSITION" });
  o = await adminDomainAction(t.db.admin, id, "connect", t.deps);
  assert.equal(o.status, "connected");
  assert.deepEqual(t.connects, ["ada.com"]);
  assert.equal(t.notified.length, 0);
  // DNS starts working
  for (const d of t.db.tables.store_domains) Object.assign(d, { verification_status: "verified", ssl_status: "active" });
  o = await adminDomainAction(t.db.admin, id, "check", t.deps);
  assert.equal(o.status, "active");
  assert.equal(o.contact, null);
  assert.deepEqual(t.notified, ["ada.com"]);
  await activateIfLive(t.db.admin, o, t.deps);
  await assert.rejects(adminDomainAction(t.db.admin, id, "check", t.deps), { code: "INVALID_TRANSITION" });
  assert.equal(t.notified.length, 1);
  assert.equal((await domainOrderView(t.db.admin, o)).state, "active");
});

test("connecting twice does not add the domain twice", async () => {
  const t = setup();
  const id = await paid(t);
  await adminDomainAction(t.db.admin, id, "mark_purchased", t.deps);
  await adminDomainAction(t.db.admin, id, "connect", t.deps);
  await adminDomainAction(t.db.admin, id, "connect", t.deps);
  assert.equal(t.connects.length, 1);
});

test("a connect failure keeps the order purchased, with the reason for the admin", async () => {
  const t = setup();
  const id = await paid(t);
  await adminDomainAction(t.db.admin, id, "mark_purchased", t.deps);
  t.deps.connect = async () => {
    throw new Error("Vercel said no");
  };
  await assert.rejects(adminDomainAction(t.db.admin, id, "connect", t.deps));
  assert.equal(row(t, id).status, "purchased");
  assert.match(row(t, id).error_message ?? "", /Vercel said no/);
});

test("cannot register: full refund once, cancels the yearly subscription, drops the contact, owner sees refunded", async () => {
  const t = setup();
  const id = await paid(t);
  const o = await adminDomainAction(t.db.admin, id, "cannot_register", t.deps, { note: "taken at registrar" });
  assert.equal(o.status, "failed_refunded");
  assert.equal(o.contact, null);
  assert.deepEqual(t.fs.cancelled, ["sub_1"]);
  assert.equal(t.fs.refunds.length, 1);
  assert.equal(t.fs.refunds[0].key, `stall-domain-refund-${id}-in_1`);
  const view = await domainOrderView(t.db.admin, o);
  assert.equal(view.state, "failed");
  assert.equal(view.refunded, true);
  await assert.rejects(adminDomainAction(t.db.admin, id, "cannot_register", t.deps), { code: "INVALID_TRANSITION" });
  assert.equal(t.fs.refunds.length, 1);
});

test("cannot register is refused once the domain is on the stall", async () => {
  const t = setup();
  const id = await paid(t);
  await adminDomainAction(t.db.admin, id, "mark_purchased", t.deps);
  await adminDomainAction(t.db.admin, id, "connect", t.deps);
  await assert.rejects(adminDomainAction(t.db.admin, id, "cannot_register", t.deps), { code: "INVALID_TRANSITION" });
  assert.equal(t.fs.refunds.length, 0);
});

test("a failed refund is shown to the admin and can be retried", async () => {
  const t = setup();
  const id = await paid(t);
  t.fs.state.refundFails = true;
  await assert.rejects(adminDomainAction(t.db.admin, id, "cannot_register", t.deps), { code: "REFUND_FAILED" });
  assert.equal(row(t, id).status, "refund_failed");
  assert.equal((await listAdminDomainOrders(t.db.admin)).length, 1);
  assert.equal((await domainOrderView(t.db.admin, row(t, id))).detail, "cannot_register");
  t.fs.state.refundFails = false;
  const o = await adminDomainAction(t.db.admin, id, "cannot_register", t.deps);
  assert.equal(o.status, "failed_refunded");
  assert.equal(t.fs.refunds.length, 1);
});

test("owner polling nudges a connected domain to live", async () => {
  const t = setup();
  const id = await paid(t);
  await adminDomainAction(t.db.admin, id, "mark_purchased", t.deps);
  await adminDomainAction(t.db.admin, id, "connect", t.deps);
  for (const d of t.db.tables.store_domains) Object.assign(d, { verification_status: "verified", ssl_status: "active" });
  await resumeDomainOrder(t.db.admin, row(t, id), t.deps);
  assert.equal(row(t, id).status, "active");
  assert.equal(t.notified.length, 1);
});

test("owner list hides cancelled checkouts and shows paid ones", async () => {
  const t = setup();
  const a = await buy(t, "ada.com");
  const b = await buy(t, "ada.shop");
  await handleStallDomainCheckout(t.db.admin, paidSession(b.orderId, { metadata: { kind: "stall_domain", orderId: b.orderId, storeId: "s1", domain: "ada.shop" } }), t.deps);
  const views = await listDomainOrderViews(t.db.admin, "s1");
  assert.equal(views.length, 1);
  assert.equal(views[0].orderId, b.orderId);
  assert.notEqual(views[0].orderId, a.orderId);
});

test("cancelling the yearly plan is recorded, renewal stays a manual job", async () => {
  const t = setup();
  const id = await paid(t);
  await syncStallDomainSubscription(t.db.admin, { id: "sub_1", status: "active", cancel_at_period_end: true, metadata: { kind: "stall_domain" }, items: { data: [] } } as any, { stripe: { subscriptions: { retrieve: async (i: string) => ({ id: i, status: "active", cancel_at_period_end: true, metadata: { kind: "stall_domain" }, items: { data: [] } }) } } as any });
  assert.equal(row(t, id).auto_renew, false);
  assert.equal(await syncStallDomainSubscription(t.db.admin, { id: "x", metadata: { kind: "stall_plan" } } as any, { stripe: t.fs.stripe }), false);
});

test("admin screen names map from the stored states and actions", () => {
  assert.equal(adminScreenStatus("purchased"), "purchased_dns_pending");
  assert.equal(adminScreenStatus("connected"), "connecting");
  assert.equal(adminScreenStatus("failed_refunded"), "refunded");
  assert.equal(parseAdminAction("cannot_register_refund"), "cannot_register");
  assert.equal(parseAdminAction("connect_vercel"), "connect");
  assert.equal(parseAdminAction("drop table"), null);
});

test("automatic path (flag on): mock registrar buys after payment and connects; a refusal stays in the queue", async () => {
  resetMockRegistrar();
  const t = setup();
  t.deps.registrar = mockRegistrar;
  const id = await paid(t, "auto.com");
  assert.equal(row(t, id).status, "connected");
  assert.equal(row(t, id).registrar, "mock");
  assert.equal(t.fs.refunds.length, 0);
  const bad = await paid(t, "failbuy.com");
  assert.equal(row(t, bad).status, "domain_upgrade_needed");
  assert.equal(row(t, bad).error_code, "REGISTRAR_REFUSED");
  assert.equal(t.fs.refunds.length, 0);
});

test("admin is alerted once when a paid order reaches the queue", async () => {
  const t = setup();
  const alerts: string[] = [];
  t.deps.alertAdmin = async (kind, o) => void alerts.push(`${kind}:${o.domain}`);
  const { orderId } = await buy(t);
  await handleStallDomainCheckout(t.db.admin, paidSession(orderId), t.deps);
  await handleStallDomainCheckout(t.db.admin, paidSession(orderId), t.deps);
  assert.deepEqual(alerts, ["new_order:ada.com"]);
  t.deps.alertAdmin = async () => {
    throw new Error("mail down");
  };
  const b = await buy(t, "ada.shop");
  await handleStallDomainCheckout(t.db.admin, paidSession(b.orderId, { metadata: { kind: "stall_domain", orderId: b.orderId, storeId: "s1", domain: "ada.shop" } }), t.deps);
  assert.equal(row(t, b.orderId).status, "domain_upgrade_needed");
});

test("renewals: 30 days before expiry the owner is reminded and the admin alerted, once, no charge, queue badge", async () => {
  const t = setup();
  const id = await paid(t);
  await adminDomainAction(t.db.admin, id, "mark_purchased", t.deps);
  const now = Date.now();
  const sent: string[] = [];
  t.deps.remindOwner = async (o) => void sent.push(`owner:${o.domain}`);
  t.deps.alertAdmin = async (k, o) => void sent.push(`${k}:${o.domain}`);
  assert.equal(await runDomainRenewalReminders(t.db.admin, t.deps), 0); // a year away
  assert.equal((await listAdminDomainOrders(t.db.admin))[0].renewalDue, false);
  row(t, id).expires_at = new Date(now + 20 * 86_400_000).toISOString();
  row(t, id).status = "active" as any;
  assert.equal(await runDomainRenewalReminders(t.db.admin, t.deps), 2);
  assert.equal(await runDomainRenewalReminders(t.db.admin, t.deps), 0);
  assert.deepEqual(sent.sort(), ["owner:ada.com", "renewal_due:ada.com"]);
  const q = await listAdminDomainOrders(t.db.admin);
  assert.equal(q.length, 1); // a live domain shows in the queue only when renewal is due
  assert.equal(q[0].renewalDue, true);
  assert.ok([19, 20].includes(q[0].daysToExpiry!));
  assert.equal(t.fs.refunds.length, 0);
});

test("a live domain that is not near expiry stays out of the queue", async () => {
  const t = setup();
  const id = await paid(t);
  await adminDomainAction(t.db.admin, id, "mark_purchased", t.deps);
  row(t, id).status = "active" as any;
  assert.equal((await listAdminDomainOrders(t.db.admin)).length, 0);
});

async function liveDue(t: ReturnType<typeof setup>, days = 20) {
  const id = await paid(t);
  await adminDomainAction(t.db.admin, id, "mark_purchased", t.deps);
  row(t, id).status = "active" as any;
  row(t, id).expires_at = new Date(Date.now() + days * 86_400_000).toISOString();
  return id;
}

test("a subscription update that is not a renewal keeps the reminder stamps and the date", async () => {
  const t = setup();
  const id = await liveDue(t);
  t.deps.remindOwner = async () => {};
  t.deps.alertAdmin = async () => {};
  assert.equal(await runDomainRenewalReminders(t.db.admin, t.deps), 2);
  const before = row(t, id).expires_at;
  row(t, id).stripe_subscription_id = "sub_1";
  const sub = (end: number) => ({ id: "sub_1", status: "active", cancel_at_period_end: false, metadata: { kind: "stall_domain" }, current_period_end: end, items: { data: [] } }) as any;
  const sameEnd = Math.floor(new Date(before!).getTime() / 1000) + 3600; // within a day: not a renewal
  await syncStallDomainSubscription(t.db.admin, sub(sameEnd), { stripe: t.fs.stripe, fresh: true });
  assert.equal(row(t, id).expires_at, before);
  assert.ok(row(t, id).renewal_owner_reminded_at);
  assert.equal(await runDomainRenewalReminders(t.db.admin, t.deps), 0);
  // Stripe's yearly payment alone does not clear "renewal due": only the registrar date (mark renewed) moves it
  await syncStallDomainSubscription(t.db.admin, sub(sameEnd + 365 * 86400), { stripe: t.fs.stripe, fresh: true });
  assert.equal(row(t, id).expires_at, before);
  assert.ok(row(t, id).renewal_owner_reminded_at);
});

test("a reminder that could not be sent is tried again, not lost", async () => {
  const t = setup();
  const id = await liveDue(t);
  let up = false;
  const sent: string[] = [];
  t.deps.remindOwner = async () => (up ? void sent.push("owner") : false);
  t.deps.alertAdmin = async (k) => {
    if (!up) return false;
    sent.push(k);
  };
  assert.equal(await runDomainRenewalReminders(t.db.admin, t.deps), 0);
  assert.equal(row(t, id).renewal_owner_reminded_at, null);
  up = true;
  assert.equal(await runDomainRenewalReminders(t.db.admin, t.deps), 2);
  assert.deepEqual(sent.sort(), ["owner", "renewal_due"]);
});

test("a new order alert that did not go out is sent later by the queue", async () => {
  const t = setup();
  t.deps.alertAdmin = async () => false;
  const { orderId } = await buy(t);
  await handleStallDomainCheckout(t.db.admin, paidSession(orderId), t.deps);
  assert.equal(row(t, orderId).admin_alerted_at ?? null, null);
  const sent: string[] = [];
  t.deps.alertAdmin = async (k, o) => void sent.push(`${k}:${o.domain}`);
  assert.equal(await runDomainRenewalReminders(t.db.admin, t.deps), 1);
  assert.deepEqual(sent, ["new_order:ada.com"]);
  assert.equal(await runDomainRenewalReminders(t.db.admin, t.deps), 0);
});

test("a cancelled yearly plan is left to end: no renewal reminder, no renewal badge", async () => {
  const t = setup();
  const id = await liveDue(t);
  row(t, id).auto_renew = false;
  t.deps.remindOwner = async () => {};
  t.deps.alertAdmin = async () => {};
  assert.equal(await runDomainRenewalReminders(t.db.admin, t.deps), 0);
  assert.equal((await listAdminDomainOrders(t.db.admin)).length, 0);
});

test("admin can mark a domain renewed: the date moves on a year and the reminders re-arm", async () => {
  const t = setup();
  const id = await liveDue(t);
  t.deps.remindOwner = async () => {};
  t.deps.alertAdmin = async () => {};
  await runDomainRenewalReminders(t.db.admin, t.deps);
  const before = new Date(row(t, id).expires_at!).getTime();
  await adminDomainAction(t.db.admin, id, "mark_renewed", t.deps);
  const after = new Date(row(t, id).expires_at!).getTime();
  assert.ok(after - before > 360 * 86_400_000 && after - before < 370 * 86_400_000);
  assert.equal(row(t, id).renewal_owner_reminded_at, null);
  assert.equal((await listAdminDomainOrders(t.db.admin)).length, 0);
  await assert.rejects(() => adminDomainAction(t.db.admin, id, "mark_renewed", t.deps, { expiresAt: "2001-01-01" }), /future/);
});

test("mark renewed twice (double click) moves the date one year only when the date is the one the admin saw", async () => {
  const t = setup();
  const id = await liveDue(t);
  const start = new Date(row(t, id).expires_at!).getTime();
  const stale = (await listAdminDomainOrders(t.db.admin))[0];
  await adminDomainAction(t.db.admin, id, "mark_renewed", t.deps);
  const once = new Date(row(t, id).expires_at!).getTime();
  assert.ok(once - start > 360 * 86_400_000 && once - start < 370 * 86_400_000);
  // a second call from the same stale screen: the read is fresh, so simulate the race by changing the date mid-flight
  const real = row(t, id).expires_at;
  const origFrom = t.db.admin.from.bind(t.db.admin);
  let raced = false;
  (t.db.admin as any).from = (name: string) => {
    const b: any = origFrom(name);
    if (name === "stall_domain_orders" && !raced) {
      const one = b.maybeSingle.bind(b);
      b.maybeSingle = async () => { const r = await one(); return { ...r, data: r.data ? { ...r.data } : r.data }; }; // a real read is a copy
      const upd = b.update.bind(b);
      b.update = (p: any) => { if (!raced && p.expires_at) { raced = true; row(t, id).expires_at = new Date(once + 86_400_000).toISOString(); } return upd(p); };
    }
    return b;
  };
  await assert.rejects(() => adminDomainAction(t.db.admin, id, "mark_renewed", t.deps), /renewal date changed/);
  assert.notEqual(real, undefined);
  assert.equal(new Date(row(t, id).expires_at!).getTime(), once + 86_400_000);
  void stale;
});
