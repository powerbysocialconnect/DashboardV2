import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { PROJECT_LIMITS, validateContactNeedSettings, validateProject, slugify, storePhotoPrefix } from "@/lib/portfolio/model";
import {
  loadContactNeed,
  loadProject,
  loadProjects,
  nextProject,
  pickHomeProjects,
  projectCategories,
} from "@/lib/portfolio/loadProjects";
import { createProject, deleteProject, reorderProjects, updateProject } from "@/lib/portfolio/projectsService";
import { processStorefrontContact, resetContactRateLimitsForTest } from "@/lib/storefront/contactSubmit";
import { withWorkLink } from "@/lib/portfolio/workMenu";
import { projectPagesAllowed } from "@/lib/portfolio/plan";
import { flattenNav } from "@/lib/dashboard/navigation";

const URL_BASE = "https://test.supabase.co";
const STORE = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const prefix = storePhotoPrefix(URL_BASE, STORE);
const photo = (name: string) => `${prefix}${name}.jpg`;

const visible = (extra: Record<string, unknown> = {}) => ({
  title: "Harbour Studio",
  cover_url: photo("cover"),
  gallery: [{ url: photo("one"), alt: "" }],
  is_visible: true,
  ...extra,
});

/** Small in-memory stand-in for the Supabase query builder. */
function fakeDb(tables: Record<string, any[]>) {
  let nextId = 0;
  return {
    tables,
    from(table: string) {
      const rows = (tables[table] ||= []);
      const filters: Array<[string, unknown]> = [];
      const orders: string[] = [];
      let op: { kind: "select" | "insert" | "update" | "delete"; value?: any } = { kind: "select" };
      const run = () => {
        const match = (row: any) => filters.every(([k, v]) => row[k] === v);
        if (op.kind === "insert") {
          const row = { id: `id-${++nextId}`, ...op.value };
          rows.push(row);
          return [row];
        }
        const found = rows.filter(match);
        if (op.kind === "update") found.forEach((row) => Object.assign(row, op.value));
        if (op.kind === "delete") tables[table] = rows.filter((row) => !match(row));
        return [...found].sort((a, b) =>
          orders.reduce((d, k) => d || (a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0), 0)
        );
      };
      const q: any = {
        select: () => q,
        eq: (k: string, v: unknown) => (filters.push([k, v]), q),
        order: (k: string) => (orders.push(k), q),
        insert: (value: any) => ((op = { kind: "insert", value }), q),
        update: (value: any) => ((op = { kind: "update", value }), q),
        delete: () => ((op = { kind: "delete" }), q),
        single: async () => ({ data: run()[0] ?? null, error: null }),
        maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
        then: (resolve: any, reject: any) => Promise.resolve({ data: run(), error: null }).then(resolve, reject),
      };
      return q;
    },
  } as any;
}

test("project validation is strict", () => {
  const ok = validateProject(visible({ body_html: '<p>Hi<script>alert(1)</script></p>' }), prefix);
  assert.ok(ok.ok);
  assert.equal(ok.value.slug, "harbour-studio");
  assert.equal(ok.value.body_html, "<p>Hi</p>");
  assert.equal(slugify("  Café & Bar: Łódź!  "), "cafe-and-bar-odz");

  const bad: Array<[Record<string, unknown>, RegExp]> = [
    [{ title: " " }, /title/i],
    [{ title: "x".repeat(121) }, /120/],
    [{ cover_url: "" }, /before showing/],
    [{ gallery: [] }, /before showing/],
    [{ gallery: Array(9).fill({ url: photo("one") }) }, /up to 8/],
    [{ gallery: [{ url: "https://evil.example/x.jpg" }] }, /gallery photo again/],
    [{ cover_url: `${storePhotoPrefix(URL_BASE, OTHER)}a.jpg` }, /cover photo again/],
    [{ cover_url: `${prefix}../x.jpg` }, /cover photo again/],
    [{ is_visible: "yes" }, /on or off/],
    [{ slug: "!!!" }, /web address/],
    [{ category: 5 }, /must be text/],
  ];
  for (const [patch, expected] of bad) {
    const result = validateProject(visible(patch), prefix);
    assert.equal(result.ok, false, JSON.stringify(patch));
    if (!result.ok) assert.match(result.error, expected);
  }
  // Drafts can be saved without photos.
  assert.ok(validateProject({ title: "Draft" }, prefix).ok);
});

