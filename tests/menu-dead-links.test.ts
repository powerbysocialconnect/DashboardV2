import test from "node:test";
import assert from "node:assert/strict";
import { buildLiveLinkContext, markDeadLinks, NO_SALE_NOTE, HIDDEN_SECTION_NOTE } from "@/lib/menus/deadLinks";
import { menuItemsToNavPages } from "@/lib/menus/navPageHelpers";

const item = (id: string, label: string, href: string, over: Record<string, unknown> = {}): any => ({
  id,
  menuId: "m1",
  parentId: null,
  label,
  linkType: "custom",
  targetId: null,
  targetUrl: href,
  resolvedHref: href,
  openInNewTab: false,
  position: 0,
  ...over,
});

const onSale = [{ id: "a", price: 5, compare_at_price: 10, product_variants: [] }];
const noSale = [{ id: "a", price: 10, compare_at_price: null, product_variants: [] }];
const sections = [
  { type: "bk_product_shelf", id: "new", anchorId: "new", enabled: true },
  { type: "bk_product_shelf", id: "hair", anchorId: "hair", enabled: false },
];
const ctx = (products: any[]) => buildLiveLinkContext({ themeCode: "beauty-klub", sections, products });

test("a saved Sale link stays while a product is discounted", () => {
  const out = markDeadLinks([item("1", "Sale", "/collections/sale")], ctx(onSale));
  assert.equal(out[0].targetMissing, undefined);
});

test("when the sale ends the saved Sale link is hidden on the store and the Menus page says why", () => {
  const items = [item("1", "Sale", "/collections/sale"), item("2", "About", "/pages/about", { linkType: "page", targetId: "x" })];
  const out = markDeadLinks(items, ctx(noSale), { promote: true });
  assert.equal(out[0].targetMissing, true);
  assert.equal(out[0].missingReason, NO_SALE_NOTE);
  assert.equal(out[1].targetMissing, undefined);
  assert.deepEqual(menuItemsToNavPages(out).map((p) => p.title), ["About"]);
});

test("a link to a home section the owner hid is hidden; a shown section stays", () => {
  const out = markDeadLinks([item("1", "Hair", "/#hair"), item("2", "New", "/#new"), item("3", "Plain", "#gone")], ctx(onSale));
  assert.equal(out[0].missingReason, HIDDEN_SECTION_NOTE);
  assert.equal(out[1].targetMissing, undefined);
  assert.equal(out[2].targetMissing, true);
});

test("the link comes back by itself when the sale or section returns", () => {
  const items = [item("1", "Sale", "/collections/sale")];
  assert.equal(markDeadLinks(items, ctx(noSale))[0].targetMissing, true);
  assert.equal(markDeadLinks(items, ctx(onSale))[0].targetMissing, undefined);
});

test("nothing is flagged when the store state is unknown or the theme does not name its sections", () => {
  const unknown = buildLiveLinkContext({ themeCode: "beauty-klub", sections, products: null });
  assert.equal(markDeadLinks([item("1", "Sale", "/collections/sale"), item("2", "Hair", "/#hair")], unknown)[0].targetMissing, undefined);
  const other = buildLiveLinkContext({ themeCode: "sableacre", sections, products: noSale });
  assert.equal(markDeadLinks([item("2", "Hair", "/#hair")], other)[0].targetMissing, undefined);
});

test("owner links to real pages or web addresses are never touched", () => {
  const items = [item("1", "Blog", "https://example.com/sale"), item("2", "Shop", "/collections/all")];
  assert.deepEqual(markDeadLinks(items, ctx(noSale)), items);
});

test("on the live store a dead parent with live dropdown children stays and points at the first child", () => {
  const parent = item("p", "Offers", "/collections/sale", { children: [item("c", "Skincare", "/collections/skincare", { parentId: "p" })] });
  const live = markDeadLinks([parent], ctx(noSale), { promote: true });
  assert.equal(live[0].targetMissing, undefined);
  assert.equal(live[0].resolvedHref, "/collections/skincare");
  const dash = markDeadLinks([parent], ctx(noSale));
  assert.equal(dash[0].targetMissing, true);
  assert.equal(dash[0].children?.length, 1);
});
