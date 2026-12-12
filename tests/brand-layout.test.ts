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

test("Brand and logo: save bar floats only while there is something to act on", () => {
  const card = read("components/dashboard/BrandSettingsCard.tsx").replace(/\r/g, "");
  assert.ok(/const floatSaveBar = dirty \|\| saving \|\| message\?\.type === "error"/.test(card));
  assert.ok(/floatSaveBar \? "sticky bottom-20 z-30" : "relative"/.test(card));
  assert.ok(!/className="sticky bottom-20/.test(card), "never always-sticky");
});

test("Brand and logo: browser icon controls wrap inside their card", () => {
  const card = read("components/dashboard/BrandSettingsCard.tsx").replace(/\r/g, "");
  const icon = card.slice(card.indexOf('aria-labelledby="brand-icon-heading"'), card.indexOf('aria-labelledby="brand-logo-heading"'));
  assert.ok(icon.includes('<div className="flex flex-col gap-4">'));
  assert.ok(icon.includes('flex flex-wrap items-center gap-4'));
  assert.ok(/Upload icon|Replace icon/.test(icon) && icon.includes("whitespace-nowrap"));
});
