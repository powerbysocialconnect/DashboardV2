/**
 * The registrar behind stall domain purchases. The real one is the Vercel Registrar API (lib/vercel/registrar.ts);
 * everywhere else (local dev, tests) uses the mock below, which never spends money.
 *
 * Safety:
 * - The mock only runs with a Stripe TEST key, so no real card is ever charged for a fake domain.
 * - The real registrar spends our money immediately and cannot be refunded, so it only runs with a LIVE Stripe key
 *   (or the explicit STALL_DOMAIN_ALLOW_REAL_BUY_WITH_TEST_STRIPE=1 switch), so a test payment can never buy a real domain.
 */

export interface RegistrantContact {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address1: string;
  city: string;
  state: string;
  zip: string;
  country: string;
  companyName?: string;
}

export interface DomainCheck {
  available: boolean;
  years: number;
  purchaseUsd: number | null;
  renewalUsd: number;
}

export class RegistrarError extends Error {
  code: string;
  /** true when the outcome is unknown or temporary (timeout, 5xx): the domain may or may not have been bought. */
  retryable: boolean;
  constructor(message: string, code = "REGISTRAR_ERROR", retryable = false) {
    super(message);
    this.name = "RegistrarError";
    this.code = code;
    this.retryable = retryable;
  }
}

export interface DomainRegistrar {
  readonly name: "vercel" | "mock";
  check(domain: string): Promise<DomainCheck>;
  buy(input: {
    domain: string;
    years: 1;
    autoRenew: boolean;
    expectedPriceUsd: number;
    contact: RegistrantContact;
    idempotencyKey: string;
  }): Promise<{ orderRef?: string; expiresAt?: string }>;
  setAutoRenew(domain: string, on: boolean): Promise<void>;
  status(domain: string): Promise<{ registered: boolean; expiresAt?: string }>;
}

// ---------------------------------------------------------------------------------------------
// Mock: deterministic, in memory. "taken" in the name = unavailable, "failbuy" = definite refusal,
// "flaky" = one unknown-outcome failure first, then success, "premium" = a premium price.

const mockState = {
  bought: new Map<string, { expiresAt: string; autoRenew: boolean; key: string }>(),
  flaky: new Set<string>(),
};

export function resetMockRegistrar() {
  mockState.bought.clear();
  mockState.flaky.clear();
}

const MOCK_RENEWAL_USD: Record<string, number> = { com: 11.9, shop: 38.39, store: 44 };

export const mockRegistrar: DomainRegistrar = {
  name: "mock",
  async check(domain) {
    const tld = domain.slice(domain.indexOf(".") + 1);
    const renewalUsd = MOCK_RENEWAL_USD[tld] ?? 12;
    if (domain.includes("taken") || mockState.bought.has(domain)) {
      return { available: false, years: 1, purchaseUsd: null, renewalUsd };
    }
    if (domain.includes("premium")) return { available: true, years: 1, purchaseUsd: 2400, renewalUsd: 2400 };
    return { available: true, years: 1, purchaseUsd: tld === "shop" ? 2.99 : tld === "store" ? 1.49 : renewalUsd, renewalUsd };
  },
  async buy(input) {
    const existing = mockState.bought.get(input.domain);
    if (existing) {
      if (existing.key === input.idempotencyKey) return { orderRef: `mock_${input.idempotencyKey}`, expiresAt: existing.expiresAt };
      throw new RegistrarError("That domain is no longer available.", "DOMAIN_UNAVAILABLE", false);
    }
    if (input.domain.includes("taken")) throw new RegistrarError("That domain is no longer available.", "DOMAIN_UNAVAILABLE", false);
    if (input.domain.includes("failbuy")) throw new RegistrarError("The registrar refused this domain.", "REGISTRAR_REFUSED", false);
    if (input.domain.includes("flaky") && !mockState.flaky.has(input.domain)) {
      mockState.flaky.add(input.domain);
      throw new RegistrarError("The registrar did not answer.", "REGISTRAR_TIMEOUT", true);
    }
    const expiresAt = new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString();
    mockState.bought.set(input.domain, { expiresAt, autoRenew: input.autoRenew, key: input.idempotencyKey });
    return { orderRef: `mock_${input.idempotencyKey}`, expiresAt };
  },
  async setAutoRenew(domain, on) {
    const row = mockState.bought.get(domain);
    if (row) row.autoRenew = on;
  },
  async status(domain) {
    const row = mockState.bought.get(domain);
    return row ? { registered: true, expiresAt: row.expiresAt } : { registered: false };
  },
};

export function mockAutoRenewOf(domain: string): boolean | undefined {
  return mockState.bought.get(domain)?.autoRenew;
}

// ---------------------------------------------------------------------------------------------

export type RegistrarMode = "vercel" | "mock" | "off";

/** What STALL_DOMAIN_REGISTRAR asks for, checked against the Stripe key. "off" means purchase is not available. */
export function registrarMode(env: Record<string, string | undefined> = process.env): RegistrarMode {
  const want = (env.STALL_DOMAIN_REGISTRAR || "").toLowerCase();
  const key = env.STRIPE_SECRET_KEY || "";
  if (!key) return "off";
  const testKey = key.startsWith("sk_test_") || key.startsWith("rk_test_");
  if (want === "mock") return testKey ? "mock" : "off";
  if (want === "vercel") {
    if (!env.VERCEL_AUTH_TOKEN) return "off";
    return !testKey || env.STALL_DOMAIN_ALLOW_REAL_BUY_WITH_TEST_STRIPE === "1" ? "vercel" : "off";
  }
  return "off";
}

/** Buying is on when payments work. Registering is by hand unless the automatic switch below is on. */
export function stallDomainPurchaseAvailable(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.STRIPE_SECRET_KEY);
}

/** Automatic registration after payment: off unless STALL_AUTO_DOMAIN_BUY=1 and a registrar is usable. */
export function autoBuyEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.STALL_AUTO_DOMAIN_BUY === "1" && registrarMode(env) !== "off";
}

/** The registrar for the automatic path, or null (the normal case: an admin registers by hand). */
export async function autoRegistrar(env: Record<string, string | undefined> = process.env): Promise<DomainRegistrar | null> {
  return autoBuyEnabled(env) ? getRegistrar() : null;
}

export async function getRegistrar(): Promise<DomainRegistrar> {
  const mode = registrarMode();
  if (mode === "mock") return mockRegistrar;
  if (mode === "vercel") {
    // Written by Orion: lib/vercel/registrar.ts exports `vercelRegistrar`.
    const mod = await import("@/lib/vercel/registrar");
    return mod.vercelRegistrar as DomainRegistrar;
  }
  throw new RegistrarError("Buying a domain is not switched on yet.", "PURCHASE_NOT_AVAILABLE", false);
}