test("dashboard create, edit, reorder and delete stay inside the store", async () => {
  const db = fakeDb({});
  const first = await createProject(db, STORE, visible(), URL_BASE);
  const second = await createProject(db, STORE, visible(), URL_BASE);
  assert.ok(first.ok && second.ok);
  assert.equal(second.value.slug, "harbour-studio-2");
  assert.equal(second.value.sort_order, 1);

  const clash = await createProject(db, STORE, visible({ slug: "harbour-studio" }), URL_BASE);
  assert.deepEqual([clash.ok, !clash.ok && clash.status], [false, 409]);

  const hidden = await updateProject(db, STORE, first.value.id, { is_visible: false }, URL_BASE);
  assert.ok(hidden.ok);
  assert.equal(hidden.value.title, "Harbour Studio");
  assert.equal(hidden.value.is_visible, false);

  const foreign = await updateProject(db, OTHER, first.value.id, { title: "Taken over" }, URL_BASE);
  assert.equal(!foreign.ok && foreign.status, 404);
  const foreignDelete = await deleteProject(db, OTHER, first.value.id);
  assert.equal(!foreignDelete.ok && foreignDelete.status, 404);

  assert.equal((await reorderProjects(db, STORE, [second.value.id])).ok, false);
  assert.equal((await reorderProjects(db, STORE, [second.value.id, second.value.id])).ok, false);
  assert.ok((await reorderProjects(db, STORE, [second.value.id, first.value.id])).ok);
  assert.deepEqual(
    db.tables.store_projects.map((p: any) => [p.id, p.sort_order]),
    [[first.value.id, 1], [second.value.id, 0]]
  );
  assert.ok((await deleteProject(db, STORE, first.value.id)).ok);
  assert.equal(db.tables.store_projects.length, 1);
});

test("storefront loader shows visible projects only, with a wrapping next project", async () => {
  const row = (id: string, sort_order: number, category: string, is_visible = true) => ({
    id,
    store_id: STORE,
    title: id,
    slug: id,
    category,
    subtitle: "",
    cover_url: photo(id),
    body_html: '<p onclick="x()">Text</p>',
    gallery: [{ url: photo(id), alt: "A" }, { url: "javascript:alert(1)" }],
    sort_order,
    is_visible,
  });
  const db = fakeDb({
    store_projects: [row("b", 1, "Branding"), row("a", 0, "web"), row("c", 2, "Web"), row("secret", 3, "Web", false)],
  });

  const all = await loadProjects(db, STORE);
  assert.deepEqual(all.map((p) => p.id), ["a", "b", "c"]);
  // The summary carries the photo list (clean, capped) but never the body text.
  assert.deepEqual(all[0].gallery, [{ url: photo("a"), alt: "A" }]);
  assert.equal("bodyHtml" in all[0], false);
  const many = fakeDb({
    store_projects: [{ ...row("m", 0, ""), gallery: Array.from({ length: 12 }, (_, i) => ({ url: photo(`m${i}`), alt: "" })) }],
  });
  assert.equal((await loadProjects(many, STORE))[0].gallery.length, PROJECT_LIMITS.galleryMax);
  assert.deepEqual(projectCategories(all), ["web", "Branding"]);
  assert.equal(pickHomeProjects([...all, ...all], 9).length, 4);
  assert.equal(pickHomeProjects(all, 1).length, 2);

  const last = await loadProject(db, STORE, "c");
  assert.equal(last?.next?.id, "a");
  assert.equal(last?.project.bodyHtml, "<p>Text</p>");
  assert.equal(last?.project.gallery.length, 1);
  assert.equal(await loadProject(db, STORE, "secret"), null);
  assert.equal(await loadProject(db, OTHER, "a"), null);

  const single = fakeDb({ store_projects: [row("only", 0, "")] });
  assert.equal((await loadProject(single, STORE, "only"))?.next, null);
});

