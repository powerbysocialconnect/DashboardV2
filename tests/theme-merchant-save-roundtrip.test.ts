import test from "node:test";
import assert from "node:assert/strict";
import { THEME_REGISTRY } from "../lib/themes/registry";
import {
  buildMerchantSectionValues,
  getMerchantEditableSections,
  sanitizeAndValidateSectionUpdates,
} from "../lib/themes/merchantBrandingSchema";
import { mergeThemeConfigWithDefaults } from "../lib/themes/resolveThemeConfig";

/**
 * What the dashboard Theme & Design form sends on "Save" when the merchant changes
 * nothing must be accepted by the save route, for every theme.
 */
for (const [code, themeDef] of Object.entries(THEME_REGISTRY)) {
  test(`[${code}] defaults round-trip through merchant save`, () => {
    const resolved = mergeThemeConfigWithDefaults(themeDef as any, { tokens: {}, sections: {} } as any);
    const editable = getMerchantEditableSections(themeDef as any);
    const values = buildMerchantSectionValues(editable, resolved.sections as any);
    const res = sanitizeAndValidateSectionUpdates(themeDef as any, {}, values);
    assert.equal(res.ok, true, res.ok ? "" : res.error);
    if (code === "beauty-klub") {
      // Guard against a vacuous pass: the defaults really carry repeater items.
      assert.equal((values.brand_strip?.items as unknown[]).length, 6);
      assert.ok(Object.keys(values).length >= 15);
    }
  });
}

test("beauty-klub: theme-only repeater item fields are validated, not trusted", () => {
  const themeDef = (THEME_REGISTRY as any)["beauty-klub"];
  const brand = (style: unknown) =>
    sanitizeAndValidateSectionUpdates(themeDef, {}, {
      brand_strip: { items: [{ text: "Lumen", style }] },
    });
  const good = themeDef.editableSections
    .find((s: any) => s.id === "brand_strip")
    .fields.find((f: any) => f.type === "repeater")
    .itemFields.find((f: any) => f.key === "style").options[0].value;
  assert.equal(brand(good).ok, true);
  assert.equal(brand("<script>").ok, false);
  assert.equal(brand(42).ok, false);
});
