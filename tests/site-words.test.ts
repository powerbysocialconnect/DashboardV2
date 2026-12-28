import assert from "node:assert/strict";
import test from "node:test";
import { siteWords } from "@/lib/stalls/siteWords";

test("an upgraded stall's own labels say store", () => {
  const say = siteWords(true);
  assert.equal(say("Share this stall"), "Share this store");
  assert.equal(say("Stall navigation"), "Store navigation");
  assert.equal(say("Welcome to our stall", "Welcome to our stall"), "Welcome to our store");
});

test("typed words stay as typed, and a real stall keeps stall", () => {
  assert.equal(siteWords(true)("Report stall", "Report my stall"), "Report my stall");
  assert.equal(siteWords(true)("Share this stall", ""), "");
  assert.equal(siteWords(false)("Share this stall"), "Share this stall");
});
