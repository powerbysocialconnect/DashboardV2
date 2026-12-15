import test from "node:test";
import assert from "node:assert/strict";
import {
  FONT_PAIRINGS,
  cleanTextStyle,
  contrastRatio,
  pairingFontsHref,
  textStyleScope,
} from "@/lib/pages/style/textStyle";
import { PRESETS, availablePresets, buildPreset } from "@/lib/pages/presets";
import { PART_DEFS } from "@/lib/pages/parts";
import { validateOwnerParts, partKind } from "@/lib/pages/ownerPageContent";
import { validateContentJson } from "@/lib/pages/schemas";

/* ---------- Text fonts and colours ---------- */

test("six font pairings, all free-to-use OFL families with unique ids", () => {
  assert.equal(FONT_PAIRINGS.length, 6);
  assert.equal(new Set(FONT_PAIRINGS.map((p) => p.id)).size, 6);
  for (const p of FONT_PAIRINGS) assert.equal(p.licence, "SIL Open Font License 1.1");
});

test("cleanTextStyle keeps only known names and drops CSS or HTML", () => {
  assert.deepEqual(cleanTextStyle({ fonts: "classic", heading: "accent", body: "muted" }), {
    fonts: "classic",
    heading: "accent",
    body: "muted",
  });
  assert.equal(cleanTextStyle({ fonts: "Comic Sans", heading: "#ff0000", body: "red;}body{display:none" }), undefined);
  assert.deepEqual(cleanTextStyle({ heading: "text", extra: "<script>", fonts: "" }), { heading: "text" });
  assert.equal(cleanTextStyle("classic"), undefined);
  assert.equal(cleanTextStyle(["classic"]), undefined);
  assert.equal(cleanTextStyle(null), undefined);
});

test("no style means no wrapper, so old parts render exactly the same", () => {
  assert.equal(textStyleScope(undefined), null);
  assert.equal(textStyleScope({}), null);
  assert.equal(textStyleScope({ fonts: "nope" }), null);
});

test("style scope uses theme variables and fixed font names only", () => {
  const s = textStyleScope({ fonts: "modern", heading: "accent", body: "muted" })!;
  assert.equal(s.vars["--pcs-heading"], "var(--pc-accent)");
  assert.equal(s.vars["--pcs-body"], "var(--pc-muted)");
  assert.equal(s.vars["--pc-font-heading"], "'Space Grotesk', sans-serif");
  assert.equal(s.attrs["data-pc-ts-fonts"], "modern");
  assert.match(s.fontsHref!, /^https:\/\/fonts\.googleapis\.com\/css2\?family=Space\+Grotesk:wght@400;700&family=Inter:wght@400;700&display=swap$/);
});

test("on a part with its own background, colours step aside and fonts stay", () => {
  const s = textStyleScope({ fonts: "bold", heading: "accent" }, { colours: false })!;
  assert.equal(s.vars["--pcs-heading"], undefined);
  assert.equal(s.attrs["data-pc-ts-heading"], undefined);
  assert.equal(s.attrs["data-pc-ts-fonts"], "bold");
  assert.equal(textStyleScope({ heading: "accent" }, { colours: false }), null);
});

test("font links are built from the fixed list (no italic axis for families without one)", () => {
  for (const p of FONT_PAIRINGS) {
    const href = pairingFontsHref(p);
    assert.ok(href.startsWith("https://fonts.googleapis.com/css2?family="));
    assert.ok(!href.includes("ital"));
  }
});

test("contrast ratio follows WCAG", () => {
  assert.equal(Math.round(contrastRatio("#000000", "#ffffff")! * 10) / 10, 21);
  assert.equal(contrastRatio("#fff", "#fff"), 1);
  assert.ok(contrastRatio("#9CA3AF", "#FFFFFF")! < 4.5);
  assert.equal(contrastRatio("var(--x)", "#fff"), null);
});

test("saving a page cleans text_style and drops a bad one", () => {
  const res = validateOwnerParts([
    { id: "a1", type: "text", content: "", text_style: { fonts: "elegant", heading: "url(x)", body: "text" } },
    { id: "a2", type: "text", content: "", text_style: { heading: "expression(alert(1))" } },
    { id: "a3", type: "text", content: "" },
  ]);
  assert.equal(res.ok, true);
  if (!res.ok) return;
  const [a, b, c] = res.parts as any[];
  assert.deepEqual(a.text_style, { fonts: "elegant", body: "text" });
  assert.equal("text_style" in b, false);
  assert.equal("text_style" in c, false);
});

