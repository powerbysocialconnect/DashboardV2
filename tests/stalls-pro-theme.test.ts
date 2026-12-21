import test from "node:test";
import assert from "node:assert/strict";
import { canUseTheme } from "../lib/billing/plans";
import { renderableStallThemeConfig } from "../lib/stalls/downgrade";

const saved = {
  theme_code: "editorial-lookbook",
  theme_settings: { themeCode: "editorial-lookbook", version: 1, tokens: { accent: "#663D33" }, sections: {} },
  homepage_layout: [],
  custom_css: null,
};

test("a templates row can not lower a stall theme's plan", () => {
  for (const plans of [[], ["stall-basic"]]) {
    for (const plan of ["stall-basic", "stall-plus"]) {
      assert.equal(canUseTheme(plan, "editorial-lookbook", { source: "template", plans }), false, `${plan} ${plans}`);
    }
    assert.equal(canUseTheme("stall-pro", "editorial-lookbook", { source: "template", plans }), true);
  }
});

test("a stall below Pro renders Replay Rack and keeps what it saved", () => {
  const before = JSON.stringify(saved);
  for (const plan of ["stall-basic", "stall-plus", null]) {
    const shown = renderableStallThemeConfig(saved, plan);
    assert.equal(shown?.theme_code, "replay-rack");
    // Below Pro the announcement bar is also hidden (its saved text stays for an upgrade).
    assert.deepEqual(shown?.theme_settings, {
      themeCode: "replay-rack",
      version: 1,
      tokens: {},
      sections: { announcement_bar: { enabled: false } },
    });
  }
  assert.equal(JSON.stringify(saved), before);
  assert.equal(renderableStallThemeConfig(saved, "stall-pro"), saved);
});

test("other themes are left alone, apart from the Pro-only announcement bar", () => {
  for (const theme_code of ["mochi-cat", "static-fm", "core"]) {
    const config = { ...saved, theme_code };
    const before = JSON.stringify(config);
    const shown = renderableStallThemeConfig(config, "stall-basic");
    assert.equal(shown?.theme_code, theme_code);
    assert.equal(shown?.homepage_layout, config.homepage_layout);
    assert.deepEqual(shown?.theme_settings, {
      ...config.theme_settings,
      sections: { announcement_bar: { enabled: false } },
    });
    assert.equal(JSON.stringify(config), before, "the saved row is never changed");
    assert.equal(renderableStallThemeConfig(config, "stall-pro"), config);
  }
});
