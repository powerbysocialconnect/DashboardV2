import test from "node:test";
import assert from "node:assert/strict";
import { isStallStore, readStallUpgrade } from "@/lib/stalls/plans";
import { stallRulesFor, stallScreensStore } from "@/lib/stalls/upgraded";
import { stallUpgradeEligibility, upgradeStallToStore } from "@/lib/stalls/upgrade";

const moved = {
  lane: null,
  current_plan_name: "starter-store",
  branding: { kind: "store" },
  stall_upgrade: { plan: "stall-pro", theme: "rose-reverie" },
};

test("an upgraded store reads as a store and keeps its stall design rules only", () => {
  assert.equal(isStallStore(moved), false);
  assert.equal(readStallUpgrade(moved)?.plan, "stall-pro");
  assert.equal(stallRulesFor(moved, "rose-reverie").current_plan_name, "stall-pro");
  assert.equal(stallRulesFor(moved, "groundwork"), moved);
  assert.equal(stallScreensStore(moved)?.current_plan_name, "stall-pro");
  assert.equal(stallScreensStore({ ...moved, stall_upgrade: null }), null);
});

test("a payment that is not through does not open the switch", () => {
  for (const status of ["past_due", "unpaid", "incomplete", "canceled"]) {
    const sub = { stripe_subscription_id: "sub_1", subscription_plan: "starter-store", subscription_status: status, subscription_frequency: "monthly" };
    const answer = stallUpgradeEligibility({ sitePlan: "stall-plus", billing: sub, account: null, ownerSiteCount: 1 });
    assert.equal(answer.eligible, false, status);
  }
});

test("the stall plan is set to end before the move, and a failed move is reported", async () => {
  const calls: string[] = [];
  const admin = {
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: { stripe_subscription_id: "sub_s", status: "active" } }) }),
      }),
    }),
    rpc: async (name: string) => {
      calls.push(name);
      return { error: { message: "boom" } };
    },
  };
  const stripe = { subscriptions: { update: async (id: string) => void calls.push(`end ${id}`) } };
  await assert.rejects(
    upgradeStallToStore(admin as never, stripe, { id: "s1", lane: "stall" }, "starter-store"),
    /Could not upgrade the stall/
  );
  assert.deepEqual(calls, ["end sub_s", "upgrade_stall_to_store"]);
});
