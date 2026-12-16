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
