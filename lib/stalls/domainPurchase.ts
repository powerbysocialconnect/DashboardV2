/**
 * Buying a custom domain for a stall (Plus and Pro), registered by hand.
 *
 * Flow: the owner searches, pays a yearly Stripe subscription, and the order lands in the admin queue as
 * "domain_upgrade_needed". An admin registers the domain, marks it purchased, connects it to the stall (same
 * add-to-project and verify code as "connect your own domain"), and it goes active when DNS works. The owner is
 * emailed when it is live. If we cannot register it, an admin refunds the payment in full from the queue.
 *
 * Money rules:
 * - Charge first, register after. Nothing is registered before the payment has succeeded.
 * - Refunds are never automatic: only the admin action "cannot register" refunds (full, and it cancels the yearly
 *   subscription). The refund carries an idempotency key, so a double click refunds once.
 * - Every state change is a compare-and-set on the current status, so two webhooks or two clicks cannot both win.
 * - A domain can be past the payment step in one order only (unique index).
 * - The owner's contact details are kept only while an admin needs them, then blanked.
 * - Behind STALL_AUTO_DOMAIN_BUY (off by default) the registrar buys by itself after payment (lib/vercel/registrar.ts).
 *   It never refunds by itself: a failed automatic buy just stays in the admin queue.
 *
 * Every function takes the admin Supabase client and what it talks to as arguments, so tests run with fakes.
 */
import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isEuCountry } from "./currencies";
import { RegistrarError, type DomainRegistrar, type RegistrantContact } from "./domainRegistrar";
import { rdapProbe, type Availability, type AvailabilityProbe } from "./domainAvailability";
import {
  isStallDomainTld,
  parseDomainQuery,
  STALL_DOMAIN_COST_USD,
  STALL_DOMAIN_DEFAULT_TLDS,
  stallDomainPriceMinor,
  stallDomainTablePriceMinor,
} from "./domainPricing";
import { laneDomainPath, laneOrStall, type DomainLane } from "./domainLane";
import { createWithTax, StallBillingError, stallCurrencyOf } from "./stallBilling";

type Admin = SupabaseClient;

const STALE_REGISTERING_MS = 5 * 60_000;
const CHECKOUT_LIFETIME_MS = 25 * 3600_000;
const ENDED_STATUSES = new Set(["canceled", "unpaid", "incomplete_expired"]);

export type DomainOrderStatus =
  | "awaiting_payment"
  | "domain_upgrade_needed"
  | "registering"
  | "purchased"
  | "connected"
  | "active"
  | "failed_refunded"
  | "refund_failed"
  | "cancelled";

/** Past the payment step and not finished: what the admin queue shows by default. */
export const OPEN_QUEUE_STATUSES: DomainOrderStatus[] = ["domain_upgrade_needed", "registering", "purchased", "connected", "refund_failed"];

export interface DomainOrderRow {
  /** stall, store or website. Rows from before lanes existed are stalls. */
  lane?: DomainLane | null;
  renewal_owner_reminded_at?: string | null;
  renewal_admin_alerted_at?: string | null;
  admin_alerted_at?: string | null;
  id: string;
  store_id: string;
  user_id: string;
  domain: string;
  tld: string;
  years: number;
  status: DomainOrderStatus;
  price_minor: number;
  currency: string;
  availability: "available" | "unconfirmed";
  expected_price_usd: number | string | null;
  contact: RegistrantContact | null;
  stripe_session_id: string | null;
  stripe_subscription_id: string | null;
  stripe_invoice_id: string | null;
  registrar: "manual" | "vercel" | "mock";
  attempts: number;
  auto_renew: boolean;
  admin_note: string | null;
  error_code: string | null;
  error_message: string | null;
  paid_at: string | null;
  purchased_at: string | null;
  activated_at: string | null;
  owner_notified_at: string | null;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
}

export class DomainPurchaseError extends Error {
  status: number;
  code: string;
  extra?: Record<string, unknown>;
  constructor(message: string, status: number, code: string, extra?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export interface PurchaseDeps {
  stripe: Stripe;
  /** Adds the domain to the project and the stall (lib/domains/service connectDomain, "admin"). */
  connect: (storeId: string, domain: string, userId: string) => Promise<void>;
  /** Asks Vercel whether the domain works yet (lib/domains/service checkDomain). */
  verify?: (domainId: string) => Promise<void>;
  /** Set only when STALL_AUTO_DOMAIN_BUY is on. */
  registrar?: DomainRegistrar | null;
  /** Tells the owner the domain is live. Must never throw out. */
  notifyActive?: (order: DomainOrderRow) => Promise<void>;
  /** Emails the admin: a new paid order is waiting, or a domain needs renewing. Must never throw out. */
  /** Resolves false when nothing was sent (no address, send error): the alert is then tried again later. */
  alertAdmin?: (kind: "new_order" | "renewal_due", order: DomainOrderRow) => Promise<boolean | void>;
  /** Emails the owner that the domain renews soon. Must never throw out. */
  remindOwner?: (order: DomainOrderRow) => Promise<boolean | void>;
  now?: () => number;
}

const nowMs = (deps?: { now?: () => number }) => (deps?.now ? deps.now() : Date.now());
const nowIso = (deps?: { now?: () => number }) => new Date(nowMs(deps)).toISOString();

// ---------------------------------------------------------------------------------------------
// Contact details

export type ContactResult = { ok: true; contact: RegistrantContact } | { ok: false; fields: Record<string, string> };

export function validateContact(raw: unknown): ContactResult {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const str = (k: string) => (typeof r[k] === "string" ? (r[k] as string).trim() : "");
  const fields: Record<string, string> = {};
  const need = (k: keyof RegistrantContact, label: string, max = 80) => {
    const v = str(k);
    if (!v) fields[k] = `Enter your ${label}.`;
    else if (v.length > max) fields[k] = `Your ${label} is too long.`;
    return v;
  };
  const firstName = need("firstName", "first name", 60);
  const lastName = need("lastName", "last name", 60);
  const address1 = need("address1", "street address", 120);
  const city = need("city", "town or city", 80);
  const state = need("state", "county, state or region", 80);
  const zip = need("zip", "postcode", 20);
  const email = str("email");
  if (!/^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-z]{2,}$/i.test(email) || email.length > 120) {
    fields.email = "Enter a valid email address.";
  }
  const phone = str("phone").replace(/[\s().-]/g, "");
  if (!/^\+\d{10,15}$/.test(phone)) fields.phone = "Enter your phone number with the country code, like +447700900123.";
  const country = str("country").toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) fields.country = "Choose your country.";
  const companyName = str("companyName");
  if (companyName.length > 120) fields.companyName = "The company name is too long.";
  if (Object.keys(fields).length) return { ok: false, fields };
  return {
    ok: true,
    contact: { firstName, lastName, email, phone, address1, city, state, zip, country, ...(companyName ? { companyName } : {}) },
  };
}

