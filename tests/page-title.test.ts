import { test } from "node:test";
import assert from "node:assert/strict";
import { pageTitleSection } from "../lib/pages/pageTitle";

test("the first part that shows a heading carries the page title, whatever its type", () => {
  const parts = [
    { id: "a", type: "spacer" },
    { id: "b", type: "text", heading: "Hidden", enabled: false },
    { id: "c", type: "gallery", heading: "No photos yet", photos: [] },
    { id: "d", type: "cta_banner", cta_heading: "Visit us" },
    { id: "e", type: "image_text", heading: "Our story" },
  ];
  assert.equal(pageTitleSection(parts)?.id, "d");
  assert.equal(pageTitleSection([{ id: "f", type: "contact_form", form_heading: "Get in touch" }])?.id, "f");
  assert.equal(pageTitleSection([{ id: "g", type: "spacer" }]), undefined);
});

test("a part that draws nothing on the live page never carries the title", () => {
  const next = { id: "next", type: "text", heading: "Read this" };
  const empty = [
    { id: "a", type: "category_grid", heading: "Shop by type" },
    { id: "b", type: "promo_tiles", heading: "Offers", tiles: [] },
    { id: "c", type: "social_grid", heading: "Follow" },
    { id: "d", type: "testimonials", heading: "Kind words", items: [] },
  ];
  for (const part of empty) assert.equal(pageTitleSection([part, next])?.id, "next", part.type);
  for (const part of empty) assert.equal(pageTitleSection([part, next], { isPreview: true })?.id, part.id, part.type);

  const shop = { id: "f", type: "featured_products", heading: "New in" };
  assert.equal(pageTitleSection([shop, next])?.id, "f");
  assert.equal(pageTitleSection([shop, next], { siteMode: true })?.id, "next");

  const grid = { id: "g", type: "category_grid", heading: "Shop by type" };
  assert.equal(pageTitleSection([grid, next], { categories: [{ id: "1" }] })?.id, "g");
  const manual = { ...grid, source: "manual", categoryIds: ["2"] };
  assert.equal(pageTitleSection([manual, next], { categories: [{ id: "1" }] })?.id, "next");
});
