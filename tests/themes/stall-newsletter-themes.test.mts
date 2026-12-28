import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { theme as laFamous } from "../../themes/la-famous-boutique/definition.ts";
import { theme as foilPop } from "../../themes/foil-pop/definition.ts";
import { theme as noir } from "../../themes/noir-editorial/definition.ts";
import { theme as rose } from "../../themes/rose-reverie/definition.ts";
import { theme as bubblegum } from "../../themes/bubblegum-pop/definition.ts";

const read = (p: string) => readFileSync(resolve(process.cwd(), p), "utf8");

// The editable sections La Famous Boutique had before the sign-up box existed (taken from main at f7859e1b).
const LA_FAMOUS_SECTION_IDS_BEFORE = [
  "announcement_bar",
  "header",
  "profile",
  "pinned_item",
  "media_embed",
  "catalog",
  "reviews",
  "share_stall",
  "shop_page",
  "promo_banner",
  "hype_row",
  "collections_edit",
  "hype_row_2",
  "hype_row_3",
  "irl_looks",
  "cart_page",
  "wishlist_page",
  "item_page",
  "footer",
];

test("La Famous Boutique has exactly the editable sections it had before the sign-up box", () => {
  const ids = (laFamous.editableSections ?? []).map((s) => s.id);
  assert.equal(ids.includes("newsletter"), false);
  assert.deepEqual(ids, LA_FAMOUS_SECTION_IDS_BEFORE);
});

test("every stall theme that lists the newsletter section also draws it, and keeps it off by default", () => {
  const drawn: Record<string, string> = {
    "bubblegum-pop": "components/themes/stall-kit/StallHome.tsx",
    "foil-pop": "themes/foil-pop/FoilHome.tsx",
    "noir-editorial": "themes/noir-editorial/NoirEditorialHome.tsx",
    "rose-reverie": "themes/rose-reverie/RoseReverieHome.tsx",
  };
  for (const [code, def] of Object.entries({ "bubblegum-pop": bubblegum, "foil-pop": foilPop, "noir-editorial": noir, "rose-reverie": rose })) {
    const section = (def.editableSections ?? []).find((s) => s.id === "newsletter");
    assert.ok(section, `${code} lists the newsletter section`);
    assert.equal(section!.defaultEnabled, false, `${code} starts with the sign-up box off`);
    const src = read(drawn[code]);
    assert.match(src, /NewsletterSection/, `${code} draws the sign-up box`);
    assert.match(src, /variant: "stall"/, `${code} uses the stall box`);
    assert.match(src, /EditorSectionMarker/, `${code} supports click-to-select`);
    assert.match(src, /sectionStyle\("newsletter"\)/, `${code} applies the owner's section colours`);
  }
});

test("stall themes only draw the sign-up box when the owner has switched it on", () => {
  assert.match(read("themes/foil-pop/FoilHome.tsx"), /id === "newsletter" \? sec\(id\)\.enabled !== true/);
  assert.match(read("themes/noir-editorial/NoirEditorialHome.tsx"), /sec\("newsletter"\)\.enabled === true/);
  assert.match(read("themes/rose-reverie/RoseReverieHome.tsx"), /sec\("newsletter"\)\.enabled === true/);
  assert.match(read("components/themes/stall-kit/StallHome.tsx"), /id === "newsletter" \? sec\(id\)\.enabled === true/);
});

test("Foil Pop lists the sign-up box in its page order so it can be moved", () => {
  assert.match(read("themes/foil-pop/FoilHome.tsx"), /"promo_banner_2", "newsletter", "share_stall"/);
});

test("theme styles for the stall sign-up box exist in each theme's own stylesheet", () => {
  assert.match(read("themes/foil-pop/foil-pop.css"), /\.fp-newsletter/);
  assert.match(read("themes/noir-editorial/noir-editorial.css"), /\.ne-newsletter/);
  assert.match(read("themes/rose-reverie/rose-reverie.css"), /\.rr-newsletter/);
  assert.match(read("components/themes/stall-kit/stall.css"), /\.pc-stall-newsletter/);
});

test("fixed-layout stall themes hide the up/down arrows for the sign-up box; Foil Pop keeps them", () => {
  const find = (def: { editableSections?: Array<{ id: string; reorderable?: boolean }> }) => def.editableSections!.find((s) => s.id === "newsletter")!;
  assert.equal(find(noir).reorderable, false);
  assert.equal(find(rose).reorderable, false);
  assert.notEqual(find(foilPop).reorderable, false);
});
