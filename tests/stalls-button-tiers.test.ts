import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { REPLAY_RACK_PRESET } from "@/themes/replay-rack/definition";
import { createStallThemeDefinition } from "@/components/themes/stall-kit/StallThemeDefinition";
import { applyStallPlanToConfig, resolveStallLook } from "@/lib/stalls/look";
import { stallTokensForPlan } from "@/lib/stalls/editor";
import { stallButtonTierRefusal } from "@/lib/themes/themeConfigService";
import { STALL_PLAN_LIMITS } from "@/lib/stalls/plans";
import {
  STALL_BUTTON_STYLE_VALUES,
  findStallButtonViolation,
  stallOptionAccess,
} from "@/lib/stalls/buttonTiers";

const theme = createStallThemeDefinition(REPLAY_RACK_PRESET);
const FREE = ["pill", "rounded", "soft"];
const PLUS_ONLY = ["outline", "square", "hard-shadow", "text"];
const keep = (tokens: Record<string, unknown>, plan: string) =>
  applyStallPlanToConfig(theme, { tokens, sections: {} }, plan).tokens;

test("the plan table: Basic three free presets, Plus all styles, Pro adds Mochi Cat", () => {
  assert.deepEqual([...STALL_PLAN_LIMITS.basic.allowedButtonStyles], FREE);
  assert.deepEqual([...STALL_PLAN_LIMITS.plus.allowedButtonStyles], [...STALL_BUTTON_STYLE_VALUES]);
  assert.deepEqual([...STALL_PLAN_LIMITS.pro.allowedButtonStyles], [...STALL_BUTTON_STYLE_VALUES]);
  assert.deepEqual([...STALL_PLAN_LIMITS.basic.allowedButtonPacks], ["none"]);
  assert.deepEqual([...STALL_PLAN_LIMITS.plus.allowedButtonPacks], ["none"]);
  assert.deepEqual([...STALL_PLAN_LIMITS.pro.allowedButtonPacks], ["none", "mochi-cat"]);
  assert.deepEqual([...STALL_PLAN_LIMITS.basic.allowedSocialShapes], ["circle", "square"]);
  assert.equal(STALL_PLAN_LIMITS.plus.allowedSocialShapes.length, 4);
});

test("the picker table says what is locked and which upgrade unlocks it", () => {
  assert.deepEqual(stallOptionAccess("basic", "buttonStyle", "pill"), { allowed: true, requiredTier: "basic", upgradeLabel: null });
  assert.equal(stallOptionAccess("basic", "buttonStyle", "outline").upgradeLabel, "Upgrade to Plus");
  assert.equal(stallOptionAccess("plus", "buttonStyle", "outline").allowed, true);
  assert.equal(stallOptionAccess("plus", "buttonPack", "mochi-cat").upgradeLabel, "Upgrade to Pro");
  assert.equal(stallOptionAccess("pro", "buttonPack", "mochi-cat").allowed, true);
  assert.equal(stallOptionAccess("basic", "socialShape", "plain").upgradeLabel, "Upgrade to Plus");
  assert.equal(stallOptionAccess("pro", "buttonStyle", "banana").allowed, false);
});

test("Basic keeps its three free presets and loses everything else", () => {
  for (const style of FREE) assert.equal(keep({ buttonStyle: style }, "stall-basic").buttonStyle, style);
  // Replay Rack's own button is a paid style, so a refused style falls back to the free pill.
  for (const style of PLUS_ONLY.filter((x) => x !== "hard-shadow")) assert.equal(keep({ buttonStyle: style }, "stall-basic").buttonStyle, undefined, style);
  assert.equal(keep({ buttonStyle: "hard-shadow" }, "stall-basic").buttonStyle, "hard-shadow", "the theme's own default is never rewritten");
  assert.equal(keep({ buttonPack: "mochi-cat" }, "stall-basic").buttonPack, undefined);
});

test("Plus keeps every style but not the Mochi Cat pack", () => {
  for (const style of STALL_BUTTON_STYLE_VALUES) assert.equal(keep({ buttonStyle: style }, "stall-plus").buttonStyle, style);
  assert.equal(keep({ buttonPack: "mochi-cat" }, "stall-plus").buttonPack, undefined);
});

test("Pro keeps every style and the Mochi Cat pack", () => {
  for (const style of STALL_BUTTON_STYLE_VALUES) assert.equal(keep({ buttonStyle: style }, "stall-pro").buttonStyle, style);
  assert.equal(keep({ buttonPack: "mochi-cat" }, "stall-pro").buttonPack, "mochi-cat");
});

test("a downgrade drops the paid style and shows the theme's own button", () => {
  const proLook = { buttonStyle: "outline", buttonPack: "mochi-cat" };
  const asPro = resolveStallLook(theme, keep(proLook, "stall-pro"));
  assert.equal(asPro.buttonStyle, "outline");
  assert.equal(asPro.attrs["data-stall-btn-pack"], "mochi-cat");
  const asPlus = resolveStallLook(theme, keep(proLook, "stall-plus"));
  assert.equal(asPlus.buttonStyle, "outline");
  assert.equal(asPlus.attrs["data-stall-btn-pack"], undefined);
  const asBasic = resolveStallLook(theme, keep(proLook, "stall-basic"));
  assert.equal(asBasic.buttonStyle, "hard-shadow");
  assert.equal(asBasic.buttonPack, "none");
  assert.equal(asBasic.attrs["data-stall-btn-pack"], undefined);
});

