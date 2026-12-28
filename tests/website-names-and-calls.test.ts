/**
 * New live websites, through the same two steps the real page takes (`applyLiveHonestWords`, then the theme's
 * own `resolveContent`): the footer carries the website's name, an emptied field stays empty, and Plumber
 * only asks people to call when there is a number to call.
 */
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ThemeFrame } from "@/components/themes/shared/ThemeFrame";
import { applyLiveHonestWords } from "@/lib/themes/liveHonestWords";
import { getAllThemes, getThemeByCode } from "@/lib/themes/registry";
import { buildDefaultThemeConfig } from "@/lib/themes/resolveThemeConfig";
import { resolveContent as foldContent } from "@/themes/fold/content";
import { resolveContent as groundworkContent } from "@/themes/groundwork/content";
import { resolveContent as painterContent } from "@/themes/painter/content";
import { resolveContent as plumberContent } from "@/themes/plumber/content";
import { ContentProvider as FoldProvider } from "@/themes/fold/useFold";
import { ContentProvider as GroundworkProvider } from "@/themes/groundwork/usePortfolio";
import { ContentProvider as PainterProvider } from "@/themes/painter/usePainter";
import { ContentProvider as PlumberProvider } from "@/themes/plumber/usePlumber";
import FoldFooter from "@/themes/fold/Footer";
import GroundworkFooter from "@/themes/groundwork/Footer";
import PainterFooter from "@/themes/painter/Footer";
import PlumberFooter from "@/themes/plumber/Footer";
import PlumberHome from "@/themes/plumber/HomePage";
import { ContactCard } from "@/themes/fold/parts";

type Any = Record<string, any>;
const NAME = "Oak & Elm Studio";
const YEAR = new Date().getFullYear();

/** `name` is the field that holds the footer name; Groundwork's footer has no copyright line, also not in its demo. */
const SITES: Record<string, { resolve: any; Provider: any; Footer: any; name: [string, string]; copyright?: string }> = {
  fold: { resolve: foldContent, Provider: FoldProvider, Footer: FoldFooter, name: ["footer", "brandName"], copyright: "copyrightText" },
  groundwork: { resolve: groundworkContent, Provider: GroundworkProvider, Footer: GroundworkFooter, name: ["header", "brandName"] },
  painter: { resolve: painterContent, Provider: PainterProvider, Footer: PainterFooter, name: ["header", "brandName"], copyright: "copyright" },
  plumber: { resolve: plumberContent, Provider: PlumberProvider, Footer: PlumberFooter, name: ["footer", "brandName"], copyright: "copyright" },
};

/** What a new website has saved: every field at the theme's own default, with the owner's edits on top. */
function live(code: string, edits: Record<string, Any> = {}, name: string | null = NAME): Any {
  const saved = buildDefaultThemeConfig(getThemeByCode(code)!).sections as Record<string, Any>;
  const sections = getThemeByCode(code)!.editableSections.map(({ id, type }) => ({ id, type, ...saved[id], ...edits[id] }));
  const honest = applyLiveHonestWords({ themeCode: code, sections, settings: {}, isPreview: false });
  return SITES[code].resolve(honest.sections, { isPreview: false, store: { name } });
}

function html(code: string, content: Any, part: any, plan = "Website + Blog", pages = ["about", "services", "work", "contact", "visit", "menu"]): string {
  const props: Any = {
    themeCode: code,
    store: { id: "live-1", name: NAME, current_plan_name: plan, logo_url: null, social_links: {} },
    sections: [],
    isPreview: false,
    isSiteMode: true,
    headerPages: pages.map((slug) => ({ slug, title: slug })),
    footerPages: [], products: [], categories: [], projects: [], posts: [],
  };
  return renderToStaticMarkup(
    React.createElement(ThemeFrame as any, props, React.createElement(SITES[code].Provider, { value: content }, React.createElement(part)))
  );
}
const escaped = (text: string) => text.replaceAll("&", "&amp;");

test("every website theme is covered here", () => {
  const websites = getAllThemes().filter((t) => t.websiteOnly).map((t) => t.code).sort();
  assert.deepEqual(websites, Object.keys(SITES).sort());
});

