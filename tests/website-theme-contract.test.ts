import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { theme as portfolio } from "@/themes/portfolio/definition";
import {
  imageSizeFromBytes,
  isKnownPagePath,
  validateWebsiteTheme,
  visibleSourceTexts,
  type WebsiteThemeFiles,
} from "@/lib/themes/websiteContract";
import {
  isUntouchedShopStarterDraft,
  starterLabelsFor,
  starterPageDraft,
  SHOP_ONLY_STARTER_LABELS,
} from "@/lib/themes/starterCopy";
import { planStarterPages } from "@/lib/themes/starterPages";
import { ownerPageTabs } from "@/lib/themes/ownerPageStarts";
import { getPublicStoreUrl } from "@/lib/dashboard/storeUrl";

const ROOT = process.cwd();

function list(dir: string): string[] {
  const full = path.join(ROOT, dir);
  if (!fs.existsSync(full)) return [];
  return fs.readdirSync(full, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? list(`${dir}/${e.name}`) : [`${dir}/${e.name}`]
  );
}

/** The real files of a theme, as theme:contract reads them; `patch` swaps parts for a broken sample. */
function realFiles(code: string, patch: Partial<WebsiteThemeFiles> = {}): WebsiteThemeFiles {
  const base: WebsiteThemeFiles = {
    exists: (p) => fs.existsSync(path.join(ROOT, p)),
    read: (p) => (fs.existsSync(path.join(ROOT, p)) ? fs.readFileSync(path.join(ROOT, p), "utf8") : null),
    imageSize: (p) => imageSizeFromBytes(fs.readFileSync(path.join(ROOT, p))),
    themeImages: list(`public/themes/${code}`).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)),
    themeSources: list(`themes/${code}`)
      .filter((f) => /\.(tsx?|css)$/.test(f) && !/\/(definition|showcase|liveRules)\.ts$/.test(f))
      .map((file) => ({ file, text: fs.readFileSync(path.join(ROOT, file), "utf8") })),
  };
  return { ...base, ...patch };
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

function check(def: Record<string, any>, patch: Partial<WebsiteThemeFiles> = {}) {
  const files = realFiles("portfolio");
  return validateWebsiteTheme(def, { ...files, ...patch });
}

function rules(issues: string[]) {
  return [...new Set(issues.map((i) => i.match(/\[website\/([\w-]+)\]/)?.[1]))];
}

test("Portfolio passes every website rule", () => {
  assert.deepEqual(check(portfolio as any), []);
});

test("a store theme is not held to the website rules", () => {
  assert.deepEqual(validateWebsiteTheme({ code: "shop", editableSections: [] }, realFiles("core")), []);
});

test("broken: an unpublished About fails (starter pages not published)", () => {
  const def = { ...clone(portfolio), publishStarterPages: false };
  const issues = check(def);
  assert.ok(issues.some((i) => /\[website\/starter-published\].*publishStarterPages/.test(i)), issues.join("\n"));
  assert.ok(issues.some((i) => /starter page "About" is created as an unpublished draft/.test(i)), issues.join("\n"));
});

test("broken: About missing from the starter pages fails", () => {
  const def = { ...clone(portfolio), starterPages: ["Work", "Contact", "Services"] };
  assert.ok(check(def).some((i) => /\[website\/starter-missing\] page "about"/.test(i)));
});

test("broken: About missing from the menu fails", () => {
  const def = clone(portfolio) as any;
  const header = def.editableSections.find((s: any) => s.id === "header");
  header.fields = header.fields.filter((f: any) => f.key !== "navAbout");
  assert.ok(check(def).some((i) => /\[website\/starter-menu\] page "about" is not in the menu/.test(i)));
});

test("broken: a page route that shows drafts fails (/work without the shared draft rule)", () => {
  const files = realFiles("portfolio");
  const issues = validateWebsiteTheme(portfolio as any, {
    ...files,
    read: (p) => (p === "app/store/[subdomain]/work/page.tsx" ? "export default function Work() { return null; }" : files.read(p)),
  });
  assert.deepEqual(rules(issues), ["route-gate"]);
});