// ---------------------------------------------------------------------------------------------
// Price and availability

export interface QuoteDeps {
  /** Only when the automatic path is on. */
  registrar?: DomainRegistrar | null;
  probe?: AvailabilityProbe;
}

interface Quote {
  availability: Availability;
  priceMinor: number | null;
  expectedPriceUsd: number | null;
}

async function quoteDomain(deps: QuoteDeps, domain: string, tld: string): Promise<Quote> {
  if (deps.registrar) {
    try {
      const check = await deps.registrar.check(domain);
      if (!check.available) return { availability: "taken", priceMinor: null, expectedPriceUsd: null };
      return {
        availability: "available",
        priceMinor: stallDomainPriceMinor(check.purchaseUsd, check.renewalUsd),
        expectedPriceUsd: check.purchaseUsd,
      };
    } catch (err) {
      console.error("[stall-domain] registrar lookup failed, using the price list", err instanceof Error ? err.message : "unknown");
    }
  }
  const availability = await (deps.probe ?? rdapProbe)(domain);
  return { availability, priceMinor: stallDomainTablePriceMinor(tld), expectedPriceUsd: null };
}

async function takenInside(admin: Admin, domains: string[]): Promise<Set<string>> {
  const taken = new Set<string>();
  const hosts = domains.flatMap((d) => [d, `www.${d}`]);
  const [{ data: connected }, { data: orders }] = await Promise.all([
    admin.from("store_domains").select("domain").in("domain", hosts),
    admin
      .from("stall_domain_orders")
      .select("domain")
      .in("domain", domains)
      .in("status", ["domain_upgrade_needed", "registering", "purchased", "connected", "active"]),
  ]);
  for (const row of (connected ?? []) as { domain: string }[]) taken.add(row.domain.replace(/^www\./, ""));
  for (const row of (orders ?? []) as { domain: string }[]) taken.add(row.domain);
  return taken;
}

export interface DomainSearchResult {
  domain: string;
  tld: string;
  /** "available" and "unconfirmed" can be bought (we confirm after payment, and refund in full if we cannot register it). */
  availability: Availability;
  available: boolean;
  /** false when we could not look it up: still buyable, and we confirm after payment. */
  availabilityConfirmed: boolean;
  unavailableReason?: "taken" | "unconfirmed";
  priceMinor: number | null;
  renewalMinor: number | null;
  currency: "GBP";
}

const searchHits = new Map<string, number[]>();
/** 40 searches per stall per 10 minutes. */
export function searchRateOk(storeId: string, now = Date.now()): boolean {
  const recent = (searchHits.get(storeId) ?? []).filter((t) => now - t < 10 * 60_000);
  if (recent.length >= 40) {
    searchHits.set(storeId, recent);
    return false;
  }
  recent.push(now);
  searchHits.set(storeId, recent);
  return true;
}

export async function searchDomains(
  admin: Admin,
  deps: QuoteDeps,
  query: string,
  lane: DomainLane = "stall"
): Promise<{ query: string; results: DomainSearchResult[]; unsupported: { tld: string; message: string }[] }> {
  const parsed = parseDomainQuery(query);
  if (!parsed) throw new DomainPurchaseError("Enter a domain name, like mybrand or mybrand.com.", 400, "INVALID_DOMAIN");
  const asked = parsed.tld && isStallDomainTld(parsed.tld) ? parsed.tld : null;
  const unsupported =
    parsed.tld && !asked
      ? [
          {
            tld: parsed.tld,
            message:
              lane === "stall"
                ? `We do not sell .${parsed.tld} for stalls. Choose one of .com, .co.uk, .uk, .shop or .store instead.`
                : `We do not sell .${parsed.tld} here. Buy it from any registrar, then connect it to your ${lane}.`,
          },
        ]
      : [];
  const tlds: string[] = asked
    ? [asked, ...STALL_DOMAIN_DEFAULT_TLDS.filter((t) => t !== asked)]
    : [...STALL_DOMAIN_DEFAULT_TLDS];
  const names = tlds.map((t) => `${parsed.label}.${t}`);
  const taken = await takenInside(admin, names);

  const results = await Promise.all(
    names.map(async (domain, i): Promise<DomainSearchResult> => {
      const tld = tlds[i];
      const base = { domain, tld, currency: "GBP" as const };
      if (taken.has(domain)) {
        return { ...base, availability: "taken", available: false, availabilityConfirmed: true, unavailableReason: "taken", priceMinor: null, renewalMinor: null };
      }
      const quote = await quoteDomain(deps, domain, tld);
      if (quote.availability === "taken" || quote.priceMinor === null) {
        return { ...base, availability: "taken", available: false, availabilityConfirmed: true, unavailableReason: "taken", priceMinor: null, renewalMinor: null };
      }
      return {
        ...base,
        availability: quote.availability,
        available: true,
        availabilityConfirmed: quote.availability === "available",
        ...(quote.availability === "unconfirmed" ? { unavailableReason: "unconfirmed" as const } : {}),
        priceMinor: quote.priceMinor, renewalMinor: quote.priceMinor };
    })
  );
  return { query: parsed.label, results, unsupported };
}

// ---------------------------------------------------------------------------------------------
// Start a purchase: an order row and a Stripe Checkout (nothing is registered here)

export interface StartDeps extends QuoteDeps {
  stripe: Stripe;
  admin: Admin;
  origin: string;
}

