import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const headers = ["core", "glowing", "morrowfen", "motion", "rosethimble", "sableacre", "velune"];

function storeNameSpan(theme: string): string {
  const source = readFileSync(resolve(process.cwd(), `themes/${theme}/Header.tsx`), "utf8");
  const match = source.match(/<span\s+title=\{storeName\}[^>]*>/);
  assert.ok(match, `${theme} header renders the store name in a span`);
  return match[0];
}

for (const theme of headers) {
  test(`${theme} header wraps a long store name instead of cutting it off`, () => {
    const span = storeNameSpan(theme);
    assert.doesNotMatch(span, /\btruncate\b/, "no ellipsis cut");
    assert.doesNotMatch(span, /whitespace-nowrap/, "name can wrap to two lines");
    assert.match(span, /\[overflow-wrap:anywhere\]/, "very long words still wrap");
  });
}
