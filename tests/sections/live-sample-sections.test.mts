import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { liveCollectionTiles, socialGridImages } from "../../lib/themes/liveSectionContent.ts";
import { applyLiveHonestWords } from "../../lib/themes/liveHonestWords.ts";
import { buildDefaultThemeConfig } from "../../lib/themes/resolveThemeConfig.ts";
import { getThemeByCode } from "../../lib/themes/registry.ts";

const sample = [
  { image: "", title: "Collection 1" },
  { image: "   ", title: "Collection 2" },
];
const real = [
  { image: "https://cdn.example.test/a.jpg", title: "Dresses" },
  { image: "", title: "Sample" },
];
const themeSample = [
  { image: "/themes/glowing/lifestyle.jpg", title: "Brighten" },
  { image: "https://cdn.example.test/owner.jpg", title: "Owner" },
];

test("live promo tiles keep a tile with a photo or an owner title, and none means hidden", () => {
  assert.deepEqual(liveCollectionTiles(sample, false), []);
  assert.deepEqual(liveCollectionTiles(real, false), [real[0], real[1]]);
});
test("live promo tiles keep demo photos and owner titles, and drop tiles with neither", () => {
  const demo = [
    { image: "/themes/motion/card-1.webp", title: "New arrivals" },
    { image: "", title: "Sample" },
    { image: "", title: "Collection 2" },
  ];
  assert.deepEqual(liveCollectionTiles(demo, false), [demo[0], demo[1]]);
});

test("live social grid keeps demo photos and owner photos, in order", () => {
  assert.deepEqual(
    socialGridImages(["/themes/motion/product-1.webp", "", "https://cdn.example.test/c.jpg"], false),
    ["/themes/motion/product-1.webp", "https://cdn.example.test/c.jpg"]
  );
  assert.deepEqual(socialGridImages(["/themes/glowing/social-1.jpg"], false), ["/themes/glowing/social-1.jpg"]);
});

test("preview social grid keeps empty samples without crashing", () => {
  assert.deepEqual(socialGridImages([""], true), []);
});

// Both live steps together, for every theme: theme defaults, then the live word
// filter, then the live photo rules the storefront renders with. This is the path
// the storefront takes, so a gap in either step shows up here.
const LIVE_EXPECTED: Record<string, { promo: string[]; galleryHeading: string | null; galleryPhotos: number }> = {
  motion: { promo: ["New arrivals", "Shop all"], galleryHeading: "Follow us", galleryPhotos: 6 },
  velune: { promo: [], galleryHeading: null, galleryPhotos: 0 },
  glowing: { promo: ["Brighten", "Restore", "The Ritual Set"], galleryHeading: "Glow with us", galleryPhotos: 6 },
  rosethimble: { promo: ["Cleanse →", "Treat →", "Moisturise →", "Find your routine →"], galleryHeading: "Follow Us", galleryPhotos: 6 },
  sableacre: { promo: [], galleryHeading: "Follow along", galleryPhotos: 6 },
};

function liveSectionsFor(code: string) {
  const theme = getThemeByCode(code)!;
  const cfg = buildDefaultThemeConfig(theme) as { sections: Record<string, any> };
  const sections = Object.entries(cfg.sections).map(([type, s]) => ({ ...s, type, id: s.id ?? type }));
  return applyLiveHonestWords({ themeCode: code, sections }).sections as Array<Record<string, any>>;
}

for (const code of Object.keys(LIVE_EXPECTED)) {
  test(`${code}: demo look stays on live with neutral words, through both live steps`, () => {
    const live = liveSectionsFor(code);
    const expected = LIVE_EXPECTED[code];

    const promo = live.find((sec) => sec.type === "collection_promo");
    const shownTiles = promo && promo.enabled !== false ? liveCollectionTiles(promo.tiles ?? [], false) : [];
    assert.deepEqual(shownTiles.map((tile: any) => tile.title), expected.promo, `${code}: live promo titles`);
    for (const tile of shownTiles) {
      assert.ok(!String(tile.image).includes("undefined"), `${code}: tile kept with an image`);
    }

    const gallery = live.find((sec) => sec.type === "social_gallery");
    const photos = gallery && gallery.enabled !== false
      ? socialGridImages([1, 2, 3, 4, 5, 6].map((n) => gallery[`image${n}`]), false)
      : [];
    assert.equal(photos.length, expected.galleryPhotos, `${code}: live gallery photo count`);
    if (expected.galleryHeading === null) {
      assert.equal(photos.length, 0, `${code}: gallery should be hidden`);
    } else {
      assert.equal(gallery?.heading, expected.galleryHeading, `${code}: gallery heading`);
    }
  });
}

test("an edited or saved promo tile without an image stays hidden on live", () => {
  assert.deepEqual(liveCollectionTiles([{ image: "", title: "Collection 1" }, { image: "   ", title: "Collection 2" }], false), []);
});

test("page blocks wire the live rules into promo tiles and social grid", () => {
  const source = readFileSync(
    resolve(process.cwd(), "components/themes/sections/page_blocks/index.tsx"),
    "utf8"
  );
  assert.match(source, /liveCollectionTiles\(rawTiles, Boolean\(ctx\?\.isPreview\)\)/);
  assert.match(source, /if \(!ctx\?\.isPreview && images\.length === 0\) return null;/);
});