export async function startDomainPurchase(
  deps: StartDeps,
  input: {
    store: { id: string; country?: string | null; stall_shipping_config?: unknown };
    /** stall, store or website (default stall). Decides the wording and where checkout returns to. */
    lane?: DomainLane;
    userId: string;
    customer: { customerId?: string | null; email?: string | null };
    domain: string;
    expectedPriceMinor: number;
    contact: unknown;
    acceptTerms: boolean;
  }
): Promise<{ orderId: string; checkoutUrl: string; domain: string; priceMinor: number; currency: "GBP" }> {
  const { admin, stripe } = deps;
  const lane: DomainLane = input.lane ?? "stall";
  const parsed = parseDomainQuery(input.domain);
  if (!parsed || !parsed.tld) throw new DomainPurchaseError("Enter the full domain, like mybrand.com.", 400, "INVALID_DOMAIN");
  if (!isStallDomainTld(parsed.tld)) {
    throw new DomainPurchaseError(
      `We do not sell .${parsed.tld} here. Buy it from any registrar, then connect it to your ${input.lane ?? "stall"}.`,
      400,
      "UNSUPPORTED_TLD"
    );
  }
  const domain = `${parsed.label}.${parsed.tld}`;
  if (input.acceptTerms !== true) {
    throw new DomainPurchaseError("Please confirm the terms before paying.", 400, "TERMS_REQUIRED");
  }
  const contact = validateContact(input.contact);
  if (!contact.ok) {
    throw new DomainPurchaseError("Please check your contact details.", 422, "CONTACT_INVALID", { fields: contact.fields });
  }

  if ((await takenInside(admin, [domain])).has(domain)) {
    throw new DomainPurchaseError("That domain is no longer available.", 409, "DOMAIN_UNAVAILABLE");
  }
  const quote = await quoteDomain(deps, domain, parsed.tld);
  if (quote.availability === "taken") {
    throw new DomainPurchaseError("That domain is no longer available.", 409, "DOMAIN_UNAVAILABLE");
  }
  if (quote.priceMinor === null) {
    throw new DomainPurchaseError("Premium domain names are not sold here.", 409, "DOMAIN_PREMIUM");
  }
  if (quote.priceMinor !== input.expectedPriceMinor) {
    throw new DomainPurchaseError("The price of this domain changed. Please check it again.", 409, "PRICE_CHANGED", { priceMinor: quote.priceMinor });
  }
  const priceMinor = quote.priceMinor;

  // Close this one's earlier unpaid checkouts, so two tabs cannot both be paid.
  const { data: earlier } = await admin
    .from("stall_domain_orders")
    .select("id, stripe_session_id")
    .eq("store_id", input.store.id)
    .eq("status", "awaiting_payment");
  for (const old of (earlier ?? []) as { id: string; stripe_session_id: string | null }[]) {
    if (old.stripe_session_id) {
      try {
        await stripe.checkout.sessions.expire(old.stripe_session_id);
      } catch (err) {
        console.error("[stall-domain] could not expire an earlier checkout", err instanceof Error ? err.message : "unknown");
      }
    }
    await admin
      .from("stall_domain_orders")
      .update({ status: "cancelled", contact: null, updated_at: nowIso() })
      .eq("id", old.id)
      .eq("status", "awaiting_payment");
  }

  const { data: order, error: insertError } = await admin
    .from("stall_domain_orders")
    .insert({
      store_id: input.store.id,
      user_id: input.userId,
      domain,
      tld: parsed.tld,
      years: 1,
      status: "awaiting_payment",
      price_minor: priceMinor,
      currency: "GBP",
      availability: quote.availability === "available" ? "available" : "unconfirmed",
      expected_price_usd: quote.expectedPriceUsd,
      contact: contact.contact,
      lane,
      registrar: deps.registrar?.name ?? "manual",
    })
    .select("id")
    .single();
  if (insertError || !order) {
    console.error("[stall-domain] could not save the order", insertError?.code ?? "unknown");
    throw new DomainPurchaseError("We could not start your purchase. Nothing was charged. Please try again.", 500, "ORDER_FAILED");
  }
  const orderId = (order as { id: string }).id;

  const metadata = { kind: "stall_domain", orderId, storeId: input.store.id, domain };
  const base = `${deps.origin}${laneDomainPath(lane)}`;
  const { country } = stallCurrencyOf(input.store);
  const customerParams = input.customer.customerId
    ? { customer: input.customer.customerId }
    : input.customer.email
      ? { customer_email: input.customer.email }
      : {};
  const cancelOrder = () =>
    admin.from("stall_domain_orders").update({ status: "cancelled", contact: null, updated_at: nowIso() }).eq("id", orderId);
  let session: Stripe.Checkout.Session;
  try {
    session = await createWithTax(isEuCountry(country), (extra) =>
      stripe.checkout.sessions.create(
        {
          mode: "subscription",
          line_items: [
            {
              quantity: 1,
              price_data: {
                currency: "gbp",
                unit_amount: priceMinor,
                recurring: { interval: "year" },
                ...(extra.automatic_tax ? { tax_behavior: "exclusive" as const } : {}),
                product_data: {
                  name: `Domain: ${domain}`,
                  description: "One year, renewed yearly at the same price until you cancel.",
                },
              },
            },
          ],
          ...customerParams,
          client_reference_id: input.store.id,
          metadata,
          subscription_data: { metadata },
          success_url: `${base}?order=${orderId}`,
          cancel_url: `${base}?order=${orderId}&cancelled=1`,
          ...extra,
        },
        { idempotencyKey: `stall-domain-order-${orderId}` }
      )
    );
  } catch (err) {
    console.error("[stall-domain] checkout failed", err instanceof Error ? err.message : "unknown");
    await cancelOrder();
    throw new StallBillingError("We could not start checkout. Nothing was charged. Please try again.", 502, "CHECKOUT_FAILED");
  }
  if (!session.url) {
    await cancelOrder();
    throw new StallBillingError("We could not start checkout. Nothing was charged. Please try again.", 502, "NO_CHECKOUT_URL");
  }
  await admin.from("stall_domain_orders").update({ stripe_session_id: session.id, updated_at: nowIso() }).eq("id", orderId);
  return { orderId, checkoutUrl: session.url, domain, priceMinor, currency: "GBP" };
}

// ---------------------------------------------------------------------------------------------
// Webhooks

async function loadOrder(admin: Admin, id: string): Promise<DomainOrderRow | null> {
  const { data } = await admin.from("stall_domain_orders").select("*").eq("id", id).maybeSingle();
  return (data as DomainOrderRow | null) ?? null;
}

