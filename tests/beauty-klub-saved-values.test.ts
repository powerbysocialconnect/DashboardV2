import test from "node:test";
import assert from "node:assert/strict";
import { beautyKlubTheme } from "../themes/beauty-klub/definition";
import { sanitizeStoredConfig, validateThemeConfig } from "../lib/themes/validateThemeConfig";
import { mergeThemeConfigWithDefaults } from "../lib/themes/resolveThemeConfig";
import {
  getMerchantEditableSections,
  sanitizeAndValidateSectionUpdates,
} from "../lib/themes/merchantBrandingSchema";

/**
 * Beauty Klub keeps its sample content as field defaults. An owner's saved value must
 * always win: an uploaded image replaces the sample image, and a cleared field stays
 * cleared instead of snapping back to the sample. Checked for both save paths
 * (theme editor and dashboard Theme & Design) and the storefront read path.
 */

const UPLOADED = "https://example.supabase.co/storage/v1/object/public/store-assets/owner-photo.jpg";
const CLEARABLE = new Set(["text", "textarea", "richtext", "url", "image", "color", "font"]);

/** What the storefront renders from a stored config (same path as getStoreConfig). */
function storefront(stored: { tokens?: Record<string, unknown>; sections: Record<string, Record<string, unknown>> }) {
  return mergeThemeConfigWithDefaults(beautyKlubTheme, sanitizeStoredConfig(beautyKlubTheme, stored));
}

test("beauty-klub: every sample item is a field default", () => {
  const resolved = mergeThemeConfigWithDefaults(beautyKlubTheme, null);
  assert.equal(resolved.sections.hero_wordmark.image, "/themes/beauty-klub/hero-cream.webp");
  assert.equal((resolved.sections.brand_strip.items as unknown[]).length, 6);
  assert.equal(resolved.sections.brand_strip.enabled, true, "brand strip is on by default to match demo");
  assert.equal((resolved.sections.category_circles.items as unknown[]).length, 7);
});

test("beauty-klub theme editor: cleared fields stay cleared, uploads replace samples", () => {
  const sections: Record<string, Record<string, unknown>> = {};
  let cleared = 0;
  for (const sec of beautyKlubTheme.editableSections) {
    const values: Record<string, unknown> = {};
    for (const f of sec.fields) {
      if (f.type === "repeater") values[f.key] = [];
      else if (CLEARABLE.has(f.type)) {
        values[f.key] = "";
        cleared++;
      }
    }
    sections[sec.id] = values;
  }
  sections.hero_wordmark.image = UPLOADED;

  const validation = validateThemeConfig(beautyKlubTheme, { tokens: {}, sections });
  assert.equal(validation.valid, true, JSON.stringify(validation.errors.slice(0, 3)));
  const out = storefront({ sections: validation.sanitized.sections });

  assert.ok(cleared > 150, `vacuous: only ${cleared} clearable fields`);
  for (const sec of beautyKlubTheme.editableSections) {
    for (const f of sec.fields) {
      const got = out.sections[sec.id][f.key];
      if (sec.id === "hero_wordmark" && f.key === "image") assert.equal(got, UPLOADED);
      else if (f.type === "repeater") assert.deepEqual(got, [], `${sec.id}.${f.key} snapped back`);
      else if (CLEARABLE.has(f.type)) assert.equal(got, "", `${sec.id}.${f.key} snapped back to "${String(got)}"`);
    }
  }
});

test("beauty-klub dashboard Theme & Design: cleared fields stay cleared, uploads replace samples", () => {
  const editable = getMerchantEditableSections(beautyKlubTheme);
  const incoming: Record<string, Record<string, unknown>> = {};
  for (const sec of editable) {
    const values: Record<string, unknown> = {};
    for (const f of sec.fields) {
      if (f.type === "repeater") values[f.key] = [];
      else if (CLEARABLE.has(f.type)) values[f.key] = "";
    }
    incoming[sec.id] = values;
  }
  incoming.hero_wordmark = { ...(incoming.hero_wordmark || {}), image: UPLOADED };

  const res = sanitizeAndValidateSectionUpdates(beautyKlubTheme, {}, incoming);
  assert.equal(res.ok, true, res.ok ? "" : res.error);
  if (!res.ok) return;
  const out = storefront({ sections: res.sections as Record<string, Record<string, unknown>> });

  assert.equal(out.sections.hero_wordmark.image, UPLOADED);
  for (const sec of editable) {
    for (const f of sec.fields) {
      if (sec.id === "hero_wordmark" && f.key === "image") continue;
      const got = out.sections[sec.id][f.key];
      if (f.type === "repeater") assert.deepEqual(got, [], `${sec.id}.${f.key} snapped back`);
      else if (CLEARABLE.has(f.type)) assert.equal(got, "", `${sec.id}.${f.key} snapped back to "${String(got)}"`);
    }
  }
});

test("beauty-klub: a cleared token and a picked brand-strip font are kept", () => {
  const out = storefront({
    tokens: { headingFont: "Playfair Display" },
    sections: { brand_strip: { serifFont: "", spacedFont: "Inter", columns: 4 } },
  });
  assert.equal(out.tokens.headingFont, "Playfair Display");
  assert.equal(out.sections.brand_strip.serifFont, "");
  assert.equal(out.sections.brand_strip.spacedFont, "Inter");
  assert.equal(out.sections.brand_strip.columns, 4);
});
