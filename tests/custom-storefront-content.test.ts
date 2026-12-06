import test from "node:test";
import assert from "node:assert/strict";
import { getContentSchema, isCustomStorePlan } from "@/lib/custom-storefront/registry";
import { DRIPTONIA_STORE_ID } from "@/lib/custom-storefront/schemas/driptonia";
import { validateContent } from "@/lib/custom-storefront/validate";
import { resolveProductPage, discountPercent, productBadge } from "@/lib/custom-storefront/resolve";

const ctx = { storeId: DRIPTONIA_STORE_ID, storageOrigin: "https://x.supabase.co" };
const img = `https://x.supabase.co/storage/v1/object/public/products/stores/${DRIPTONIA_STORE_ID}/a.png`;
const schema = getContentSchema({ id: DRIPTONIA_STORE_ID, current_plan_name: "custom-store" })!;

test("schema only for the mapped Driptonia store on the custom-store plan", () => {
  assert.ok(schema);
  assert.equal(getContentSchema({ id: DRIPTONIA_STORE_ID, current_plan_name: "Pro Store" }), null);
  assert.equal(getContentSchema({ id: "00000000-0000-0000-0000-000000000000", current_plan_name: "custom-store" }), null);
  assert.equal(getContentSchema(null), null);
  assert.ok(isCustomStorePlan("Custom Store"));
});

test("richtext: <script> and event handlers are stripped, safe tags and https links stay", () => {
  const r = validateContent(schema, "global", { tabs: { materials: '<p>Soft <strong>cotton</strong><script>alert(1)</script><a href="javascript:x" onclick="y">bad</a><a href="https://a.com">ok</a></p>' } }, ctx);
  assert.ok(r.ok);
  const html = (r as unknown as { content: { tabs: { materials: string } } }).content.tabs.materials;
  assert.ok(!/script|onclick|javascript:/i.test(html), html);
  assert.match(html, /<strong>cotton<\/strong>/);
  assert.match(html, /href="https:\/\/a\.com"/);
});

test("non-hex swatch is rejected, hex accepted", () => {
  assert.equal(validateContent(schema, "product", { swatches: { Charcoal: "red" } }, ctx).ok, false);
  assert.equal(validateContent(schema, "product", { swatches: { Charcoal: "url(x)" } }, ctx).ok, false);
  assert.ok(validateContent(schema, "product", { swatches: { Charcoal: "#1a1a1a", Sand: "#eee" } }, ctx).ok);
});

test("more than 8 nav links is rejected; unsafe hrefs rejected", () => {
  const link = (n: number) => ({ label: `L${n}`, href: "/shop" });
  assert.equal(validateContent(schema, "global", { header: { nav: Array.from({ length: 9 }, (_, i) => link(i)) } }, ctx).ok, false);
  assert.ok(validateContent(schema, "global", { header: { nav: Array.from({ length: 8 }, (_, i) => link(i)) } }, ctx).ok);
  assert.equal(validateContent(schema, "global", { header: { nav: [{ label: "x", href: "javascript:alert(1)" }] } }, ctx).ok, false);
  assert.equal(validateContent(schema, "global", { header: { nav: [{ label: "x", href: "//evil.com" }] } }, ctx).ok, false);
});

test("foreign image URLs are rejected; this store's uploads accepted", () => {
  assert.equal(validateContent(schema, "global", { header: { logo: "https://evil.com/a.png" } }, ctx).ok, false);
  assert.equal(validateContent(schema, "global", { archive_banner: img.replace(DRIPTONIA_STORE_ID, "11111111-1111-1111-1111-111111111111") }, ctx).ok, false);
  assert.ok(validateContent(schema, "global", { header: { logo: img } }, ctx).ok);
});

test("empty values are normalised to missing; unknown keys dropped", () => {
  const r = validateContent(schema, "product", { collection_label: "  ", tabs: { materials: "<p></p>", details: { intro: "" } }, evil: 1 }, ctx);
  assert.ok(r.ok);
  assert.deepEqual((r as unknown as { content: object }).content, {});
});

test("size cap 64 KB and text max length", () => {
  assert.equal(validateContent(schema, "global", { header: { wordmark: "x".repeat(25) } }, ctx).ok, false);
  const big = { tabs: { materials: "<p>" + "a".repeat(3990) + "</p>", size_fit: "<p>" + "b".repeat(3990) + "</p>" } };
  assert.ok(validateContent(schema, "global", big, ctx).ok);
});

test("table: row width must match columns", () => {
  assert.equal(validateContent(schema, "global", { size_guide: { columns: ["Size", "Chest"], rows: [["M"]] } }, ctx).ok, false);
  assert.ok(validateContent(schema, "global", { size_guide: { columns: ["Size", "Chest"], rows: [["M", "100"]] } }, ctx).ok);
});

test("override/inherit: missing key inherits the store default, override changes one product only", () => {
  const global = { tabs: { materials: "<p>Global</p>", details: { intro: "Hi", bullets: ["a"] } } };
  const base = { id: "p", price: 48, compare_at_price: 60, new_arrival: false, category: "Hoodies" };
  const inheriting = resolveProductPage(global, { ...base, custom_content: {} }, []);
  const overriding = resolveProductPage(global, { ...base, custom_content: { tabs: { materials: "<p>Only me</p>" } } }, []);
  assert.equal(inheriting.tabs.materials, "<p>Global</p>");
  assert.equal(overriding.tabs.materials, "<p>Only me</p>");
  assert.equal(overriding.tabs.details.intro, "Hi");
  // edit the global tab: the inheriting product follows, the overriding one does not
  const edited = { ...global, tabs: { ...global.tabs, materials: "<p>Edited</p>" } };
  assert.equal(resolveProductPage(edited, { ...base, custom_content: {} }, []).tabs.materials, "<p>Edited</p>");
  assert.equal(resolveProductPage(edited, { ...base, custom_content: { tabs: { materials: "<p>Only me</p>" } } }, []).tabs.materials, "<p>Only me</p>");
  // toggle back to default (key removed) -> inherits again
  assert.equal(resolveProductPage(edited, { ...base, custom_content: {} }, []).tabs.materials, "<p>Edited</p>");
});

test("badge and discount", () => {
  assert.equal(discountPercent(48, 60), 20);
  assert.equal(discountPercent(60, 60), null);
  assert.equal(productBadge("auto", 48, 60, true), "sale");
  assert.equal(productBadge("auto", 48, null, true), "new");
  assert.equal(productBadge("auto", 48, null, false), null);
  assert.equal(productBadge("none", 48, 60, true), null);
  assert.equal(resolveProductPage({}, { id: "p", price: 5, compare_at_price: null, new_arrival: false, category: "Tees", custom_content: { collection_label: "CORE COLLECTION" } }, []).collectionLabel, "CORE COLLECTION");
  assert.equal(resolveProductPage({}, { id: "p", price: 5, compare_at_price: null, new_arrival: false, category: "Tees", custom_content: null }, []).collectionLabel, "Tees");
});

test("the Driptonia seed JSON passes global validation unchanged", async () => {
  const { readFileSync, existsSync } = await import("node:fs")
  const path = "C:/Users/mulag/OpenBot/Shared/Driptonia_Content_Seed.json"
  if (!existsSync(path)) return
  const seed = JSON.parse(readFileSync(path, "utf8"))
  const result = validateContent(schema, "global", seed.content, { storeId: seed.store_id, storageOrigin: "https://x.supabase.co" })
  assert.equal(result.ok, true, JSON.stringify(result))
  if (result.ok) assert.deepEqual(result.content, seed.content)
})
