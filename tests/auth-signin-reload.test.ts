import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { reloadAfterSignIn } from "../lib/auth/afterEmailSignIn";

test("reloadAfterSignIn triggers a full page reload once", () => {
  let calls = 0;
  reloadAfterSignIn({
    reload() {
      calls += 1;
    },
  });
  assert.equal(calls, 1);
});

test("WelcomeAuthCard uses reloadAfterSignIn instead of router.refresh after email sign-in", () => {
  const source = fs.readFileSync(
    path.join(process.cwd(), "components/auth/WelcomeAuthCard.tsx"),
    "utf8"
  );
  assert.ok(source.includes("reloadAfterSignIn()"));
  assert.ok(!source.includes("router.refresh()"));
});
