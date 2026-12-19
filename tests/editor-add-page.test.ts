import test from "node:test";
import assert from "node:assert/strict";
import {
  PAGE_STARTS,
  addPageErrorMessage,
  addPageFormError,
  createPageBody,
  ownerPageTabs,
  startingParts,
  suggestedSlug,
} from "@/lib/themes/ownerPageStarts";
import { validateOwnerParts } from "@/lib/pages/ownerPageContent";
import { ownerHeaderLinks } from "@/themes/groundwork/menu";

test("every starting layout is accepted by the same part check the server uses", () => {
  for (const s of PAGE_STARTS) {
    const parts = startingParts(s.kind, "Prices");
    const checked = validateOwnerParts(parts);
    assert.equal(checked.ok, true, `${s.kind} should be valid`);
  }
});

test("starting layouts: blank has a title and one short line, text has longer copy, gallery adds sample photos", () => {
  const blank = startingParts("blank", "Prices");
  const text = startingParts("text", "Prices");
  const gallery = startingParts("gallery", "Prices");
  assert.equal(blank[0].type, "title");
  assert.ok(text.some((p) => p.type === "text"));
  const g = gallery.find((p) => p.type === "gallery") as any;
  assert.ok(g, "gallery part exists");
  assert.ok(JSON.stringify(g).includes("/themes/groundwork/"));
  assert.ok(JSON.stringify(text).length > JSON.stringify(blank).length);
});

test("the page name becomes the headline of the sample content", () => {
  assert.ok(JSON.stringify(startingParts("text", "Our Prices")).includes("Our Prices"));
});

test("slug is made from the name", () => {
  assert.equal(suggestedSlug("Our Prices!"), "our-prices");
});

test("form check: name required, slug must be plain", () => {
  assert.match(addPageFormError({ name: " ", slug: "x" }) ?? "", /name/i);
  assert.match(addPageFormError({ name: "A", slug: "" }) ?? "", /address/i);
  assert.match(addPageFormError({ name: "A", slug: "Bad Slug" }) ?? "", /lowercase/i);
  assert.equal(addPageFormError({ name: "A", slug: "ok-1" }), null);
});

test("create body goes to the shared endpoint shape and leaves menu flags to the Menus data", () => {
  const body = createPageBody({ name: "  Prices ", slug: " Prices ", start: "text", addToMenu: true });
  assert.equal(body.title, "Prices");
  assert.equal(body.slug, "prices");
  assert.equal(body.show_in_header, false);
  assert.equal(body.show_in_footer, false);
  assert.equal(body.is_published, false, "new pages start hidden from visitors");
  assert.ok(Array.isArray(body.sections) && body.sections.length > 0);
});

test("errors are honest: plan limit, slug taken, forbidden, server text, network", () => {
  assert.equal(addPageErrorMessage({ status: 403, json: { code: "plan_limit", error: "Your Basic plan allows 3 pages." } }), "Your Basic plan allows 3 pages.");
  assert.match(addPageErrorMessage({ status: 409, json: { error: "dup" } }), /already uses this web address/);
  assert.match(addPageErrorMessage({ status: 401 }), /not allowed/);
  assert.equal(addPageErrorMessage({ status: 400, json: { error: "Page content must be a list." } }), "Page content must be a list.");
  assert.match(addPageErrorMessage({ status: 500, json: null }), /Nothing was added/);
  const net = addPageErrorMessage({ networkFailed: true });
  assert.match(net, /not created/);
  for (const m of [net, addPageErrorMessage({ status: 409 })]) assert.doesNotMatch(m, /created!|success/i);
});

test("owner pages become tabs after the theme pages, skipping theme addresses", () => {
  const tabs = ownerPageTabs(
    [
      { id: "1", title: "Prices", slug: "prices" },
      { id: "2", title: "About", slug: "about" },
      { id: "3", title: "", slug: "faq" },
    ],
    ["", "about", "work"]
  );
  assert.deepEqual(tabs.map((t) => t.slug), ["prices", "faq"]);
  assert.equal(tabs[1].label, "faq");
  assert.deepEqual(ownerPageTabs(null), []);
});

test("Portfolio header links: owner pages only, no theme pages, no duplicates", () => {
  const links = ownerHeaderLinks(
    [
      { title: "Prices", slug: "prices" },
      { title: "Prices again", slug: "prices" },
      { title: "About", slug: "about" },
      { title: "", slug: "empty" },
      { title: "Bad", slug: "Bad Slug" },
    ],
    ["", "about", "services", "work", "contact"]
  );
  assert.deepEqual(links, [{ key: "owner:prices", label: "Prices", path: "/prices" }]);
  assert.deepEqual(ownerHeaderLinks(undefined, []), []);
});

