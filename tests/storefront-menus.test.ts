import test from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  buildResolvedMenuItems,
  loadResolvedStoreMenus,
  type MenuTargetLookup,
  type RawMenuItemRow,
} from "../lib/menus/resolveStoreMenus";
import { menuItemsToNavPages, resolveNavPageLink } from "../lib/menus/navPageHelpers";

test("storefront menu resolves page, category, and custom link in order, skips hidden page, and keeps dropdown children", () => {
  const rows: RawMenuItemRow[] = [
    {
      id: "i1",
      menu_id: "m-head",
      parent_id: null,
      label: "About Us",
      link_type: "page",
      target_id: "p-about",
      target_url: null,
      open_in_new_tab: false,
      position: 0,
    },
    {
      id: "i2",
      menu_id: "m-head",
      parent_id: null,
      label: "Hidden Draft",
      link_type: "page",
      target_id: "p-hidden",
      target_url: null,
      open_in_new_tab: false,
      position: 1,
    },
    {
      id: "i3",
      menu_id: "m-head",
      parent_id: null,
      label: "Skincare",
      link_type: "category",
      target_id: "c-skin",
      target_url: null,
      open_in_new_tab: false,
      position: 2,
    },
    {
      id: "i3-child-1",
      menu_id: "m-head",
      parent_id: "i3",
      label: "Serums",
      link_type: "category",
      target_id: "c-serums",
      target_url: null,
      open_in_new_tab: false,
      position: 0,
    },
    {
      id: "i3-child-hidden",
      menu_id: "m-head",
      parent_id: "i3",
      label: "Secret Page",
      link_type: "page",
      target_id: "p-hidden",
      target_url: null,
      open_in_new_tab: false,
      position: 1,
    },
    {
      id: "i4",
      menu_id: "m-head",
      parent_id: null,
      label: "Journal",
      link_type: "custom",
      target_id: null,
      target_url: "https://example.com/journal",
      open_in_new_tab: true,
      position: 3,
    },
  ];

  const lookup: MenuTargetLookup = {
    pages: new Map([
      ["p-about", { slug: "about", is_published: true }],
      ["p-hidden", { slug: "secret", is_published: false }],
    ]),
    categories: new Map([
      ["c-skin", { slug: "skincare", active: true }],
      ["c-serums", { slug: "serums", active: true }],
    ]),
    products: new Map(),
  };

  const resolved = buildResolvedMenuItems(rows, lookup, { omitMissing: true });
  const navPages = menuItemsToNavPages(resolved);

  assert.equal(navPages.length, 3);
  assert.deepEqual(
    navPages.map((p) => p.title),
    ["About Us", "Skincare", "Journal"]
  );
  assert.equal(navPages[0].href, "/about");
  assert.equal(navPages[0].openInNewTab, false);

  assert.equal(navPages[1].href, "/collections/skincare");
  assert.equal(navPages[1].children?.length, 1);
  assert.equal(navPages[1].children?.[0].title, "Serums");
  assert.equal(navPages[1].children?.[0].href, "/collections/serums");

  assert.equal(navPages[2].href, "https://example.com/journal");
  assert.equal(navPages[2].openInNewTab, true);

  const getStoreLink = (p: string) => `/store/demo${p}`;
  assert.deepEqual(resolveNavPageLink(navPages[0], getStoreLink), {
    href: "/store/demo/about",
    external: false,
    openInNewTab: false,
  });
  assert.deepEqual(resolveNavPageLink(navPages[1], getStoreLink), {
    href: "/store/demo/collections/skincare",
    external: false,
    openInNewTab: false,
  });
  assert.deepEqual(resolveNavPageLink(navPages[2], getStoreLink), {
    href: "https://example.com/journal",
    external: true,
    openInNewTab: true,
  });
});

test("loadResolvedStoreMenus keeps legacy page-flag links for a place with no menu row", async () => {
  const mockClient = {
    from: (table: string) => {
      if (table === "store_menus") {
        return {
          select: () => ({
            eq: () => ({
              order: async () => ({
                data: [
                  {
                    id: "m-header",
                    store_id: "s1",
                    handle: "header",
                    title: "Header",
                    location: "header",
                  },
                ],
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "store_menu_items") {
        return {
          select: () => ({
            in: () => ({
              order: async () => ({
                data: [
                  {
                    id: "item-1",
                    menu_id: "m-header",
                    parent_id: null,
                    label: "Shop All",
                    link_type: "custom",
                    target_id: null,
                    target_url: "/collections/all",
                    open_in_new_tab: false,
                    position: 0,
                  },
                ],
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "store_pages") {
        return {
          select: () => ({
            eq: () => ({
              eq: async () => ({
                data: [
                  {
                    id: "p-faq",
                    title: "FAQ",
                    slug: "faq",
                    show_in_header: false,
                    show_in_footer: true,
                    nav_order: 0,
                    footer_order: 0,
                  },
                ],
                error: null,
              }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({
            in: async () => ({ data: [], error: null }),
          }),
        }),
      };
    },
  } as unknown as SupabaseClient;

  const result = await loadResolvedStoreMenus(mockClient, "s1");
  assert.equal(result.source, "menus");
  assert.equal(result.header.length, 1);
  assert.equal(result.header[0].label, "Shop All");
  assert.equal(result.footer.length, 1);
  assert.equal(result.footer[0].items[0].label, "FAQ");
  assert.equal(menuItemsToNavPages(result.footer[0].items)[0].href, "/faq");
});

test("resolveNavPageLink handles mailto, tel, https, hash anchors, and blocks unsafe URLs", () => {
  const getStoreLink = (p: string) => `/store/demo${p}`;

  assert.deepEqual(
    resolveNavPageLink({ title: "Email", slug: "", href: "mailto:hi@shop.com" }, getStoreLink),
    { href: "mailto:hi@shop.com", external: true, openInNewTab: false }
  );

  assert.deepEqual(
    resolveNavPageLink({ title: "Call", slug: "", href: "tel:+1-555-0100" }, getStoreLink),
    { href: "tel:+1-555-0100", external: true, openInNewTab: false }
  );

  assert.deepEqual(
    resolveNavPageLink(
      { title: "Docs", slug: "", href: "https://example.com/help", openInNewTab: true },
      getStoreLink
    ),
    { href: "https://example.com/help", external: true, openInNewTab: true }
  );

  assert.deepEqual(
    resolveNavPageLink({ title: "FAQ", slug: "", href: "#faq" }, getStoreLink),
    { href: "#faq", external: false, openInNewTab: false }
  );

  assert.deepEqual(
    resolveNavPageLink({ title: "Bad", slug: "", href: "//evil.example/phish" }, getStoreLink),
    { href: "/store/demo/", external: false, openInNewTab: false }
  );

  assert.deepEqual(
    resolveNavPageLink({ title: "XSS", slug: "", href: "javascript:alert(1)" }, getStoreLink),
    { href: "/store/demo/", external: false, openInNewTab: false }
  );
});