test("the editor opens the button picker on Basic and lists what stays locked", () => {
  const tokens = theme.editableTokens ?? [];
  const basic = stallTokensForPlan(tokens, "stall-basic");
  assert.ok(basic.tokens.some((t) => t.key === "buttonStyle"));
  assert.ok(!basic.tokens.some((t) => t.key === "buttonPack"));
  assert.ok(!basic.locked.some((l) => /button pack/i.test(l.label)), "the picker shows the locked packs, not a second list");
  assert.equal(stallTokensForPlan(tokens, "stall-pro").locked.length, 0);
});

test("a request for a style the plan does not include is refused, with the plan that unlocks it", () => {
  const store = (plan: string) => ({ current_plan_name: plan, lane: "stalls" } as Parameters<typeof stallButtonTierRefusal>[0]);
  const basic = stallButtonTierRefusal(store("stall-basic"), theme, { buttonStyle: "outline" });
  assert.equal(basic?.status, 403);
  assert.equal(basic?.requiredPlan, "Stall Plus");
  assert.match(basic?.error ?? "", /Stall Plus/);
  const plus = stallButtonTierRefusal(store("stall-plus"), theme, { buttonPack: "mochi-cat" });
  assert.equal(plus?.requiredPlan, "Stall Pro");
  assert.equal(stallButtonTierRefusal(store("stall-basic"), theme, { buttonStyle: "pill" }), null);
  assert.equal(stallButtonTierRefusal(store("stall-plus"), theme, { buttonStyle: "outline" }), null);
  assert.equal(stallButtonTierRefusal(store("stall-pro"), theme, { buttonPack: "mochi-cat" }), null);
  assert.equal(stallButtonTierRefusal(store("stall-basic"), theme, { buttonStyle: "banana" }), null, "unknown values go to normal validation");
  assert.equal(stallButtonTierRefusal({ current_plan_name: "Starter" }, theme, { buttonStyle: "outline" }), null, "not a stall");
});

test("the theme's own default style is never a refused choice", () => {
  assert.equal(findStallButtonViolation("basic", { buttonStyle: "hard-shadow" }, { buttonStyle: "hard-shadow" }), null);
  assert.ok(findStallButtonViolation("basic", { buttonStyle: "hard-shadow" }, { buttonStyle: "pill" }));
});

test("stall settings refuse a Plus icon shape from a Basic stall and accept it from Plus", async () => {
  const saved: unknown[] = [];
  let plan = "stall-basic";
  const admin = {
    from(table: string) {
      const chain: Record<string, unknown> = {};
      chain.select = () => chain;
      chain.eq = () => chain;
      chain.neq = () => chain;
      chain.order = () => chain;
      chain.update = (patch: unknown) => { saved.push(patch); return chain; };
      chain.single = async () => ({ data: { id: "s1", lane: "stalls", current_plan_name: plan, branding: {}, subdomain: "x" }, error: null });
      chain.maybeSingle = async () => ({ data: null });
      chain.then = (res: (v: unknown) => unknown) => res({ data: table === "stall_social_networks" ? [{ slug: "instagram" }] : [], error: null });
      return chain;
    },
  };
  mock.module("@/lib/themes/themeEditorAccess", {
    namedExports: { assertStoreOwnerOrAdmin: async () => ({ admin, userId: "u1", logSaved: (r: unknown) => r }) },
  });
  const { PATCH } = await import("@/app/api/dashboard/stores/[id]/stall-settings/route");
  const call = (shape: string) =>
    PATCH(
      new NextRequest("http://localhost/api/x", {
        method: "PATCH",
        body: JSON.stringify({ stall_social_config: { shape, items: [{ slug: "instagram", handle: "me" }] } }),
      }),
      { params: Promise.resolve({ id: "s1" }) }
    );
  assert.equal((await call("outline")).status, 403);
  assert.equal(saved.length, 0, "nothing written");
  assert.notEqual((await call("circle")).status, 403);
  plan = "stall-plus";
  assert.notEqual((await call("outline")).status, 403);
});

test("the Mochi Cat pack has real button styles behind its attribute (ears, not a forced radius)", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync("components/themes/stall-kit/stall.css", "utf8");
  assert.match(css, /\[data-stall-btn-pack="mochi-cat"\]\s+\.pc-stall-btn::before/);
});

test("a stall's saved button style is unchanged when its plan allows it", () => {
  for (const [plan, styles] of [["stall-basic", FREE], ["stall-plus", STALL_BUTTON_STYLE_VALUES], ["stall-pro", STALL_BUTTON_STYLE_VALUES]] as const) {
    for (const style of styles) assert.equal(keep({ buttonStyle: style }, plan).buttonStyle, style, `${plan} ${style}`);
  }
  assert.equal(keep({}, "stall-basic").buttonStyle, undefined, "no saved choice stays no choice");
});

test("the Mochi Cat pack leaves the chosen button shape alone", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync("components/themes/stall-kit/stall.css", "utf8");
  const start = css.indexOf("Button pack: Mochi Cat");
  const block = css.slice(start, css.indexOf("Sections & Pinned Item"));
  assert.ok(start > 0);
  assert.doesNotMatch(block, /border-radius\s*:/, "the pack must not force a corner radius");
});
