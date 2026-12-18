import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getAllThemes, getThemeByCode } from "@/lib/themes/registry";
import {
  cleanSectionStyle,
  isSectionHexColour,
  legacySectionColourKeys,
  readSectionColours,
  sectionColourInlineStyle,
  sectionColourVars,
  sectionContrastStatus,
} from "@/lib/themes/sectionColours";
import {
  getAllowedFieldPaths,
  sanitizeStoredConfig,
  validateThemeConfig,
} from "@/lib/themes/validateThemeConfig";
import {
  mergeThemeConfigWithDefaults,
  resolveSectionConfig,
} from "@/lib/themes/resolveThemeConfig";
import { validateSection } from "@/lib/pages/schemas";
import type { PageSection } from "@/types/database";

describe("per-section background and text colours", () => {
  it("validates hex colours strictly and rejects CSS injection", () => {
    assert.equal(isSectionHexColour("#fff"), true);
    assert.equal(isSectionHexColour("#1A2B3C"), true);
    assert.equal(isSectionHexColour("#1a2b3c80"), true);
    assert.equal(isSectionHexColour(""), false);
    assert.equal(isSectionHexColour("red"), false);
    assert.equal(isSectionHexColour("var(--pc-bg)"), false);
    assert.equal(isSectionHexColour("rgb(0,0,0)"), false);
    assert.equal(isSectionHexColour("#123; background:url(x)"), false);
  });

  it("cleanSectionStyle keeps valid hex and omits empty values", () => {
    assert.equal(cleanSectionStyle(undefined), undefined);
    assert.equal(cleanSectionStyle({}), undefined);
    assert.equal(cleanSectionStyle({ backgroundColor: "", textColor: "" }), undefined);
    assert.equal(cleanSectionStyle({ backgroundColor: "not-a-hex" }), undefined);
    assert.deepEqual(
      cleanSectionStyle({ backgroundColor: " #101820 ", textColor: "#F5F5F5" }),
      {
        backgroundColor: "#101820",
        textColor: "#F5F5F5",
      }
    );
  });

  it("validateThemeConfig accepts valid hex sectionStyle and rejects invalid hex on any section", () => {
    const groundwork = getThemeByCode("groundwork")!;
    assert.ok(groundwork);

    const ok = validateThemeConfig(groundwork, {
      sections: {
        hero: {
          sectionStyle: { backgroundColor: "#14213D", textColor: "#FFFFFF" },
        },
        header: {
          sectionStyle: { backgroundColor: "#FAF8F5", textColor: "#111111" },
        },
      },
    });
    assert.equal(ok.valid, true);
    assert.deepEqual(ok.sanitized.sections.hero.sectionStyle, {
      backgroundColor: "#14213D",
      textColor: "#FFFFFF",
    });

    const bad = validateThemeConfig(groundwork, {
      sections: {
        hero: {
          sectionStyle: { backgroundColor: "rgb(0,0,0)", textColor: "#ZZZZZZ" },
        },
      },
    });
    assert.equal(bad.valid, false);
    assert.deepEqual(
      bad.errors.map((e) => e.path),
      [
        "sections.hero.sectionStyle.backgroundColor",
        "sections.hero.sectionStyle.textColor",
      ]
    );
  });

  it("does not collide with header.style or footer.style string fields", () => {
    const rosethimble = getThemeByCode("rosethimble")!;
    const res = validateThemeConfig(rosethimble, {
      sections: {
        footer: {
          style: "minimal",
          sectionStyle: { backgroundColor: "#222222", textColor: "#FFFFFF" },
        },
      },
    });
    assert.equal(res.valid, true);
    assert.equal(res.sanitized.sections.footer.style, "minimal");
    assert.deepEqual(res.sanitized.sections.footer.sectionStyle, {
      backgroundColor: "#222222",
      textColor: "#FFFFFF",
    });
  });

  it("preserves sectionStyle through sanitizeStoredConfig, mergeThemeConfigWithDefaults, and resolveSectionConfig", () => {
    const northform = getThemeByCode("northform")!;
    const stored = {
      tokens: {},
      sections: {
        hero: {
          sectionStyle: { backgroundColor: "#0F172A", textColor: "#F8FAFC" },
        },
      },
    };
    const sanitized = sanitizeStoredConfig(northform, stored);
    assert.deepEqual(sanitized.sections.hero.sectionStyle, {
      backgroundColor: "#0F172A",
      textColor: "#F8FAFC",
    });

    const merged = mergeThemeConfigWithDefaults(northform, sanitized);
    assert.deepEqual(merged.sections.hero.sectionStyle, {
      backgroundColor: "#0F172A",
      textColor: "#F8FAFC",
    });

    const single = resolveSectionConfig(northform, "hero", stored.sections);
    assert.deepEqual(single?.sectionStyle, {
      backgroundColor: "#0F172A",
      textColor: "#F8FAFC",
    });

    const paths = getAllowedFieldPaths(northform);
    assert.ok(paths.includes("sections.hero.sectionStyle.backgroundColor"));
    assert.ok(paths.includes("sections.hero.sectionStyle.textColor"));
  });

  it("marks legacy announcement_bar and newsletter colour fields to prevent duplicate controls across all themes", () => {
    const themes = getAllThemes();
    assert.ok(themes.length >= 15);

    for (const theme of themes) {
      for (const section of theme.editableSections) {
        const legacy = legacySectionColourKeys(section);
        if (legacy.bgKey) {
          const field = section.fields.find((f) => f.key === legacy.bgKey);
          assert.equal(field?.isSectionColourField, true);
        }
        if (legacy.textKey) {
          const field = section.fields.find((f) => f.key === legacy.textKey);
          assert.equal(field?.isSectionColourField, true);
        }
      }
    }

    // Beauty Klub hero's textColor is the wordmark colour (no bgColor on hero), so it stays visible.
    const bk = getThemeByCode("beauty-klub")!;
    const bkWordmarkHero = bk.editableSections.find(
      (s) =>
        s.fields.some((f) => f.key === "textColor") &&
        !s.fields.some((f) => f.key === "bgColor" || f.key === "backgroundColor")
    )!;
    assert.ok(bkWordmarkHero);
    const wordmarkField = bkWordmarkHero.fields.find((f) => f.key === "textColor");
    assert.notEqual(wordmarkField?.isSectionColourField, true);
  });

  it("emits no inline styles when unset and --section-bg / --section-fg when set", () => {
    assert.deepEqual(sectionColourVars(undefined), {});
    assert.deepEqual(sectionColourInlineStyle({ id: "hero" }), {
      style: undefined,
      hasBg: false,
      hasFg: false,
      vars: {},
    });

    const active = sectionColourInlineStyle({
      id: "hero",
      sectionStyle: { backgroundColor: "#1E293B", textColor: "#F8FAFC" },
    });
    assert.equal(active.hasBg, true);
    assert.equal(active.hasFg, true);
    assert.deepEqual(active.vars, {
      "--section-bg": "#1E293B",
      "--section-fg": "#F8FAFC",
    });

    assert.deepEqual(
      readSectionColours(
        { backgroundColor: "#111111", textColor: "#EEEEEE" },
        {
          includeLegacy: true,
          bgKey: "backgroundColor",
          textKey: "textColor",
        }
      ),
      { backgroundColor: "#111111", textColor: "#EEEEEE" }
    );
  });

  it("flags WCAG AA contrast below 4.5:1 and passes readable pairs", () => {
    const low = sectionContrastStatus({
      backgroundColor: "#FFFFFF",
      textColor: "#CCCCCC",
    });
    assert.equal(low.lowContrast, true);
    assert.ok(low.ratio !== null && low.ratio < 4.5);

    const good = sectionContrastStatus({
      backgroundColor: "#111827",
      textColor: "#F9FAFB",
    });
    assert.equal(good.lowContrast, false);
    assert.ok(good.ratio !== null && good.ratio > 4.5);

    const unset = sectionContrastStatus({
      backgroundColor: "",
      textColor: "",
      fallbackBg: "#FFFFFF",
      fallbackFg: "#EEEEEE",
    });
    assert.equal(unset.lowContrast, false);
  });

  it("validates PageSection.sectionStyle in page builder schemas", () => {
    const validSection: PageSection = {
      id: "sec_1",
      type: "text",
      content: "Hello",
      sectionStyle: { backgroundColor: "#F4F1EA", textColor: "#1A1A1A" },
    };
    assert.equal(validateSection(validSection), true);

    const invalidSection: PageSection = {
      id: "sec_2",
      type: "text",
      content: "Hello",
      sectionStyle: { backgroundColor: "not-hex" },
    };
    assert.equal(
      validateSection(invalidSection),
      "Section background colour must be a valid hex colour"
    );
  });
});
