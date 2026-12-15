import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_GALLERY_PHOTOS,
  cleanGallery,
  galleryPart,
  validateGallerySection,
} from "../lib/pages/parts/gallery";
import { PART_DEFS, PART_ADDERS, partDef } from "../lib/pages/parts/index";
import { validateContentJson } from "../lib/pages/schemas";

test("gallery part is registered in PART_DEFS and PART_ADDERS", () => {
  assert.equal(partDef("gallery").sectionType, "gallery");
  assert.ok(PART_DEFS.some((d) => d.kind === "gallery"));
  assert.ok(PART_ADDERS.some((a) => a.id === "gallery"));
});

test("galleryPart.defaults creates a valid grid gallery with one empty slot", () => {
  const d = galleryPart.defaults("sec_gal_1") as any;
  assert.equal(d.id, "sec_gal_1");
  assert.equal(d.type, "gallery");
  assert.equal(d.layout, "grid");
  assert.equal(d.columns, 3);
  assert.equal(d.lightbox, true);
  assert.equal(d.photos.length, 1);
  assert.equal(validateContentJson([d]), true);
});

test("cleanGallery caps photos at 12, clamps columns, and strips unsafe URLs", () => {
  const photos = Array.from({ length: 15 }, (_, i) => ({
    id: `p_${i}`,
    url: i === 1 ? "javascript:alert(1)" : i === 2 ? "data:text/html,hi" : `https://cdn.example.com/${i}.jpg`,
    alt: `Photo ${i}`,
    caption: `Caption ${i}`,
  }));

  const cleaned = cleanGallery({
    id: "g1",
    heading: "Our Studio",
    layout: "slider",
    columns: 9,
    lightbox: false,
    photos,
    look: { spaceAbove: "m", spaceBelow: "l" },
  });

  assert.equal(cleaned.heading, "Our Studio");
  assert.equal(cleaned.layout, "slider");
  assert.equal(cleaned.columns, 3);
  assert.equal(cleaned.lightbox, false);
  assert.equal(cleaned.photos.length, MAX_GALLERY_PHOTOS);
  assert.equal(cleaned.photos[0].url, "https://cdn.example.com/0.jpg");
  assert.equal(cleaned.photos[1].url, "");
  assert.equal(cleaned.photos[2].url, "");
  assert.equal(cleaned.photos[0].alt, "Photo 0");
  assert.deepEqual(cleaned.look, { spaceAbove: "m", spaceBelow: "l" });
});

test("validateGallerySection rejects >12 photos and unsafe URLs", () => {
  const tooMany = Array.from({ length: 13 }, (_, i) => ({ id: `${i}`, url: "/img.jpg" }));
  assert.notEqual(validateGallerySection({ photos: tooMany }), true);
  assert.notEqual(validateGallerySection({ photos: [{ id: "1", url: "http://insecure.example/a.jpg" }] }), true);
  assert.equal(validateGallerySection({ layout: "grid", columns: 4, lightbox: true, photos: [{ id: "1", url: "/uploads/a.webp" }] }), true);
});
