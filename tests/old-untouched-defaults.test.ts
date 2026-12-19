import test from "node:test";
import assert from "node:assert/strict";
import { getThemeByCode } from "@/lib/themes/registry";
import { mergeThemeConfigWithDefaults } from "@/lib/themes/resolveThemeConfig";

const motion = getThemeByCode("motion")!;

const OLD_TILES = [
  { image: "", title: "Collection 1", buttonLabel: "Shop Now", buttonLink: "/collections/all" },
  { image: "", title: "Collection 2", buttonLabel: "Shop Now", buttonLink: "/collections/all" },
];

const OLD_GALLERY = {
  enabled: true,
  heading: "In the studio",
  instagramHandle: "",
  image1: "",
  image2: "",
  image3: "",
  image4: "",
  image5: "",
  image6: "",
};

function resolve(sections: Record<string, unknown>) {
  return mergeThemeConfigWithDefaults(motion, { sections: sections as any });
}

test("old untouched Motion tiles show today's demo photos and neutral titles", () => {
  const resolved = resolve({
    collection_promo: { enabled: true, tiles: OLD_TILES },
  });
  const tiles = resolved.sections.collection_promo.tiles as any[];
  assert.equal(tiles[0].title, "New arrivals");
  assert.equal(tiles[1].title, "Shop all");
  assert.ok(tiles[0].image && tiles[1].image, "both tiles get a demo photo");
});

test("old untouched Motion gallery shows six demo photos and the neutral heading", () => {
  const resolved = resolve({ social_gallery: { ...OLD_GALLERY } });
  const section = resolved.sections.social_gallery as Record<string, unknown>;
  assert.equal(section.heading, "Follow us");
  assert.equal(section.enabled, true);
  for (let k = 1; k <= 6; k++) {
    assert.ok(section[`image${k}`], `image${k} has a demo photo`);
  }
});

test("owner-edited tile title is kept while untouched tile gets the demo photo", () => {
  const resolved = resolve({
    collection_promo: {
      enabled: true,
      tiles: [{ ...OLD_TILES[0], title: "Summer edit" }, OLD_TILES[1]],
    },
  });
  const tiles = resolved.sections.collection_promo.tiles as any[];
  assert.equal(tiles[0].title, "Summer edit");
  assert.equal(tiles[0].image, "");
  assert.equal(tiles[1].title, "Shop all");
  assert.ok(tiles[1].image);
});

test("owner-edited tile link or button label is kept", () => {
  const resolved = resolve({
    collection_promo: {
      enabled: true,
      tiles: [{ ...OLD_TILES[0], buttonLink: "/collections/new" }, { ...OLD_TILES[1], buttonLabel: "See more" }],
    },
  });
  const tiles = resolved.sections.collection_promo.tiles as any[];
  assert.equal(tiles[0].title, "Collection 1");
  assert.equal(tiles[0].buttonLink, "/collections/new");
  assert.equal(tiles[1].title, "Collection 2");
  assert.equal(tiles[1].buttonLabel, "See more");
});

test("owner-added tile photo is kept as saved", () => {
  const resolved = resolve({
    collection_promo: {
      enabled: true,
      tiles: [{ ...OLD_TILES[0], image: "https://cdn.example.invalid/owner.jpg" }, OLD_TILES[1]],
    },
  });
  const tiles = resolved.sections.collection_promo.tiles as any[];
  assert.equal(tiles[0].image, "https://cdn.example.invalid/owner.jpg");
  assert.equal(tiles[0].title, "Collection 1");
});

test("owner-changed gallery heading or handle is kept as saved", () => {
  const byHeading = resolve({ social_gallery: { ...OLD_GALLERY, heading: "Our looks" } });
  assert.equal((byHeading.sections.social_gallery as any).heading, "Our looks");
  assert.equal((byHeading.sections.social_gallery as any).image1, "");

  const byHandle = resolve({ social_gallery: { ...OLD_GALLERY, instagramHandle: "@studio" } });
  assert.equal((byHandle.sections.social_gallery as any).instagramHandle, "@studio");
  assert.equal((byHandle.sections.social_gallery as any).image1, "");
});

test("owner-added gallery photo means the gallery is not treated as untouched", () => {
  const resolved = resolve({
    social_gallery: { ...OLD_GALLERY, image4: "https://cdn.example.invalid/owner-4.jpg" },
  });
  const section = resolved.sections.social_gallery as any;
  assert.equal(section.heading, "In the studio");
  assert.equal(section.image1, "");
  assert.equal(section.image4, "https://cdn.example.invalid/owner-4.jpg");
});

test("a switched-off section stays off, with no demo photos added", () => {
  const resolved = resolve({
    collection_promo: { enabled: false, tiles: OLD_TILES },
    social_gallery: { ...OLD_GALLERY, enabled: false },
  });
  assert.equal(resolved.sections.collection_promo.enabled, false);
  const tiles = resolved.sections.collection_promo.tiles as any[];
  assert.equal(tiles[0].title, "Collection 1");
  assert.equal(tiles[0].image, "");
  assert.equal(resolved.sections.social_gallery.enabled, false);
  assert.equal(resolved.sections.social_gallery.heading, "In the studio");
  assert.equal((resolved.sections.social_gallery as any).image1, "");
});

test("the stored config object is not mutated by the demo defaults", () => {
  const stored = { collection_promo: { enabled: true, tiles: OLD_TILES.map((t) => ({ ...t })) } };
  const before = JSON.stringify(stored);
  resolve(stored);
  assert.equal(JSON.stringify(stored), before);
});

test("other themes keep their saved values untouched", () => {
  const velune = getThemeByCode("velune")!;
  assert.ok(velune);
  const resolved = mergeThemeConfigWithDefaults(velune!, {
    sections: {
      collection_promo: { enabled: true, tiles: OLD_TILES },
      social_gallery: { ...OLD_GALLERY, heading: "In the studio" },
    } as any,
  });
  const tiles = resolved.sections.collection_promo.tiles as any[];
  assert.equal(tiles[0].title, "Collection 1");
  assert.equal(tiles[0].image, "");
  assert.equal((resolved.sections.social_gallery as any).heading, "In the studio");
});
