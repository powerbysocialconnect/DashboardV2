import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { optionSelections, stickyBagLine } from "@/themes/onyx-row/bagLine";
import { shownFooterLinks } from "@/themes/onyx-row/footerLinks";

const site = {
  isPreview: false,
  publishedPageSlugs: ["delivery", "size-help"],
  categories: [{ slug: "wigs" }],
  planName: "Pro",
};
const link = (label: string, url: string, column = "Shop") => ({ column, label, url });
const shown = (links: ReturnType<typeof link>[]) => shownFooterLinks(links, site).map((l) => `${l.label} ${l.url}`);

describe("Onyx Row footer links", () => {
  it("keeps routes, contact links, anchors and published pages outside the menus", () => {
    const urls = ["/blog", "/cart", "/wishlist", "mailto:a@b.co", "tel:+44 20 0000", "#faq", "/size-help", "/pages/delivery", "/collections/wigs", "https://example.com"];
    assert.equal(shown(urls.map((u) => link(u, u))).length, urls.length);
  });

  it("drops /shop and /search unless the owner published a page with that name", () => {
    const links = [link("Shop", "/shop"), link("Search", "/search")];
    assert.deepEqual(shown(links), []);
    const published = { ...site, publishedPageSlugs: ["shop", "search"] };
    assert.equal(shownFooterLinks(links, published).length, 2);
  });

  it("drops deleted categories and unpublished pages on live only", () => {
    const links = [link("Gone", "/collections/gone"), link("Draft", "/draft")];
    assert.deepEqual(shown(links), []);
    assert.equal(shownFooterLinks(links, { ...site, isPreview: true }).length, 2);
  });

  it("keeps the demo's own shop links on a new store", () => {
    const samples = [link("Bundles", "/collections/all"), link("Lace wigs", "/collections/all")];
    assert.deepEqual(shown(samples), ["Bundles /collections/all", "Lace wigs /collections/all"]);
  });

  it("keeps the names an owner gave their own shop links", () => {
    assert.deepEqual(shown([link("Bundles", "/collections/all")]), ["Bundles /collections/all"]);
    assert.deepEqual(shown([link("Lace wigs", "/collections/all", "Products")]), ["Lace wigs /collections/all"]);
  });
});

const groups = [
  { id: "g1", name: "Colour", values: [{ id: "v1", value: "Black" }] },
  { id: "g2", name: "Size", values: [{ id: "v2", value: "18 inch" }] },
];
const selections = optionSelections(groups, { g1: "v1", g2: "v2" });
const add = (bag: { id: string; quantity: number }[]) =>
  stickyBagLine({ product: { id: "p1", name: "Bundle" }, variantId: "var1", selections, price: 50, image: "", stock: 2, bag });

describe("Onyx Row bag line", () => {
  it("keys the chosen values by option name, not group id", () => {
    assert.deepEqual(selections, { Colour: "Black", Size: "18 inch" });
  });

  it("sends the selections from the phone buy bar", () => {
    const line = add([]);
    assert.deepEqual(line?.variant_selections, selections);
    assert.equal(line?.variant_name, "Black / 18 inch");
    assert.equal(line?.quantity, 1);
  });

  it("stops adding once the bag holds all the stock", () => {
    assert.ok(add([{ id: "var1", quantity: 1 }]));
    assert.equal(add([{ id: "var1", quantity: 2 }]), null);
  });
});
