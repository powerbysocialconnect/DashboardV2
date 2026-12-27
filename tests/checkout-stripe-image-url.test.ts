import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

test("headless checkout only sends https:// product images to Stripe", () => {
  const src = readFileSync(
    path.join(process.cwd(), "app/api/headless/stores/[id]/checkout/route.ts"),
    "utf8"
  );
  assert.match(
    src,
    /images:\s*line\.image\s*&&\s*\/\^https:\\\/\\\/\/i\.test\(line\.image\)\s*\?\s*\[line\.image\]\s*:\s*\[\]/
  );
});
