/** All-in-price carts: the note states the real Buyer Protection rule, and only when it is on. */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const src = fs.readFileSync("components/themes/stall-kit/StallCartDrawer.tsx", "utf8");

test("cart all-in note: no old 50p-only wording", () => {
  assert.doesNotMatch(src, /The 50p Buyer Protection fee/);
});

test("cart all-in note: uses the real formula label and is gated on Buyer Protection", () => {
  assert.match(src, /allInCart && bpOn/);
  assert.match(src, /Buyer Protection is \{buyerProtectionFormulaLabel\(currency\)\}/);
  assert.match(src, /buyerProtection\?: boolean[\s\S]*?!== false/);
});
