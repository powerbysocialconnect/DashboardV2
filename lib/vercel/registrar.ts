/**
 * Vercel Registrar API client for Stalls custom domain search, pricing, and registration.
 * Uses the same VERCEL_AUTH_TOKEN / VERCEL_TEAM_ID env vars and 10s timeout as lib/vercel/domains.ts.
 *
 * Implements Kai's DomainRegistrar contract (vercelRegistrar) with:
 * - check(domain) -> { available, years, purchaseUsd, renewalUsd }
 * - buy({ domain, years, autoRenew, expectedPriceUsd, contact, idempotencyKey }) -> { orderRef?, expiresAt? }
 * - setAutoRenew(domain, on)
 * - status(domain) -> { registered, expiresAt? }
 * - tokenScopeCheck() (read-only probe for Diuse)
 *
 * Safety:
 * - Automatic Vercel buying is DISABLED by default (manual fulfilment mode).
 *   Set STALL_AUTO_DOMAIN_BUY=1 (and STALL_DOMAIN_REGISTRAR=vercel) to opt in.
 * - Only .com, .shop, and .store are offered for automated purchase (.co.uk / .uk are not supported by Vercel Registrar).
 * - In mock/test mode (STALL_DOMAIN_REGISTRAR=mock, STALL_DOMAIN_MOCK=1, or NODE_ENV=test),
 *   buy() NEVER hits the live Vercel purchase endpoint.
 */

import { VercelDomainError } from "@/lib/vercel/domains";

const REGISTRAR_TIMEOUT_MS = 10_000;

export const PURCHASABLE_STALL_TLDS = ["com", "shop", "store"] as const;
export type PurchasableStallTld = (typeof PURCHASABLE_STALL_TLDS)[number];

export const UNSUPPORTED_UK_TLDS = ["co.uk", "uk", "org.uk", "me.uk"] as const;

/** Minimum annual price charged to stall owners (pence GBP). */
export const MIN_STALL_DOMAIN_PRICE_GBP_MINOR = 1500; // £15.00
/** Conservative USD -> GBP conversion rate used when computing renewal-safe GBP pricing. */
export const USD_TO_GBP_CONVERSION_RATE = 0.82;
/** Buffer margin (15%) added on top of converted renewal/purchase cost to cover FX & Stripe fees. */
export const STALL_DOMAIN_MARGIN_MULTIPLIER = 1.15;

export interface RegistrantContact {
  firstName: string;
  lastName: string;
  email: string;
  /** International E.164 format, e.g. +447700900123 */
  phone: string;
  address1: string;
  city: string;
  state: string;
  zip: string;
  /** Two-letter ISO 3166-1 alpha-2 country code, e.g. GB or US */
  country: string;
  companyName?: string;
}

export class RegistrarError extends Error {
  code: string;
  retryable: boolean;
  status?: number;

  constructor(code: string, message: string, retryable: boolean, status?: number) {
    super(message);
    this.name = "RegistrarError";
    this.code = code;
    this.retryable = retryable;
    this.status = status;
  }
}

export interface RegistrarCheckOutput {
  available: boolean;
  years: number;
  purchaseUsd: number | null;
  renewalUsd: number;
}

export interface RegistrarBuyInput {
  domain: string;
  years: number;
  autoRenew: boolean;
  expectedPriceUsd: number;
  contact: RegistrantContact;
  idempotencyKey?: string;
}

export interface RegistrarBuyOutput {
  orderRef?: string;
  expiresAt?: string;
}

export interface RegistrarStatusOutput {
  registered: boolean;
  expiresAt?: string;
}

const MOCK_PRICES_USD: Record<PurchasableStallTld, { purchase: number; renewal: number }> = {
  com: { purchase: 11.9, renewal: 11.9 },
  shop: { purchase: 2.99, renewal: 38.39 },
  store: { purchase: 1.49, renewal: 44.0 },
};

/**
 * Off by default: manual fulfilment is the active flow.
 * Only returns true when explicitly enabled via STALL_AUTO_DOMAIN_BUY=1.
 */
export function isAutoDomainBuyEnabled(): boolean {
  return process.env.STALL_AUTO_DOMAIN_BUY === "1";
}