/** Cancel the yearly subscription and give the first payment back in full. Safe to run twice. */
async function refundSubscriptionPayment(
  stripe: Stripe,
  ref: { orderId: string; subscriptionId: string | null; invoiceId: string | null }
) {
  if (ref.subscriptionId) {
    try {
      await stripe.subscriptions.cancel(ref.subscriptionId, { prorate: false, invoice_now: false });
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code !== "resource_missing") {
        console.error("[stall-domain] could not cancel the subscription", err instanceof Error ? err.message : "unknown");
      }
    }
  }
  if (!ref.invoiceId) throw new Error("No invoice to refund for this domain order");
  const invoice = await stripe.invoices.retrieve(ref.invoiceId);
  const pi = (invoice as unknown as { payment_intent?: string | { id: string } | null }).payment_intent;
  const intentId = typeof pi === "string" ? pi : pi?.id;
  if (!intentId) throw new Error("The domain invoice has no payment to refund");
  await stripe.refunds.create(
    { payment_intent: intentId, reason: "requested_by_customer" },
    { idempotencyKey: `stall-domain-refund-${ref.orderId}-${ref.invoiceId}` }
  );
}

/** checkout.session.completed for a domain purchase. Returns true when the session was ours. */
export async function handleStallDomainCheckout(admin: Admin, session: Stripe.Checkout.Session, deps: PurchaseDeps): Promise<boolean> {
  if (session.metadata?.kind !== "stall_domain") return false;
  const orderId = session.metadata?.orderId;
  if (!orderId) throw new Error("Stall domain checkout without an order");
  if (session.payment_status !== "paid") return true; // a delayed payment comes again as async_payment_succeeded

  const order = await loadOrder(admin, orderId);
  if (!order || order.store_id !== session.metadata?.storeId) {
    console.error("[stall-domain] a paid checkout has no matching order", orderId);
    throw new Error("Paid stall domain checkout without a matching order");
  }
  const subscriptionId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id ?? null;
  if (!subscriptionId) throw new Error("Paid stall domain checkout without a subscription");

  // The same event again: nothing more to do (the automatic path may continue).
  if (order.stripe_subscription_id === subscriptionId && order.status !== "awaiting_payment") {
    if (deps.registrar) await fulfilDomainOrderAuto(admin, order.id, deps);
    return true;
  }

  const sub = await deps.stripe.subscriptions.retrieve(subscriptionId);
  const invoiceRef = sub.latest_invoice;
  const invoiceId = typeof invoiceRef === "string" ? invoiceRef : invoiceRef?.id ?? null;

  // A payment for an order that is not open any more (cancelled, or already paid by another checkout): give it back.
  if (order.status !== "awaiting_payment") {
    console.error("[stall-domain] payment for an order that is not open, refunding", order.id, order.status);
    await refundSubscriptionPayment(deps.stripe, { orderId: order.id, subscriptionId, invoiceId });
    return true;
  }

  const { data: claimed, error } = await admin
    .from("stall_domain_orders")
    .update({
      status: "domain_upgrade_needed",
      stripe_subscription_id: subscriptionId,
      stripe_invoice_id: invoiceId,
      paid_at: nowIso(deps),
      updated_at: nowIso(deps),
    })
    .eq("id", order.id)
    .eq("status", "awaiting_payment")
    .select("id");
  if (error) {
    // Another stall's paid order holds this domain (unique index): this payment cannot be used.
    if ((error as { code?: string }).code === "23505") {
      await admin
        .from("stall_domain_orders")
        .update({
          status: "failed_refunded",
          contact: null,
          error_code: "DOMAIN_UNAVAILABLE",
          error_message: "Someone else bought this domain first. Your payment has been refunded in full.",
          updated_at: nowIso(deps),
        })
        .eq("id", order.id);
      await refundSubscriptionPayment(deps.stripe, { orderId: order.id, subscriptionId, invoiceId });
      return true;
    }
    throw new Error(`Could not save the domain payment: ${(error as { code?: string }).code ?? "unknown"}`);
  }
  if (!claimed || (claimed as unknown[]).length === 0) return true; // a second delivery of this event won the race
  if (deps.alertAdmin) {
    try {
      const sent = await deps.alertAdmin("new_order", { ...order, status: "domain_upgrade_needed" });
      // Stamped only when the mail really went out; otherwise the queue tries again (retryNewOrderAlerts).
      if (sent !== false) await admin.from("stall_domain_orders").update({ admin_alerted_at: nowIso(deps) }).eq("id", order.id);
    } catch (err) {
      console.error("[stall-domain] admin alert failed", order.id, err instanceof Error ? err.message : "unknown");
    }
  }
  if (deps.registrar) await fulfilDomainOrderAuto(admin, order.id, deps);
  return true;
}

/** checkout.session.expired: the owner never paid. Drop the contact details. */
export async function handleStallDomainCheckoutExpired(admin: Admin, session: Stripe.Checkout.Session): Promise<boolean> {
  if (session.metadata?.kind !== "stall_domain") return false;
  const orderId = session.metadata?.orderId;
  if (orderId) {
    await admin
      .from("stall_domain_orders")
      .update({ status: "cancelled", contact: null, updated_at: new Date().toISOString() })
      .eq("id", orderId)
      .eq("status", "awaiting_payment");
  }
  return true;
}

// ---------------------------------------------------------------------------------------------
// Automatic registration (off unless STALL_AUTO_DOMAIN_BUY=1). One try; a failure stays in the admin queue.

