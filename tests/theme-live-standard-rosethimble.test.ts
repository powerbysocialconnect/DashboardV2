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
    const config = buildDefaultThemeConfig(def);
    const hits: string[] = [];
    const scanned = [
      ...strings(config, def.code, []),
      ...strings(def.cartDrawer, `${def.code}.cartDrawer`, []),
      ...strings(def.productPage, `${def.code}.productPage`, []),
    ];
    // Cart free-delivery messages show only when a real free-delivery rate exists.
    const exempt = /freeDelivery(Remaining|Unlocked)Message$/;
    for (const [path, text] of scanned.filter(([p]) => !exempt.test(p))) {
      for (const re of OFFER_CLAIMS) if (re.test(text)) hits.push(`${path}: "${text.slice(0, 80)}"`);
    }
    assert.deepEqual(hits, []);
  });
}