export function isDomainMockMode(): boolean {
  return process.env.STALL_DOMAIN_MOCK === "1" || process.env.STALL_DOMAIN_REGISTRAR === "mock";
}

function getRegistrarConfig() {
  const token = process.env.VERCEL_AUTH_TOKEN;
  const teamId = process.env.VERCEL_TEAM_ID;

  if (!token) {
    throw new RegistrarError(
      "not_configured",
      "Vercel domain credentials (VERCEL_AUTH_TOKEN) are not configured.",
      false,
      500
    );
  }

  return {
    token,
    teamQuery: teamId ? `?teamId=${encodeURIComponent(teamId)}` : "",
  };
}

function mapVercelErrorToRegistrarError(err: VercelDomainError): RegistrarError {
  const lowerCode = err.code.toLowerCase();
  const lowerMsg = err.message.toLowerCase();

  if (err.status === 504 || lowerCode.includes("timeout")) {
    return new RegistrarError("timeout", err.message, true, err.status);
  }
  if (err.status >= 500 || lowerCode.includes("network")) {
    return new RegistrarError("upstream_error", err.message, true, err.status);
  }
  if (lowerCode.includes("not_available") || lowerCode.includes("unavailable") || lowerMsg.includes("not available")) {
    return new RegistrarError("unavailable", err.message, false, err.status);
  }
  if (lowerCode.includes("price") || lowerMsg.includes("price mismatch") || lowerMsg.includes("expected price")) {
    return new RegistrarError("price_mismatch", err.message, false, err.status);
  }
  if (lowerCode.includes("contact") || lowerMsg.includes("contact")) {
    return new RegistrarError("invalid_contact", err.message, false, err.status);
  }
  if (
    lowerCode.includes("payment") ||
    lowerCode.includes("billing") ||
    lowerMsg.includes("payment method") ||
    err.status === 402
  ) {
    return new RegistrarError("no_payment_method", err.message, false, err.status);
  }
  return new RegistrarError(err.code, err.message, false, err.status);
}

