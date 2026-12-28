/**
 * No live site offers a made-up way to reach the owner: no .example email, no 01632 number, no demo street address.
 * The demo and the editor keep showing them, and an owner's own details always win.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { applyLiveHonestWords } from "../lib/themes/liveHonestWords";
import { buildDefaultThemeConfig } from "../lib/themes/resolveThemeConfig";
import { getAllThemes, getThemeByCode } from "../lib/themes/registry";
import { loadThemeDemoPayload } from "../lib/themes/seedDemoContent";
import { seededStore } from "./helpers-seed-db";
import { hasSaleLink, isSampleSaleLink, liveSaleLinks } from "../lib/menus/saleLinks";
import { resolveContent as fold } from "../themes/fold/content";
import { resolveContent as groundwork } from "../themes/groundwork/content";
import { resolveContent as painter } from "../themes/painter/content";
import { resolveContent as plumber } from "../themes/plumber/content";

type Ctx = { isPreview: boolean; store: Record<string, unknown> };
const WEBSITES: Record<string, (stored: any, ctx: any) => any> = { fold, groundwork, painter, plumber };
const themes = getAllThemes().filter((t) => t.code !== "la-famous-boutique" && t.code !== "shop-base");

const MADE_UP: Array<[string, RegExp]> = [
  ["email", /[^\s@"]+@[a-z0-9.-]*\bexample\b(?!\.)/i],
  ["phone number", /(?:\+44\s?\(?0?\)?\s?|\b0)1632[\s\d-]{5,}/],
  ["street address", /\b\d{1,4}[a-z]?,?\s+(?:[A-Z][\w'-]+\s+){1,3}(?:Street|St|Road|Rd|Lane|Avenue|Ave|Fold|Yard|Row|Square|Place|Close|Way|Mews|Court|Drive|Terrace|Quay|Arcade|Parade|Wharf|Gardens|Hill|Works)\b/],
  ["postcode", /\b[A-Z]{1,2}\d[A-Z\d]? \d[A-Z]{2}\b/],
  ["note to the owner", /\bsample (?:line|text)\b/i],
];
/** Everything visitors can read or click. */
function madeUp(value: unknown, path = ""): string[] {
  if (typeof value === "string") return MADE_UP.filter(([, re]) => re.test(value)).map(([kind]) => `${path}: ${kind} in "${value.slice(0, 80)}"`);
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, v]) => madeUp(v, path ? `${path}.${key}` : key));
}

const shown = (code: string, sections: any, isPreview: boolean, store: Ctx["store"] = { name: "Oak Studio" }) =>
  WEBSITES[code]
    ? WEBSITES[code](sections, { isPreview, store })
    : applyLiveHonestWords({ themeCode: code, sections, settings: {}, isPreview } as any);
/** The sections a new site saves, and the same sections with nothing typed in them. */
const bare = (code: string): any[] => getThemeByCode(code)!.editableSections.map(({ id, type }) => ({ id, type }));
const defaults = (code: string): any[] => {
  const all = buildDefaultThemeConfig(getThemeByCode(code)!).sections;
  return bare(code).map((section) => ({ ...section, ...all[section.id] }));
};

test("every theme: a live site with untouched samples shows no made-up contact detail", async () => {
  const found: string[] = [];
  for (const { code } of themes) {
    const saved = defaults(code);
    found.push(...madeUp(shown(code, saved, false)).map((line) => `${code} ${line}`));
    found.push(...madeUp(shown(code, bare(code), false)).map((line) => `${code}, nothing saved: ${line}`));
    const { productPage, cartDrawer } = getThemeByCode(code) as any;
    found.push(...madeUp({ productPage, cartDrawer }).map((line) => `${code} ${line}`));
    const { themeCode: _code, ...seeded } = ((await loadThemeDemoPayload(code)) ?? {}) as Record<string, unknown>;
    found.push(...madeUp(seeded).map((line) => `${code}, items and pages: ${line}`));
  }
  assert.ok(themes.length >= 35, `${themes.length} themes`);
  assert.deepEqual(found, []);
});

