import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { theme as portfolio } from "@/themes/groundwork/definition";
import {
  imageSizeFromBytes,
  isKnownPagePath,
  validateWebsiteTheme,
  allowedSourceLines,
  stripComments,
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
      .filter((f) => /\.(tsx?|css)$/.test(f) && !/\/(definition|liveRules)\.ts$/.test(f))
      .map((file) => ({ file, text: fs.readFileSync(path.join(ROOT, file), "utf8") })),
    list: (dir) => list(dir),
  };
  return { ...base, ...patch };
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

function check(def: Record<string, any>, patch: Partial<WebsiteThemeFiles> = {}) {
  const files = realFiles("groundwork");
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
  const files = realFiles("groundwork");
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
  const files = realFiles("groundwork");
  const issues = check(def, {
    themeSources: [...files.themeSources, { file: "themes/groundwork/Extra.tsx", text: "export const X = () => <p>Add to cart</p>;" }],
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
  const files = realFiles("groundwork");
  const issues = check(portfolio as any, {
    imageSize: (p) => (p.endsWith("/portrait.jpg") ? { width: 480, height: 480 } : files.imageSize(p)),
  });
  assert.deepEqual(issues, ["groundwork: [website/images] public/themes/groundwork/portrait.jpg is 480x480; default photos need at least 1200px on the long side"]);
});

test("broken: a link to a page the website does not have fails", () => {
  const def = clone(portfolio) as any;
  def.editableSections.find((s: any) => s.id === "header").fields.find((f: any) => f.key === "ctaUrl").defaultValue = "/pricing";
  const files = realFiles("groundwork");
  const issues = check(def, {
    themeSources: [...files.themeSources, { file: "themes/groundwork/Extra.tsx", text: 'const a = link("/journal");' }],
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
  const png = imageSizeFromBytes(fs.readFileSync(path.join(ROOT, "public/themes/groundwork/preview.png")));
  assert.deepEqual(png, { width: 1600, height: 1000 });
  const jpg = imageSizeFromBytes(fs.readFileSync(path.join(ROOT, "public/themes/groundwork/portrait.jpg")));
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
  const files = realFiles("groundwork");
  const slugs = new Set(["work", "about"]);
  for (const ok of ["/", "/#work", "/about", "/work/lowtide", "/blog", "/blog/first-post", "/blog/category/news"]) {
    assert.ok(isKnownPagePath(ok, slugs, files), ok);
  }
  for (const bad of ["/pricing", "/about/team", "/blog/category/news/extra", "/cart"]) {
    assert.ok(!isKnownPagePath(bad, slugs, files), bad);
  }
});

// Gaps Sage found in the first version: each broken sample below passed before and must fail now.

const extraSource = (file: string, text: string): Partial<WebsiteThemeFiles> => {
  const files = realFiles("groundwork");
  return { themeSources: [...files.themeSources, { file, text }] };
};

test("broken: pc-allow with no reason fails, and every allowed line is listed with its reason", () => {
  const src = [
    'const a = "Visit the shop"; // pc-allow:',
    'const b = "Open the cart"; // pc-allow: test fixture, never shown',
  ].join("\n");
  const issues = check(portfolio as any, extraSource("themes/groundwork/Extra.tsx", src));
  assert.ok(issues.some((i) => /\[website\/pc-allow\] themes\/groundwork\/Extra\.tsx:1 has "pc-allow:" with no reason/.test(i)), issues.join("\n"));
  // The line with no reason is scanned like any other line, so its shop word fails too.
  assert.ok(issues.some((i) => /\[website\/shop-words\] themes\/groundwork\/Extra\.tsx:1 shows "shop"/.test(i)), issues.join("\n"));
  assert.ok(!issues.some((i) => /Extra\.tsx:2/.test(i)), "a line with a reason is skipped");
  const listed = allowedSourceLines({ themeSources: [{ file: "x.tsx", text: src }] });
  assert.deepEqual(listed, [
    { file: "x.tsx", line: 1, reason: "" },
    { file: "x.tsx", line: 2, reason: "test fixture, never shown" },
  ]);
  assert.deepEqual(allowedSourceLines({ themeSources: [{ file: "y.tsx", text: "{/* pc-allow: code name */}" }] })[0].reason, "code name");
});

test("broken: JSX text wrapped over lines, quoted one-word shop words, CSS content and the theme name fail", () => {
  const wrapped = ["export function Promo() {", "  return (", "    <p>", "      Visit our shop today", "    </p>", "  );", "}"].join("\n");
  assert.deepEqual(visibleSourceTexts(wrapped), [{ line: 4, text: "Visit our shop today" }]);

  const issues = check(
    { ...clone(portfolio), name: "Portfolio Store", description: "A portfolio shop theme." } as any,
    {
      themeSources: [
        ...realFiles("groundwork").themeSources,
        { file: "themes/groundwork/Promo.tsx", text: wrapped },
        { file: "themes/groundwork/Label.tsx", text: 'const label = "cart";\nconst title = "shop";' },
        { file: "themes/groundwork/extra.css", text: '.x::after{content:"Visit the shop"}\n.y{justify-content:space-between}' },
      ],
    }
  );
  for (const want of [
    /Promo\.tsx:4 shows "shop": "Visit our shop today"/,
    /Label\.tsx:1 shows "cart"/,
    /Label\.tsx:2 shows "shop"/,
    /extra\.css:1 CSS content shows "shop"/,
    /theme name says "Store"/,
    /theme description says "shop"/,
  ]) {
    assert.ok(issues.some((i) => want.test(i)), `${want}\n${issues.join("\n")}`);
  }
  assert.equal(issues.filter((i) => /extra\.css/.test(i)).length, 1, "justify-content is not visible text");
});

test("the wording scan still skips code: arrows, comparisons, type keys and comments", () => {
  const src = [
    "const ok = items.filter((i) => i.kind !== x);",
    "if (a > b && c < d) run();",
    'const mode = { type: "cart", kind: "shop" };',
    "// Visit the shop (a comment)",
    "/* The cart",
    "   is a comment too */",
  ].join("\n");
  assert.deepEqual(visibleSourceTexts(src), []);
});

test("broken: a child route, the catch-all or a commented-out call without the shared draft rule fails", () => {
  const files = realFiles("groundwork");
  const gated = "import { pageIsVisible } from '@/lib/stores/pageVisibility';\nexport default function P() { if (!pageIsVisible(page, false)) notFound(); return <main />; }";
  const ungated = "export default function P() { return <main>{page.title}</main>; }";
  const commented = "export default function P() {\n  // if (!pageIsVisible(page, false)) notFound();\n  /* applyPageVisibility(query, false); */\n  return <main />;\n}";
  const redirectOnly = "export default async function P() { const to = await find(); if (to) permanentRedirect(to); notFound(); }";
  const routes: Record<string, string> = {
    "app/store/[subdomain]/work/page.tsx": gated,
    "app/store/[subdomain]/work/[project]/page.tsx": ungated,
    "app/store/[subdomain]/[slug]/page.tsx": commented,
    "app/store/[subdomain]/[slug]/[...rest]/page.tsx": ungated,
    "app/store/[subdomain]/about/page.tsx": redirectOnly,
  };
  const issues = check(portfolio as any, {
    read: (p) => (p in routes ? routes[p] : files.read(p)),
    list: (dir) => Object.keys(routes).filter((r) => r.startsWith(`${dir}/`)),
  });
  const failed = issues.filter((i) => /\[website\/route-gate\]/.test(i)).map((i) => i.match(/(app\/\S+page\.tsx)/)![1]);
  assert.deepEqual(failed, [
    "app/store/[subdomain]/work/[project]/page.tsx",
    "app/store/[subdomain]/[slug]/[...rest]/page.tsx",
    "app/store/[subdomain]/[slug]/page.tsx",
  ]);
  assert.equal(issues.length, 3, issues.join("\n"));
});

test("broken: a route that 404s on one path but draws a page on another still needs the shared draft rule", () => {
  const files = realFiles("groundwork");
  const variants: Record<string, string> = {
    "return(<Page/>) with no space": "export default async function P() { const p = await load(); if (!p) notFound(); return(<Page p={p}/>); }",
    "an expression arrow => renderPage(p)": "const P = async () => (await load()) ?? notFound();\nexport default async (props) => renderPage(await P());",
    "return renderPage(p) with no JSX": "export default async function P() { const p = await load(); if (!p) redirect('/'); return renderPage(p); }",
  };
  for (const [name, src] of Object.entries(variants)) {
    const routes: Record<string, string> = { "app/store/[subdomain]/[slug]/[...rest]/page.tsx": src };
    const issues = check(portfolio as any, {
      read: (p) => (p in routes ? routes[p] : files.read(p)),
      list: (dir) => (dir.endsWith("[slug]") ? Object.keys(routes) : []),
    });
    assert.deepEqual(rules(issues), ["route-gate"], `${name}:\n${issues.join("\n")}`);
  }
});

test("comments are blanked out without moving lines; strings with // stay", () => {
  const src = 'const u = "https://x.test"; // note\n/* a\nb */ call();';
  const out = stripComments(src);
  assert.equal(out.length, src.length);
  assert.equal(out.split("\n").length, 3);
  assert.match(out, /"https:\/\/x\.test";\s+\n/);
  assert.match(out, /call\(\);$/);
  assert.doesNotMatch(out, /note|a\nb/);
});

test("broken: a website theme without a working Latest posts part fails", () => {
  const missing = clone(portfolio) as any;
  missing.editableSections = missing.editableSections.filter((s: any) => s.id !== "latest_posts");
  assert.deepEqual(rules(check(missing)), ["latest-posts"]);

  const noSwitch = clone(portfolio) as any;
  noSwitch.editableSections.find((s: any) => s.id === "latest_posts").supportsToggle = false;
  assert.deepEqual(rules(check(noSwitch)), ["latest-posts"]);

  const noNumber = clone(portfolio) as any;
  noNumber.editableSections.find((s: any) => s.id === "latest_posts").fields = noNumber.editableSections
    .find((s: any) => s.id === "latest_posts").fields.filter((f: any) => f.key !== "limit");
  assert.ok(check(noNumber).some((i) => /\[website\/latest-posts\].*"limit" number field/.test(i)));

  const noPicker = clone(portfolio) as any;
  const lp = noPicker.editableSections.find((s: any) => s.id === "latest_posts");
  lp.fields = lp.fields.filter((f: any) => f.key !== "chosen");
  assert.ok(check(noPicker).some((i) => /\[website\/latest-posts\].*post_multi/.test(i)));

  // a theme that draws posts without the shared rule could show drafts or ignore the plan
  const files = realFiles("groundwork");
  const ungated = validateWebsiteTheme(portfolio as any, {
    ...files,
    themeSources: files.themeSources.map((f) => ({ ...f, text: f.text.replace(/latestPostsView/g, "somethingElse") })),
  });
  assert.ok(ungated.some((i) => /\[website\/latest-posts\].*latestPostsView/.test(i)), ungated.join("\n"));
});

test("broken: a website theme without a Blog menu label fails, and one that lists Blog itself fails", () => {
  const noField = clone(portfolio) as any;
  const header = noField.editableSections.find((s: any) => s.id === "header");
  header.fields = header.fields.filter((f: any) => f.key !== "navBlog");
  assert.deepEqual(rules(check(noField)), ["blog-menu"]);

  const unread = realFiles("groundwork");
  const issues = validateWebsiteTheme(portfolio as any, {
    ...unread,
    themeSources: unread.themeSources.map((f) => ({ ...f, text: f.text.replace(/navBlog/g, "navOther") })),
  });
  assert.ok(issues.some((i) => /\[website\/blog-menu\].*never reads "navBlog"/.test(i)), issues.join("\n"));

  const listed = { ...clone(portfolio), starterPages: [...(portfolio as any).starterPages, "Blog"] };
  assert.ok(check(listed).some((i) => /\[website\/blog-page\]/.test(i)));
});