test("broken: shop-only pages and shop tabs fail", () => {
  const def = clone(portfolio) as any;
  def.starterPages = [...def.starterPages, "Shipping & Returns"];
  def.editorPages = [...def.editorPages, { key: "cart", label: "Cart" }];
  const issues = check(def);
  assert.ok(issues.some((i) => /\[website\/shop-page\] starter page "Shipping & Returns" is shop-only/.test(i)));
  assert.ok(issues.some((i) => /\[website\/shop-tab\] editor page "cart"/.test(i)));
});

test("broken: shop wording in a default, a help text or the theme's code fails", () => {
  const def = clone(portfolio) as any;
  const header = def.editableSections.find((s: any) => s.id === "header");
  header.fields.find((f: any) => f.key === "tagline").defaultValue = "Visit our store";
  header.fields.find((f: any) => f.key === "brandName").helpText = "Shown to shoppers";
  const files = realFiles("portfolio");
  const issues = check(def, {
    themeSources: [...files.themeSources, { file: "themes/portfolio/Extra.tsx", text: "export const X = () => <p>Add to cart</p>;" }],
  });
  assert.ok(issues.some((i) => /header\.tagline says "store"/.test(i)), issues.join("\n"));
  assert.ok(issues.some((i) => /brandName\.helpText says "shoppers"/.test(i)), issues.join("\n"));
  assert.ok(issues.some((i) => /Extra\.tsx:1 shows "cart"/.test(i)), issues.join("\n"));
});

test("the wording scan ignores code names and marked lines", () => {
  const src = [
    'import { useStorefront } from "@/components/themes/shared/ThemeFrame";',
    "const { store } = useStorefront();",
    '<a className="store-link" href="/work">Work</a>',
    'const label = "Visit the shop"; // pc-allow: test fixture',
  ].join("\n");
  assert.deepEqual(visibleSourceTexts(src).map((t) => t.text), ["Work"]);
});

test("broken: a default photo under 1200px on its long side fails", () => {
  const files = realFiles("portfolio");
  const issues = check(portfolio as any, {
    imageSize: (p) => (p.endsWith("/portrait.jpg") ? { width: 480, height: 480 } : files.imageSize(p)),
  });
  assert.deepEqual(issues, ["portfolio: [website/images] public/themes/portfolio/portrait.jpg is 480x480; default photos need at least 1200px on the long side"]);
});

test("broken: a link to a page the website does not have fails", () => {
  const def = clone(portfolio) as any;
  def.editableSections.find((s: any) => s.id === "header").fields.find((f: any) => f.key === "ctaUrl").defaultValue = "/pricing";
  const files = realFiles("portfolio");
  const issues = check(def, {
    themeSources: [...files.themeSources, { file: "themes/portfolio/Extra.tsx", text: 'const a = link("/journal");' }],
  });
  assert.ok(issues.some((i) => /header\.ctaUrl links to "\/pricing"/.test(i)), issues.join("\n"));
  assert.ok(issues.some((i) => /Extra\.tsx:1 links to "\/journal"/.test(i)), issues.join("\n"));
});

test("broken: missing sample content or button colours fail", () => {
  const def = clone(portfolio) as any;
  const about = def.editableSections.find((s: any) => s.id === "about_intro");
  for (const f of about.fields) f.defaultValue = f.type === "repeater" ? [] : "";
  delete def.buttonLooks.second;
  const issues = check(def);
  assert.ok(issues.some((i) => /\[website\/sample-data\] part "about_intro" has no sample content/.test(i)), issues.join("\n"));
  assert.ok(issues.some((i) => /\[website\/buttons\] buttonLooks\.second is missing/.test(i)));
});

test("image sizes are read from JPEG and PNG bytes", () => {
  const png = imageSizeFromBytes(fs.readFileSync(path.join(ROOT, "public/themes/portfolio/preview.png")));
  assert.deepEqual(png, { width: 1600, height: 1000 });
  const jpg = imageSizeFromBytes(fs.readFileSync(path.join(ROOT, "public/themes/portfolio/portrait.jpg")));
  assert.ok(jpg && jpg.width >= 1200, JSON.stringify(jpg));
});

