import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("Brand and logo: fields follow the visual order (name, icon, logo, social)", () => {
  const card = read("components/dashboard/BrandSettingsCard.tsx").replace(/\r/g, "");
  const order = ["brand-name-heading", "brand-icon-heading", "brand-logo-heading", "brand-social-heading"].map((id) =>
    card.indexOf(`aria-labelledby="${id}"`)
  );
  assert.ok(order.every((i) => i > 0));
  assert.deepEqual([...order].sort((x, y) => x - y), order);
});
