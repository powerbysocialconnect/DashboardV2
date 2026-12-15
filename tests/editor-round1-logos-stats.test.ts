import test from "node:test";
import assert from "node:assert/strict";
import { ALLOWED_SECTION_TYPES, createBlankSection, validateSection } from "@/lib/pages/schemas";
import { newPart, pagePlainText, partKind, validateOwnerParts } from "@/lib/pages/ownerPageContent";
import { PART_ADDERS, PART_DEFS, partDef } from "@/lib/pages/parts";
import { filledLogoItems, LOGO_STRIP_MAX, logoStripPart, readLogoStrip } from "@/lib/pages/parts/logo_strip";
import {
  filledNumberItems,
  formatCountUpValue,
  NUMBERS_BAR_MAX,
  numbersBarPart,
  parseNumberForCountUp,
  readNumbersBar,
} from "@/lib/pages/parts/numbers_bar";

test("logo_strip and numbers_bar are registered in schemas, parts, and ownerPageContent", () => {
  assert.ok(ALLOWED_SECTION_TYPES.includes("logo_strip"));
  assert.ok(ALLOWED_SECTION_TYPES.includes("numbers_bar"));
  assert.ok(PART_DEFS.some((d) => d.kind === "logo_strip"));
  assert.ok(PART_DEFS.some((d) => d.kind === "numbers_bar"));
  assert.ok(PART_ADDERS.some((a) => a.id === "logo_strip"));
  assert.ok(PART_ADDERS.some((a) => a.id === "numbers_bar"));
  assert.equal(partDef("logo_strip").sectionType, "logo_strip");
  assert.equal(partDef("numbers_bar").sectionType, "numbers_bar");

  const blankLogo = createBlankSection("logo_strip");
  const blankNum = createBlankSection("numbers_bar");
  assert.equal(validateSection(blankLogo), true);
  assert.equal(validateSection(blankNum), true);
  assert.equal(partKind(blankLogo), "logo_strip");
  assert.equal(partKind(blankNum), "numbers_bar");
});

test("newPart defaults start empty so live stores hide unconfigured blocks", () => {
  const logoPart = newPart("logo_strip");
  assert.equal(validateSection(logoPart), true);
  assert.equal(validateOwnerParts([logoPart]).ok, true);
  const logoData = readLogoStrip(logoPart as unknown as Record<string, unknown>);
  assert.equal(logoData.logos.length, 2);
  assert.equal(filledLogoItems(logoData.logos).length, 0);

  const numPart = newPart("numbers_bar");
  assert.equal(validateSection(numPart), true);
  assert.equal(validateOwnerParts([numPart]).ok, true);
  const numData = readNumbersBar(numPart as unknown as Record<string, unknown>);
  assert.equal(numData.items.length, 3);
  assert.equal(filledNumberItems(numData.items).length, 0);
});

test("logoStripPart.clean sanitises image URLs, links, layout, caps count, and keeps look", () => {
  const manyLogos = Array.from({ length: 12 }, (_, i) => ({
    id: `l${i}`,
    name: `Brand ${i}`,
    image_url: i === 0 ? "javascript:alert(1)" : i === 1 ? "/uploads/logo.png" : "https://cdn.example.com/a.svg",
    link: i === 0 ? "javascript:evil()" : "https://example.com",
  }));

  const cleaned = logoStripPart.clean({
    id: "sec_1",
    logo_label: "As seen in",
    logo_layout: "marquee_invalid",
    logo_grayscale: 1,
    logos: manyLogos,
    look: { background: "none", spaceAbove: "m", spaceBelow: "l", evil: "drop" },
  }) as unknown as Record<string, any>;

  assert.equal(cleaned.logo_layout, "row");
  assert.equal(cleaned.logo_grayscale, true);
  assert.equal(cleaned.logos.length, LOGO_STRIP_MAX);
  assert.equal(cleaned.logos[0].image_url, "");
  assert.equal(cleaned.logos[0].link, "");
  assert.equal(cleaned.logos[1].image_url, "/uploads/logo.png");
  assert.equal(cleaned.logos[1].link, "https://example.com");
  assert.deepEqual(cleaned.look, { background: "none", spaceAbove: "m", spaceBelow: "l" });
});

test("numbersBarPart.clean caps items and text lengths, and keeps look", () => {
  const manyItems = Array.from({ length: 7 }, (_, i) => ({
    id: `n${i}`,
    value: "x".repeat(40),
    label: "y".repeat(80),
  }));

  const cleaned = numbersBarPart.clean({
    id: "sec_2",
    numbers_count_up: false,
    numbers: manyItems,
    look: { spaceAbove: "s" },
  }) as unknown as Record<string, any>;

  assert.equal(cleaned.numbers_count_up, false);
  assert.equal(cleaned.numbers.length, NUMBERS_BAR_MAX);
  assert.equal(cleaned.numbers[0].value.length, 24);
  assert.equal(cleaned.numbers[0].label.length, 60);
  assert.deepEqual(cleaned.look, { spaceAbove: "s" });
});

test("parseNumberForCountUp and formatCountUpValue handle stats and non-numeric strings", () => {
  const p1 = parseNumberForCountUp("15,000+");
  assert.ok(p1);
  assert.equal(formatCountUpValue(p1, 0.5), "7,500+");
  assert.equal(formatCountUpValue(p1, 1), "15,000+");

  const p2 = parseNumberForCountUp("4.9/5");
  assert.ok(p2);
  assert.equal(formatCountUpValue(p2, 1), "4.9/5");

  const p3 = parseNumberForCountUp("£250k");
  assert.ok(p3);
  assert.equal(formatCountUpValue(p3, 1), "£250k");

  assert.equal(parseNumberForCountUp("Fast dispatch"), null);
});

test("pagePlainText includes logo strip and numbers bar text for search", () => {
  const text = pagePlainText([
    {
      id: "sec_l",
      type: "logo_strip",
      logo_label: "Selected clients",
      logos: [{ id: "1", name: "Northform", image_url: "", link: "" }],
    } as any,
    {
      id: "sec_n",
      type: "numbers_bar",
      numbers: [{ id: "1", value: "8 years", label: "In business" }],
    } as any,
  ]);
  assert.match(text, /Selected clients/);
  assert.match(text, /Northform/);
  assert.match(text, /8 years/);
  assert.match(text, /In business/);
});
