import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { liveCollectionTiles, socialGridImages } from "../../lib/themes/liveSectionContent.ts";

const sample = [
  { image: "", title: "Collection 1" },
  { image: "   ", title: "Collection 2" },
];
const real = [
  { image: "https://cdn.example.test/a.jpg", title: "Dresses" },
  { image: "", title: "Sample" },
];

test("live promo tiles keep only owner-uploaded images, and none means hidden", () => {
  assert.deepEqual(liveCollectionTiles(sample, false), []);
  assert.deepEqual(liveCollectionTiles(real, false), [real[0]]);
});

test("preview promo tiles keep samples so the layout can be seen", () => {
  assert.deepEqual(liveCollectionTiles(sample, true), sample);
});

test("live social grid uses only owner images; empty means hidden", () => {
  assert.deepEqual(socialGridImages(["", "  ", undefined], false), []);
  assert.deepEqual(
    socialGridImages(["/a.jpg", "", "https://cdn.example.test/c.jpg"], false),
    ["/a.jpg", "https://cdn.example.test/c.jpg"]
  );
});

test("preview social grid keeps empty samples without crashing", () => {
  assert.deepEqual(socialGridImages([""], true), []);
});

test("page blocks wire the live rules into promo tiles and social grid", () => {
  const source = readFileSync(
    resolve(process.cwd(), "components/themes/sections/page_blocks/index.tsx"),
    "utf8"
  );
  assert.match(source, /liveCollectionTiles\(rawTiles, Boolean\(ctx\?\.isPreview\)\)/);
  assert.match(source, /if \(!ctx\?\.isPreview && images\.length === 0\) return null;/);
});
