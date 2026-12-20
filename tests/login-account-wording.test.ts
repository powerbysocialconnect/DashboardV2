/** The shared sign-in page serves stall owners and store owners, so it says "account", never "store". */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const src = fs.readFileSync("app/login/page.tsx", "utf8");

test("login page copy has no store wording", () => {
  assert.doesNotMatch(src, /Sign in to your store/);
  assert.doesNotMatch(src, /Your store is ready/);
  assert.match(src, /Sign in to your account/);
  assert.match(src, /Your account is ready when you are/);
});