test("contact choices: owner settings are validated", async () => {
  const ok = validateContactNeedSettings({ label: " Need ", options: ["Website", " ", "Logo"] });
  assert.deepEqual(ok, { ok: true, value: { label: "Need", options: ["Website", "Logo"] } });
  assert.equal(validateContactNeedSettings({ options: ["a", "A"] }).ok, false);
  assert.equal(validateContactNeedSettings({ options: "a" }).ok, false);
  assert.equal(validateContactNeedSettings({ options: Array.from({ length: 13 }, (_, i) => `${i}`) }).ok, false);
  assert.equal(validateContactNeedSettings({ options: ["x".repeat(81)] }).ok, false);
  assert.equal(await loadContactNeed(fakeDb({}), STORE), null);
});

test("contact form accepts only the owner's choices and stays optional", async () => {
  resetContactRateLimitsForTest();
  const db = fakeDb({
    stores: [
      {
        id: STORE,
        name: "Studio",
        subdomain: "studio",
        public_status: "active",
        billing_status: "active",
        is_disabled: false,
        access_mode: "public",
        current_plan_name: "Basic Site",
        created_at: new Date().toISOString(),
      },
    ],
    store_contact_settings: [{ store_id: STORE, need_label: "", need_options: ["Website"] }],
  });
  const send = (need: unknown) =>
    processStorefrontContact(
      db,
      { storeId: STORE, name: "Ada", email: "ada@example.com", message: "Hello", need },
      { sendEmailFn: (async () => ({ ok: true })) as any }
    );

  for (const bad of ["Something else", "website", 4, ["Website"]]) {
    const result = await send(bad);
    assert.equal(!result.ok && result.status, 400, String(bad));
  }
  assert.ok((await send("Website")).ok);
  assert.ok((await send(undefined)).ok);
  assert.ok((await send("")).ok);
  assert.deepEqual(
    db.tables.contact_messages.map((m: any) => m.need_option),
    ["Website", undefined, undefined]
  );
});

test("Projects is a website-plan screen", () => {
  const hrefs = (siteMode: boolean) => flattenNav(siteMode).map((item) => item.href);
  assert.ok(hrefs(true).includes("/dashboard/projects"));
  assert.ok(!hrefs(false).includes("/dashboard/projects"));
});

test("row level security and table rules (migration dry run)", () => {
  const out = execFileSync(
    process.execPath,
    ["scripts/db-dryrun.mjs", "sql/migrations/20261217_portfolio_projects.sql"],
    { encoding: "utf8", timeout: 180_000 }
  );
  assert.match(out, /Checks passed/);
});

test("the header gets a Work link only when there are visible projects and no Work link yet", () => {
  const home = [{ title: "Home", slug: "", href: "/" }];
  assert.deepEqual(withWorkLink(home, false, "Work"), home);
  assert.deepEqual(withWorkLink(home, true, "Work").map((p) => p.href), ["/", "/work"]);
  assert.equal(withWorkLink([...home, { title: "My work", slug: "work", href: "/work" }], true, "Work").length, 2);
  assert.equal(withWorkLink([...home, { title: "Custom", slug: "", href: "/work/" }], true, "Work").length, 2);
  const nested = [{ title: "More", slug: "", children: [{ title: "Work", slug: "", href: "/work?x=1" }] }];
  assert.equal(withWorkLink(nested, true, "Work").length, 1);
});

test("Entry websites get no project pages, bigger websites and shops do", () => {
  assert.equal(projectPagesAllowed("basic-site", true), false);
  assert.equal(projectPagesAllowed("starter-site", true), true);
  assert.equal(projectPagesAllowed("pro-site", true), true);
  assert.equal(projectPagesAllowed("basic-site", false), true);
});