test("page rows from list/create ('sections') and save ('content_json') both keep their parts", async () => {
  const { normalizeOwnerPageRow } = await import("@/lib/themes/ownerPageStarts");
  const parts = [{ id: "a", type: "title" }];
  assert.deepEqual(normalizeOwnerPageRow({ id: "1", title: "T", slug: "t", sections: parts }).content_json, parts);
  assert.deepEqual(normalizeOwnerPageRow({ id: "1", title: "T", slug: "t", content_json: parts }).content_json, parts);
  assert.deepEqual(normalizeOwnerPageRow({ id: "1", title: "T", slug: "t" }).content_json, []);
});

// ── Hidden by default, visitors get "not found", deleting removes only its own link ─────────────

test("a new page is created hidden, and the sample text no longer points at a made-up editor", () => {
  assert.equal(createPageBody({ name: "A", slug: "a", start: "text", addToMenu: false }).is_published, false);
  const text = JSON.stringify(startingParts("text", "A"));
  assert.doesNotMatch(text, /from the page editor/);
  assert.match(text, /Add to this page/);
});

test("owner page tabs know which pages are hidden", () => {
  const tabs = ownerPageTabs([
    { id: "1", title: "Prices", slug: "prices", is_published: false },
    { id: "2", title: "Faq", slug: "faq", is_published: true },
  ]);
  assert.deepEqual(tabs.map((t) => t.hidden), [true, false]);
});

test("visitors get 'not found' for a hidden page; the owner's preview still finds it", async () => {
  const { applyPageVisibility, pageIsVisible } = await import("@/lib/stores/pageVisibility");
  const rows = [
    { slug: "prices", is_published: false },
    { slug: "faq", is_published: true },
  ];
  // A tiny stand-in for the database query the public page route builds.
  const makeQuery = (slug: string) => {
    const filters: Array<[string, unknown]> = [];
    const q = {
      eq(col: string, v: unknown) {
        filters.push([col, v]);
        return q;
      },
      async maybeSingle() {
        const row = rows.find((r) => r.slug === slug && filters.every(([c, v]) => (r as any)[c] === v));
        return { data: row ?? null };
      },
    };
    return q;
  };
  const visitorHidden = await applyPageVisibility(makeQuery("prices"), false).maybeSingle();
  assert.equal(visitorHidden.data, null, "the route sees no row, so it calls notFound()");
  const ownerHidden = await applyPageVisibility(makeQuery("prices"), true).maybeSingle();
  assert.equal(ownerHidden.data?.slug, "prices");
  const visitorShown = await applyPageVisibility(makeQuery("faq"), false).maybeSingle();
  assert.equal(visitorShown.data?.slug, "faq");
  assert.equal(pageIsVisible({ is_published: false }, false), false);
  assert.equal(pageIsVisible({ is_published: false }, true), true);
  assert.equal(pageIsVisible(null, true), false);
});

test("the public page route and its title lookup use that one rule", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync("app/store/[subdomain]/[slug]/page.tsx", "utf8");
  assert.equal((src.match(/applyPageVisibility\(query, isPreview\)/g) ?? []).length, 2);
  assert.doesNotMatch(src, /query\.eq\("is_published", true\)/);
});

test("menus and the sitemap leave a hidden page out until it is shown", async () => {
  const { buildResolvedMenuItems } = await import("@/lib/menus/resolveStoreMenus");
  const row = (id: string, target: string, position: number) => ({
    id, menu_id: "m", parent_id: null, label: id, link_type: "page" as const, target_id: target, target_url: null, open_in_new_tab: false, position,
  });
  const lookup = (published: boolean) => ({
    pages: new Map([["p-hidden", { slug: "prices", is_published: published }]]),
    categories: new Map(),
    products: new Map(),
  });
  const rows = [row("Prices", "p-hidden", 0)];
  assert.equal(buildResolvedMenuItems(rows, lookup(false), { omitMissing: true }).length, 0);
  assert.equal(buildResolvedMenuItems(rows, lookup(true), { omitMissing: true }).length, 1);
  const { readFileSync } = await import("node:fs");
  assert.match(readFileSync("app/sitemap.ts", "utf8"), /eq\("is_published", true\)/);
});

