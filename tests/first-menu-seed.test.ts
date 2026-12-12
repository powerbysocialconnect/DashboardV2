import test from "node:test";
import assert from "node:assert/strict";
import { chooseSeedItems, type ThemeSeedInput } from "@/lib/menus/themeNavSeed";

const page = (id: string, title: string, slug: string, over: Record<string, unknown> = {}) => ({
  id,
  title,
  slug,
  is_published: true,
  show_in_header: false,
  show_in_footer: false,
  nav_order: 0,
  footer_order: 0,
  ...over,
});

const bkSections = [
  {
    type: "bk_category_nav",
    id: "bk_category_nav",
    enabled: true,
    items: [
      { label: "New Arrivals", url: "/#new" },
      { label: "Skincare", url: "/collections/skincare" },
      { label: "About Us", url: "/#footer" },
      { label: "Sale", url: "/#sale" },
      { label: "Promotions", url: "/#sale" },
    ],
  },
  { type: "bk_product_shelf", id: "new", anchorId: "new", enabled: true },
  { type: "footer", id: "footer", anchorId: "footer", enabled: true, menu1Links: [{ label: "New Arrivals", url: "/#new" }] },
];

const base = (over: Partial<ThemeSeedInput>): ThemeSeedInput => ({
  location: "header",
  themeCode: "sableacre",
  pages: [],
  sections: [],
  products: [],
  categories: [],
  ...over,
});

test("flagged pages win over the theme links and keep their saved order", () => {
  const pages: any[] = [
    page("p1", "About us", "about-us", { show_in_header: true, nav_order: 2 }),
    page("p2", "Delivery", "delivery", { show_in_header: true, nav_order: 1 }),
  ];
  const out = chooseSeedItems(base({ themeCode: "beauty-klub", sections: bkSections, pages }));
  assert.deepEqual(out.map((i) => i.label), ["Delivery", "About us"]);
  assert.ok(out.every((i) => i.link_type === "page" && i.target_id));
});

test("other themes with no flagged page seed nothing", () => {
  assert.deepEqual(chooseSeedItems(base({ themeCode: "sableacre" })), []);
});

test("Beauty Klub with no flagged page keeps its live theme links and drops dead ones", () => {
  const out = chooseSeedItems(
    base({
      themeCode: "beauty-klub",
      sections: bkSections,
      products: [{ id: "x", price: 10, compare_at_price: null, product_variants: [] }],
      categories: [{ id: "c1", slug: "skincare", active: true }],
    })
  );
  const labels = out.map((i) => i.label);
  assert.ok(labels.includes("New Arrivals"));
  assert.ok(!labels.includes("Sale"), "no discounted product, so no Sale link");
  assert.ok(!labels.includes("Promotions"));
  assert.ok(!labels.includes("About Us"), "no About page, so that sample link is dropped");
  const cat = out.find((i) => i.label === "Skincare");
  assert.equal(cat?.link_type, "category");
  assert.equal(cat?.target_id, "c1");
});

test("Beauty Klub keeps a Sale link while a product is discounted", () => {
  const out = chooseSeedItems(
    base({ themeCode: "beauty-klub", sections: bkSections, products: [{ id: "x", price: 5, compare_at_price: 10, product_variants: [] }] })
  );
  const sale = out.find((i) => i.label === "Sale");
  assert.equal(sale?.link_type, "custom");
  assert.equal(sale?.target_url, "/collections/sale");
});

test("Beauty Klub footer seeds its first column", () => {
  const out = chooseSeedItems(base({ location: "footer", themeCode: "beauty-klub", sections: bkSections, products: [{ id: "x", price: 10, product_variants: [] }] }));
  assert.deepEqual(out.map((i) => i.label), ["New Arrivals"]);
});

test("Northform header takes the footer pages when none is flagged for the header", () => {
  const pages: any[] = [page("p1", "Shipping", "shipping", { show_in_footer: true })];
  assert.deepEqual(chooseSeedItems(base({ themeCode: "northform", pages })).map((i) => i.label), ["Shipping"]);
  assert.deepEqual(chooseSeedItems(base({ themeCode: "sableacre", pages })), []);
});

test("a menu never starts with more than 50 links", () => {
  const pages: any[] = Array.from({ length: 70 }, (_, i) => page(`p${i}`, `Page ${i}`, `p-${i}`, { show_in_header: true, nav_order: i }));
  assert.equal(chooseSeedItems(base({ pages })).length, 50);
});
