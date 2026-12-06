import test from "node:test";
import assert from "node:assert/strict";
import { resolveCoreActiveSections } from "../themes/core/Layout";
import { resolveGlowingActiveSections } from "../themes/glowing/Layout";
import { getSiteStarterLayout, sanitizeSitePageContent } from "../lib/themes/siteStarterLayout";

test("1. Core store with a saved hero in homepage_layout renders no hero", () => {
  const active = resolveCoreActiveSections({
    store: { name: "Driptonia", subdomain: "driptonia" } as any,
    isSiteMode: false,
    sections: [
      { id: "site-hero", type: "hero", enabled: true, heading: "Old Hero" } as any,
      { id: "featured", type: "featured_products", enabled: true } as any,
    ],
  });
  assert.equal(active.some((s: any) => s.type === "hero"), false);
  assert.deepEqual(
    active.map((s: any) => s.type),
    ["featured_products"]
  );
});

test("2. Website-plan store with an empty layout renders intro, about, features, and contact with no hero", () => {
  const active = resolveCoreActiveSections({
    store: { name: "Studio North", subdomain: "studio-north" } as any,
    isSiteMode: true,
    sections: [],
  });
  assert.equal(active.some((s: any) => s.type === "hero"), false);
  assert.deepEqual(
    active.map((s: any) => s.type),
    ["rich_text", "rich_text", "service_features", "contact_form"]
  );
  assert.equal((active[0] as any).id, "site-intro");
  assert.equal((active[0] as any).heading, "Studio North");
  assert.equal((active[0] as any).content, "Welcome to Studio North");
});

test("3. Shop store with an empty layout renders featured products", () => {
  const active = resolveCoreActiveSections({
    store: { name: "Driptonia", subdomain: "driptonia" } as any,
    isSiteMode: false,
    sections: [],
  });
  assert.deepEqual(
    active.map((s: any) => s.type),
    ["featured_products"]
  );
});

test("4. Old saved heroHeading content still shows as the intro heading", () => {
  const sanitized = sanitizeSitePageContent(
    { heroHeading: "Legacy Banner Title", heroSubheading: "Legacy Subtitle" },
    { name: "Studio North" }
  );
  assert.equal(sanitized.introHeading, "Legacy Banner Title");
  assert.equal(sanitized.introText, "Legacy Subtitle");

  const layout = getSiteStarterLayout(
    { name: "Studio North" },
    { heroHeading: "Legacy Banner Title", heroSubheading: "Legacy Subtitle" }
  );
  assert.equal((layout[0] as any).type, "rich_text");
  assert.equal((layout[0] as any).heading, "Legacy Banner Title");
  assert.equal((layout[0] as any).content, "Legacy Subtitle");
});

test("5. Glowing store with a hero still renders it", () => {
  const active = resolveGlowingActiveSections({
    store: { name: "Glow Co", subdomain: "glow-co" } as any,
    isSiteMode: false,
    sections: [
      { id: "hero", type: "hero", enabled: true, variant: "split", heading: "Glow" } as any,
      { id: "featured", type: "featured_products", enabled: true } as any,
    ],
  });
  assert.deepEqual(
    active.map((s: any) => s.type),
    ["hero", "featured_products"]
  );
});