test("deleting a page removes only its own link and keeps every other link and sub-link", async () => {
  const { removePageFromDraft, toDraft, itemsToPayload } = await import("@/lib/dashboard/menuDraft");
  const mk = (id: string, label: string, linkType: string, targetId: string | null, position: number, children: any[] = [], url: string | null = null) => ({
    id, menuId: "m", parentId: null, label, linkType, targetId, targetUrl: url, resolvedHref: "", openInNewTab: false, position, children,
  });
  const menu = toDraft([
    mk("1", "Home", "custom", null, 0, [], "/"),
    mk("2", "Prices", "page", "gone", 1),
    mk("3", "Work", "page", "work", 2, [mk("4", "Prices again", "page", "gone", 0), mk("5", "Case study", "page", "cs", 1)]),
    mk("6", "More", "page", "gone", 3, [mk("7", "Shipping", "page", "ship", 0), mk("8", "Returns", "page", "ret", 1)]),
  ] as any);
  const { items, removed } = removePageFromDraft(menu, "gone");
  assert.equal(removed, 3);
  const payload = itemsToPayload(items);
  assert.deepEqual(
    payload.map((i) => [i.label, (i.children ?? []).map((c) => c.label)]),
    [
      ["Home", []],
      ["Work", ["Case study"]],
      ["Shipping", []],
      ["Returns", []],
    ],
    "the dropdown of a removed link is handed up, nothing else moves",
  );
  assert.equal(payload[0].linkType, "custom");
  assert.equal(payload[0].targetUrl, "/");
  // A menu that does not use the page is reported as untouched.
  assert.equal(removePageFromDraft(menu, "nobody").removed, 0);
});