export async function fulfilDomainOrderAuto(admin: Admin, orderId: string, deps: PurchaseDeps): Promise<void> {
  const registrar = deps.registrar;
  if (!registrar) return;
  const order = await loadOrder(admin, orderId);
  if (!order || order.status !== "domain_upgrade_needed" || order.attempts > 0 || !order.contact) return;
  const { data: won } = await admin
    .from("stall_domain_orders")
    .update({ status: "registering", attempts: order.attempts + 1, registrar: registrar.name, updated_at: nowIso(deps) })
    .eq("id", order.id)
    .eq("status", "domain_upgrade_needed")
    .eq("attempts", order.attempts)
    .select("id");
  if (!won || (won as unknown[]).length === 0) return;

  let result: { orderRef?: string; expiresAt?: string };
  try {
    result = await registrar.buy({
      domain: order.domain,
      years: 1,
      autoRenew: true,
      expectedPriceUsd: Number(order.expected_price_usd),
      contact: order.contact,
      idempotencyKey: `stall-domain-${order.id}`,
    });
  } catch (err) {
    const e = err instanceof RegistrarError ? err : new RegistrarError(err instanceof Error ? err.message : "unknown", "REGISTRAR_UNKNOWN", true);
    console.error("[stall-domain] automatic registration failed, left for an admin", order.id, e.code);
    await admin
      .from("stall_domain_orders")
      .update({
        status: "domain_upgrade_needed",
        error_code: e.code,
        error_message: `Automatic registration failed (${e.code}${e.retryable ? ", outcome unknown: check the registrar before buying by hand" : ""}).`,
        updated_at: nowIso(deps),
      })
      .eq("id", order.id);
    return;
  }
  await markPurchased(admin, { ...order, status: "registering" }, deps, {
    expiresAt: result.expiresAt ?? new Date(nowMs(deps) + 365 * 24 * 3600_000).toISOString(),
    fromStatus: "registering",
  });
  const fresh = await loadOrder(admin, order.id);
  if (fresh) await connectOrder(admin, fresh, deps).catch(() => undefined);
}

// ---------------------------------------------------------------------------------------------
// Admin actions

async function markPurchased(
  admin: Admin,
  order: DomainOrderRow,
  deps: { now?: () => number },
  opts: { expiresAt?: string | null; note?: string | null; fromStatus: DomainOrderStatus }
): Promise<boolean> {
  const { data } = await admin
    .from("stall_domain_orders")
    .update({
      status: "purchased",
      purchased_at: nowIso(deps),
      expires_at: opts.expiresAt ?? new Date(nowMs(deps) + 365 * 24 * 3600_000 * order.years).toISOString(),
      ...(opts.note ? { admin_note: opts.note.slice(0, 500) } : {}),
      error_code: null,
      error_message: null,
      updated_at: nowIso(deps),
    })
    .eq("id", order.id)
    .eq("status", opts.fromStatus)
    .select("id");
  return Boolean(data && (data as unknown[]).length > 0);
}

/** Add the purchased domain to the project and the stall. The order becomes "connected". */
async function connectOrder(admin: Admin, order: DomainOrderRow, deps: PurchaseDeps): Promise<void> {
  if (order.status !== "purchased" && order.status !== "connected") {
    throw new DomainPurchaseError("This domain has to be marked as purchased first.", 409, "INVALID_TRANSITION");
  }
  const { data: existing } = await admin
    .from("store_domains")
    .select("id")
    .eq("store_id", order.store_id)
    .in("domain", [order.domain, `www.${order.domain}`]);
  if (!existing || (existing as unknown[]).length === 0) {
    try {
      await deps.connect(order.store_id, order.domain, order.user_id);
    } catch (err) {
      await admin
        .from("stall_domain_orders")
        .update({
          error_code: "CONNECT_FAILED",
          error_message: (err instanceof Error ? err.message : "Could not connect the domain.").slice(0, 300),
          updated_at: nowIso(deps),
        })
        .eq("id", order.id);
      throw err;
    }
  }
  await admin
    .from("stall_domain_orders")
    .update({ status: "connected", error_code: null, error_message: null, updated_at: nowIso(deps) })
    .eq("id", order.id)
    .in("status", ["purchased", "connected"]);
}

/** A connected order whose domain now works becomes active, and the owner is told once. */
export async function activateIfLive(admin: Admin, order: DomainOrderRow, deps: PurchaseDeps): Promise<boolean> {
  if (order.status !== "connected") return false;
  const { data } = await admin
    .from("store_domains")
    .select("id, domain, verification_status, ssl_status, redirect_target")
    .eq("store_id", order.store_id)
    .in("domain", [order.domain, `www.${order.domain}`]);
  const rows = (data ?? []) as DomainRow[];
  const main = rows.find((r) => !r.redirect_target) ?? rows[0];
  if (!main || main.verification_status !== "verified" || main.ssl_status !== "active") return false;
  const { data: won } = await admin
    .from("stall_domain_orders")
    .update({ status: "active", activated_at: nowIso(deps), contact: null, updated_at: nowIso(deps) })
    .eq("id", order.id)
    .eq("status", "connected")
    .select("id");
  if (!won || (won as unknown[]).length === 0) return true; // someone else activated it and tells the owner
  if (deps.notifyActive) {
    try {
      await deps.notifyActive({ ...order, status: "active" });
      await admin.from("stall_domain_orders").update({ owner_notified_at: nowIso(deps) }).eq("id", order.id);
    } catch (err) {
      console.error("[stall-domain] could not email the owner", order.id, err instanceof Error ? err.message : "unknown");
    }
  }
  return true;
}

async function verifyOrderDomains(admin: Admin, order: DomainOrderRow, deps: PurchaseDeps) {
  if (!deps.verify) return;
  const { data } = await admin
    .from("store_domains")
    .select("id, verification_status, ssl_status")
    .eq("store_id", order.store_id)
    .in("domain", [order.domain, `www.${order.domain}`]);
  for (const row of (data ?? []) as { id: string; verification_status: string; ssl_status: string }[]) {
    if (row.verification_status === "verified" && row.ssl_status === "active") continue;
    try {
      await deps.verify(row.id);
    } catch {
      /* the next check tries again */
    }
  }
}

export type DomainAdminAction = "mark_purchased" | "connect" | "check" | "cannot_register" | "mark_renewed";

