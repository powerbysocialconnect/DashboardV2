import test from "node:test";
import assert from "node:assert/strict";
import { isSafeBackgroundImage } from "../lib/pages/parts/look";
import { isSafeGalleryImageUrl } from "../lib/pages/parts/gallery";
import { readLogoStrip } from "../lib/pages/parts/logo_strip";
import { validateOwnerParts } from "../lib/pages/ownerPageContent";
import { imagePart } from "../lib/pages/parts/image";
import { validateSection } from "../lib/pages/schemas";

const ACCEPTED = ["/x.png", "/images/pic-1.jpg", "https://host/x.png"];
const REJECTED = ["//host/x.png", "//evil.example/x.png", "/\\host/x.png"];

test("look background: protocol-relative // addresses are rejected", () => {
  for (const url of ACCEPTED) assert.equal(isSafeBackgroundImage(url), true, url);
  for (const url of REJECTED) assert.equal(isSafeBackgroundImage(url), false, url);
});

test("gallery photo: protocol-relative // addresses are rejected", () => {
  for (const url of ACCEPTED) assert.equal(isSafeGalleryImageUrl(url), true, url);
  for (const url of REJECTED) assert.equal(isSafeGalleryImageUrl(url), false, url);
});

test("logo strip: protocol-relative // addresses are dropped, safe ones kept", () => {
  for (const url of ACCEPTED) {
    const logos = readLogoStrip({ logos: [{ image_url: url, name: "A" }] }).logos;
    assert.equal(logos[0].image_url, url, url);
  }
  for (const url of REJECTED) {
    const logos = readLogoStrip({ logos: [{ image_url: url, name: "A" }] }).logos;
    assert.equal(logos[0].image_url, "", url);
  }
});

test("picture part: // and /\\ addresses are cleared, safe ones kept", () => {
  for (const url of ACCEPTED) {
    const out = imagePart.clean({ id: "sec_pic_1", type: "image_text", image_url: url }) as any;
    assert.equal(out.image_url, url, url);
  }
  for (const url of REJECTED) {
    const out = imagePart.clean({ id: "sec_pic_1", type: "image_text", image_url: url }) as any;
    assert.equal(out.image_url, "", url);
  }
});

test("schema check: a logo strip // or /\\ picture address is refused, safe ones pass", () => {
  const make = (url: string) => ({
    id: "sec_logo_1",
    type: "logo_strip",
    logos: [{ id: "l1", image_url: url, name: "Brand" }],
  }) as any;
  for (const url of ACCEPTED) {
    assert.equal(validateSection(make(url)), true, url);
  }
  for (const url of REJECTED) {
    assert.equal(validateSection(make(url)), "A logo picture address is not allowed", url);
  }
});

test("save check: a part picture with // is refused, / and https:// pass", () => {
  // "hero" has no part cleaner, so it is passed through untouched and the
  // image_url check at save time sees the raw value.
  const make = (url: string) => [{ id: "sec_img_1", type: "hero", heading: "Welcome", image_url: url }];
  for (const url of ACCEPTED) {
    const result = validateOwnerParts(make(url));
    assert.equal(result.ok, true, url);
  }
  for (const url of REJECTED) {
    const result = validateOwnerParts(make(url));
    assert.equal(result.ok, false, url);
    if (!result.ok) assert.equal(result.error, "A picture address is not allowed.");
  }
});
