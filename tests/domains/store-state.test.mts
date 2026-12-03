import test from "node:test";
import assert from "node:assert/strict";
import {
  canStoreAcceptCheckout,
  getEffectiveState,
  isStorePubliclyAccessible,
} from "../../lib/stores/storeState.ts";

test("store effective state precedence: trashed > suspended_unpaid > disabled > paused_full > paused_checkout > active", () => {
  assert.equal(
    getEffectiveState({
      public_status: "trashed",
      billing_status: "suspended",
      is_disabled: true,
    }),
    "trashed"
  );

  assert.equal(
    getEffectiveState({
      public_status: "paused_full",
      billing_status: "suspended",
      is_disabled: true,
    }),
    "suspended_unpaid"
  );

  assert.equal(
    getEffectiveState({
      public_status: "paused_full",
      billing_status: "active",
      is_disabled: true,
    }),
    "disabled"
  );

  assert.equal(
    getEffectiveState({
      public_status: "paused_full",
      billing_status: "active",
      is_disabled: false,
    }),
    "paused_full"
  );

  assert.equal(
    getEffectiveState({
      public_status: "paused_checkout",
      billing_status: "active",
      is_disabled: false,
    }),
    "paused_checkout"
  );

  assert.equal(
    getEffectiveState({
      public_status: "active",
      billing_status: "active",
      is_disabled: false,
    }),
    "active"
  );
});

test("isStorePubliclyAccessible only allows active and paused_checkout", () => {
  assert.equal(isStorePubliclyAccessible("active"), true);
  assert.equal(isStorePubliclyAccessible("paused_checkout"), true);
  assert.equal(isStorePubliclyAccessible("paused_full"), false);
  assert.equal(isStorePubliclyAccessible("disabled"), false);
  assert.equal(isStorePubliclyAccessible("suspended_unpaid"), false);
  assert.equal(isStorePubliclyAccessible("trashed"), false);
});

test("canStoreAcceptCheckout blocks paused_checkout, disabled, trashed, and expired past_due grace", () => {
  assert.equal(
    canStoreAcceptCheckout({ public_status: "active", billing_status: "active", is_disabled: false }).allowed,
    true
  );

  const inGrace = new Date(Date.now() + 86_400_000).toISOString();
  assert.equal(
    canStoreAcceptCheckout({
      public_status: "active",
      billing_status: "past_due",
      grace_ends_at: inGrace,
      is_disabled: false,
    }).allowed,
    true
  );

  const expiredGrace = new Date(Date.now() - 86_400_000).toISOString();
  const expiredRes = canStoreAcceptCheckout({
    public_status: "active",
    billing_status: "past_due",
    grace_ends_at: expiredGrace,
    is_disabled: false,
  });
  assert.equal(expiredRes.allowed, false);
  assert.equal(expiredRes.state, "suspended_unpaid");

  assert.equal(
    canStoreAcceptCheckout({ public_status: "paused_checkout", billing_status: "active", is_disabled: false }).allowed,
    false
  );
  assert.equal(
    canStoreAcceptCheckout({ public_status: "active", billing_status: "suspended", is_disabled: false }).allowed,
    false
  );
});
