import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeProductHtml, isBlankHtml, looksLikeHtml, MAX_PRODUCT_HTML_BYTES } from "../../lib/products/sanitizeProductHtml.ts";

test("event handlers are removed", () => {
  const out = sanitizeProductHtml('<img src="https://cdn.example.com/a.jpg" onerror="alert(1)">');
  assert.ok(!/onerror/i.test(out));
  assert.ok(out.includes('src="https://cdn.example.com/a.jpg"'));
});

test("non-https images are dropped", () => {
  assert.ok(!sanitizeProductHtml('<img src="http://x.com/a.jpg">').includes("<img"));
  assert.ok(!sanitizeProductHtml('<img src=x onerror=alert(1)>').includes("onerror"));
});

test("only youtube-nocookie iframes survive", () => {
  assert.equal(sanitizeProductHtml('<iframe src="https://evil.com/x"></iframe>'), "");
  assert.ok(sanitizeProductHtml('<iframe src="https://www.youtube-nocookie.com/embed/abc"></iframe>').includes("youtube-nocookie.com/embed/abc"));
  assert.equal(sanitizeProductHtml('<iframe src="https://www.youtube.com/embed/abc"></iframe>'), "");
});

test("javascript: links lose their href; real links get rel=noopener", () => {
  const bad = sanitizeProductHtml('<a href="javascript:alert(1)">x</a>');
  assert.ok(!/href/i.test(bad));
  const good = sanitizeProductHtml('<a href="https://example.com" target="_blank">x</a>');
  assert.ok(good.includes('href="https://example.com"'));
  assert.ok(/rel="noopener noreferrer"/.test(good));
});

test("scripts, styles and style attributes are removed", () => {
  const out = sanitizeProductHtml('<p style="color:red">Hi</p><script>alert(1)</script><style>p{}</style>');
  assert.equal(out, "<p>Hi</p>");
});

test("normal care content is unchanged", () => {
  const html = "<h2>Care</h2><ul><li>Hand wash</li></ul>";
  assert.equal(sanitizeProductHtml(html), html);
  const table = "<table><tbody><tr><th>Size</th><td>S</td></tr></tbody></table>";
  assert.equal(sanitizeProductHtml(table), table);
});

test("input over 100 KB is cut, output stays well-formed", () => {
  const big = "<p>" + "a".repeat(MAX_PRODUCT_HTML_BYTES + 50) + "</p>";
  const out = sanitizeProductHtml(big);
  assert.ok(out.length <= MAX_PRODUCT_HTML_BYTES + 10);
  assert.ok(out.endsWith("</p>"));
});

test("helpers: blank and html detection", () => {
  assert.equal(isBlankHtml("<p></p><p> </p>"), true);
  assert.equal(isBlankHtml("<p>x</p>"), false);
  assert.equal(isBlankHtml(null), true);
  assert.equal(looksLikeHtml("Soft linen shirt"), false);
  assert.equal(looksLikeHtml("<p>Soft</p>"), true);
  assert.equal(looksLikeHtml("Size < 10 and > 2"), false);
});