test("each part's clean() keeps a valid text_style and drops junk", () => {
  for (const kind of ["title", "text", "image", "button"] as const) {
    const def = PART_DEFS.find((d) => d.kind === kind)!;
    const base = def.defaults("p1") as any;
    const kept = def.clean({ ...base, text_style: { fonts: "soft" } }) as any;
    assert.deepEqual(kept.text_style, { fonts: "soft" }, kind);
    const dropped = def.clean({ ...base, text_style: { fonts: "x" } }) as any;
    assert.equal("text_style" in dropped, false, kind);
  }
});

/* ---------- Ready-made sections ---------- */

test("presets: 8 defined, unique ids, plain names and hints", () => {
  assert.equal(PRESETS.length, 8);
  assert.equal(new Set(PRESETS.map((p) => p.id)).size, 8);
  for (const p of PRESETS) {
    assert.ok(p.name.length > 0 && p.hint.length > 0);
    assert.ok(p.parts.length > 0);
  }
});

test("presets for parts not built yet stay hidden", () => {
  const titleOnly = PART_DEFS.filter((d) => d.kind === "title");
  assert.deepEqual(availablePresets(titleOnly), []);
  const ids = availablePresets().map((p) => p.id);
  // With the current registry: title, text, image, button and space are in.
  for (const id of ["hero", "about", "cta", "newsletter"]) assert.ok(ids.includes(id), id);
  for (const p of availablePresets()) assert.ok(p.parts.every((pp) => PART_DEFS.some((d) => d.kind === pp.kind)));
  const faq = PRESETS.find((p) => p.id === "faq")!;
  assert.equal(buildPreset(faq, titleOnly), null);
});

test("every available preset builds parts that save, with no words and fresh ids", () => {
  let n = 0;
  const newId = () => `sec_test_${++n}`;
  for (const preset of availablePresets()) {
    const parts = buildPreset(preset, PART_DEFS, newId)!;
    assert.equal(parts.length, preset.parts.length, preset.id);
    assert.equal(validateContentJson(parts), true, preset.id);
    const saved = validateOwnerParts(JSON.parse(JSON.stringify(parts)));
    assert.equal(saved.ok, true, preset.id);
    for (const part of parts as any[]) {
      assert.ok(String(part.id).startsWith("sec_test_"));
      assert.notEqual(partKind(part), "other");
      // No sample words reach the page: every text field starts empty.
      for (const key of ["title_text", "title_label", "title_subtitle", "heading", "content", "cta_heading", "cta_description", "cta_button_text", "cta_button_url", "image_url"]) {
        if (key in part) assert.equal(part[key], "", `${preset.id}.${key}`);
      }
    }
  }
});

test("preset titles are section headings (H2), never a second H1", () => {
  for (const preset of availablePresets()) {
    for (const part of buildPreset(preset)! as any[]) {
      if (part.type === "title") assert.equal(part.title_level, "h2", preset.id);
    }
  }
});

test("preset settings go through the part's clean(): unknown keys and bad values are dropped", () => {
  const evil = {
    id: "evil",
    name: "x",
    hint: "x",
    icon: PRESETS[0].icon,
    sketch: "hero" as const,
    parts: [{ kind: "title", set: { title_size: "huge", style: "color:red", onclick: "x", id: "fixed", type: "hero" } }],
  };
  const [part] = buildPreset(evil, PART_DEFS, () => "sec_safe") as any[];
  assert.equal(part.id, "sec_safe");
  assert.equal(part.type, "title");
  assert.equal(part.title_size, "l");
  assert.equal("style" in part, false);
  assert.equal("onclick" in part, false);
});

test("hero preset sets the big title and an outline button with an arrow", () => {
  const hero = PRESETS.find((p) => p.id === "hero")!;
  const [title, button] = buildPreset(hero)! as any[];
  assert.equal(title.title_size, "xl");
  assert.equal(title.title_align, "center");
  assert.equal(button.type, "cta_banner");
  assert.equal(button.cta_button_style, "outline");
  assert.equal(button.cta_button_arrow, true);
});
