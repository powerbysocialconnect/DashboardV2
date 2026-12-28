import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { isColourGroup, optionGroups } from "@/components/themes/overprint-kit/options";
import { CARD_OPTION_THEMES } from "@/lib/storefront/cardOptionThemes";
import { swatchColour } from "@/components/themes/overprint-kit/swatches";

function cardDots(product: any, ownSwatches: unknown = undefined): string[] {
  return optionGroups(product)
    .filter((g) => isColourGroup(g.name))
    .flatMap((g) => g.values)
    .map((v) => swatchColour(v.value, ownSwatches, product.custom_content?.swatches))
    .filter(Boolean)
    .slice(0, 5);
}

test("resolveStoreConfig loads product_option_groups for overprint cards", () => {
  const src = readFileSync(path.join(process.cwd(), "lib/storefront/resolveStoreConfig.ts"), "utf8");
  const match = src.match(/const cardsNeedOptions = ([^;]+);/);
  assert.ok(match, "cardsNeedOptions declaration must exist");
  assert.match(match[1], /CARD_OPTION_THEMES\.includes\(cardTheme\)/);
  assert.ok(CARD_OPTION_THEMES.includes("overprint"), "overprint must be included in CARD_OPTION_THEMES");
  assert.match(src, /product_option_groups\(id, name, position, product_option_values/);
});

test("searchProducts selects product_option_groups for search cards", () => {
  const src = readFileSync(path.join(process.cwd(), "lib/storefront/searchProducts.ts"), "utf8");
  assert.match(src, /product_option_groups\(id, name, position, product_option_values/);
});

test("overprint card dots render up to 5 colours and none without a colour option", () => {
  const threeColours = {
    product_option_groups: [
      {
        id: "g1",
        name: "Colour",
        position: 0,
        product_option_values: [
          { id: "v1", value: "Washed black" },
          { id: "v2", value: "Paper cream" },
          { id: "v3", value: "Press grey" },
        ],
      },
      {
        id: "g2",
        name: "Size",
        position: 1,
        product_option_values: [{ id: "s1", value: "M" }],
      },
    ],
    custom_content: {
      swatches: {
        "Washed black": "#222222",
        "Paper cream": "#E9DFCC",
        "Press grey": "#777777",
      },
    },
  };
  assert.deepEqual(cardDots(threeColours), ["#222222", "#E9DFCC", "#777777"]);

  const sevenColours = {
    product_option_groups: [
      {
        id: "g1",
        name: "Color",
        position: 0,
        product_option_values: ["black", "white", "grey", "navy", "olive", "red", "pink"].map((v, i) => ({
          id: String(i),
          value: v,
        })),
      },
    ],
  };
  assert.equal(cardDots(sevenColours).length, 5);

  const noColours = {
    product_option_groups: [
      {
        id: "g2",
        name: "Size",
        position: 0,
        product_option_values: [{ id: "s1", value: "One size" }],
      },
    ],
  };
  assert.deepEqual(cardDots(noColours), []);
});
