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
    assert.deepEqual(shown?.theme_settings, { themeCode: "replay-rack", version: 1, tokens: {}, sections: {} });
  }
  assert.equal(JSON.stringify(saved), before);
  assert.equal(renderableStallThemeConfig(saved, "stall-pro"), saved);
});

test("other themes are left alone", () => {
  for (const theme_code of ["mochi-cat", "static-fm", "core"]) {
    const config = { ...saved, theme_code };
    assert.equal(renderableStallThemeConfig(config, "stall-basic"), config);
  }
});
