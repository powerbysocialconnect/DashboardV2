import test from "node:test";
import assert from "node:assert/strict";
import { generateHTML, generateJSON } from "@tiptap/html/server";
import { getRichTextExtensions } from "@/lib/pages/richText";
import { sanitizeProductHtml } from "@/lib/products/sanitizeProductHtml";
import { productHtmlForEditor, productHtmlForTiptap, wrapYoutubeEmbeds } from "@/lib/products/editorHtml";
import { headlessDescription } from "@/lib/headless/description";

const SRC = "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ";
const stored = `<h2>Fit</h2><p>Runs small.</p><iframe src="${SRC}" width="640" height="480" allowfullscreen="true"></iframe><p>After</p>`;

// Same path as RichTextField: stored HTML -> editor doc -> HTML -> sanitiser -> stored again.
function roundTrip(html: string): string {
  const extensions = getRichTextExtensions();
  const doc = generateJSON(productHtmlForTiptap(html), extensions);
  return sanitizeProductHtml(generateHTML(doc, extensions));
}

test("YouTube embed survives opening and saving in the visual editor", () => {
  const once = roundTrip(stored);
  assert.match(once, new RegExp(`<iframe[^>]*src="${SRC.replace(/[.?]/g, "\$&")}`));
  assert.match(once, /<h2>Fit<\/h2>/);
  assert.match(once, /<p>After<\/p>/);
  // Stable: a second open/save gives the same HTML.
  assert.equal(roundTrip(once), once);
});

test("without the wrapper the editor would drop the video (regression guard)", () => {
  const extensions = getRichTextExtensions();
  const doc = generateJSON(productHtmlForEditor(stored), extensions);
  assert.doesNotMatch(sanitizeProductHtml(generateHTML(doc, extensions)), /<iframe/);
});

test("only sanitised (YouTube no-cookie) iframes reach the editor", () => {
  const html = productHtmlForTiptap(`<iframe src="https://evil.example/x"></iframe><p>a</p>`);
  assert.doesNotMatch(html, /iframe|data-youtube-video/);
  assert.equal(wrapYoutubeEmbeds(`<p>x</p>`), `<p>x</p>`);
});

test("headless description: plain text plus sanitised description_html", () => {
  const rich = headlessDescription(`<p>Soft <strong>merino</strong></p><script>alert(1)</script><ul><li>Warm</li></ul>`);
  assert.equal(rich.description, "Soft merino Warm");
  assert.equal(rich.description_html, "<p>Soft <strong>merino</strong></p><ul><li>Warm</li></ul>");

  const plain = headlessDescription("Line one\nLine <two>");
  assert.equal(plain.description, "Line one\nLine <two>");
  assert.equal(plain.description_html, "<p>Line one</p><p>Line &lt;two&gt;</p>");

  assert.deepEqual(headlessDescription(null), { description: null, description_html: null });
  assert.deepEqual(headlessDescription(""), { description: "", description_html: null });
});
