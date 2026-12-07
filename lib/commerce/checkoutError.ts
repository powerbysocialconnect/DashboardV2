/**
 * Shopper-facing message for a failed checkout session creation.
 *
 * Stripe (and other payment-provider) errors carry internal text such as
 * "Your account cannot currently make live charges." or API key details. Those
 * strings must stay in the server log; shoppers get a short, safe message.
 */

export const PAYMENTS_UNAVAILABLE_MESSAGE = "This store can't take payments right now.";
export const CHECKOUT_FAILED_MESSAGE = "We couldn't start checkout. Please try again.";

export type ShopperCheckoutError = {
  code: "PAYMENTS_UNAVAILABLE" | "CHECKOUT_FAILED";
  message: string;
};

export function shopperCheckoutError(error: unknown): ShopperCheckoutError {
  if (isPaymentProviderError(error)) {
    return { code: "PAYMENTS_UNAVAILABLE", message: PAYMENTS_UNAVAILABLE_MESSAGE };
  }
  return { code: "CHECKOUT_FAILED", message: CHECKOUT_FAILED_MESSAGE };
}

function isPaymentProviderError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as Record<string, unknown>;

  const type = typeof candidate.type === "string" ? candidate.type : "";
  if (type.startsWith("Stripe")) return true;
  if (candidate.name === "StripeError") return true;

  const rawType = typeof candidate.rawType === "string" ? candidate.rawType : "";
  if (["api_error", "card_error", "invalid_request_error"].includes(rawType)) return true;

  // Errors can reach us serialized (no type field), so match the known text too.
  const message = typeof candidate.message === "string" ? candidate.message : "";
  return /cannot (?:currently )?make live charges/i.test(message);
}
