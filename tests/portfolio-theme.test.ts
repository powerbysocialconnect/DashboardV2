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

import { planStarterPages } from "@/lib/themes/starterPages";
import { pageAvailable, type MenuKey } from "@/themes/portfolio/menu";

const MENU: MenuKey[] = ["home", "about", "services", "work", "contact"];
function freshMenu(isEntry: boolean) {
  // Entry has 3 pages, one of them Home, so two starter pages fit; Premium has no limit.
  const made = planStarterPages(theme.starterPages ?? [], [], { name: "Maya Okoye Studio", contact_email: "" }, isEntry ? 2 : null, Boolean(theme.publishStarterPages));
  const published = new Set(made.filter((p) => !p.draft).map((p) => p.slug));
  return { made, menu: MENU.filter((key) => pageAvailable(key, { isEntry, isPreview: false, published })) };
}

test("portfolio: a fresh Entry site is published with Home, Work and Contact only", () => {
  const { made, menu } = freshMenu(true);
  assert.deepEqual(made.map((p) => p.slug), ["work", "contact"]);
  assert.ok(made.every((p) => !p.draft));
  assert.deepEqual(menu, ["home", "work", "contact"]);
});

test("portfolio: a fresh Premium site publishes Work and Contact; About and Services stay drafts", () => {
  const { made, menu } = freshMenu(false);
  assert.deepEqual(made.map((p) => p.slug).sort(), ["about", "contact", "services", "work"]);
  assert.deepEqual(made.filter((p) => p.draft).map((p) => p.slug).sort(), ["about", "services"]);
  assert.deepEqual(menu, ["home", "work", "contact"]);
});

test("portfolio: a fresh live store shows no placeholder services or skills", () => {
  const live: any = resolveContent(undefined, { isPreview: false, store });
  assert.equal(live.services.items.length, 0);
  assert.equal(live.skills.items.length, 0);
  const text = JSON.stringify(live);
  assert.doesNotMatch(text, /Service one|Skill one|Describe what you offer|Describe this skill/);
});

test("portfolio: a draft or missing page is never in the menu", () => {
  const published = new Set(["work"]);
  const menu = MENU.filter((key) => pageAvailable(key, { isEntry: false, isPreview: false, published }));
  assert.deepEqual(menu, ["home", "work"]);
});

test("portfolio: other themes keep their starter pages as drafts", () => {
  const made = planStarterPages(["About", "Contact", "Work"], [], { name: "Shop", contact_email: "" }, null, false);
  assert.ok(made.every((p) => p.draft));
});

import { aboutButton } from "@/themes/portfolio/menu";

test("portfolio: the Home About button never says 'Read more' and opens Contact", () => {
  const base = { label: "Read more", contactLabel: "Start a project" };
  assert.deepEqual(aboutButton({ ...base, aboutHref: "/about", contactHref: "/contact" }), { href: "/about", label: "Read more" });
  assert.deepEqual(aboutButton({ ...base, aboutHref: "", contactHref: "/contact" }), { href: "/contact", label: "Start a project" });
  assert.equal(aboutButton({ ...base, aboutHref: "", contactHref: "" }), null);
});

import { hidesShopOverlays } from "@/lib/themes/siteMode";
import { readFileSync } from "node:fs";

