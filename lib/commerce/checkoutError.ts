/**
 * Shopper-facing message for a failed checkout session creation.
 *
 * Stripe (and other payment-provider) errors carry internal text such as
 * "Your account cannot currently make live charges." or API key details. Those
 * strings must stay in the server log; shoppers get a short, safe message.
 */

export const PAYMENTS_UNAVAILABLE_MESSAGE = "This store can't take payments right now.";
export const CHECKOUT_FAILED_MESSAGE = "We couldn't start checkout. Please try again.";
export const TOTAL_TOO_LOW_MESSAGE = "This order total is too low to pay by card.";

export type ShopperCheckoutError = {
  code: "PAYMENTS_UNAVAILABLE" | "CHECKOUT_FAILED" | "TOTAL_TOO_LOW";
  message: string;
};

export function shopperCheckoutError(error: unknown): ShopperCheckoutError {
  if (isAmountTooSmallError(error)) {
    return { code: "TOTAL_TOO_LOW", message: totalTooLowMessage(error) };
  }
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

function isAmountTooSmallError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  return (error as Record<string, unknown>).code === "amount_too_small";
}

/**
 * Builds the shopper line for a too-small total. Only the minimum amount and
 * currency are read from Stripe's text and formatted here; the raw text is
 * never shown to the shopper.
 */
function totalTooLowMessage(error: unknown): string {
  const raw = (error as Record<string, unknown>).message;
  const message = typeof raw === "string" ? raw : "";
  const match = message.match(/at least\s+(?:[^\d\s]+\s*)?(\d+(?:\.\d{1,2})?)\s+([A-Z]{3})\b/);
  if (match) {
    try {
      const formatted = new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: match[2],
      }).format(Number(match[1]));
      return `Order total must be at least ${formatted}.`;
    } catch {
      // Unknown currency code: fall through to the generic line.
    }
  }
  return TOTAL_TOO_LOW_MESSAGE;
}
