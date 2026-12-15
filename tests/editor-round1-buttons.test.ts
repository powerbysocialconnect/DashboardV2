import test from "node:test";
import assert from "node:assert/strict";
import { buttonStyleClasses, readButtonStyle } from "@/lib/pages/parts/buttonStyle";
import { buttonPart } from "@/lib/pages/parts/button";
import { partDef } from "@/lib/pages/parts";
import { validateSection, createBlankSection } from "@/lib/pages/schemas";

const ORIGINAL = "inline-flex min-h-[44px] items-center border-2 border-current px-8 py-3 text-[11px] font-bold uppercase tracking-[0.2em] transition-opacity hover:opacity-80";

test("unset button fields keep the original storefront classes", () => {
  assert.equal(buttonStyleClasses({}), ORIGINAL);
  assert.equal(buttonStyleClasses({ cta_button_arrow: true }), ORIGINAL);
});

test("unknown values fall back to the original look", () => {
  const r = readButtonStyle({ cta_button_style: "neon", cta_button_shape: 7, cta_button_size: "xxl" });
  assert.deepEqual(r, { style: "outline", shape: "square", size: "m", arrow: false });
  assert.equal(buttonStyleClasses({ cta_button_style: "neon" }).includes("border-current"), true);
});

test("pill, solid and text link produce distinct classes", () => {
  const pill = buttonStyleClasses({ cta_button_shape: "pill" });
  const solid = buttonStyleClasses({ cta_button_style: "solid" });
  const text = buttonStyleClasses({ cta_button_style: "text", cta_button_shape: "pill" });
  assert.ok(pill.includes("rounded-full"));
  assert.ok(solid.includes("bg-[var(--pc-accent,#141312)]"));
  assert.ok(solid.includes("text-[var(--pc-accent-text,#ffffff)]"));
  assert.ok(!solid.includes("bg-current"));
  assert.ok(text.includes("border-transparent"));
  assert.ok(text.includes("rounded-none"), "text links have no corners");
});

test("sizes change padding and keep a 44px tap target", () => {
  assert.ok(buttonStyleClasses({ cta_button_size: "s" }).includes("px-5"));
  assert.ok(buttonStyleClasses({ cta_button_size: "l" }).includes("px-10"));
  for (const s of ["s", "m", "l"]) assert.ok(buttonStyleClasses({ cta_button_size: s }).includes("min-h-[44px]"));
});

test("clean keeps button style fields only when the part already has them", () => {
  const plain = buttonPart.clean({ id: "a", type: "cta_banner", cta_button_text: "Go" }) as unknown as Record<string, unknown>;
  assert.equal("cta_button_style" in plain, false);
  const styled = buttonPart.clean({ id: "a", type: "cta_banner", cta_button_style: "solid", cta_button_shape: "bogus", cta_button_size: "l", cta_button_arrow: true }) as unknown as Record<string, unknown>;
  assert.deepEqual(
    [styled.cta_button_style, styled.cta_button_shape, styled.cta_button_size, styled.cta_button_arrow],
    ["solid", "square", "l", true],
  );
});

test("a styled button validates as a section", () => {
  const part = { ...createBlankSection("cta_banner"), cta_button_text: "Go", cta_button_style: "pill" } as unknown as Record<string, unknown>;
  assert.equal(validateSection(part as never), true);
  assert.equal(partDef("button").kind, "button");
});
