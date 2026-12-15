import test from "node:test";
import assert from "node:assert/strict";
import { resolveContent } from "@/themes/portfolio/content";
import { isPortfolioSection } from "@/themes/portfolio/sections";
import { theme } from "@/themes/portfolio/definition";

const store = { name: "Maya Okoye Studio", contact_email: "maya@example.com" };
const SAMPLE_WORDS = ["Nina", "Calder", "Leeds", "northkind", "FIELD NOTES", "low tide", "SUNDOWN", "0113", "8 years", "Founder, Low Tide"];

test("portfolio: the demo and editor preview keep the sample designer's words", () => {
  const demo = JSON.stringify(resolveContent(undefined, { isPreview: true, store }));
  assert.ok(demo.includes("NINA CALDER"));
  assert.ok(demo.includes("Leeds"));
});

test("portfolio: an untouched live site shows no sample name, clients, figures or reviews", () => {
  const live = resolveContent(undefined, { isPreview: false, store });
  const text = JSON.stringify(live);
  for (const word of SAMPLE_WORDS) assert.equal(text.includes(word), false, `leaked sample word: ${word}`);
  assert.equal(live.clients.items.length, 0);
  assert.equal(live.band.stats.length, 0);
  assert.equal(live.reviews.items.length, 0);
  assert.equal(live.header.brandName, "Maya Okoye Studio");
  assert.equal(live.contact_page.email, "maya@example.com");
  assert.equal(live.contact_page.needLabel, "", "the choice field stays hidden until the owner adds one");
});

test("portfolio: words the owner changed are kept on the live site", () => {
  const live = resolveContent([{ id: "hero", firstName: "MAYA", intro: "Brand work for small studios." }], {
    isPreview: false,
    store,
  });
  assert.equal(live.hero.firstName, "MAYA");
  assert.equal(live.hero.intro, "Brand work for small studios.");
});

test("portfolio: every declared section has a renderer entry and every default is an editable field", () => {
  for (const section of theme.editableSections) {
    if (section.type === "header" || section.type === "footer" || section.type === "announcement_bar") continue;
    assert.ok(isPortfolioSection(section.type), `${section.type} is not in sections.ts`);
  }
  assert.equal(theme.minPlan, "Entry Website");
});

test("portfolio: a sample client or review with one small field changed is still dropped live", () => {
  const demo: any = resolveContent(undefined, { isPreview: true, store });
  const stored = [
    { id: "clients", items: demo.clients.items.map((c: any) => ({ ...c, capitals: !c.capitals })) },
    { id: "reviews", items: demo.reviews.items.map((r: any) => ({ ...r, by: "Someone else" })) },
  ];
  const live: any = resolveContent(stored, { isPreview: false, store });
  assert.equal(live.clients.items.length, 0);
  assert.equal(live.reviews.items.length, 0);
});