/** What an admin can do to an order. Each action is allowed from specific statuses only. */
export async function adminDomainAction(
  admin: Admin,
  orderId: string,
  action: DomainAdminAction,
  deps: PurchaseDeps,
  input: { note?: string | null; expiresAt?: string | null } = {}
): Promise<DomainOrderRow> {
  const order = await loadOrder(admin, orderId);
  if (!order) throw new DomainPurchaseError("Order not found.", 404, "NOT_FOUND");
  const wrong = () =>
    new DomainPurchaseError(`That step is not available for an order that is "${order.status.replace(/_/g, " ")}".`, 409, "INVALID_TRANSITION");

  if (action === "mark_purchased") {
    if (order.status !== "domain_upgrade_needed") throw wrong();
    let expiresAt: string | null = null;
    if (input.expiresAt) {
      const t = new Date(input.expiresAt);
      if (Number.isNaN(t.getTime()) || t.getTime() < nowMs(deps)) throw new DomainPurchaseError("Enter a renewal date in the future.", 400, "INVALID_DATE");
      expiresAt = t.toISOString();
    }
    const ok = await markPurchased(admin, order, deps, { expiresAt, note: input.note, fromStatus: "domain_upgrade_needed" });
    if (!ok) throw wrong();
  } else if (action === "connect") {
    if (order.status !== "purchased" && order.status !== "connected") throw wrong();
    await connectOrder(admin, order, deps);
    const fresh = (await loadOrder(admin, orderId))!;
    await verifyOrderDomains(admin, fresh, deps);
    await activateIfLive(admin, fresh, deps);
  } else if (action === "check") {
    if (order.status !== "connected") throw wrong();
    await verifyOrderDomains(admin, order, deps);
    await activateIfLive(admin, order, deps);
  } else if (action === "mark_renewed") {
    // The admin renewed it at the registrar: move the date on a year (or to the date entered) and re-arm the reminders.
    if (!["purchased", "connected", "active"].includes(order.status)) throw wrong();
    let next: Date;
    if (input.expiresAt) {
      next = new Date(input.expiresAt);
      if (Number.isNaN(next.getTime()) || next.getTime() < nowMs(deps)) throw new DomainPurchaseError("Enter a renewal date in the future.", 400, "INVALID_DATE");
    } else {
      const from = order.expires_at ? new Date(order.expires_at) : new Date(nowMs(deps));
      next = new Date(from.getTime());
      next.setUTCFullYear(next.getUTCFullYear() + 1);
    }
    // Compare-and-set on the date we read: a double click or retry cannot renew twice.
    let q = admin
      .from("stall_domain_orders")
      .update({ expires_at: next.toISOString(), renewal_owner_reminded_at: null, renewal_admin_alerted_at: null, updated_at: nowIso(deps) })
      .eq("id", order.id);
    q = order.expires_at ? q.eq("expires_at", order.expires_at) : q.is("expires_at", null);
    const { data: moved } = await q.select("id");
    if (!moved || moved.length === 0) {
      throw new DomainPurchaseError("The renewal date changed. Refresh and check it before marking it renewed.", 409, "STALE");
    }
  } else if (action === "cannot_register") {
    // Only before the domain is on the stall. A live domain is not taken back this way.
    if (!["domain_upgrade_needed", "purchased", "refund_failed", "registering"].includes(order.status)) throw wrong();
    await refundOrder(admin, order, deps, "CANNOT_REGISTER", `We could not register ${order.domain}. Your payment has been refunded in full.`, input.note);
  }
  return (await loadOrder(admin, orderId))!;
}

async function refundOrder(
  admin: Admin,
  order: DomainOrderRow,
  deps: { stripe: Stripe; now?: () => number },
  code: string,
  message: string,
  note?: string | null
) {
  try {
    await refundSubscriptionPayment(deps.stripe, {
      orderId: order.id,
      subscriptionId: order.stripe_subscription_id,
      invoiceId: order.stripe_invoice_id,
    });
  } catch (err) {
    console.error("[stall-domain] REFUND FAILED, an admin must retry", order.id, err instanceof Error ? err.message : "unknown");
    await admin
      .from("stall_domain_orders")
      .update({ status: "refund_failed", error_code: code, error_message: message.replace("has been refunded in full", "is being refunded"), updated_at: nowIso(deps) })
      .eq("id", order.id);
    throw new DomainPurchaseError("The refund did not go through. Nothing was lost: try again in a minute.", 502, "REFUND_FAILED");
  }
  await admin
    .from("stall_domain_orders")
    .update({
      status: "failed_refunded",
      contact: null,
      error_code: code,
      error_message: message,
      ...(note ? { admin_note: note.slice(0, 500) } : {}),
      updated_at: nowIso(deps),
    })
    .eq("id", order.id);
}

// ---------------------------------------------------------------------------------------------
// Renewals and cancelling: keep the registrar's auto-renew (automatic path only) in step with what the owner pays

export async function syncStallDomainSubscription(
  admin: Admin,
  eventSub: Stripe.Subscription,
  deps: { stripe: Stripe; registrar?: DomainRegistrar | null; fresh?: boolean }
): Promise<boolean> {
  if (eventSub.metadata?.kind !== "stall_domain") return false;
  // Events arrive late or out of order: act on what Stripe says now.
  const sub = deps.fresh ? eventSub : await deps.stripe.subscriptions.retrieve(eventSub.id);
  const { data } = await admin.from("stall_domain_orders").select("*").eq("stripe_subscription_id", sub.id).maybeSingle();
  const order = data as DomainOrderRow | null;
  if (!order) return true;

  const ended = ENDED_STATUSES.has(sub.status);
  const keep = !ended && sub.cancel_at_period_end !== true && (sub.status === "active" || sub.status === "trialing" || sub.status === "past_due");
  if (keep !== order.auto_renew && order.registrar !== "manual" && deps.registrar && order.status !== "domain_upgrade_needed") {
    await deps.registrar.setAutoRenew(order.domain, keep);
  }
  const periodEnd = (sub as unknown as { current_period_end?: number }).current_period_end
    ?? (sub.items?.data?.[0] as unknown as { current_period_end?: number } | undefined)?.current_period_end;
  // The registrar date is the only truth for "renewal due": a Stripe payment only records auto_renew. The date
  // moves when an admin marks the domain renewed (after renewing it at the registrar).
  await admin
    .from("stall_domain_orders")
    .update({ auto_renew: keep, updated_at: new Date().toISOString() })
    .eq("id", order.id);
  return true;
}

// ---------------------------------------------------------------------------------------------
// What the owner sees

export interface DomainOrderView {
  orderId: string;
  domain: string;
  state: "pending" | "active" | "failed";
  detail: "awaiting_payment" | "registering" | "connecting" | "waiting_dns" | "active" | "refunded" | "cannot_register" | "cancelled";
  message: string;
  refunded: boolean;
  domainId?: string;
  expiresAt?: string;
  autoRenew: boolean;
  priceMinor: number;
  currency: string;
}

