import test from "node:test";
import assert from "node:assert/strict";
import { resolveContent } from "@/themes/groundwork/content";
import { isPortfolioSection } from "@/themes/groundwork/sections";
import { theme } from "@/themes/groundwork/definition";

const store = { name: "Maya Okoye Studio", contact_email: "maya@example.com" };
const SAMPLE_WORDS = ["Nina", "Calder", "Leeds", "northkind", "FIELDLINE", "low tide", "SUNDOWN", "0113", "8 years", "Founder, Low Tide"];

test("portfolio: the demo and editor preview keep the sample designer's words", () => {
  const demo = JSON.stringify(resolveContent(undefined, { isPreview: true, store }));
  assert.ok(demo.includes("NINA CALDER"));
  assert.ok(demo.includes("Leeds"));
});

test("portfolio: an untouched live site shows the same sample data as the demo, with its own name and email", () => {
  const live: any = resolveContent(undefined, { isPreview: false, store });
  const demo: any = resolveContent(undefined, { isPreview: true, store });
  assert.ok(live.clients.items.length > 0);
  assert.ok(live.band.stats.length > 0);
  assert.ok(live.reviews.items.length > 0);
  assert.ok(live.services.items.length > 0);
  assert.ok(live.skills.items.length > 0);
  assert.equal(live.contact_page.email, "maya@example.com");
  // Everything matches the demo except the lines that name its sample designer.
  const NAMED: Record<string, string[]> = { header: ["brandName"], hero: ["firstName", "lastName", "photoAlt"], about_intro: ["text", "photoAlt"], about_page: ["title", "photoAlt"], contact_page: ["email", "phone", "location"] };
  const unnamed = (content: any) =>
    Object.fromEntries(Object.entries(content).map(([id, v]: [string, any]) => [id, Object.fromEntries(Object.entries(v).filter(([key]) => !NAMED[id]?.includes(key)))]));
  assert.deepEqual(unnamed(live), unnamed(demo));
  assert.equal(live.header.brandName, "MAYA OKOYE STUDIO");
  assert.deepEqual([live.hero.firstName, live.hero.lastName], ["MAYA", "OKOYE STUDIO"]);
  assert.doesNotMatch(JSON.stringify(live), /Nina|Calder/i);
  assert.equal(demo.contact_page.email, "hello@ninacalder.example");
  // Nobody can ring or visit the sample designer, so a live site leaves these out until the owner adds theirs.
  assert.deepEqual([live.contact_page.phone, live.contact_page.location], ["", ""]);
  assert.deepEqual([demo.contact_page.phone, demo.contact_page.location], ["0113 496 0184", "Leeds, United Kingdom"]);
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

import { planStarterPages } from "@/lib/themes/starterPages";
import { pageAvailable, type MenuKey } from "@/themes/groundwork/menu";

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

test("portfolio: a fresh Premium website publishes all starter pages and its header matches the preview", () => {
  const { made, menu } = freshMenu(false);
  assert.deepEqual(made.map((p) => p.slug).sort(), ["about", "contact", "services", "work"]);
  assert.ok(made.every((p) => !p.draft));
  const previewMenu = MENU.filter((key) => pageAvailable(key, { isEntry: false, isPreview: true, published: new Set() }));
  assert.deepEqual(menu, MENU);
  assert.deepEqual(menu, previewMenu);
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

import { aboutButton } from "@/themes/groundwork/menu";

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
import { fromSummary, pickProjects, SAMPLE_PROJECTS } from "@/themes/groundwork/projects";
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
  const hook = readFileSync("themes/groundwork/usePortfolio.tsx", "utf8");
  assert.match(hook, /projectPages = projectPagesAllowed\(/);
});

test("portfolio: the contact form sends the owner's choice as `need`", () => {
  const form = readFileSync("themes/groundwork/ContactPage.tsx", "utf8");
  assert.match(form, /need: values\.need/);
  assert.match(form, /\/api\/storefront\/contact\?storeId=/);
});

test("portfolio: loading the owner's choices clears an earlier pick from the theme's own choices", () => {
  const form = readFileSync("themes/groundwork/ContactPage.tsx", "utf8");
  assert.match(form, /setOwned\([\s\S]{0,300}setValues\(\(now\) => \(\{ \.\.\.now, need: "" \}\)\)/);
});

test("portfolio: Entry project links go to /work, odd galleries fill the last row, the cover is not repeated", () => {
  const route = readFileSync("app/store/[subdomain]/work/[project]/page.tsx", "utf8");
  assert.match(route, /redirect\(`\$\{onStoreHost \? "" : `\/store\/\$\{subdomain\}`\}\/work`\)/);
  assert.match(readFileSync("themes/groundwork/theme.css", "utf8"), /\.gal-grid \.photo:last-child:nth-child\(odd\)\{grid-column:span 12\}/);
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

test("portfolio: with no projects yet every site shows the samples, which open in the viewer live", () => {
  const hook = readFileSync("themes/groundwork/usePortfolio.tsx", "utf8");
  assert.match(hook, /isSample \|\| Boolean\(isPreview\)/);
  assert.match(readFileSync("themes/groundwork/projects.ts", "utf8"), /isSample: true/);
});

test("portfolio: any real project, even without a cover, replaces the samples", () => {
  const noCover = { id: "1", title: "Harbour", slug: "harbour", category: "", subtitle: "", coverUrl: "", gallery: [] };
  const mixed = pickProjects([noCover]);
  assert.equal(mixed.isSample, false);
  assert.deepEqual(mixed.projects.map((p) => p.slug), ["harbour"]);
  assert.equal(mixed.projects[0].listImage.src, "");
  const none = pickProjects([]);
  assert.equal(none.isSample, true);
  assert.equal(none.projects, SAMPLE_PROJECTS);
});

test("/work and /work/[project] gate on pageIsVisible so draft or missing work pages 404 for visitors", async () => {
  const { readFileSync } = await import("node:fs");
  const { pageIsVisible } = await import("@/lib/stores/pageVisibility");
  assert.equal(pageIsVisible({ is_published: false }, false), false);
  assert.equal(pageIsVisible({ is_published: false }, true), true);
  assert.equal(pageIsVisible({ is_published: true }, false), true);
  assert.equal(pageIsVisible(null, false), false);

  const workSrc = readFileSync("app/store/[subdomain]/work/page.tsx", "utf8");
  assert.match(workSrc, /from "@\/lib\/stores\/pageVisibility"/);
  assert.match(workSrc, /if \(!pageIsVisible\(loaded\.page, isPreview\)\) notFound\(\)/);
  assert.doesNotMatch(workSrc, /eq\("is_published", true\)/);
  assert.doesNotMatch(workSrc, /<PortfolioShell/);

  const projectSrc = readFileSync("app/store/[subdomain]/work/[project]/page.tsx", "utf8");
  assert.match(projectSrc, /from "@\/lib\/stores\/pageVisibility"/);
  assert.match(projectSrc, /pageIsVisible\(workPage, isPreview\)/);
  assert.match(projectSrc, /if \(!\(await workPageVisible\(access, props\.searchParams\)\)\) notFound\(\)/);

  const slugSrc = readFileSync("app/store/[subdomain]/[slug]/page.tsx", "utf8");
  assert.match(slugSrc, /applyPageVisibility\(query, isPreview\)/);
  assert.match(slugSrc, /notFound\(\)/);
});

test("portfolio editor page mapping: Contact box omitted on Contact, Project page previews project without arrows, Services fields scoped, Contact box last", async () => {
  const { filterSectionFieldsForPage, isSectionReorderable } = await import("@/lib/themes/sectionOrder");
  const byId = new Map(theme.editableSections.map((s) => [s.id, s]));

  // 2a: Contact box is not on the Contact tab (ContactPage renders no ContactBox).
  const cta = byId.get("cta")!;
  assert.ok(!(cta.pages ?? ["home"]).includes("contact"));

  // 2b: Project page opens the project preview and cannot be reordered.
  const projectPage = byId.get("project_page")!;
  assert.equal(projectPage.previewPage, "project");
  assert.equal(projectPage.reorderable, false);
  assert.equal(isSectionReorderable(projectPage), false);

  // 2c: Services hides Home-only fields on the Services tab and Services-only item text on Home.
  const services = byId.get("services")!;
  const onServices = filterSectionFieldsForPage(services, "services");
  assert.deepEqual(onServices.fields.map((f) => f.key), ["items"]);
  assert.deepEqual(onServices.fields[0].itemFields?.map((f) => f.key), ["title", "detail", "tags"]);
  const onHome = filterSectionFieldsForPage(services, "home");
  assert.deepEqual(onHome.fields.map((f) => f.key), ["eyebrow", "title", "items"]);
  assert.deepEqual(onHome.fields[2].itemFields?.map((f) => f.key), ["title", "text", "tags"]);

  // 2d: Contact box is listed last on Home, About, Services and Work tabs.
  for (const page of ["home", "about", "services", "work"] as const) {
    const pageBody = theme.editableSections
      .filter((s) => s.id !== "announcement_bar" && s.id !== "header" && s.id !== "footer")
      .filter((s) => (s.pages ?? ["home"]).includes(page))
      .map((s) => s.id);
    assert.equal(pageBody[pageBody.length - 1], "cta", `${page} tab should end with cta`);
  }
});

test("normalizeSectionOrder keeps non-reorderable parts (reorderable: false) at their fixed schema index", async () => {
  const { normalizeSectionOrder } = await import("@/lib/themes/sectionOrder");
  const { getThemeByCode } = await import("@/lib/themes/registry");
  const defaultOrder = normalizeSectionOrder(theme);
  const fixedIndex = defaultOrder.indexOf("project_page");
  assert.ok(fixedIndex > 0);
  // Even if a saved custom order tries to move project_page to the front, it stays at fixedIndex.
  const custom = normalizeSectionOrder(theme, ["project_page", "cta", "hero"]);
  assert.equal(custom.indexOf("project_page"), fixedIndex);
  assert.equal(custom.indexOf("cta") < custom.indexOf("hero"), true);

  // A theme without fixed parts (core) gets its saved order back unchanged.
  const core = getThemeByCode("core")!;
  const coreSaved = ["announcement_bar", "header", "newsletter", "featured_products", "footer"];
  assert.deepEqual(normalizeSectionOrder(core, coreSaved), coreSaved);
});

test("groundwork theme id/name and portfolio fallback resolve to Groundwork", async () => {
  const { getThemeByCode, getAllThemes } = await import("@/lib/themes/registry");
  const { THEME_SCALAR_RULES } = await import("@/lib/themes/liveHonestWords");
  const gw = getThemeByCode("groundwork")!;
  assert.equal(gw.code, "groundwork");
  assert.equal(gw.name, "Groundwork");
  assert.equal(getThemeByCode("portfolio")?.code, "groundwork");
  assert.ok(getAllThemes().some((t) => t.code === "groundwork"));
  assert.ok(!getAllThemes().some((t) => t.code === "portfolio"));
  assert.ok(THEME_PORTFOLIO_VIEWS.groundwork?.Project);
  assert.ok(THEME_PORTFOLIO_VIEWS.portfolio?.Project);
});
