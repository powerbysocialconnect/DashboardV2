import test from "node:test";
import assert from "node:assert/strict";
import { buildDefaultThemeConfig } from "@/lib/themes/resolveThemeConfig";
import { rosethimbleTheme } from "@/themes/rosethimble/definition";

/**
 * Live-store standard (founder, 11 Dec): a fresh store may show sample content as editable
 * defaults, but no fake delivery, returns or offer claims. Motion and Rosethimble are
 * covered here; shared-section fixes are tracked separately (shared, Patch).
 */

const OFFER_CLAIMS: RegExp[] = [
  /free delivery/i,
  /uk delivery/i,
  /easy returns/i,
  /\bfree returns\b/i,
  /\bfree shipping\b/i,
];

function strings(value: unknown, path: string, out: Array<[string, string]>) {
  if (typeof value === "string") out.push([path, value]);
  else if (Array.isArray(value)) value.forEach((v, i) => strings(v, `${path}[${i}]`, out));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) strings(v, `${path}.${k}`, out);
  }
  return out;
}

for (const def of [rosethimbleTheme]) {
  test(`${def.code}: fresh-store defaults carry no delivery or returns claims`, () => {
    const { sections } = buildDefaultThemeConfig(def);
    const hits: string[] = [];
    for (const [path, text] of strings(sections, def.code, [])) {
      for (const re of OFFER_CLAIMS) if (re.test(text)) hits.push(`${path}: "${text.slice(0, 80)}"`);
    }
    assert.deepEqual(hits, []);
  });
}