async function registrarFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { token, teamQuery } = getRegistrarConfig();
  const sep = path.includes("?") && teamQuery ? "&" : "";
  const query = teamQuery ? (sep ? teamQuery.replace("?", "&") : teamQuery) : "";
  const url = `https://api.vercel.com${path}${query}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REGISTRAR_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...(init.headers || {}),
      },
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const code = data?.error?.code || "VERCEL_REGISTRAR_ERROR";
      const message = data?.error?.message || `Vercel Registrar API returned ${res.status}`;
      throw mapVercelErrorToRegistrarError(new VercelDomainError(message, res.status, code));
    }
    return data as T;
  } catch (err: unknown) {
    if (err instanceof RegistrarError) throw err;
    if (err instanceof VercelDomainError) throw mapVercelErrorToRegistrarError(err);
    if (err instanceof Error && err.name === "AbortError") {
      throw new RegistrarError("timeout", "Vercel Registrar API timed out after 10s.", true, 504);
    }
    const msg = err instanceof Error ? err.message : "Vercel Registrar API request failed.";
    throw new RegistrarError("network_error", msg, true, 502);
  } finally {
    clearTimeout(timer);
  }
}

export function normalizeDomainQuery(raw: string): string {
  return String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/^www\./, "")
    .replace(/\.$/, "");
}

export function getDomainTld(domain: string): string | null {
  const clean = normalizeDomainQuery(domain);
  const parts = clean.split(".").filter(Boolean);
  if (parts.length < 2) return null;
  if (parts.length >= 3) {
    const lastTwo = `${parts[parts.length - 2]}.${parts[parts.length - 1]}`;
    if ((UNSUPPORTED_UK_TLDS as readonly string[]).includes(lastTwo)) return lastTwo;
  }
  return parts[parts.length - 1];
}

export function checkDomainPurchaseSupport(rawDomain: string):
  | { supported: true; domain: string; tld: PurchasableStallTld }
  | { supported: false; domain: string; code: "INVALID_DOMAIN" | "UNSUPPORTED_UK_TLD" | "UNSUPPORTED_TLD"; message: string } {
  const domain = normalizeDomainQuery(rawDomain);
  if (!domain || !/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9-]+)+$/.test(domain)) {
    return {
      supported: false,
      domain,
      code: "INVALID_DOMAIN",
      message: "Enter a valid domain name like yourstall.com.",
    };
  }
  const tld = getDomainTld(domain);
  if (tld && (UNSUPPORTED_UK_TLDS as readonly string[]).includes(tld)) {
    return {
      supported: false,
      domain,
      code: "UNSUPPORTED_UK_TLD",
      message:
        ".co.uk and .uk domains cannot be bought directly here yet. Buy one from a UK registrar and connect it using the form above.",
    };
  }
  if (!tld || !(PURCHASABLE_STALL_TLDS as readonly string[]).includes(tld)) {
    return {
      supported: false,
      domain,
      code: "UNSUPPORTED_TLD",
      message: "Choose a .com, .shop, or .store domain to buy here, or connect any domain you already own above.",
    };
  }
  const labels = domain.split(".");
  if (labels.length !== 2) {
    return {
      supported: false,
      domain,
      code: "INVALID_DOMAIN",
      message: "Buy a root domain like yourstall.com (without www or extra dots).",
    };
  }
  return { supported: true, domain, tld: tld as PurchasableStallTld };
}

/**
 * Dynamic GBP pricing formula (Diuse, 20 Dec):
 * Charge max(£15, renewal cost converted to GBP + margin) per year so renewals never lose money.
 */
export function computeStallDomainPriceGbpMinor(
  costUsd: number,
  options?: { fxRate?: number; marginMultiplier?: number; minMinor?: number }
): number {
  const fx = options?.fxRate ?? USD_TO_GBP_CONVERSION_RATE;
  const margin = options?.marginMultiplier ?? STALL_DOMAIN_MARGIN_MULTIPLIER;
  const minMinor = options?.minMinor ?? MIN_STALL_DOMAIN_PRICE_GBP_MINOR;
  const convertedWithMarginPounds = Math.ceil(Math.max(0, costUsd) * fx * margin);
  const candidateMinor = convertedWithMarginPounds * 100;
  return Math.max(minMinor, candidateMinor);
}

export function validateRegistrantContact(
  input: unknown
): { ok: true; contact: RegistrantContact } | { ok: false; field: string; message: string } {
  if (!input || typeof input !== "object") {
    return { ok: false, field: "contact", message: "Registrant contact details are required." };
  }
  const c = input as Record<string, unknown>;
  const str = (k: string) => (typeof c[k] === "string" ? (c[k] as string).trim() : "");

  const required: Array<[keyof RegistrantContact, string]> = [
    ["firstName", "First name is required."],
    ["lastName", "Last name is required."],
    ["email", "Contact email is required."],
    ["phone", "Phone number is required in international format (e.g. +447700900123)."],
    ["address1", "Street address is required."],
    ["city", "City is required."],
    ["state", "County, state, or region is required."],
    ["zip", "Postcode or ZIP code is required."],
    ["country", "Two-letter country code is required (e.g. GB or US)."],
  ];

  for (const [field, message] of required) {
    if (!str(field)) return { ok: false, field, message };
  }

  const email = str("email");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, field: "email", message: "Enter a valid contact email address." };
  }

  const phone = str("phone").replace(/\s+/g, "");
  if (!/^\+\d{10,15}$/.test(phone)) {
    return {
      ok: false,
      field: "phone",
      message: "Phone must be in international E.164 format, starting with + (e.g. +447700900123).",
    };
  }

  const country = str("country").toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) {
    return { ok: false, field: "country", message: "Use a 2-letter country code such as GB or US." };
  }

  const companyName = str("companyName");

  return {
    ok: true,
    contact: {
      firstName: str("firstName"),
      lastName: str("lastName"),
      email,
      phone,
      address1: str("address1"),
      city: str("city"),
      state: str("state"),
      zip: str("zip"),
      country,
      ...(companyName ? { companyName } : {}),
    },
  };
}

/**
 * Safe read-only check verifying VERCEL_AUTH_TOKEN can reach the Vercel Registrar endpoints.
 * NEVER triggers a purchase or charge.
 */
export async function tokenScopeCheck(
  probeDomain = "example-pixeo-scope-check.com"
): Promise<
  | { ok: true; availabilityReadable: boolean; priceReadable: boolean; samplePriceUsd: number }
  | { ok: false; code: string; status?: number; message: string }
> {
  try {
    const avail = await registrarFetch<{ available?: boolean }>(
      `/v1/registrar/domains/${encodeURIComponent(probeDomain)}/availability`,
      { method: "GET" }
    );
    const price = await registrarFetch<{ purchasePrice?: number }>(
      `/v1/registrar/domains/${encodeURIComponent(probeDomain)}/price?years=1`,
      { method: "GET" }
    );
    return {
      ok: true,
      availabilityReadable: typeof avail?.available === "boolean",
      priceReadable: typeof price?.purchasePrice === "number",
      samplePriceUsd: Number(price?.purchasePrice ?? 0),
    };
  } catch (err) {
    if (err instanceof RegistrarError) {
      return { ok: false, code: err.code, status: err.status, message: err.message };
    }
    return {
      ok: false,
      code: "UNKNOWN",
      status: 500,
      message: err instanceof Error ? err.message : "Failed to check Vercel Registrar access.",
    };
  }
}

/**
 * Kai's DomainRegistrar implementation backed by the Vercel Registrar API.
 * Never hits live /buy in mock or automated test mode.
 */
export const vercelRegistrar = {
  name: "vercel" as const,
  async check(rawDomain: string): Promise<RegistrarCheckOutput> {
    const support = checkDomainPurchaseSupport(rawDomain);
    if (!support.supported) {
      throw new RegistrarError(support.code, support.message, false, 400);
    }

    if (isDomainMockMode()) {
      const mock = MOCK_PRICES_USD[support.tld];
      const taken = support.domain.includes("taken") || support.domain === "example.com";
      return {
        available: !taken,
        years: 1,
        purchaseUsd: taken ? null : mock.purchase,
        renewalUsd: mock.renewal,
      };
    }

    const [avail, price] = await Promise.all([
      registrarFetch<{ available?: boolean }>(
        `/v1/registrar/domains/${encodeURIComponent(support.domain)}/availability`,
        { method: "GET" }
      ),
      registrarFetch<{ years?: number; purchasePrice?: number; renewalPrice?: number }>(
        `/v1/registrar/domains/${encodeURIComponent(support.domain)}/price?years=1`,
        { method: "GET" }
      ),
    ]);

    const available = Boolean(avail?.available);
    const purchasePrice = Number(price?.purchasePrice ?? 0);
    const renewalPrice = Number(price?.renewalPrice ?? purchasePrice);
    return {
      available,
      years: Number(price?.years ?? 1),
      purchaseUsd: available ? purchasePrice : null,
      renewalUsd: renewalPrice,
    };
  },

  async buy(input: RegistrarBuyInput): Promise<RegistrarBuyOutput> {
    const support = checkDomainPurchaseSupport(input.domain);
    if (!support.supported) {
      throw new RegistrarError(support.code, support.message, false, 400);
    }
    const validated = validateRegistrantContact(input.contact);
    if (!validated.ok) {
      throw new RegistrarError("invalid_contact", validated.message, false, 422);
    }

    const years = Math.max(1, Math.min(10, Math.floor(input.years || 1)));
    const autoRenew = input.autoRenew ?? true;

    if (isDomainMockMode() || process.env.NODE_ENV === "test") {
      if (support.domain.includes("failbuy")) {
        throw new RegistrarError("unavailable", "Mock registrar refusal for failbuy domain.", false, 409);
      }
      const nextYear = new Date();
      nextYear.setUTCFullYear(nextYear.getUTCFullYear() + years);
      return {
        orderRef: `mock_${support.domain}_${Date.now()}`,
        expiresAt: nextYear.toISOString(),
      };
    }

    if (!isAutoDomainBuyEnabled()) {
      throw new RegistrarError(
        "auto_buy_disabled",
        "Automatic Vercel domain buying is disabled (manual fulfilment mode). Set STALL_AUTO_DOMAIN_BUY=1 to enable.",
        false,
        403
      );
    }

    const data = await registrarFetch<{
      orderId?: string;
      id?: string;
      domain?: { expiresAt?: string; orderedAt?: number };
      expiresAt?: string;
    }>(`/v1/registrar/domains/${encodeURIComponent(support.domain)}/buy`, {
      method: "POST",
      headers: input.idempotencyKey ? { "Idempotency-Key": input.idempotencyKey } : undefined,
      body: JSON.stringify({
        autoRenew,
        expectedPrice: input.expectedPriceUsd,
        years,
        contact: validated.contact,
      }),
    });

    return {
      orderRef: data?.orderId || data?.id,
      expiresAt: data?.expiresAt || data?.domain?.expiresAt,
    };
  },

  async setAutoRenew(rawDomain: string, on: boolean): Promise<void> {
    const support = checkDomainPurchaseSupport(rawDomain);
    if (!support.supported) {
      throw new RegistrarError(support.code, support.message, false, 400);
    }
    if (isDomainMockMode() || process.env.NODE_ENV === "test") return;

    await registrarFetch<unknown>(
      `/v1/registrar/domains/${encodeURIComponent(support.domain)}/auto-renew`,
      {
        method: "PATCH",
        body: JSON.stringify({ autoRenew: Boolean(on) }),
      }
    );
  },

  async status(rawDomain: string): Promise<RegistrarStatusOutput> {
    const support = checkDomainPurchaseSupport(rawDomain);
    if (!support.supported) {
      throw new RegistrarError(support.code, support.message, false, 400);
    }
    if (isDomainMockMode()) {
      const taken = support.domain.includes("taken");
      return { registered: taken };
    }

    try {
      const data = await registrarFetch<{
        domain?: { expiresAt?: string; expires_at?: string; createdAt?: number };
        expiresAt?: string;
      }>(`/v5/domains/${encodeURIComponent(support.domain)}`, { method: "GET" });
      return {
        registered: true,
        expiresAt: data?.expiresAt || data?.domain?.expiresAt || data?.domain?.expires_at,
      };
    } catch (err) {
      if (err instanceof RegistrarError && err.status === 404) {
        return { registered: false };
      }
      throw err;
    }
  },

  tokenScopeCheck,
};

// Convenience exports matching our earlier tests/callers.
export const checkVercelRegistrarAccess = tokenScopeCheck;

export async function checkDomainAvailability(rawDomain: string): Promise<{ domain: string; available: boolean }> {
  const result = await vercelRegistrar.check(rawDomain);
  return { domain: normalizeDomainQuery(rawDomain), available: result.available };
}

export async function getRegistrarDomainPrice(rawDomain: string, years = 1) {
  const support = checkDomainPurchaseSupport(rawDomain);
  if (!support.supported) {
    throw new RegistrarError(support.code, support.message, false, 400);
  }
  const safeYears = Math.max(1, Math.min(10, Math.floor(years)));
  const checked = await vercelRegistrar.check(support.domain);
  const purchaseUsd = (checked.purchaseUsd ?? checked.renewalUsd) * safeYears;
  const basisPerYearUsd = Math.max(purchaseUsd / safeYears, checked.renewalUsd);
  const annualGbpMinor = computeStallDomainPriceGbpMinor(basisPerYearUsd);
  return {
    domain: support.domain,
    years: safeYears,
    purchasePriceUsd: purchaseUsd,
    renewalPriceUsd: checked.renewalUsd,
    ownerPriceGbpMinor: annualGbpMinor * safeYears,
    ownerRenewalGbpMinor: computeStallDomainPriceGbpMinor(checked.renewalUsd),
    mocked: isDomainMockMode() || undefined,
  };
}

export async function buyRegistrarDomain(params: {
  domain: string;
  years?: number;
  autoRenew?: boolean;
  expectedPriceUsd: number;
  contact: RegistrantContact;
  idempotencyKey?: string;
}) {
  const out = await vercelRegistrar.buy({
    domain: params.domain,
    years: params.years ?? 1,
    autoRenew: params.autoRenew ?? true,
    expectedPriceUsd: params.expectedPriceUsd,
    contact: params.contact,
    idempotencyKey: params.idempotencyKey,
  });
  return {
    domain: normalizeDomainQuery(params.domain),
    purchased: true,
    years: params.years ?? 1,
    autoRenew: params.autoRenew ?? true,
    mocked: isDomainMockMode() || process.env.NODE_ENV === "test",
    ...out,
  };
}