test("a website never gets shop-only starter pages", () => {
  const plain = starterLabelsFor({ websiteOnly: true });
  assert.deepEqual([...plain.labels], ["About", "Contact"]);
  assert.equal(plain.generic, true);
  const listed = starterLabelsFor({ websiteOnly: true, starterPages: ["About", "Privacy Policy"], publishStarterPages: true });
  assert.deepEqual([...listed.labels], ["About"]);
  assert.equal(listed.publish, true);
  // Stores keep theirs.
  assert.ok(starterLabelsFor({}).labels.includes("Shipping & Returns"));
  assert.ok(starterLabelsFor({}).labels.includes("Privacy Policy"));
  for (const l of SHOP_ONLY_STARTER_LABELS) assert.ok(!starterLabelsFor(portfolio).labels.includes(l));
});

test("every Portfolio starter page is published on a fresh website, with website words", () => {
  const drafts = planStarterPages(portfolio.starterPages!, [], { name: "" }, null, true, true);
  assert.deepEqual(drafts.map((d) => d.slug), ["work", "contact", "about", "services"]);
  for (const d of drafts) {
    assert.ok(!d.draft, `${d.slug} is published`);
    assert.doesNotMatch(d.content, /\bstore\b/i);
  }
  assert.match(starterPageDraft("Work", { name: "" }, true, true)!.content, /our website/);
  assert.match(starterPageDraft("Work", { name: "" }, true)!.content, /our store/);
});

test("website editor hides only untouched shop starter drafts; an owner's own privacy page keeps its tab", () => {
  const untouched = {
    id: "1",
    title: "Privacy Policy",
    slug: "privacy-policy",
    is_published: false,
    sections: [{ id: "starter-privacy-policy", type: "text", heading: "Privacy Policy", content: "Add your privacy policy here, then publish this page." }],
  };
  const written = { ...untouched, id: "2", sections: [{ ...untouched.sections[0], content: "We keep your email only to reply to you." }] };
  const own = { id: "3", title: "Privacy", slug: "privacy-policy", is_published: false, sections: [] };
  const published = { ...untouched, id: "4", is_published: true };
  assert.equal(isUntouchedShopStarterDraft(untouched), true);
  assert.equal(isUntouchedShopStarterDraft(written), false);
  assert.equal(isUntouchedShopStarterDraft(own), false);
  assert.equal(isUntouchedShopStarterDraft(published), false);
  const tabs = ownerPageTabs([untouched, written, own, published] as any, [], { websiteMode: true }).map((t) => t.id);
  assert.deepEqual(tabs, ["2", "3", "4"]);
  assert.equal(ownerPageTabs([untouched] as any, []).length, 1, "stores keep the tab");
});

test("View website stays on the local host on localhost and 127.0.0.1", () => {
  assert.equal(getPublicStoreUrl({ subdomain: "nina" }, "localhost:3000"), "http://nina.localhost:3000");
  assert.equal(getPublicStoreUrl({ subdomain: "nina" }, "127.0.0.1:3100"), "http://nina.localhost:3100");
  assert.equal(getPublicStoreUrl({ subdomain: "nina" }, "app.pixeocommerce.com"), "https://nina.pixeocommerce.com");
});

test("links to shared site routes such as the blog count as real pages", () => {
  const files = realFiles("portfolio");
  const slugs = new Set(["work", "about"]);
  for (const ok of ["/", "/#work", "/about", "/work/lowtide", "/blog", "/blog/first-post", "/blog/category/news"]) {
    assert.ok(isKnownPagePath(ok, slugs, files), ok);
  }
  for (const bad of ["/pricing", "/about/team", "/blog/category/news/extra", "/cart"]) {
    assert.ok(!isKnownPagePath(bad, slugs, files), bad);
  }
});
