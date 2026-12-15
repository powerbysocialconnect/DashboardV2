import test from "node:test";
import assert from "node:assert/strict";
import { siteText, siteWords } from "@/lib/dashboard/siteWords";
import { flattenNav, getNavTree } from "@/lib/dashboard/navigation";

test("siteWords: a website says website and visitors, a shop says store and shoppers", () => {
  assert.deepEqual(siteWords(true), {
    site: "website",
    Site: "Website",
    people: "visitors",
    People: "Visitors",
    navGroup: "Website",
  });
  assert.equal(siteWords(false).site, "store");
  assert.equal(siteWords(undefined).People, "Shoppers");
  assert.equal(siteWords(null).navGroup, "Online Store");
});

test("siteText: swaps saved shop words only in site mode", () => {
  const text = "Review how your store looks. Make your Store visible to customers.";
  assert.equal(siteText(text, false), text);
  assert.equal(
    siteText(text, true),
    "Review how your website looks. Make your Website visible to visitors."
  );
  assert.equal(siteText("Your storefront", true), "Your website");
  // Code-like words that only contain "store" stay as they are.
  assert.equal(siteText("restore storeId", true), "restore storeId");
});

test("menu: a website shows Website and Website details, a shop keeps Online Store", () => {
  const site = getNavTree(true).map((i) => i.label);
  const shop = getNavTree(false).map((i) => i.label);
  assert.ok(site.includes("Website"));
  assert.ok(!site.some((l) => /store/i.test(l)));
  assert.ok(shop.includes("Online Store"));

  const childLabels = (tree: ReturnType<typeof getNavTree>) =>
    tree.flatMap((i) => (i.children ?? []).map((c) => c.label));
  assert.ok(childLabels(getNavTree(true)).includes("Website details"));
  assert.ok(!childLabels(getNavTree(true)).some((l) => /store/i.test(l)));
  assert.ok(childLabels(getNavTree(false)).includes("Store details"));
  assert.ok(!flattenNav(true).some((l) => /store/i.test(l.label)));
});
