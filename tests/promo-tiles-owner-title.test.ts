import test from "node:test";
import assert from "node:assert/strict";
import { liveCollectionTiles, hasOwnerTileTitle } from "@/lib/themes/liveSectionContent";
import { mergeThemeConfigWithDefaults } from "@/lib/themes/resolveThemeConfig";
import { getThemeByCode } from "@/lib/themes/registry";

test("live keeps a tile with a photo, and a tile with an owner title, and drops a tile with neither", () => {
  const tiles = [
    { image: "/x.webp", title: "" },
    { image: "", title: "Summer edit" },
    { image: "", title: "Collection 1" },
    { image: "   ", title: "" },
    { image: "", title: "New arrivals" },
  ];
  const kept = liveCollectionTiles(tiles, false);
  assert.deepEqual(kept.map((t) => t.title || t.image), ["/x.webp", "Summer edit"]);
});

test("placeholder titles from theme defaults do not count as owner titles", () => {
  for (const title of ["Collection 1", "Collection 2", "New arrivals", "Shop all", "Shop now", "shop-all", " Shop All "]) {
    assert.equal(hasOwnerTileTitle(title), false, title);
  }
  for (const title of ["Summer edit", "Sale", "Collection 3"]) {
    assert.equal(hasOwnerTileTitle(title), true, title);
  }
  assert.equal(hasOwnerTileTitle(""), false);
  assert.equal(hasOwnerTileTitle(undefined), false);
});

test("preview keeps every tile so the owner can see and add photos", () => {
  const tiles = [{ image: "", title: "Collection 1" }, { image: "", title: "" }];
  assert.equal(liveCollectionTiles(tiles, true).length, 2);
});

test("a section with no tile left is hidden on live (nothing kept)", () => {
  assert.equal(liveCollectionTiles([{ image: "", title: "Collection 2" }], false).length, 0);
});

test("velune: promo tiles are off by default and use demo photos with neutral titles", () => {
  const velune = getThemeByCode("velune")!;
  const { sections } = mergeThemeConfigWithDefaults(velune, null);
  const promo = sections.collection_promo as any;
  assert.equal(promo.enabled, false);
  const tiles = promo.tiles as any[];
  assert.equal(tiles[0].image, "/themes/velune/card-1.webp");
  assert.equal(tiles[0].title, "New arrivals");
  assert.equal(tiles[1].image, "/themes/velune/card-2.webp");
  assert.equal(tiles[1].title, "Shop all");
});

test("velune: a saved blank tile stays hidden on live once the owner switches the section on", () => {
  const velune = getThemeByCode("velune")!;
  const { sections } = mergeThemeConfigWithDefaults(velune, {
    sections: {
      collection_promo: {
        enabled: true,
        tiles: [
          { image: "", title: "Collection 1", buttonLabel: "Shop Now", buttonLink: "/collections/all" },
          { image: "", title: "Collection 2", buttonLabel: "Shop Now", buttonLink: "/collections/all" },
        ],
      },
    } as any,
  });
  const tiles = sections.collection_promo.tiles as any[];
  assert.equal(liveCollectionTiles(tiles, false).length, 0);
});
