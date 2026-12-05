import assert from "node:assert/strict";
import test from "node:test";
import { coreTheme } from "../../themes/core/definition";
import { glowingTheme } from "../../themes/glowing/definition";
import type { ThemeDefinition } from "../../lib/themes/types";
import {
  getMerchantEditableSections,
  isAllowedAssetFieldForTheme,
  sanitizeAndValidateSectionUpdates,
  themeHasFooter,
  themeHasHero,
} from "../../lib/themes/merchantBrandingSchema";

const coreWithoutHero: ThemeDefinition = {
  ...coreTheme,
  editableSections: coreTheme.editableSections.filter(
    (s) => s.id !== "hero" && s.type !== "hero"
  ),
};

test("theme without hero excludes hero from schema, asset uploads, and accepted writes", () => {
  assert.equal(themeHasHero(coreWithoutHero), false);
  assert.equal(themeHasFooter(coreWithoutHero), true);

  const sections = getMerchantEditableSections(coreWithoutHero);
  assert.equal(sections.some((s) => s.id === "hero" || s.type === "hero"), false);
  assert.equal(sections.some((s) => s.id === "header" || s.type === "header"), false);

  assert.equal(isAllowedAssetFieldForTheme(coreWithoutHero, "logo"), true);
  assert.equal(isAllowedAssetFieldForTheme(coreWithoutHero, "hero"), false);
  assert.equal(isAllowedAssetFieldForTheme(coreWithoutHero, "hero_mobile"), false);

  const writeRes = sanitizeAndValidateSectionUpdates(coreWithoutHero, {}, {
    hero: { desktopImage: "https://example.com/hero.webp" },
  });
  assert.equal(writeRes.ok, false);
});

test("glowing theme includes hero, promo_tiles, skips header and non-editable field types", () => {
  assert.equal(themeHasHero(glowingTheme), true);
  assert.equal(themeHasFooter(glowingTheme), true);

  const sections = getMerchantEditableSections(glowingTheme);
  assert.equal(sections.some((s) => s.id === "header" || s.type === "header"), false);

  const hero = sections.find((s) => s.id === "hero");
  assert.ok(hero, "hero section should be present in glowing");
  assert.equal(
    hero.fields.some((f) => ["select", "number", "color", "category", "product_multi", "font"].includes(f.type)),
    false
  );

  const promoTiles = sections.find((s) => s.id === "collection_promo");
  assert.ok(promoTiles, "collection_promo section should be present in glowing");
  const tilesRepeater = promoTiles.fields.find((f) => f.key === "tiles");
  assert.ok(tilesRepeater && tilesRepeater.type === "repeater");

  assert.equal(isAllowedAssetFieldForTheme(glowingTheme, "hero"), true);
  assert.equal(isAllowedAssetFieldForTheme(glowingTheme, "hero_mobile"), true);
  assert.equal(
    isAllowedAssetFieldForTheme(glowingTheme, "section__collection_promo__tiles__image"),
    true
  );
  assert.equal(
    isAllowedAssetFieldForTheme(glowingTheme, "section__nonexistent__image"),
    false
  );
});

test("sanitizeAndValidateSectionUpdates strips HTML, validates URLs, and rejects unknown fields", () => {
  const res = sanitizeAndValidateSectionUpdates(
    glowingTheme,
    { announcement_bar: { enabled: false, text: "Old" } },
    {
      announcement_bar: {
        enabled: true,
        text: "<b>Free</b> shipping",
        linkUrl: "/collections/all",
      },
    }
  );
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.sections.announcement_bar.text, "Free shipping");
    assert.equal(res.sections.announcement_bar.enabled, true);
  }

  const badUrl = sanitizeAndValidateSectionUpdates(glowingTheme, {}, {
    announcement_bar: { linkUrl: "javascript:alert(1)" },
  });
  assert.equal(badUrl.ok, false);

  const unknownField = sanitizeAndValidateSectionUpdates(glowingTheme, {}, {
    featured_products: { columns: "2" },
  });
  assert.equal(unknownField.ok, false);
});
