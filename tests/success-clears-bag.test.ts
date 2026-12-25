import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("the success page empties the bag only after the saved bag has loaded", () => {
  const src = readFileSync("app/store/[subdomain]/success/SuccessPageClient.tsx", "utf8");
  assert.match(src, /if \(isHydrated && sessionId\) clearCart\(\);/);
  assert.match(src, /\[isHydrated, sessionId, clearCart\]/);
});

test("the success page hides the redirect line in fallback mode", () => {
  const src = readFileSync("app/store/[subdomain]/success/SuccessPageClient.tsx", "utf8");
  assert.match(src, /\{!degraded && !paused && \(\s*<p[^>]*>\s*Redirecting to homepage in/);
});