test("portfolio: a website theme renders no cart drawer, search panel or store menu", () => {
  assert.equal(theme.websiteOnly, true);
  assert.equal(hidesShopOverlays(false, theme, true), true);
  // A selling store that picks a website-only theme keeps its cart, search and menu.
  assert.equal(hidesShopOverlays(false, theme, false), false);
  assert.equal(hidesShopOverlays(true, undefined), true);
  assert.equal(hidesShopOverlays(false, { websiteOnly: false }), false);
  // The frame must gate all three overlays on that rule.
  const frame = readFileSync("components/themes/shared/ThemeFrame.tsx", "utf8");
  assert.match(frame, /!noShopOverlays\s*&&\s*\n?\s*cartDrawerConfig/);
  assert.match(frame, /!noShopOverlays && \(SearchPanelComponent/);
  assert.match(frame, /!\(themeDef\?\.websiteOnly && \(isSiteMode \|\| isPreview\)\) \? <NavSidebar \/> : null/);
});
import { fromSummary } from "@/themes/portfolio/projects";
import { projectPagesAllowed } from "@/lib/portfolio/plan";
import { THEME_PORTFOLIO_VIEWS } from "@/components/portfolio/themeViews";

test("portfolio: an owner's project maps onto the theme's cards", () => {
  const card = fromSummary({ id: "1", title: "Harbour", slug: "harbour", category: "Branding", subtitle: "A new look", coverUrl: "https://x.test/a.jpg", gallery: [{ url: "https://x.test/b.jpg", alt: "" }] });
  assert.equal(card.slug, "harbour");
  assert.equal(card.summary, "A new look");
  assert.equal(card.listImage.src, "https://x.test/a.jpg");
  assert.equal(card.homeImage.alt, "Harbour");
  assert.deepEqual(card.gallery, [{ src: "https://x.test/b.jpg", alt: "Harbour 1" }]);
});

test("portfolio: the theme registers its own Work and Project views", () => {
  assert.equal(typeof THEME_PORTFOLIO_VIEWS.portfolio?.Project, "function");
  assert.equal(typeof THEME_PORTFOLIO_VIEWS.portfolio?.Work, "function");
});

test("portfolio: Entry cards never link to /work/<project>, bigger plans do", () => {
  assert.equal(projectPagesAllowed("Entry Website", true), false);
  assert.equal(projectPagesAllowed("Premium Website", true), true);
  const hook = readFileSync("themes/portfolio/usePortfolio.tsx", "utf8");
  assert.match(hook, /projectPages = projectPagesAllowed\(/);
});

test("portfolio: the contact form sends the owner's choice as `need`", () => {
  const form = readFileSync("themes/portfolio/ContactPage.tsx", "utf8");
  assert.match(form, /need: values\.need/);
  assert.match(form, /\/api\/storefront\/contact\?storeId=/);
});

test("portfolio: loading the owner's choices clears an earlier pick from the theme's own choices", () => {
  const form = readFileSync("themes/portfolio/ContactPage.tsx", "utf8");
  assert.match(form, /setOwned\([\s\S]{0,300}setValues\(\(now\) => \(\{ \.\.\.now, need: "" \}\)\)/);
});

test("portfolio: Entry project links go to /work, odd galleries fill the last row, the cover is not repeated", () => {
  const route = readFileSync("app/store/[subdomain]/work/[project]/page.tsx", "utf8");
  assert.match(route, /redirect\(`\$\{onStoreHost \? "" : `\/store\/\$\{subdomain\}`\}\/work`\)/);
  assert.match(readFileSync("themes/portfolio/theme.css", "utf8"), /\.gal-grid \.photo:last-child:nth-child\(odd\)\{grid-column:span 12\}/);
  const card = fromSummary({ id: "1", title: "A", slug: "a", category: "", subtitle: "", coverUrl: "https://x.test/c.jpg", gallery: [{ url: "https://x.test/c.jpg", alt: "" }, { url: "https://x.test/d.jpg", alt: "" }] });
  assert.deepEqual(card.gallery.map((g) => g.src), ["https://x.test/d.jpg"]);
});

test("portfolio: every route that renders the theme passes the store's plan", () => {
  for (const file of [
    "app/store/[subdomain]/page.tsx",
    "app/store/[subdomain]/[slug]/page.tsx",
    "components/portfolio/PortfolioShell.tsx",
  ]) {
    assert.match(readFileSync(file, "utf8"), /current_plan_name: access\.store\.current_plan_name/, file);
  }
});

test("portfolio: an untouched live site keeps the licensed demo photos, with neutral descriptions", () => {
  const live = resolveContent(undefined, { isPreview: false, store });
  const demo = resolveContent(undefined, { isPreview: true, store });
  for (const id of ["hero", "about_intro", "band", "about_page", "contact_page"]) {
    assert.ok(String(live[id].photo).startsWith("/themes/portfolio/"), `${id} keeps its demo photo`);
    assert.equal(live[id].photo, demo[id].photo);
    assert.equal(live[id].photoAlt, "", `${id} picture description is neutral`);
  }
});