test("project pages are plan gated and the contact question follows the storefront access rule", async () => {
  const { readFileSync } = await import("node:fs");
  const slugRoute = readFileSync("app/store/[subdomain]/work/[project]/page.tsx", "utf8");
  assert.match(slugRoute, /projectPagesAllowed\(access\.store\.current_plan_name, access\.isSiteMode\)\) \{[\s\S]*?redirect\(/);
  const contact = readFileSync("app/api/storefront/contact/route.ts", "utf8");
  assert.match(contact, /verifyAccessToken/);
  assert.doesNotMatch(contact, /createServerSupabaseClient/);
  const ownerPage = readFileSync("app/store/[subdomain]/[slug]/page.tsx", "utf8");
  assert.match(ownerPage, /loadProjects\(supabase, store\.id\)/);
  assert.match(ownerPage, /projects=\{projects\}/);
  assert.match(ownerPage, /\{GridView && projects && \(/);
  assert.match(ownerPage, /<GridView[\s\S]*?linked=\{projectPagesAllowed/);
});

test("the default Work grid renders cards, and without links when project pages are off", async () => {
  const { renderToStaticMarkup } = await import("react-dom/server");
  const React = await import("react");
  const { default: WorkView } = await import("@/components/portfolio/WorkView");
  const projects = [{ id: "1", title: "Harbour", slug: "harbour", category: "Branding", subtitle: "", coverUrl: "https://x.test/a.jpg" }];
  const el = (linked: boolean) =>
    renderToStaticMarkup(React.createElement(WorkView as never, { projects, categories: ["Branding"], linked }));
  assert.match(el(true), /href="[^"]*\/work\/harbour"/);
  const off = el(false);
  assert.match(off, /Harbour/);
  assert.doesNotMatch(off, /\/work\/harbour/);
});

test("validateProject and readGallery accept Portfolio sample photos but reject other local paths", async () => {
  const { readGallery, validateProject } = await import("@/lib/portfolio/model");
  const prefix = "https://db.test/storage/v1/object/public/products/stores/s1/";
  const ok = validateProject(
    {
      title: "Low Tide",
      slug: "low-tide",
      cover_url: "/themes/portfolio/lowtide-cover.jpg",
      gallery: [{ url: "/themes/portfolio/lowtide-g1.jpg", alt: "Can detail" }],
      is_visible: true,
    },
    prefix
  );
  assert.equal(ok.ok, true);

  const badTheme = validateProject(
    {
      title: "Other",
      cover_url: "/themes/motion/hero.jpg",
      gallery: [],
      is_visible: false,
    },
    prefix
  );
  assert.equal(badTheme.ok, false);

  const gallery = readGallery([
    { url: "/themes/portfolio/lowtide-g1.jpg", alt: "Sample" },
    { url: "/themes/motion/hero.jpg", alt: "Wrong theme" },
    { url: "https://x.test/photo.jpg", alt: "Uploaded" },
  ]);
  assert.deepEqual(gallery, [
    { url: "/themes/portfolio/lowtide-g1.jpg", alt: "Sample" },
    { url: "https://x.test/photo.jpg", alt: "Uploaded" },
  ]);
});

test("applySampleProjects seeds 4 valid projects for Portfolio only when empty", async () => {
  const { applySampleProjects } = await import("@/lib/portfolio/applySampleProjects");
  const { PORTFOLIO_SAMPLE_PROJECT_SEEDS } = await import("@/lib/portfolio/sampleProjects");
  const { validateProject } = await import("@/lib/portfolio/model");

  const prefix = "https://db.test/storage/v1/object/public/products/stores/s1/";
  assert.equal(PORTFOLIO_SAMPLE_PROJECT_SEEDS.length, 4);
  for (const seed of PORTFOLIO_SAMPLE_PROJECT_SEEDS) {
    const v = validateProject(seed, prefix);
    assert.equal(v.ok, true, `${seed.slug} should validate`);
  }

  let insertedRows: unknown[] = [];
  const fakeAdmin = (existingCount: number) =>
    ({
      from(table: string) {
        assert.equal(table, "store_projects");
        return {
          select() {
            return {
              eq: async () => ({ count: existingCount, error: null }),
            };
          },
          upsert(rows: unknown[]) {
            insertedRows = rows;
            return {
              select: async () => ({ data: rows.map((_, i) => ({ id: `id-${i}` })), error: null }),
            };
          },
        };
      },
    }) as never;

  const nonPortfolio = await applySampleProjects(fakeAdmin(0), "s1", { themeCode: "velune" });
  assert.deepEqual(nonPortfolio, { created: 0, skipped: "not-portfolio" });
  assert.equal(insertedRows.length, 0);

  const hasExisting = await applySampleProjects(fakeAdmin(1), "s1", { themeCode: "portfolio" });
  assert.deepEqual(hasExisting, { created: 0, skipped: "has-projects" });
  assert.equal(insertedRows.length, 0);

  const seeded = await applySampleProjects(fakeAdmin(0), "s1", { themeCode: "portfolio" });
  assert.deepEqual(seeded, { created: 4 });
  assert.equal(insertedRows.length, 4);
  // Legacy code "portfolio" seeds the Groundwork photo folder, since the old folder is gone.
  const photoUrls = (rows: any[]) =>
    rows.flatMap((r) => [r.cover_url, ...r.gallery.map((g: { url: string }) => g.url)]);
  assert.ok(photoUrls(insertedRows as any[]).length > 0);
  assert.ok(photoUrls(insertedRows as any[]).every((u) => u.startsWith("/themes/groundwork/")));
  assert.ok(!photoUrls(insertedRows as any[]).some((u) => u.includes("/themes/portfolio/")));
});

test("the sample projects use Groundwork photo paths for both saved codes", async () => {
  const { applySampleProjects } = await import("@/lib/portfolio/applySampleProjects");
  const { PORTFOLIO_SAMPLE_PROJECT_SEEDS } = await import("@/lib/portfolio/sampleProjects");
  const { PORTFOLIO_SAMPLE_PHOTO } = await import("@/lib/portfolio/model");

  for (const seed of PORTFOLIO_SAMPLE_PROJECT_SEEDS) {
    for (const url of [seed.cover_url, ...seed.gallery.map((g) => g.url)]) {
      assert.ok(url.startsWith("/themes/groundwork/"), `${seed.slug} photo ${url}`);
      assert.ok(PORTFOLIO_SAMPLE_PHOTO.test(url), `${url} is a sample photo`);
    }
  }
  // Old rows that still point at the legacy folder keep validating.
  assert.ok(PORTFOLIO_SAMPLE_PHOTO.test("/themes/portfolio/lowtide-cover.jpg"));

  for (const code of ["portfolio", "groundwork"]) {
    const rows: any[] = [];
    const admin = {
      from() {
        return {
          select: () => ({ eq: async () => ({ count: 0, error: null }) }),
          upsert(v: any[]) {
            rows.push(...v);
            return { select: async () => ({ data: v.map((_, i) => ({ id: `id-${i}` })), error: null }) };
          },
        };
      },
    } as never;
    assert.deepEqual(await applySampleProjects(admin, "s1", { themeCode: code }), { created: 4 }, code);
    assert.equal(rows.length, 4, code);
    for (const r of rows) {
      assert.ok(r.cover_url.startsWith("/themes/groundwork/"), `${code}: ${r.cover_url}`);
      for (const g of r.gallery) assert.ok(g.url.startsWith("/themes/groundwork/"), `${code}: ${g.url}`);
    }
  }
});

test("Portfolio header follows the saved Menus list, and falls back when the owner has no links", async () => {
  const { followMenuLinks } = await import("@/themes/groundwork/menu");
  const defaults = { home: "Home", about: "About", services: "Services", work: "Work", contact: "Contact" } as const;
  const labels = { ...defaults };
  // Empty menu, or only the Work link the platform adds: no owner links, fall back to the theme's five.
  assert.equal(followMenuLinks([], labels, defaults), null);
  assert.equal(followMenuLinks([{ title: "Work", slug: "work", href: "/work", auto: true }], labels, defaults), null);
  // Rename and reorder in Menus show in the header, in the saved order.
  const saved = [
    { title: "Contact me", slug: "contact", href: "/contact" },
    { title: "Home", slug: "", href: "/" },
    { title: "My projects", slug: "work", href: "/work" },
    { title: "Prices", slug: "prices", href: "/prices" },
    { title: "Instagram", slug: "", href: "https://example.com/me", openInNewTab: true },
  ];
  const out = followMenuLinks(saved, labels, defaults)!;
  assert.deepEqual(out.map((l) => l.label), ["Contact me", "Home", "My projects", "Prices", "Instagram"]);
  assert.deepEqual(out.map((l) => l.key), ["contact", "home", "work", "owner:prices", "menu:4"]);
  assert.equal(out[2].themeKey, "work");
  assert.equal(out[3].href, "/prices");
  assert.equal(out[4].openInNewTab, true);
  // Not in the saved menu, not in the header: a page left out of Menus is simply absent (hidden pages never arrive).
  assert.ok(!out.some((l) => l.key === "about"));
  // The editor's "Menu: Work" name still wins when it was changed from the default.
  const edited = followMenuLinks(saved, { ...labels, work: "Portfolio" }, defaults)!;
  assert.equal(edited[2].label, "Portfolio");
  // The same address twice shows once.
  assert.equal(followMenuLinks([...saved, { title: "Work again", slug: "work", href: "/work/" }], labels, defaults)!.length, 5);
});

test("Groundwork header keeps links put under another link as a dropdown", async () => {
  const { followMenuLinks } = await import("@/themes/groundwork/menu");
  const defaults = { home: "Home", about: "About", services: "Services", work: "Work", contact: "Contact" } as const;
  const saved = [
    { title: "About", slug: "about", href: "/about" },
    {
      title: "Work",
      slug: "work",
      href: "/work",
      children: [
        { title: "Contact", slug: "contact", href: "/contact" },
        { title: "Prices", slug: "prices", href: "/prices", openInNewTab: true },
        { title: "", slug: "empty", href: "/empty" },
      ],
    },
    { title: "Contact again", slug: "contact", href: "/contact" },
  ];
  const out = followMenuLinks(saved, defaults, defaults)!;
  assert.deepEqual(out.map((l) => l.label), ["About", "Work"], "a link already shown in a dropdown is not repeated");
  assert.deepEqual(out[0].children, []);
  assert.deepEqual(out[1].children.map((c) => [c.key, c.label, c.themeKey ?? null]), [
    ["contact", "Contact", "contact"],
    ["owner:prices", "Prices", null],
  ]);
  assert.equal(out[1].children[1].openInNewTab, true);
  assert.deepEqual(out[1].children[0].children, [], "only one level of dropdown");
});

test("withWorkLink marks the Work link it adds as the platform's, not the owner's", () => {
  const added = withWorkLink([], true, "Work");
  assert.equal(added[0].auto, true);
});

test("sample projects keep one order everywhere: Low Tide first, Next project follows it, photos in the Groundwork folder", async () => {
  const { PORTFOLIO_SAMPLE_PROJECT_SEEDS } = await import("@/lib/portfolio/sampleProjects");
  const seeds = [...PORTFOLIO_SAMPLE_PROJECT_SEEDS].sort((a, b) => a.sort_order - b.sort_order);
  assert.deepEqual(seeds.map((s) => s.slug), ["low-tide", "fieldline-press", "sundown-coffee", "soft-circuit"]);
  const db = fakeDb({
    store_projects: [...seeds].reverse().map((s, i) => ({
      id: s.slug, store_id: STORE, title: s.title, slug: s.slug, category: s.category, subtitle: "",
      cover_url: s.cover_url, body_html: "", gallery: [], sort_order: s.sort_order, is_visible: true,
    })),
  });
  const all = await loadProjects(db, STORE);
  assert.deepEqual(all.map((p) => p.slug), seeds.map((s) => s.slug));
  assert.equal(nextProject(all, "low-tide")?.slug, "fieldline-press");
  assert.equal(nextProject(all, "soft-circuit")?.slug, "low-tide");
});

test("old /themes/portfolio/ photo addresses redirect to the Groundwork folder", async () => {
  const cfg = (await import("../next.config.mjs")).default as any;
  const rules = (await cfg.redirects()).filter((r: any) => r.source.startsWith("/themes/"));
  assert.deepEqual(rules, [{ source: "/themes/portfolio/:path*", destination: "/themes/groundwork/:path*", permanent: true }]);
});
