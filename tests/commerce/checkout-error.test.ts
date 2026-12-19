import assert from "node:assert/strict";
import test from "node:test";
import {
  CHECKOUT_FAILED_MESSAGE,
  PAYMENTS_UNAVAILABLE_MESSAGE,
  shopperCheckoutError,
} from "../../lib/commerce/checkoutError";

test("Stripe errors map to the payments-unavailable message", () => {
  const stripeError = Object.assign(new Error("Your account cannot currently make live charges."), {
    type: "StripeInvalidRequestError",
    rawType: "invalid_request_error",
  });

  assert.deepEqual(shopperCheckoutError(stripeError), {
    code: "PAYMENTS_UNAVAILABLE",
    message: "This store can't take payments right now.",
  });
});

test("a serialized live-charge rejection is still recognised", () => {
  assert.deepEqual(
    shopperCheckoutError({ message: "Your account cannot currently make live charges." }),
    { code: "PAYMENTS_UNAVAILABLE", message: PAYMENTS_UNAVAILABLE_MESSAGE }
  );
});

test("other Stripe raw types map to payments-unavailable", () => {
  for (const rawType of ["api_error", "card_error", "invalid_request_error"]) {
    assert.equal(shopperCheckoutError({ rawType }).code, "PAYMENTS_UNAVAILABLE");
  }
});

test("unexpected failures get a generic message and no internal text", () => {
  const internal = new Error("connect ECONNREFUSED 10.0.0.5:5432 password=hunter2");
  const result = shopperCheckoutError(internal);

  assert.deepEqual(result, { code: "CHECKOUT_FAILED", message: CHECKOUT_FAILED_MESSAGE });
  assert.doesNotMatch(result.message, /ECONNREFUSED|password|5432/);
});

test("a too-small total shows the minimum in the shopper's currency, not Stripe's text", () => {
  const tooSmall = Object.assign(
    new Error("The total amount due must add up to at least £0.30 GBP."),
    { type: "StripeInvalidRequestError", rawType: "invalid_request_error", code: "amount_too_small" }
  );
  const result = shopperCheckoutError(tooSmall);

  assert.deepEqual(result, { code: "TOTAL_TOO_LOW", message: "Order total must be at least £0.30." });
  assert.doesNotMatch(result.message, /Stripe|GBP|add up/);
});

test("a too-small total with an unreadable minimum gets the generic line", () => {
  const tooSmall = { code: "amount_too_small", message: "Amount is too small." };

  assert.deepEqual(shopperCheckoutError(tooSmall), {
    code: "TOTAL_TOO_LOW",
    message: "This order total is too low to pay by card.",
  });
});

test("other Stripe codes keep their existing messages", () => {
  const cardError = { type: "StripeCardError", code: "card_declined", message: "Your card was declined." };

  assert.deepEqual(shopperCheckoutError(cardError), {
    code: "PAYMENTS_UNAVAILABLE",
    message: "This store can't take payments right now.",
  });
});

test("non-object and empty errors fall back safely", () => {
  for (const value of [undefined, null, "", 42, {}, { message: "   " }]) {
    assert.deepEqual(shopperCheckoutError(value), {
      code: "CHECKOUT_FAILED",
      message: CHECKOUT_FAILED_MESSAGE,
    });
  }
});