for (const [code, site] of Object.entries(SITES)) {
  const [section, key] = site.name;

  test(`${code}: a new live website has its own name and copyright line in the footer`, () => {
    const content = live(code);
    assert.equal(String(content[section][key]).toLowerCase(), NAME.toLowerCase());
    const footer = html(code, content, site.Footer);
    assert.ok(footer.toLowerCase().includes(`>${escaped(NAME).toLowerCase()}</p>`), footer);
    assert.equal("copyright" in content.footer || "copyrightText" in content.footer, Boolean(site.copyright));
    if (site.copyright) {
      assert.equal(content.footer[site.copyright], `© ${YEAR} ${NAME}`);
      assert.ok(footer.includes(`>© ${YEAR} ${escaped(NAME)}</`), footer);
    }
  });

  test(`${code}: the owner's own words stay, an emptied field stays empty, and no name never shows the sample's`, () => {
    const own = live(code, { [section]: { [key]: "Ash Ltd" }, ...(site.copyright && section !== "footer" ? { footer: { [site.copyright]: "Mine" } } : {}) });
    assert.equal(own[section][key], "Ash Ltd");
    if (site.copyright && section !== "footer") assert.equal(own.footer[site.copyright], "Mine");

    assert.equal(live(code, { [section]: { [key]: "" } })[section][key], "");
    if (site.copyright) {
      const emptied = live(code, { footer: { [site.copyright]: "" } });
      assert.equal(emptied.footer[site.copyright], "");
      assert.doesNotMatch(html(code, emptied, site.Footer), /©/);
    }
    if (section === "footer") {
      const emptied = live(code, { footer: { [key]: "", [site.copyright!]: "" } });
      assert.ok(!html(code, emptied, site.Footer).includes(`>${escaped(NAME)}</p>`));
    }
    if (code !== "groundwork") {
      const sample = getThemeByCode(code)!.editableSections.find((s) => s.id === section)!.fields.find((f) => f.key === key)!.defaultValue;
      const unnamed = live(code, {}, null);
      assert.notEqual(unnamed[section][key], sample);
      assert.equal(unnamed.footer[site.copyright!], "");
    }
  });
}

test("plumber: a name typed in the header also signs an untouched footer", () => {
  const { footer } = live("plumber", { header: { brandName: "Ash Heating" } });
  assert.deepEqual([footer.brandName, footer.copyright], ["Ash Heating", `© ${YEAR} Ash Heating`]);
});

test("fold: the contact card shows hours without made-up contact details, and the owner's phone when there is one", () => {
  const card = html("fold", live("fold"), ContactCard);
  assert.ok(card.includes(`<p class="biz">${escaped(NAME)}</p><div class="hours">`), card);
  assert.ok(html("fold", live("fold", { footer: { phone: "020 1234 5678" } }), ContactCard).includes('</ul><div class="hours">'));
});

test("plumber: the banner button asks for a quote until there is a number to call", () => {
  const banner = (content: Any, pages?: string[], plan?: string) => {
    const page = html("plumber", content, PlumberHome, plan, pages);
    return page.match(/<div class="bp-hero-copy">[\s\S]*?<div class="bp-hero-media">/)![0];
  };
  const fresh = banner(live("plumber"));
  assert.match(fresh, /<a class="bp-pill bp-pill--dark[^>]* href="[^"]*\/contact"><span>Get a quote<\/span><\/a>/);
  assert.doesNotMatch(fresh, /<svg|tel:/);

  assert.match(banner(live("plumber", { hero: { quoteLabel: "Ask for a price" } })), /<span>Ask for a price<\/span>/);
  assert.doesNotMatch(banner(live("plumber", { hero: { quoteLabel: "" } })), /<a /);
  assert.doesNotMatch(banner(live("plumber"), ["about"]), /<a /, "no Contact page, no dead link");

  const numbers: Record<string, Any>[] = [{ hero: { callPhone: "020 1234 5678" } }, { contact_page: { phoneValue: "020 1234 5678" } }];
  for (const edits of numbers) {
    const called = banner(live("plumber", edits));
    assert.match(called, /href="tel:02012345678"[^>]*><span>Call 020 1234 5678<\/span><svg/);
    assert.doesNotMatch(called, /Get a quote/);
  }
});

test("plumber: untouched lines ask people to call only when there is a number, and the owner's own lines stay", () => {
  const CALLS = /call us|call to check/i;
  const none = live("plumber");
  assert.doesNotMatch(JSON.stringify(none), CALLS);
  assert.ok(none.contact_page.intro && none.service_detail.availabilityNote);

  const numbered = live("plumber", { contact_page: { phoneValue: "020 1234 5678" } });
  assert.match(numbered.contact_page.intro, /call us/);
  assert.equal(numbered.service_detail.availabilityNote, "Call to check availability");
  assert.match(JSON.stringify(numbered.services.items), CALLS);

  const own = live("plumber", { contact_page: { intro: "Call us, we are nice." }, service_detail: { availabilityNote: "" } });
  assert.equal(own.contact_page.intro, "Call us, we are nice.");
  assert.equal(own.service_detail.availabilityNote, "");
});