interface DomainRow {
  id: string;
  domain: string;
  verification_status: string;
  ssl_status: string;
  redirect_target: string | null;
}

export async function domainOrderView(admin: Admin, order: DomainOrderRow, now = Date.now()): Promise<DomainOrderView> {
  const lane = laneOrStall(order.lane);
  const base = {
    orderId: order.id,
    domain: order.domain,
    autoRenew: order.auto_renew,
    priceMinor: order.price_minor,
    currency: order.currency,
    ...(order.expires_at ? { expiresAt: order.expires_at } : {}),
  };
  switch (order.status) {
    case "awaiting_payment":
      if (now - new Date(order.created_at).getTime() > CHECKOUT_LIFETIME_MS) {
        return { ...base, state: "failed", detail: "cancelled", message: "This checkout expired. Nothing was charged.", refunded: false };
      }
      return { ...base, state: "pending", detail: "awaiting_payment", message: "Waiting for your payment to finish.", refunded: false };
    case "cancelled":
      return { ...base, state: "failed", detail: "cancelled", message: "This purchase was cancelled. Nothing was charged.", refunded: false };
    case "domain_upgrade_needed":
    case "registering":
      return {
        ...base,
        state: "pending",
        detail: "registering",
        message: "Payment received. We are registering your domain and will email you when it is live. If we cannot register it, you get a full refund.",
        refunded: false,
      };
    case "purchased":
      return { ...base, state: "pending", detail: "connecting", message: `Your domain is registered. We are connecting it to your ${lane}.`, refunded: false };
    case "failed_refunded":
      return {
        ...base,
        state: "failed",
        detail: "refunded",
        message: order.error_message ?? `We could not register ${order.domain}. Your payment has been refunded in full.`,
        refunded: true,
      };
    case "refund_failed":
      return {
        ...base,
        state: "failed",
        detail: "cannot_register",
        message: `We could not register ${order.domain}, and your refund is still being sent. If it has not arrived in 2 working days, contact us.`,
        refunded: false,
      };
    case "connected":
    case "active": {
      const { data } = await admin
        .from("store_domains")
        .select("id, domain, verification_status, ssl_status, redirect_target")
        .eq("store_id", order.store_id)
        .in("domain", [order.domain, `www.${order.domain}`]);
      const rows = (data ?? []) as DomainRow[];
      const main = rows.find((r) => !r.redirect_target) ?? rows[0];
      if (order.status === "active") {
        return { ...base, state: "active", detail: "active", message: `${order.domain} is live on your ${lane}.`, refunded: false, ...(main ? { domainId: main.id } : {}) };
      }
      return {
        ...base,
        state: "pending",
        detail: "waiting_dns",
        message: "Your domain is connected. Its address is starting up, which usually takes a few minutes.",
        refunded: false,
        ...(main ? { domainId: main.id } : {}),
      };
    }
  }
}

export async function listDomainOrderViews(admin: Admin, storeId: string, now = Date.now()): Promise<DomainOrderView[]> {
  const { data } = await admin
    .from("stall_domain_orders")
    .select("*")
    .eq("store_id", storeId)
    .order("created_at", { ascending: false })
    .limit(20);
  const views: DomainOrderView[] = [];
  for (const order of (data ?? []) as DomainOrderRow[]) {
    // Checkouts the owner walked away from are not worth a card.
    if (order.status === "cancelled") continue;
    if (order.status === "awaiting_payment" && now - new Date(order.created_at).getTime() > CHECKOUT_LIFETIME_MS) continue;
    views.push(await domainOrderView(admin, order, now));
  }
  return views;
}

/**
 * Called when the owner opens or polls an order. There is no cron: the owner's own polling and Stripe's webhook
 * retries drive it. It only checks whether a connected domain works yet (and activates it), and, with the
 * automatic path on, picks up a registered domain that is not on the stall yet.
 */
export async function resumeDomainOrder(admin: Admin, order: DomainOrderRow, deps: PurchaseDeps): Promise<void> {
  try {
    if (order.status === "registering" && nowMs(deps) - new Date(order.updated_at).getTime() > STALE_REGISTERING_MS) {
      // A crash in the middle of an automatic registration: hand it to the admin queue, never buy twice.
      await admin
        .from("stall_domain_orders")
        .update({
          status: "domain_upgrade_needed",
          error_code: "AUTO_INTERRUPTED",
          error_message: "Automatic registration was interrupted: check the registrar before buying by hand.",
          updated_at: nowIso(deps),
        })
        .eq("id", order.id)
        .eq("status", "registering")
        .eq("updated_at", order.updated_at);
      return;
    }
    if (order.status === "purchased" && deps.registrar) {
      await connectOrder(admin, order, deps);
      return;
    }
    if (order.status === "connected") {
      await verifyOrderDomains(admin, order, deps);
      await activateIfLive(admin, order, deps);
    }
  } catch (err) {
    console.error("[stall-domain] resume failed", order.id, err instanceof Error ? err.message : "unknown");
  }
}

export async function loadOwnedOrder(admin: Admin, storeId: string, orderId: string): Promise<DomainOrderRow | null> {
  const { data } = await admin.from("stall_domain_orders").select("*").eq("id", orderId).eq("store_id", storeId).maybeSingle();
  return (data as DomainOrderRow | null) ?? null;
}

// ---------------------------------------------------------------------------------------------
// The admin queue

export const RENEWAL_WINDOW_DAYS = 30;

export function daysToExpiry(o: Pick<DomainOrderRow, "status" | "expires_at">, now = Date.now()): number | null {
  if (!o.expires_at || !["purchased", "connected", "active"].includes(o.status)) return null;
  return Math.floor((new Date(o.expires_at).getTime() - now) / 86_400_000);
}

/** A domain the owner cancelled (auto_renew false) is left to end: nobody is told to renew it. */
export function isRenewalDue(o: Pick<DomainOrderRow, "status" | "expires_at"> & { auto_renew?: boolean | null }, now = Date.now()): boolean {
  if (o.auto_renew === false) return false;
  const d = daysToExpiry(o, now);
  return d !== null && d <= RENEWAL_WINDOW_DAYS;
}

