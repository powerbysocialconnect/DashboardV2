import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const loadConfig: typeof import("tailwindcss/loadConfig") = require("tailwindcss/loadConfig");

test("Tailwind scans theme and package sources", () => {
  const config = loadConfig(require.resolve("../tailwind.config.ts"));
  const content = Array.isArray(config.content) ? config.content : config.content.files;
  assert.ok(content.includes("./themes/**/*.{ts,tsx}"), "Theme sources must be scanned");
  assert.ok(content.includes("./packages/**/*.{ts,tsx}"), "Package sources must be scanned");
});
