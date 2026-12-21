/**
 * Per-session Stripe Checkout branding for PixeoCommerce Stalls.
 *
 * - `payment_intent_data.statement_descriptor_suffix` is supported natively on
 *   our pinned SDK/API version (stripe@17.7.0, 2025-02-24.acacia).
 * - `branding_settings` (per-session display_name / logo / icon) was introduced
 *   in Stripe API version `2025-09-30.clover`, so stall checkout sessions opt
 *   into that version on a dedicated client instance without changing the global
 *   `lib/stripe.ts` client used by regular stores and plan billing.
 */

import Stripe from "stripe";
import { stripe } from "@/lib/stripe";

export const STALL_CHECKOUT_BRANDING_API_VERSION = "2025-09-30.clover";

export interface StallCheckoutBrandingInput {
  name?: string | null;
  subdomain?: string | null;
  logo_url?: string | null;
}

export interface StallCheckoutBrandingSettings {
  display_name: string;
  logo?: {
    type: "url";
    url: string;
  };
}

export interface StallCheckoutBrandingResult {
  brandingSettings?: StallCheckoutBrandingSettings;
  statementDescriptorSuffix?: string;
}

const MAX_DISPLAY_NAME_LENGTH = 128;
const MAX_SUFFIX_LENGTH = 22;

/**
 * Clean a stall name into a valid Stripe `statement_descriptor_suffix`:
 * - Latin/ASCII characters only (accents folded)
 * - Strips forbidden characters: `<`, `>`, `\`, `'`, `"`, `*`
 * - Collapses whitespace and trims
 * - Max 22 characters (Stripe truncates combined `<prefix> * <suffix>` at 22 chars)
 * - Returns undefined if fewer than 1 Latin letter remains
 */
export function sanitizeStatementDescriptorSuffix(
  raw: string | null | undefined
): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/[<>\\'"*]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_SUFFIX_LENGTH)
    .trim();

  if (!cleaned || !/[A-Za-z]/.test(cleaned)) return undefined;
  return cleaned;
}

function safeHttpsLogoUrl(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export function buildStallCheckoutBranding(
  store: StallCheckoutBrandingInput
): StallCheckoutBrandingResult {
  const rawName = store.name?.trim() || store.subdomain?.trim() || "";
  const displayName = rawName.slice(0, MAX_DISPLAY_NAME_LENGTH).trim();
  const logoUrl = safeHttpsLogoUrl(store.logo_url);
  const statementDescriptorSuffix = sanitizeStatementDescriptorSuffix(rawName);

  const result: StallCheckoutBrandingResult = {};
  if (displayName) {
    result.brandingSettings = {
      display_name: displayName,
      ...(logoUrl ? { logo: { type: "url", url: logoUrl } } : {}),
    };
  }
  if (statementDescriptorSuffix) {
    result.statementDescriptorSuffix = statementDescriptorSuffix;
  }
  return result;
}

let cachedBrandingStripe: Stripe | null = null;

function getBrandingStripeClient(): Stripe {
  if (!cachedBrandingStripe) {
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
    cachedBrandingStripe = new Stripe(key, {
      apiVersion: STALL_CHECKOUT_BRANDING_API_VERSION as unknown as Stripe.LatestApiVersion,
      typescript: true,
    });
  }
  return cachedBrandingStripe;
}

export type StallCheckoutSessionCreateParams = Stripe.Checkout.SessionCreateParams & {
  branding_settings?: StallCheckoutBrandingSettings;
};

export interface StallCheckoutSessionDeps {
  brandedClient?: Pick<Stripe, "checkout">;
  fallbackClient?: Pick<Stripe, "checkout">;
  logWarn?: (msg: string, detail?: unknown) => void;
}

/**
 * Create a Stripe Checkout Session for a stall order.
 * Uses the `2025-09-30.clover` API version only when `branding_settings` is set.
 * Branding must never block a payment: if the branded create throws for any reason,
 * log the error and retry once with the shared client without `branding_settings`
 * (keeping `payment_intent_data.statement_descriptor_suffix`).
 */
export async function createStallCheckoutSession(
  params: StallCheckoutSessionCreateParams,
  deps: StallCheckoutSessionDeps = {}
): Promise<Stripe.Checkout.Session> {
  const fallbackClient = deps.fallbackClient ?? stripe;
  if (!params.branding_settings) {
    return fallbackClient.checkout.sessions.create(params as Stripe.Checkout.SessionCreateParams);
  }

  const brandedClient = deps.brandedClient ?? getBrandingStripeClient();
  const warn = deps.logWarn ?? ((msg: string, detail?: unknown) => console.warn(msg, detail));
  try {
    return await brandedClient.checkout.sessions.create(params as Stripe.Checkout.SessionCreateParams);
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    warn(
      "[stall-checkout] Branded checkout session create failed; retrying without branding_settings:",
      errMsg
    );
    const { branding_settings: _drop, ...unbrandedParams } = params;
    void _drop;
    return fallbackClient.checkout.sessions.create(
      unbrandedParams as Stripe.Checkout.SessionCreateParams
    );
  }
}