test("the demo and the editor keep showing the samples", () => {
  const kinds = (code: string) => madeUp(shown(code, defaults(code), true)).join("\n");
  assert.match(kinds("pegandgable"), /email/);
  assert.match(kinds("lucintric"), /email/);
  assert.match(kinds("groundwork"), /email/);
  assert.match(kinds("plumber"), /phone number/);
  assert.match(kinds("fold"), /street address/);
});

test("an owner's own details show, and an emptied field stays empty", () => {
  const own = { email: "hello@oaklane.test", phone: "020 7123 4567", address: "8 Mill Road, York" };
  for (const code of ["pegandgable", "lucintric"]) {
    const footer = (more: object) =>
      (shown(code, defaults(code).map((s: any) => (s.type === "footer" ? { ...s, ...more } : s)), false) as any).sections.find((s: any) => s.type === "footer");
    const mine = footer(own);
    assert.deepEqual([mine.email, mine.phone, mine.address], Object.values(own), code);
    const emptied = footer({ email: "", phone: "", address: "" });
    assert.deepEqual([emptied.email, emptied.phone, emptied.address], ["", "", ""], code);
  }
  const contact = (typed: object, store = {}) =>
    shown("groundwork", [{ id: "contact_page", type: "contact_page", ...typed }], false, { name: "Oak Studio", ...store }).contact_page;
  assert.equal(contact({}, { contact_email: own.email }).email, own.email);
  assert.deepEqual([contact(own).email, contact(own).phone], [own.email, own.phone]);
  assert.equal(contact({ email: "" }).email, "");
});

test("Plumber: the owner's number replaces the sample one in every untouched line", () => {
  const live = plumber([{ id: "contact_page", type: "contact_page", phoneValue: "0113 555 0100" }], { isPreview: false, store: { name: "Oak Studio" } });
  const demo = plumber(undefined, { isPreview: true, store: { name: "Oak Studio" } });
  let lines = 0;
  for (const [id, section] of Object.entries(demo)) {
    for (const [key, value] of Object.entries(section as object)) {
      if (typeof value !== "string" || !value.includes("01632 960 214")) continue;
      lines++;
      assert.equal(live[id][key], value.replace("01632 960 214", "0113 555 0100"), `${id}.${key}`);
    }
  }
  assert.ok(lines >= 2);
});

test("a sample Sale link only shows while something is really reduced, and then opens those products", () => {
  const rows = [{ label: "All", link: "/collections/all" }, { label: "Sale", link: "/collections/all" }, { label: "Clearance", link: "/collections/clearance" }];
  assert.equal(isSampleSaleLink("Sale", "/collections/all/"), true);
  assert.equal(hasSaleLink(rows), true);
  assert.equal(hasSaleLink([rows[0], rows[2]]), false);
  assert.deepEqual(liveSaleLinks(rows, false), [rows[0], rows[2]]);
  assert.deepEqual(liveSaleLinks(rows, true).map((r) => r.link), ["/collections/all", "/collections/sale", "/collections/clearance"]);
});

test("no theme gives a live store a Sale link that opens every product", async () => {
  const found: string[] = [];
  const look = (code: string, value: any, path = ""): void => {
    if (!value || typeof value !== "object") return;
    const label = value.label ?? value.title ?? value.name;
    const link = value.link ?? value.href ?? value.url;
    if (typeof label === "string" && typeof link === "string" && isSampleSaleLink(label, link)) found.push(`${code} ${path}`);
    for (const [key, v] of Object.entries(value)) look(code, v, `${path}.${key}`);
  };
  for (const { code } of themes) {
    look(code, shown(code, defaults(code), false));
    look(code, (await seededStore(code)).tables);
  }
  // Repvale's footer drops it itself, because only the page knows whether a sale is on (liveSaleLinks).
  assert.deepEqual(found.filter((line) => !/^repvale .*\.shopLinks\./.test(line)), []);
});
