import test from "node:test";
import assert from "node:assert/strict";
import { stallDomainGate, stallDomainPurchaseOn, STALL_DOMAIN_UPGRADE_URL } from "@/lib/stalls/domains";

test("Basic stall is refused with the stall wording and an upgrade link", () => {
  for (const plan of ["stall-basic", null, undefined, "unknown"]) {
    const gate = stallDomainGate({ current_plan_name: plan });
    assert.equal(gate.allowed, false);
    if (!gate.allowed) {
      assert.equal(gate.code, "PLAN_UPGRADE_REQUIRED");
      assert.equal(gate.upgradeUrl, STALL_DOMAIN_UPGRADE_URL);
      assert.match(gate.message, /Stall Plus or Stall Pro/);
      assert.doesNotMatch(gate.message, /Starter/);
    }
  }
});

test("Plus and Pro are allowed, gifted or paid", () => {
  assert.deepEqual(stallDomainGate({ current_plan_name: "stall-plus" }), { allowed: true, tier: "plus" });
  assert.deepEqual(stallDomainGate({ current_plan_name: "stall-pro" }), { allowed: true, tier: "pro" });
});

test("a closed or paused stall cannot change domains, even on Pro", () => {
  for (const flag of [{ stall_closed_at: "2026-12-01T00:00:00Z" }, { stall_paused: true }]) {
    const gate = stallDomainGate({ current_plan_name: "stall-pro", ...flag });
    assert.equal(gate.allowed, false);
    if (!gate.allowed) assert.equal(gate.code, "STALL_BLOCKED");
  }
});

test("buying a domain is on only when payments are set up", () => {
  assert.equal(stallDomainPurchaseOn({}), false);
  assert.equal(stallDomainPurchaseOn({ STRIPE_SECRET_KEY: "sk_test_x" }), false);
  assert.equal(stallDomainPurchaseOn({ STRIPE_SECRET_KEY: "sk_test_x", STALL_DOMAIN_PURCHASE: "1" }), true);
  assert.equal(stallDomainPurchaseOn({ STALL_DOMAIN_PURCHASE: "1" }), false);
});