/**
 * Year-2 renewals, with no automatic charge or registrar renewal: 30 days before expires_at the owner gets a
 * reminder email and the admin gets an alert (each once). The admin renews at the registrar and moves the date on.
 * There is no cron: this runs when an admin opens the Domains queue.
 */
export async function runDomainRenewalReminders(admin: Admin, deps: PurchaseDeps): Promise<number> {
  const now = nowMs(deps);
  let sent = 0;
  // Claim the stamp first (only one caller wins), send, and put the stamp back if nothing went out, so a missing
  // address or a Resend error is retried the next time the queue opens instead of being lost.
  const claimAndSend = async (o: DomainOrderRow, col: string, send: () => Promise<boolean | void>, label: string) => {
    const stamp = nowIso(deps);
    const { data: won } = await admin.from("stall_domain_orders").update({ [col]: stamp }).eq("id", o.id).is(col, null).select("id");
    if (!won || !(won as unknown[]).length) return;
    let ok = false;
    try {
      ok = (await send()) !== false;
    } catch (err) {
      console.error(`[stall-domain] ${label} failed`, o.id, err instanceof Error ? err.message : "unknown");
    }
    if (ok) sent++;
    else await admin.from("stall_domain_orders").update({ [col]: null }).eq("id", o.id).eq(col, stamp);
  };

  const { data } = await admin.from("stall_domain_orders").select("*").in("status", ["purchased", "connected", "active"]);
  for (const o of (data ?? []) as (DomainOrderRow & { renewal_owner_reminded_at?: string | null; renewal_admin_alerted_at?: string | null })[]) {
    if (!isRenewalDue(o, now)) continue;
    if (!o.renewal_owner_reminded_at && deps.remindOwner) {
      await claimAndSend(o, "renewal_owner_reminded_at", () => deps.remindOwner!(o), "renewal reminder");
    }
    if (!o.renewal_admin_alerted_at && deps.alertAdmin) {
      await claimAndSend(o, "renewal_admin_alerted_at", () => deps.alertAdmin!("renewal_due", o), "renewal alert");
    }
  }

  // New paid orders whose admin alert never went out (no ADMIN_NOTIFICATION_EMAIL yet, or a send error).
  if (deps.alertAdmin) {
    const { data: waiting } = await admin.from("stall_domain_orders").select("*").eq("status", "domain_upgrade_needed").is("admin_alerted_at", null);
    for (const o of (waiting ?? []) as DomainOrderRow[]) {
      await claimAndSend(o, "admin_alerted_at", () => deps.alertAdmin!("new_order", o), "new order alert");
    }
  }
  return sent;
}

export interface AdminDomainOrderRow {
  orderId: string;
  status: DomainOrderStatus;
  domain: string;
  years: number;
  amountMinor: number;
  currency: string;
  availability: "available" | "unconfirmed";
  lane: DomainLane;
  /** The stall, store or website this order belongs to (the key stays "stall" for the existing screen). */
  stall: { id: string; name: string | null; subdomain: string | null };
  ownerEmail: string | null;
  contact: RegistrantContact | null;
  createdAt: string;
  paidAt: string | null;
  updatedAt: string;
  ageHours: number;
  /** Days until the domain expires (negative = overdue), for paid domains with a date. */
  daysToExpiry: number | null;
  /** Within 30 days of expiring (or past it): an admin has to renew it at the registrar. */
  renewalDue: boolean;
  expiresAt: string | null;
  autoRenew: boolean;
  adminNote: string | null;
  error: string | null;
  registrar: "manual" | "vercel" | "mock";
}

export async function listAdminDomainOrders(
  admin: Admin,
  opts: { statuses?: DomainOrderStatus[]; limit?: number; now?: number } = {}
): Promise<AdminDomainOrderRow[]> {
  const statuses = opts.statuses?.length ? opts.statuses : OPEN_QUEUE_STATUSES;
  const now0 = opts.now ?? Date.now();
  const { data } = await admin
    .from("stall_domain_orders")
    .select("*")
    .in("status", statuses)
    .order("created_at", { ascending: true })
    .limit(opts.limit ?? 100);
  let orders = (data ?? []) as DomainOrderRow[];
  if (!opts.statuses?.length) {
    // Live domains that expire within 30 days also need an admin (renew at the registrar).
    const { data: live } = await admin.from("stall_domain_orders").select("*").in("status", ["active", "connected", "purchased"]);
    const have = new Set(orders.map((o) => o.id));
    for (const o of (live ?? []) as DomainOrderRow[]) if (!have.has(o.id) && isRenewalDue(o, now0)) orders.push(o);
  }
  if (orders.length === 0) return [];
  const { data: stores } = await admin
    .from("stores")
    .select("id, name, subdomain")
    .in("id", [...new Set(orders.map((o) => o.store_id))]);
  const byStore = new Map(((stores ?? []) as { id: string; name: string | null; subdomain: string | null }[]).map((s) => [s.id, s]));
  const emails = new Map<string, string | null>();
  for (const userId of new Set(orders.map((o) => o.user_id))) {
    try {
      const res = await admin.auth.admin.getUserById(userId);
      emails.set(userId, res.data?.user?.email ?? null);
    } catch {
      emails.set(userId, null);
    }
  }
  const now = opts.now ?? Date.now();
  return orders.map((o) => {
    const store = byStore.get(o.store_id);
    return {
      orderId: o.id,
      status: o.status,
      domain: o.domain,
      years: o.years,
      amountMinor: o.price_minor,
      currency: o.currency,
      availability: o.availability,
      lane: laneOrStall(o.lane),
      stall: { id: o.store_id, name: store?.name ?? null, subdomain: store?.subdomain ?? null },
      ownerEmail: emails.get(o.user_id) ?? null,
      contact: o.contact,
      createdAt: o.created_at,
      paidAt: o.paid_at,
      updatedAt: o.updated_at,
      ageHours: Math.floor((now - new Date(o.paid_at ?? o.created_at).getTime()) / 3600_000),
      daysToExpiry: daysToExpiry(o, now),
      renewalDue: isRenewalDue(o, now),
      expiresAt: o.expires_at,
      autoRenew: o.auto_renew,
      adminNote: o.admin_note,
      error: o.error_message,
      registrar: o.registrar,
    };
  });
}

// Costs used for the price list are exported for tests and the admin screen.
export { STALL_DOMAIN_COST_USD };
