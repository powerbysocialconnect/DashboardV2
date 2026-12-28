import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { STARTER_COPY, starterLabelsFor } from "@/lib/themes/starterCopy";
import { lacelleTheme } from "@/themes/lacelle/definition";
import { onyxRowTheme } from "@/themes/onyx-row/definition";

/** Every page address a theme's own footer links to. */
const pageLinks = (theme: unknown) =>
  [...new Set([...JSON.stringify(theme).matchAll(/"(?:url|link)":"(\/[a-z-]+)"/g)].map((m) => m[1]))].filter((p) => p !== "/blog");

describe("a fresh hair store shows every demo section", () => {
  for (const theme of [lacelleTheme, onyxRowTheme]) {
    it(`${theme.code}: every page its footer links to is published when the theme is applied`, () => {
      const { labels, publish } = starterLabelsFor(theme);
      assert.equal(publish, true);
      const slugs = labels.map((label) => `/${STARTER_COPY[label].slug}`);
      const links = pageLinks(theme);
      assert.ok(links.includes("/contact") && links.includes("/return-policy"));
      assert.deepEqual(links.filter((l) => !slugs.includes(l)), []);
    });
  }

  it("lacelle: questions and the black strip stay on a live store, without the sample offer", () => {
    // Every field anywhere in the theme, so the check does not depend on where a section sits.
    const fields: any[] = [];
    const walk = (node: any) => {
      if (!node || typeof node !== "object") return;
      if (typeof node.key === "string" && "defaultValue" in node) fields.push(node);
      Object.values(node).forEach(walk);
    };
    walk(lacelleTheme);
    const faq = fields.find((f) => /human hair/i.test(JSON.stringify(f.defaultValue)));
    assert.equal(Boolean(faq.isDemo), false);
    assert.equal(faq.defaultValue.length, 4);
    const strip = fields.find((f) => f.key === "text" && typeof f.defaultValue === "string" && /new collection/i.test(f.defaultValue));
    assert.ok(strip, "lacelle marquee strip uses ready-to-keep neutral default");
    assert.doesNotMatch(strip.defaultValue, /free delivery/i);
  });
});