test("delete cleanup sends one whole-list update per menu that used the page, and says so honestly when it fails", async () => {
  const { planMenuCleanup, applyMenuCleanup } = await import("@/lib/dashboard/menusClient");
  const calls: Array<{ url: string; method: string; body: any }> = [];
  const menus = [
    { id: "h", title: "Header menu", location: "header", items: [
      { id: "1", menuId: "h", parentId: null, label: "Home", linkType: "custom", targetId: null, targetUrl: "/", resolvedHref: "/", openInNewTab: false, position: 0 },
      { id: "2", menuId: "h", parentId: null, label: "Prices", linkType: "page", targetId: "pg", targetUrl: null, resolvedHref: "", openInNewTab: false, position: 1 },
    ] },
    { id: "f", title: "Footer menu", location: "footer", items: [
      { id: "3", menuId: "f", parentId: null, label: "Terms", linkType: "page", targetId: "terms", targetUrl: null, resolvedHref: "", openInNewTab: false, position: 0 },
    ] },
  ];
  const realFetch = globalThis.fetch;
  let failPut = false;
  globalThis.fetch = (async (url: any, init?: any) => {
    const method = init?.method ?? "GET";
    if (method === "GET") return new Response(JSON.stringify({ menus }), { status: 200 });
    calls.push({ url: String(url), method, body: JSON.parse(init.body) });
    return failPut ? new Response(JSON.stringify({ error: "nope" }), { status: 500 }) : new Response("{}", { status: 200 });
  }) as typeof fetch;
  try {
    const plan = await planMenuCleanup("s1", "pg");
    assert.equal(plan?.length, 1, "only the header menu used the page");
    assert.equal(calls.length, 0, "planning changes nothing");
    const ok = await applyMenuCleanup("s1", plan!);
    assert.equal(ok.ok, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].method, "PUT");
    assert.match(calls[0].url, /\/menus\/h$/);
    assert.deepEqual(calls[0].body.items.map((i: any) => i.label), ["Home"]);
    failPut = true;
    const bad = await applyMenuCleanup("s1", plan!);
    assert.equal(bad.ok, false);
    assert.equal(bad.error, "nope");
    globalThis.fetch = (async () => new Response("{}", { status: 500 })) as typeof fetch;
    assert.equal(await planMenuCleanup("s1", "pg"), null, "unreadable menus are reported, not assumed clean");
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("the 'not allowed' message names the site type: website, store, or site when unknown", () => {
  assert.match(addPageErrorMessage({ status: 403 }, "website"), /add pages to this website\./);
  assert.match(addPageErrorMessage({ status: 401 }, "store"), /add pages to this store\./);
  assert.match(addPageErrorMessage({ status: 403 }), /add pages to this site\./);
  assert.doesNotMatch(addPageErrorMessage({ status: 403 }, "website"), /store/);
});

test("the theme's own addresses are blocked in the form, with a plain message", async () => {
  const { themeOwnAddresses, THEME_ADDRESS_MESSAGE } = await import("@/lib/themes/ownerPageStarts");
  const blocked = themeOwnAddresses(["home", "about", "services", "work", "contact"]);
  for (const slug of ["home", "about", "services", "work", "contact", "cart", "product"]) {
    assert.equal(addPageFormError({ name: "X", slug }, blocked), THEME_ADDRESS_MESSAGE, slug);
  }
  assert.equal(addPageFormError({ name: "X", slug: "About" }, blocked), THEME_ADDRESS_MESSAGE);
  assert.equal(addPageFormError({ name: "X", slug: "prices" }, blocked), null);
  assert.equal(addPageFormError({ name: "X", slug: "about" }), null, "no list given: nothing blocked");
  assert.doesNotMatch(THEME_ADDRESS_MESSAGE, /store|slug/i);
});

test("the server refuses the theme's own addresses before it touches the database", async () => {
  const { createOwnerPage } = await import("@/lib/stores/ownerPages");
  const { themeOwnAddresses } = await import("@/lib/themes/ownerPageStarts");
  let touched = 0;
  const admin: any = {
    from: () => {
      touched += 1;
      const q: any = {
        select: () => q,
        eq: () => q,
        maybeSingle: async () => ({ data: null }),
        insert: () => q,
        single: async () => ({ data: { id: "p1", title: "Prices", slug: "prices" }, error: null }),
        then: (r: any) => r({ count: 0 }),
      };
      return q;
    },
  };
  const blockedSlugs = themeOwnAddresses(["home", "about", "services", "work", "contact"]);
  for (const slug of ["home", "about", "services", "work", "contact"]) {
    touched = 0;
    const res: any = await createOwnerPage(admin, { storeId: "s", planSlug: "pro", title: "T", slug, content: "", blockedSlugs });
    assert.equal(res.ok, false, slug);
    assert.equal(res.status, 400);
    assert.equal(res.code, "theme_address");
    assert.equal(touched, 0, "refused before any database call");
  }
  const ok: any = await createOwnerPage(admin, { storeId: "s", planSlug: "pro", title: "Prices", slug: "prices", content: "", blockedSlugs });
  assert.equal(ok.ok, true);
});

test("the pages route passes the store's theme addresses to the create call, and edits are not touched", async () => {
  const { readFileSync } = await import("node:fs");
  const route = readFileSync("app/api/dashboard/stores/[id]/pages/route.ts", "utf8");
  assert.ok(route.includes("themeOwnAddresses") && route.includes("blockedSlugs"));
  const edit = readFileSync("app/api/dashboard/stores/[id]/pages/[pageId]/route.ts", "utf8");
  assert.ok(!edit.includes("blockedSlugs") && !edit.includes("themeOwnAddresses"), "saving an existing page never checks the list");
  // Existing pages at those addresses keep working: only create checks the list.
  const editor = readFileSync("components/theme-editor/ThemeEditor.tsx", "utf8");
  assert.ok(editor.includes("blockedSlugs={themePageSlugs}"));
});

test("website mode hides untouched shop-only draft tabs; stores and published pages keep theirs", () => {
  const pages = [
    { id: "1", title: "Prices", slug: "prices", is_published: true },
    { id: "2", title: "Shipping & Returns", slug: "shipping-and-returns", is_published: false },
    { id: "3", title: "Privacy Policy", slug: "privacy-policy", is_published: false },
    { id: "4", title: "Privacy Policy", slug: "privacy-policy", is_published: true },
  ];
  const site = ownerPageTabs(pages, [], { websiteMode: true }).map((t) => t.id);
  assert.deepEqual(site, ["1", "4"]);
  const store = ownerPageTabs(pages, []).map((t) => t.id);
  assert.deepEqual(store, ["1", "2", "3", "4"]);
  assert.equal(ownerPageTabs(pages, [], { websiteMode: false }).length, 4);
});

test("saved second-button colours do not apply in a theme with no second buttons, and stay saved", async () => {
  const { resolveTokens, tokenStyle } = await import("../components/themes/shared/tokens");
  const { getAllThemes } = await import("../lib/themes/registry.generated");
  const core = getAllThemes().find((t) => t.code === "core")!;
  const portfolio = getAllThemes().find((t) => t.code === "groundwork")!;
  const saved = { buttonFill: "#aa0000", button2Fill: "#00aa00", button2Text: "#ffffff" };
  const noSecond = tokenStyle(resolveTokens(saved, core)) as Record<string, string>;
  assert.equal(noSecond["--pc-btn-bg"], "#aa0000", "main button colour still applies");
  assert.equal(noSecond["--pc-btn2-bg"], undefined);
  assert.equal(noSecond["--pc-btn2-fg"], undefined);
  const withSecond = tokenStyle(resolveTokens(saved, portfolio)) as Record<string, string>;
  assert.equal(withSecond["--pc-btn2-bg"], "#00aa00");
  assert.equal(withSecond["--pc-btn2-fg"], "#ffffff");
  assert.equal(saved.button2Fill, "#00aa00", "the saved value is untouched");
});
