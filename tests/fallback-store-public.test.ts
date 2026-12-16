import { test } from "node:test";
import assert from "node:assert/strict";
import { publicStoreFields } from "../lib/stores/fallbackStorePublic";

const row = {
  id: "s1",
  name: "Shop",
  subdomain: "shop",
  currency: "EUR",
  branding: { theme_code: "core" },
  owner_id: "owner-secret",
  current_plan_name: "pro",
  billing_status: "active",
  storefront_password_version: 3,
  trial_ends_at: "2026-12-30",
};

test("fallback store keeps public fields and drops private ones", () => {
  const out = publicStoreFields(row);
  assert.equal(out.id, "s1");
  assert.equal(out.name, "Shop");
  assert.equal(out.currency, "EUR");
  for (const field of ["owner_id", "current_plan_name", "billing_status", "storefront_password_version", "trial_ends_at"]) {
    assert.equal(field in out, false, `${field} must not be exposed`);
  }
});

test("fallback store defaults currency to GBP when missing", () => {
  assert.equal(publicStoreFields({ id: "s2", name: "Bare" }).currency, "GBP");
});
