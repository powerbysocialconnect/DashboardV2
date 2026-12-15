import test from "node:test";
import assert from "node:assert/strict";
import {
  PAGE_STARTS,
  addPageErrorMessage,
  addPageFormError,
  createPageBody,
  ownerPageTabs,
  startingParts,
  suggestedSlug,
} from "@/lib/themes/ownerPageStarts";
import { validateOwnerParts } from "@/lib/pages/ownerPageContent";
import { ownerHeaderLinks } from "@/themes/portfolio/menu";

test("every starting layout is accepted by the same part check the server uses", () => {
  for (const s of PAGE_STARTS) {
    const parts = startingParts(s.kind, "Prices");
    const checked = validateOwnerParts(parts);
    assert.equal(checked.ok, true, `${s.kind} should be valid`);
  }
});

test("starting layouts: blank has a title and one short line, text has longer copy, gallery adds sample photos", () => {
  const blank = startingParts("blank", "Prices");
  const text = startingParts("text", "Prices");
  const gallery = startingParts("gallery", "Prices");
  assert.equal(blank[0].type, "title");
  assert.ok(text.some((p) => p.type === "text"));
  const g = gallery.find((p) => p.type === "gallery") as any;
  assert.ok(g, "gallery part exists");
  assert.ok(JSON.stringify(g).includes("/themes/portfolio/"));
  assert.ok(JSON.stringify(text).length > JSON.stringify(blank).length);
});

test("the page name becomes the headline of the sample content", () => {
  assert.ok(JSON.stringify(startingParts("text", "Our Prices")).includes("Our Prices"));
});

test("slug is made from the name", () => {
  assert.equal(suggestedSlug("Our Prices!"), "our-prices");
});

test("form check: name required, slug must be plain", () => {
  assert.match(addPageFormError({ name: " ", slug: "x" }) ?? "", /name/i);
  assert.match(addPageFormError({ name: "A", slug: "" }) ?? "", /address/i);
  assert.match(addPageFormError({ name: "A", slug: "Bad Slug" }) ?? "", /lowercase/i);
  assert.equal(addPageFormError({ name: "A", slug: "ok-1" }), null);
});

test("create body goes to the shared endpoint shape and leaves menu flags to the Menus data", () => {
  const body = createPageBody({ name: "  Prices ", slug: " Prices ", start: "text", addToMenu: true });
  assert.equal(body.title, "Prices");
  assert.equal(body.slug, "prices");
  assert.equal(body.show_in_header, false);
  assert.equal(body.show_in_footer, false);
  assert.equal(body.is_published, true);
  assert.ok(Array.isArray(body.sections) && body.sections.length > 0);
});

test("errors are honest: plan limit, slug taken, forbidden, server text, network", () => {
  assert.equal(addPageErrorMessage({ status: 403, json: { code: "plan_limit", error: "Your Basic plan allows 3 pages." } }), "Your Basic plan allows 3 pages.");
  assert.match(addPageErrorMessage({ status: 409, json: { error: "dup" } }), /already uses this web address/);
  assert.match(addPageErrorMessage({ status: 401 }), /not allowed/);
  assert.equal(addPageErrorMessage({ status: 400, json: { error: "Page content must be a list." } }), "Page content must be a list.");
  assert.match(addPageErrorMessage({ status: 500, json: null }), /Nothing was added/);
  const net = addPageErrorMessage({ networkFailed: true });
  assert.match(net, /not created/);
  for (const m of [net, addPageErrorMessage({ status: 409 })]) assert.doesNotMatch(m, /created!|success/i);
});

test("owner pages become tabs after the theme pages, skipping theme addresses", () => {
  const tabs = ownerPageTabs(
    [
      { id: "1", title: "Prices", slug: "prices" },
      { id: "2", title: "About", slug: "about" },
      { id: "3", title: "", slug: "faq" },
    ],
    ["", "about", "work"]
  );
  assert.deepEqual(tabs.map((t) => t.slug), ["prices", "faq"]);
  assert.equal(tabs[1].label, "faq");
  assert.deepEqual(ownerPageTabs(null), []);
});

test("Portfolio header links: owner pages only, no theme pages, no duplicates", () => {
  const links = ownerHeaderLinks(
    [
      { title: "Prices", slug: "prices" },
      { title: "Prices again", slug: "prices" },
      { title: "About", slug: "about" },
      { title: "", slug: "empty" },
      { title: "Bad", slug: "Bad Slug" },
    ],
    ["", "about", "services", "work", "contact"]
  );
  assert.deepEqual(links, [{ key: "owner:prices", label: "Prices", path: "/prices" }]);
  assert.deepEqual(ownerHeaderLinks(undefined, []), []);
});

test("page rows from list/create ('sections') and save ('content_json') both keep their parts", async () => {
  const { normalizeOwnerPageRow } = await import("@/lib/themes/ownerPageStarts");
  const parts = [{ id: "a", type: "title" }];
  assert.deepEqual(normalizeOwnerPageRow({ id: "1", title: "T", slug: "t", sections: parts }).content_json, parts);
  assert.deepEqual(normalizeOwnerPageRow({ id: "1", title: "T", slug: "t", content_json: parts }).content_json, parts);
  assert.deepEqual(normalizeOwnerPageRow({ id: "1", title: "T", slug: "t" }).content_json, []);
});
