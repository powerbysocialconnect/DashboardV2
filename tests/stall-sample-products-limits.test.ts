import assert from "node:assert/strict";
import { test } from "node:test";
import { planDowngrade } from "@/lib/stalls/downgrade";

test("sample products never take a place from the seller's own items on a plan downgrade", () => {
  const item = (id: string, day: number, is_demo = false) => ({
    id,
    status: "active",
    item_type: "physical",
    pinned: false,
    created_at: `2026-12-${String(day).padStart(2, "0")}`,
    is_demo,
  });
  // Samples are the oldest rows of a new shop, so counting them would hide the seller's own items.
  const samples = [1, 2, 3, 4].map((n) => item(`sample-${n}`, n, true));
  const own = Array.from({ length: 10 }, (_, i) => item(`own-${i}`, 5 + i));
  const { hide } = planDowngrade([...samples, ...own], "basic");
  assert.equal(hide.size, 0);
});
