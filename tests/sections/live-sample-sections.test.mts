import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { liveCollectionTiles, socialGridImages } from "../../lib/themes/liveSectionContent.ts";
import { glowingTheme } from "../../themes/glowing/definition.ts";
import { rosethimbleTheme } from "../../themes/rosethimble/definition.ts";
import { sableacreTheme } from "../../themes/sableacre/definition.ts";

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

test("live promo tiles keep only owner-uploaded images, and none means hidden", () => {
  assert.deepEqual(liveCollectionTiles(sample, false), []);
  assert.deepEqual(liveCollectionTiles(real, false), [real[0]]);
});

test("live promo tiles drop theme sample images under /themes/", () => {
  assert.deepEqual(liveCollectionTiles(themeSample, false), [themeSample[1]]);
});

test("preview promo tiles keep samples so the layout can be seen", () => {
  assert.deepEqual(liveCollectionTiles(sample, true), sample);
  assert.deepEqual(liveCollectionTiles(themeSample, true), themeSample);
});

test("live social grid uses only owner images; empty means hidden", () => {
  assert.deepEqual(socialGridImages(["", "  ", undefined], false), []);
  assert.deepEqual(
    socialGridImages(["/a.jpg", "", "https://cdn.example.test/c.jpg"], false),
    ["/a.jpg", "https://cdn.example.test/c.jpg"]
  );
});

test("live social grid drops /themes/ sample images", () => {
  assert.deepEqual(
    socialGridImages(["/themes/sableacre/hero.webp", "https://cdn.example.test/c.jpg"], false),
    ["https://cdn.example.test/c.jpg"]
  );
  assert.deepEqual(socialGridImages(["/themes/glowing/social-1.jpg"], false), []);
});

test("preview social grid keeps empty samples without crashing", () => {
  assert.deepEqual(socialGridImages([""], true), []);
});

// Walk a real exported theme definition. Section defaults live in `fields`
// entries shaped { key, defaultValue }. Collect default tile arrays (arrays of
// objects with an `image` key) and social-grid sets (fields image1..image6).
function collectDefaults(root: unknown) {
  const tileArrays: Array<Array<{ image?: unknown }>> = [];
  const socialSets: unknown[][] = [];
  const seen = new Set<unknown>();

  const visit = (node: unknown) => {
    if (!node || typeof node !== "object" || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) {
      const fieldsByKey = new Map<string, unknown>();
      for (const item of node) {
        if (item && typeof item === "object" && "key" in item && "defaultValue" in item) {
          fieldsByKey.set(String((item as { key: unknown }).key), (item as { defaultValue: unknown }).defaultValue);
        }
      }
      if (fieldsByKey.has("image1")) {
        socialSets.push([1, 2, 3, 4, 5, 6].map((n) => fieldsByKey.get(`image${n}`)));
      }
      const tiles = node.filter((i) => i && typeof i === "object" && "image" in i);
      if (tiles.length > 0 && tiles.length === node.length) {
        tileArrays.push(tiles as Array<{ image?: unknown }>);
      }
      node.forEach(visit);
      return;
    }
    const record = node as Record<string, unknown>;
    if (Array.isArray(record.defaultValue) && record.defaultValue.every((i) => i && typeof i === "object" && "image" in i)) {
      tileArrays.push(record.defaultValue as Array<{ image?: unknown }>);
    }
    Object.values(record).forEach(visit);
  };
  visit(root);
  return { tileArrays, socialSets };
}

for (const [name, theme] of [
  ["glowing", glowingTheme],
  ["rosethimble", rosethimbleTheme],
  ["sableacre", sableacreTheme],
] as const) {
  test(`${name} real defaults show no sample photos on live`, () => {
    const { tileArrays, socialSets } = collectDefaults(theme);
    const sampleTileCount = tileArrays.flat().filter((t) => String(t.image).startsWith("/themes/")).length;
    const sampleSocialCount = socialSets.flat().filter((v) => String(v).startsWith("/themes/")).length;
    if (name !== "sableacre") {
      // Sable Acre moved its sample photos out of definition.ts into showcase.ts.
      assert.ok(sampleTileCount + sampleSocialCount > 0, `${name} should ship sample images to test against`);
    }

    for (const tiles of tileArrays) {
      const live = liveCollectionTiles(tiles, false);
      assert.ok(
        live.every((t) => !String(t.image).startsWith("/themes/")),
        `${name}: a live promo tile still shows a theme sample`
      );
    }
    for (const set of socialSets) {
      const live = socialGridImages(set, false);
      assert.ok(
        live.every((src) => !src.startsWith("/themes/")),
        `${name}: a live social grid still shows a theme sample`
      );
    }
  });
}

test("page blocks wire the live rules into promo tiles and social grid", () => {
  const source = readFileSync(
    resolve(process.cwd(), "components/themes/sections/page_blocks/index.tsx"),
    "utf8"
  );
  assert.match(source, /liveCollectionTiles\(rawTiles, Boolean\(ctx\?\.isPreview\)\)/);
  assert.match(source, /if \(!ctx\?\.isPreview && images\.length === 0\) return null;/);
});
