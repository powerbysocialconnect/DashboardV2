import { test, expect } from "@playwright/test";
import { coreTheme } from "../../themes/core/definition";
import { sanitizeStoredConfig } from "../../lib/themes/validateThemeConfig";
import { mergeThemeConfigWithDefaults } from "../../lib/themes/resolveThemeConfig";
import { mapTokensToLegacyThemeSettings, resolveTokens } from "../../components/themes/shared/tokens";

test("version-2 Core config resolves to v3 tokens without DB migration", () => {
  const v2Stored = {
    tokens: {
      primaryColor: "#112233",
      accentColor: "#445566",
      backgroundColor: "#FAF9F7",
      headingFont: "Cormorant Garamond",
      bodyFont: "Inter",
    },
    sections: {
      featured_products: {
        enabled: true,
        heading: "Selected Works",
        limit: 8,
        columns: "4",
      },
    },
  };

  const sanitized = sanitizeStoredConfig(coreTheme, v2Stored);
  expect(sanitized.tokens.text).toBe("#112233");
  expect(sanitized.tokens.accent).toBe("#445566");
  expect(sanitized.tokens.background).toBe("#FAF9F7");

  const merged = mergeThemeConfigWithDefaults(coreTheme, sanitized);
  const legacy = mapTokensToLegacyThemeSettings(merged.tokens);
  const resolved = resolveTokens(legacy, coreTheme);

  expect(resolved.text).toBe("#112233");
  expect(resolved.accent).toBe("#445566");
  expect(resolved.background).toBe("#FAF9F7");
  expect(resolved.headingFont).toBe("Cormorant Garamond");
  expect(resolved.bodyFont).toBe("Inter");
  expect(resolved.radius).toBe(0);
  expect(resolved.buttonStyle).toBe("solid");
});

test("default Core v3 config resolves to baseline values", () => {
  const merged = mergeThemeConfigWithDefaults(coreTheme, { tokens: {}, sections: {} });
  const resolved = resolveTokens(mapTokensToLegacyThemeSettings(merged.tokens), coreTheme);

  expect(resolved.background).toBe("#FFFFFF");
  expect(resolved.surface).toBe("#FFFFFF");
  expect(resolved.text).toBe("#000000");
  expect(resolved.muted).toBe("#9CA3AF");
  expect(resolved.accent).toBe("#000000");
  expect(resolved.accentText).toBe("#FFFFFF");
  expect(resolved.radius).toBe(0);
  expect(resolved.buttonStyle).toBe("solid");
});
